import "server-only";
import {
  deviceLabel,
  isSessionList,
  type SessionRequest,
} from "../../lib/session-devices.ts";
import { readAddress } from "./address-box.ts";
import { adminGrant, googleStart, googleFinish } from "./google.ts";
import { factorCode } from "../../lib/factor-codes.ts";
import { recover, deliver, removeLostFactor } from "./recovery.ts";
import {
  validPersonal,
  validView,
  validSeen,
  type Seen,
  type Personal,
} from "../../lib/personal.ts";
import {
  isReading,
  validChange,
  validRemoval,
  type Removal,
  type Change,
} from "../../lib/reader-sync.ts";
import {
  createHmac,
  scrypt,
  createHash,
  randomBytes,
  randomUUID,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { storyId } from "../../lib/story.ts";
import { verifiedUser, verifyOwner, type AuthConfig } from "./session.ts";
import { username, passwordAllowed } from "../../lib/credentials.ts";

import {
  parseProfile,
  validLabel,
  validAvatar,
} from "../../lib/admin-profile.ts";
import { isRevisionId } from "../../shared/revision-values.ts";

export class FactorRequired extends Error {}
class RenewalDenied extends Error {}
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
    method = "POST",
  ): Promise<unknown> {
    const response = await fetch(config.origin + path, {
      method,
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
      if (
        path === "/auth/v1/token?grant_type=refresh_token" &&
        [400, 401, 403].includes(response.status)
      )
        throw new RenewalDenied();
      throw new Error("ACCOUNT_UNAVAILABLE");
    }
    if (response.status === 204) return;
    const reader = response.body?.getReader();
    if (!reader) throw new Error("ACCOUNT_EMPTY");
    // Enrollment includes the full QR as SVG. Keep the normal account limit elsewhere.
    const gallery =
      path === "/rest/v1/rpc/nk_public_catalog" ||
      path === "/rest/v1/rpc/nk_personal_notices" ||
      (path === "/rest/v1/rpc/nk_story_v5" &&
        object(data) &&
        data.op === "mine");
    const bytes = Buffer.alloc(
      gallery ? 1572864 : path === "/auth/v1/factors" ? 1048576 : 131072,
    );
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
    const persistent = [
      "create",
      "list",
      "claim",
      "rotate",
      "release",
      "revoke",
    ].includes(op);
    return post(
      persistent ? "/rest/v1/rpc/nk_session_v1" : "/rest/v1/rpc/nk_account_v1",
      {
        proof: mac("rpc", "v1"),
        op,
        handle,
        payload,
      },
    );
  }
  function seal(
    digest: string,
    name: string,
    token: string,
    refresh: string,
    id: string,
  ) {
    // Only called after verifyOwner has checked these exact claims.
    const payload = token.split(".")[1];
    if (!payload) throw new Error("ACCOUNT_TOKEN");
    const claims: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    if (!object(claims) || typeof claims.exp !== "number")
      throw new Error("ACCOUNT_TOKEN");
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    cipher.setAAD(Buffer.from(digest));
    return Buffer.concat([
      nonce,
      cipher.update(
        JSON.stringify({ name, token, refresh, id, exp: claims.exp }),
      ),
      cipher.final(),
      cipher.getAuthTag(),
    ]).toString("base64url");
  }
  type Opened = { name: string; token: string; digest: string };
  async function open(
    handle: string,
    logout = false,
    retry = 0,
  ): Promise<Opened | undefined> {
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
    ) {
      const { name, token, refresh, id, exp } = session;
      if (
        logout ||
        typeof refresh !== "string" ||
        typeof id !== "string" ||
        typeof exp !== "number" ||
        exp > Date.now() / 1000 + 30
      )
        return { name, token, digest };
      // Serialize rotation across tabs and server instances without holding a DB transaction over HTTP.
      const claim = randomUUID();
      const lease = await rpc("claim", digest, { id, claim, previous: box });
      if (lease === "changed" || lease === "busy") {
        if (retry >= 14) throw new Error("RENEWAL_BUSY");
        if (lease === "busy") await delay(Math.min(1000, 100 * (retry + 1)));
        return open(handle, false, retry + 1);
      }
      if (lease !== true) return;
      try {
        const next = await post("/auth/v1/token?grant_type=refresh_token", {
          refresh_token: refresh,
        });
        if (
          !object(next) ||
          typeof next.access_token !== "string" ||
          typeof next.refresh_token !== "string" ||
          !next.refresh_token ||
          !object(next.user) ||
          next.user.id !== id ||
          next.user.email !==
            mac("alias", name).slice(0, 48) + "@accounts.invalid" ||
          (await verifyOwner(config, next.access_token)) !== id
        )
          throw new Error("INVALID_RENEWAL");
        const rotated = seal(
          digest,
          name,
          next.access_token,
          next.refresh_token,
          id,
        );
        if ((await rpc("rotate", digest, { id, claim, box: rotated })) !== true)
          return;
        return { name, token: next.access_token, digest };
      } catch (error) {
        const denied = error instanceof RenewalDenied;
        await rpc(denied ? "revoke" : "release", digest, { id, claim }).catch(
          () => undefined,
        );
        if (denied) return;
        throw error;
      }
    }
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
    if (op === "catalog")
      return post("/rest/v1/rpc/nk_public_catalog", {
        proof: mac("rpc", "v1"),
        payload,
      });
    return post(
      op === "finish"
        ? "/rest/v1/rpc/nk_finish_notices"
        : "/rest/v1/rpc/nk_story_v5",
      {
        proof: mac("rpc", "v1"),
        op,
        handle,
        payload,
      },
    );
  }
  async function challenge(
    token: string,
    factor: string,
    code: string,
    subject: string,
  ) {
    if (!isRevisionId(factor) || !/^\d{6}$/.test(code))
      throw new Error("INVALID_FACTOR");
    const path = "/auth/v1/factors/" + factor;
    const request = await post(path + "/challenge", {}, token);
    if (!object(request) || !isRevisionId(request.id))
      throw new Error("INVALID_CHALLENGE");
    const result = await post(
      path + "/verify",
      { challenge_id: request.id, code },
      token,
    );
    if (
      !object(result) ||
      typeof result.access_token !== "string" ||
      typeof result.refresh_token !== "string" ||
      !result.refresh_token
    )
      throw new Error("INVALID_FACTOR");
    const account = await verifiedUser(config, result.access_token);
    if (
      account.id !== subject ||
      !account.elevated ||
      !account.verified.includes(factor)
    )
      throw new Error("INVALID_FACTOR");
    return { token: result.access_token, refresh: result.refresh_token };
  }
  async function details(handle: string) {
    const session = await open(handle);
    if (!session) throw new Error("SESSION_REQUIRED");
    const user = await verifiedUser(config, session.token);
    if (user.verified.length && !user.elevated)
      throw new Error("FACTOR_REQUIRED");
    return { ...session, ...user };
  }
  type Admin = Awaited<ReturnType<typeof details>>;
  function profileRpc(
    admin: Admin,
    op: string,
    fields: Record<string, unknown> = {},
  ) {
    return post("/rest/v1/rpc/nk_profile_v1", {
      proof: mac("rpc", "v1"),
      op,
      handle: admin.digest,
      payload: { ...fields, id: admin.id },
    });
  }
  async function profile(handle: string, labelOnly = false) {
    const admin = await details(handle);
    const data = await profileRpc(admin, labelOnly ? "label" : "get");
    if (!object(data)) throw new Error("PROFILE");
    return parseProfile({ ...data, twoFactor: admin.verified.length > 0 });
  }
  async function confirmPassword(admin: Admin, password: unknown) {
    if (
      typeof password !== "string" ||
      !passwordAllowed(password) ||
      (await rpc("limit", mac("confirm", admin.name))) !== true
    )
      throw new Error("REAUTH");
    const current = mac("password", admin.name + "\0" + password);
    const check = await post("/auth/v1/token?grant_type=password", {
      email: mac("alias", admin.name).slice(0, 48) + "@accounts.invalid",
      password: current,
    });
    if (!object(check) || typeof check.access_token !== "string")
      throw new Error("REAUTH");
    try {
      const user = await verifiedUser(config, check.access_token);
      if (user.id !== admin.id) throw new Error("REAUTH");
    } finally {
      await post("/auth/v1/logout?scope=local", {}, check.access_token).catch(
        () => undefined,
      );
    }
    return current;
  }
  async function manage(handle: string, data: Record<string, unknown>) {
    const admin = await details(handle);
    const {
      action,
      displayName,
      avatar,
      password,
      nextPassword,
      code,
      factor,
    } = data;
    if (action === "saveProfile") {
      if (!validLabel(displayName) || !validAvatar(avatar))
        throw new Error("PROFILE");
      const result = await profileRpc(admin, "save", { displayName, avatar });
      if (!object(result)) throw new Error("PROFILE");
      return parseProfile({ ...result, twoFactor: admin.verified.length > 0 });
    }
    if ((await rpc("limit", mac("security", admin.name))) !== true)
      throw new Error("LIMIT");
    if (action === "password") {
      if (
        typeof nextPassword !== "string" ||
        !passwordAllowed(nextPassword) ||
        nextPassword === password
      )
        throw new Error("PASSWORD");
      const current_password = await confirmPassword(admin, password);
      const changed = await post(
        "/auth/v1/user",
        {
          current_password,
          password: mac("password", admin.name + "\0" + nextPassword),
        },
        admin.token,
        "PUT",
      );
      if (!object(changed) || changed.id !== admin.id)
        throw new Error("UPDATE");
    } else if (action === "enroll" && !admin.verified.length) {
      await confirmPassword(admin, password);
      for (const id of admin.pending)
        await post("/auth/v1/factors/" + id, {}, admin.token, "DELETE");
      const result = await post(
        "/auth/v1/factors",
        {
          factor_type: "totp",
          issuer: "NovelKioku",
          friendly_name: "NovelKioku",
        },
        admin.token,
      );
      if (
        !object(result) ||
        !isRevisionId(result.id) ||
        !object(result.totp) ||
        typeof result.totp.secret !== "string" ||
        typeof result.totp.qr_code !== "string"
      )
        throw new Error("ENROLL");
      return {
        factor: result.id,
        secret: result.totp.secret,
        qr:
          "data:image/svg+xml;base64," +
          Buffer.from(result.totp.qr_code).toString("base64"),
      };
    } else if (
      action === "activate" &&
      !admin.verified.length &&
      isRevisionId(factor) &&
      admin.pending.includes(factor) &&
      typeof code === "string"
    ) {
      await challenge(admin.token, factor, code, admin.id);
    } else if (
      action === "disable" &&
      admin.verified[0] &&
      typeof code === "string"
    ) {
      await confirmPassword(admin, password);
      const fresh = await challenge(
        admin.token,
        admin.verified[0],
        code,
        admin.id,
      );
      if (
        (await factorRpc("clear", admin.digest, {
          id: admin.id,
          factor: admin.verified[0],
        })) !== true
      )
        throw Error("CODES_UNAVAILABLE");
      await post(
        "/auth/v1/factors/" + admin.verified[0],
        {},
        fresh.token,
        "DELETE",
      );
    } else throw new Error("INVALID_ACTION");
    if ((await profileRpc(admin, "revoke")) !== true) throw new Error("REVOKE");
    return { reauthenticate: true };
  }
  function personalRpc(
    op: string,
    digest: string,
    payload: Record<string, unknown>,
  ) {
    return post(
      ["get", "save", "seen"].includes(op)
        ? "/rest/v1/rpc/nk_personal_notices"
        : "/rest/v1/rpc/nk_personal_v1",
      {
        proof: mac("rpc", "v1"),
        op,
        handle: digest,
        payload,
      },
    );
  }
  function readerVerifier(name: string, password: string) {
    return new Promise<string>((resolve, reject) =>
      scrypt(
        mac("reader-password", password),
        mac("reader-salt", name),
        32,
        { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
        (error, key) => (error ? reject(error) : resolve(key.toString("hex"))),
      ),
    );
  }
  function recoveryRpc(
    op: string,
    handle: string,
    payload: Record<string, unknown>,
  ) {
    return post("/rest/v1/rpc/nk_recovery", {
      proof: mac("rpc", "v1"),
      op,
      handle,
      payload,
    });
  }
  async function finishAdmin(
    result: unknown,
    name: string,
    email: string,
    principal: string,
    stamp: string,
    code?: string,
    google?: { id: string; identity: string },
  ) {
    if (
      !object(result) ||
      typeof result.access_token !== "string" ||
      typeof result.refresh_token !== "string" ||
      !result.refresh_token ||
      !object(result.user) ||
      result.user.email !== email
    )
      return;
    let token = result.access_token;
    let refresh = result.refresh_token;
    const user = await verifiedUser(config, token);
    const id = user.id;
    if (id !== result.user.id || (google && google.id !== id)) return;
    if (user.verified.length) {
      try {
        if (!code) throw new FactorRequired();
        const factor = user.verified[0];
        if (!factor) return;
        const upgraded = await challenge(token, factor, code, id);
        token = upgraded.token;
        refresh = upgraded.refresh;
      } catch (e) {
        await post("/auth/v1/logout?scope=local", {}, token).catch(
          () => undefined,
        );
        throw e;
      }
    }
    const handle = randomBytes(32).toString("hex");
    const digest = mac("handle", handle);
    if (
      (await (google ? googleRpc : recoveryRpc)("create", digest, {
        ...(google ? { identity: google.identity } : {}),
        principal,
        stamp,
        id,
        box: seal(digest, name, token, refresh, id),
      })) !== true
    )
      return;
    return handle;
  }
  function googleRpc(
    op: string,
    handle: string,
    payload: Record<string, unknown>,
  ) {
    return post("/rest/v1/rpc/nk_google_link", {
      proof: mac("rpc", "v1"),
      op,
      handle,
      payload,
    });
  }
  async function googleAccount(
    handle: string,
    name: string,
    op: "status" | "authorize" | "unlink" | "link",
    password?: unknown,
    identity?: string,
    box?: string | null,
    binding?: string,
  ) {
    if (!handle || username(name) !== name) return;
    const confirm = op === "authorize" || op === "unlink";
    if (
      confirm &&
      (typeof password !== "string" ||
        !passwordAllowed(password) ||
        (await rpc("limit", mac("google-confirm", name))) !== true)
    )
      return;
    if (/^r_[a-f0-9]{64}$/.test(handle)) {
      const verifier =
        confirm && typeof password === "string"
          ? await readerVerifier(name, password)
          : undefined;
      return googleRpc(op, mac("reader-token", handle), {
        name,
        verifier,
        identity,
        box,
        binding,
      });
    }
    const owner = await details(handle);
    if (owner.name !== name) return;
    if (confirm) await confirmPassword(owner, password);
    return googleRpc(op, owner.digest, {
      id: owner.id,
      identity,
      box,
      binding,
    });
  }
  async function googleLogin(
    identity: string,
    challenge?: string,
    code?: string,
    box?: string | null,
  ) {
    const reader = "r_" + randomBytes(32).toString("hex");
    const ticket = randomBytes(32).toString("hex");
    const result = challenge
      ? await googleRpc("factor", mac("google-factor", challenge), {})
      : await googleRpc("login", mac("reader-token", reader), {
          identity,
          box,
          challenge: mac("google-factor", ticket),
        });
    if (result === "reader") return { session: reader, reader: true };
    if (result === "factor") return { ticket };
    const id = object(result) ? result.id : result;
    const linked = object(result) ? result.identity : identity;
    const name = process.env.NK_ADMIN_NAME;
    if (
      !name ||
      !isRevisionId(id) ||
      typeof linked !== "string" ||
      !linked ||
      (await rpc("limit", mac("google-admin", name))) !== true
    )
      return;
    const principal = mac("recovery-name", name);
    const stamp = await recoveryRpc("stamp", principal, { principal });
    if (typeof stamp !== "string") return;
    const email = mac("alias", name).slice(0, 48) + "@accounts.invalid";
    const token_hash = await adminGrant(config.origin, email, id);
    const auth = await post("/auth/v1/verify", {
      type: "magiclink",
      token_hash,
    });
    const session = await finishAdmin(
      auth,
      name,
      email,
      principal,
      stamp,
      code,
      { id, identity: linked },
    );
    if (session) return { session, reader: false };
    return undefined;
  }
  function factorRpc(
    op: string,
    handle: string,
    payload: Record<string, unknown>,
  ) {
    return post("/rest/v1/rpc/nk_factor_codes", {
      proof: mac("rpc", "v1"),
      op,
      handle,
      payload,
    });
  }
  async function backupCodes(handle: string, data: Record<string, unknown>) {
    const admin = await details(handle);
    const factor = admin.verified[0];
    if (!admin.elevated || !factor || admin.verified.length !== 1)
      throw Error("FACTOR_REQUIRED");
    const fields = Object.keys(data).sort().join(",");
    const identity = { id: admin.id, factor };
    if (data.op === "count" && fields === "action,op") {
      const count = await factorRpc("count", admin.digest, identity);
      if (
        typeof count === "number" &&
        Number.isInteger(count) &&
        count >= 0 &&
        count <= 8
      )
        return { count };
    }
    if (data.op === "issue" && fields === "action,op,password") {
      await confirmPassword(admin, data.password);
      const codes = Array.from({ length: 8 }, () =>
        randomBytes(16).toString("hex"),
      );
      const hashes = codes.map((code) =>
        mac("factor-code", factor + ":" + code),
      );
      if (
        (await factorRpc("issue", admin.digest, { ...identity, hashes })) ===
        true
      )
        return { codes: codes.map((code) => code.match(/.{8}/g)?.join("-")) };
    }
    throw Error("CODES_UNAVAILABLE");
  }
  async function devices(
    handle: string,
    agent: string,
    request?: SessionRequest,
  ) {
    const reader = /^r_[0-9a-f]{64}$/.test(handle);
    if (!reader && !/^[0-9a-f]{64}$/.test(handle)) return;
    const admin = !reader && request ? await details(handle) : undefined;
    if (admin && admin.name !== request?.name) return;
    const rows = await post("/rest/v1/rpc/nk_devices", {
      proof: mac("rpc", "v1"),
      op: request?.op ?? "touch",
      handle: mac(reader ? "reader-token" : "handle", handle),
      payload: {
        reader,
        id: admin?.id,
        name: request?.name,
        label: deviceLabel(agent),
        current: request && "current" in request ? request.current : undefined,
        target: request?.op === "revoke" ? request.target : undefined,
      },
    });
    return request && isSessionList(rows) ? rows : undefined;
  }
  return {
    backupCodes,
    async lostFactor(
      input: string,
      password: string,
      raw: string,
      source: string,
    ) {
      const name = username(input);
      const code = factorCode(raw);
      if (
        !code ||
        !name ||
        !allowed(name) ||
        !passwordAllowed(password) ||
        !process.env.NK_RECOVERY_ADMIN
      )
        return false;
      if (
        (await rpc("limit", mac("lost-source", source))) !== true ||
        (await rpc("limit", mac("lost-name", name))) !== true
      )
        return false;
      const principal = mac("recovery-name", name);
      const stamp = await recoveryRpc("stamp", principal, { principal });
      if (typeof stamp !== "string") return false;
      const email = mac("alias", name).slice(0, 48) + "@accounts.invalid";
      const auth = await post("/auth/v1/token?grant_type=password", {
        email,
        password: mac("password", name + "\0" + password),
      });
      if (!object(auth) || typeof auth.access_token !== "string") return false;
      const token = auth.access_token;
      const user = await verifiedUser(config, token).finally(() =>
        post("/auth/v1/logout?scope=local", {}, token).catch(() => undefined),
      );
      const factor = user.verified[0];
      if (
        !object(auth.user) ||
        auth.user.email !== email ||
        auth.user.id !== user.id ||
        !factor ||
        user.verified.length !== 1
      )
        return false;
      const handle = randomBytes(32).toString("hex");
      const request = (op: string) =>
        post("/rest/v1/rpc/nk_lost_factor", {
          proof: mac("rpc", "v1"),
          op,
          handle,
          payload: {
            principal,
            stamp,
            id: user.id,
            factor,
            verifier: mac("factor-code", factor + ":" + code),
          },
        });
      if ((await request("begin")) !== true) return false;
      try {
        await removeLostFactor(config.origin, user.id, factor);
      } finally {
        if ((await request("finish")) !== true)
          throw Error("RECOVERY_INCOMPLETE");
      }
      return true;
    },
    devices,
    async google(
      handle: string,
      data: Record<string, unknown>,
      source: string,
      flow: string,
    ) {
      const { op, password, code } = data;
      const name =
        typeof data.name === "string" ? username(data.name) : undefined;
      if (op === "status" && name) {
        const status = await googleAccount(handle, name, op);
        if (object(status) && typeof status.linked === "boolean")
          return {
            linked: status.linked,
            email:
              status.linked && typeof status.identity === "string"
                ? readAddress(mac, "google:" + status.identity, status.box)
                : undefined,
          };
        return;
      }
      if (
        (await rpc("limit", mac("google-source-" + String(op), source))) !==
        true
      )
        return;
      if (op === "unlink" && name)
        return (await googleAccount(handle, name, op, password)) === true
          ? { linked: false }
          : undefined;
      const client = process.env.NK_GOOGLE_CLIENT,
        secret = process.env.NK_GOOGLE_SECRET;
      if (!client || !secret) return;
      if (op === "start") {
        if (data.name === undefined)
          return googleStart(client, mac, handle, "");
        if (!name) return;
        const binding = await googleAccount(
          handle,
          name,
          "authorize",
          password,
        );
        if (binding !== true && !isRevisionId(binding)) return;
        return googleStart(
          client,
          mac,
          handle,
          name,
          binding === true ? "" : binding,
        );
      }
      if (
        op === "factor" &&
        /^[a-f0-9]{64}$/.test(flow) &&
        typeof code === "string" &&
        /^\d{6}$/.test(code)
      )
        return googleLogin("", flow, code);
      if (op !== "finish") return;
      const google = await googleFinish(
        client,
        secret,
        mac,
        handle,
        flow,
        data.state,
        code,
      );
      if (!google) return;
      if (google.name)
        return (await googleAccount(
          handle,
          google.name,
          "link",
          undefined,
          google.identity,
          google.box,
          google.binding,
        )) === true
          ? { linked: true, reader: handle.startsWith("r_") }
          : undefined;
      return googleLogin(google.identity, undefined, undefined, google.box);
    },
    async recovery(
      handle: string,
      data: Record<string, unknown>,
      source: string,
      fixture?: typeof deliver,
    ) {
      if (fixture && !local) throw Error("ACCOUNT_CONFIG");
      return recover(
        {
          mac,
          request: recoveryRpc,
          limit: async (key) => (await rpc("limit", key)) === true,
          verifier: readerVerifier,
          admin: async (session, password, reauth) => {
            const user = await details(session);
            if (reauth) await confirmPassword(user, password);
            return user;
          },
          send: fixture ?? deliver,
          origin: config.origin,
        },
        handle,
        data,
        source,
      );
    },
    async readerEnter(
      join: boolean,
      input: string,
      password: string,
      source: string,
    ) {
      const name = username(input);
      if (
        !name ||
        !passwordAllowed(password) ||
        (!local && !process.env.NK_ADMIN_NAME) ||
        name === process.env.NK_ADMIN_NAME ||
        name === "admin" ||
        name === "administrator"
      )
        return;
      if (
        (await rpc("limit", mac("reader-source", source))) !== true ||
        (await rpc("limit", mac("reader-name", name))) !== true
      )
        return;
      const verifier = await readerVerifier(name, password);
      const handle = "r_" + randomBytes(32).toString("hex");
      if (
        (await (join ? personalRpc : recoveryRpc)(
          join ? "join" : "login",
          mac("reader-token", handle),
          { name, verifier },
        )) === true
      )
        return handle;
      return undefined;
    },
    async readerLogout(handle: string) {
      return personalRpc("logout", mac("reader-token", handle), {});
    },
    async personal(
      handle: string,
      update?: Personal | Seen,
      expectedReader: string | null = null,
    ) {
      const seen = validSeen(update);
      if (update !== undefined && !seen && !validPersonal(update))
        throw new Error("INVALID_LIST");
      const reader = /^r_[a-f0-9]{64}$/.test(handle);
      if (update && reader !== (expectedReader !== null))
        throw new Error("SESSION_CHANGED");
      const admin = reader ? undefined : await details(handle);
      const result = await personalRpc(
        seen ? "seen" : update ? "save" : "get",
        admin?.digest ?? mac("reader-token", handle),
        {
          ...(admin ? { id: admin.id } : {}),
          ...(seen
            ? { ...update, reader: expectedReader }
            : update
              ? {
                  reader: expectedReader,
                  revision: update.revision,
                  content: {
                    favorites: update.favorites,
                    collections: update.collections,
                  },
                }
              : {}),
        },
      );
      if (!validView(result) || (result.reader !== null) !== reader)
        throw new Error("LIST_UNAVAILABLE");
      return {
        ...result,
        scope: result.reader
          ? mac("reader-position", result.reader).slice(0, 32)
          : "",
      };
    },
    identity,
    storyRpc,
    logout,
    profile,
    async clearHistory(handle: string, removal: Removal, reader?: string) {
      const scoped = /^r_[a-f0-9]{64}$/.test(handle);
      if (!validRemoval(removal) || scoped !== (reader !== undefined))
        throw new Error("INVALID_REMOVAL");
      const admin = scoped ? undefined : await details(handle);
      const result = await post("/rest/v1/rpc/nk_clear_history", {
        proof: mac("rpc", "v1"),
        handle: admin?.digest ?? mac("reader-token", handle),
        payload: admin ? { ...removal, id: admin.id } : { ...removal, reader },
      });
      if (!isReading(result)) throw new Error("READING_UNAVAILABLE");
      return result;
    },
    async reading(
      handle: string,
      update?: Change,
      reader?: string,
      legacy = false,
    ) {
      if (update !== undefined && !validChange(update))
        throw new Error("INVALID_READING");
      const scoped = /^r_[a-f0-9]{64}$/.test(handle);
      if (update && scoped !== (reader !== undefined))
        throw new Error("SESSION_CHANGED");
      const admin = scoped ? undefined : await details(handle);
      const result = await post(
        scoped
          ? "/rest/v1/rpc/nk_reader_progress_v1"
          : "/rest/v1/rpc/nk_reader_sync_v2",
        {
          proof: mac("rpc", "v1"),
          op: update ? "save" : "list",
          handle: admin?.digest ?? mac("reader-token", handle),
          payload: admin
            ? { ...update, id: admin.id }
            : { ...update, reader, legacy },
        },
      );
      if (!isReading(result)) throw new Error("READING_UNAVAILABLE");
      return result;
    },
    manage,
    async enter(
      action: "register" | "login",
      input: string,
      password: string,
      source: string,
      code?: string,
    ) {
      const name = username(input);
      if (!name || !allowed(name) || !passwordAllowed(password)) return;
      if (action === "register" && !local) return;
      if (
        (await rpc("limit", mac("source", source))) !== true ||
        (await rpc("limit", mac("attempt", name))) !== true
      )
        return;
      const principal = mac("recovery-name", name);
      const stamp = await recoveryRpc("stamp", principal, { principal });
      if (typeof stamp !== "string") return;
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
      return finishAdmin(result, name, email, principal, stamp, code);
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
