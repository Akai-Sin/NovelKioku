import "server-only";
import {
  createHmac,
  createHash,
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { storyId } from "../../lib/story.ts";
import { verifyOwner, type AuthConfig } from "./session.ts";
import { username, passwordAllowed } from "../../lib/credentials.ts";

export type AccountConfig = AuthConfig & { secret: string };
function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function accounts(config: AccountConfig) {
  if (
    !/^[a-f0-9]{64}$/.test(config.secret) ||
    !(
      config.origin === "http://127.0.0.1:54321" ||
      (/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(config.origin) &&
        /^sb_publishable_[\w-]+$/.test(config.apiKey))
    )
  )
    throw new Error("ACCOUNT_CONFIG");
  const local = config.origin === "http://127.0.0.1:54321";
  const allowed = (name: string) =>
    local || (name.length > 0 && name === process.env.NK_ADMIN_NAME);
  const mac = (scope: string, value: string) =>
    createHmac("sha256", config.secret)
      .update(scope + "\0" + value)
      .digest("hex");
  const key = Buffer.from(mac("session", "v1"), "hex");
  async function post(
    path: string,
    data: unknown,
    token?: string,
  ): Promise<unknown> {
    const response = await fetch(config.origin + path, {
      method: "POST",
      body: JSON.stringify(data),
      headers: {
        apikey: config.apiKey,
        "content-type": "application/json",
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error("ACCOUNT_UNAVAILABLE");
    }
    if (response.status === 204) return;
    const reader = response.body?.getReader();
    if (!reader) throw new Error("ACCOUNT_EMPTY");
    const bytes = Buffer.alloc(131072);
    let used = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (used + value.length > bytes.length) throw new Error("ACCOUNT_SIZE");
        bytes.set(value, used);
        used += value.length;
      }
      if (!used) return undefined;
      return JSON.parse(bytes.subarray(0, used).toString("utf8"));
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  }
  function rpc(
    op: string,
    handle: string,
    payload: Record<string, unknown> = {},
  ) {
    return post("/rest/v1/rpc/nk_account_v1", {
      proof: mac("rpc", "v1"),
      op,
      handle,
      payload,
    });
  }
  function seal(digest: string, name: string, token: string) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    cipher.setAAD(Buffer.from(digest));
    return Buffer.concat([
      nonce,
      cipher.update(JSON.stringify({ name, token })),
      cipher.final(),
      cipher.getAuthTag(),
    ]).toString("base64url");
  }
  async function open(handle: string, logout = false) {
    if (!/^[a-f0-9]{64}$/.test(handle)) return;
    const digest = mac("handle", handle);
    const box = await rpc(logout ? "logout" : "open", digest);
    if (typeof box !== "string") return;
    const raw = Buffer.from(box, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    decipher.setAAD(Buffer.from(digest));
    decipher.setAuthTag(raw.subarray(-16));
    const session: unknown = JSON.parse(
      Buffer.concat([
        decipher.update(raw.subarray(12, -16)),
        decipher.final(),
      ]).toString("utf8"),
    );
    if (
      object(session) &&
      typeof session.name === "string" &&
      allowed(session.name) &&
      typeof session.token === "string"
    )
      return { name: session.name, token: session.token, digest };
    return undefined;
  }
  async function logout(handle: string) {
    const session = await open(handle, true);
    if (session)
      await post("/auth/v1/logout?scope=local", {}, session.token).catch(
        () => undefined,
      );
  }
  async function identity(handle: string) {
    const session = await open(handle);
    if (!session) return;
    return { ...session, id: await verifyOwner(config, session.token) };
  }
  function storyRpc(
    op: string,
    handle: string,
    payload: Record<string, unknown>,
  ) {
    return post("/rest/v1/rpc/nk_story_v1", {
      proof: mac("rpc", "v1"),
      op,
      handle,
      payload,
    });
  }
  return {
    identity,
    storyRpc,
    logout,
    async enter(
      action: "register" | "login",
      input: string,
      password: string,
      source: string,
    ) {
      const name = username(input);
      if (!name || !allowed(name) || !passwordAllowed(password)) return;
      if (action === "register" && !local) return;
      if (
        (await rpc("limit", mac("source", source))) !== true ||
        (await rpc("limit", mac("attempt", name))) !== true
      )
        return;
      // Domain-separated, fixed length credentials avoid provider truncation and do not contain the username.
      const email = mac("alias", name).slice(0, 48) + "@accounts.invalid";
      if (
        action === "register" &&
        (await rpc(
          "reserve",
          createHash("sha256").update(email).digest("hex"),
        )) !== true
      )
        return;
      const result = await post(
        action === "register"
          ? "/auth/v1/signup"
          : "/auth/v1/token?grant_type=password",
        { email, password: mac("password", name + "\0" + password) },
      );
      if (
        !object(result) ||
        typeof result.access_token !== "string" ||
        !object(result.user) ||
        result.user.email !== email
      )
        return;
      const token = result.access_token;
      const id = await verifyOwner(config, token);
      if (id !== result.user.id) return;
      const handle = randomBytes(32).toString("hex");
      const digest = mac("handle", handle);
      if (
        (await rpc("create", digest, {
          id,
          box: seal(digest, name, token),
        })) !== true
      )
        return;
      return handle;
    },
    async shelf(
      handle: string,
      action: "list" | "add" | "remove",
      book?: number,
    ) {
      if (
        action !== "list" &&
        (!book ||
          !Number.isInteger(book) ||
          (!storyId(book) && (book < 1001 || book > 1006)))
      )
        return;
      const session = await open(handle);
      if (!session) return;
      const id = await verifyOwner(config, session.token);
      const save = action === "add" && storyId(book);
      if (save) await storyRpc("save", session.digest, { id, story: book });
      const books = await rpc(save ? "list" : action, session.digest, {
        id,
        book,
      });
      if (
        Array.isArray(books) &&
        books.every(
          (v: unknown) =>
            typeof v === "number" &&
            Number.isInteger(v) &&
            (storyId(v) || (v >= 1001 && v <= 1006)),
        )
      )
        return { name: session.name, books: books as number[] };
      return undefined;
    },
  };
}
