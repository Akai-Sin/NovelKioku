import "server-only";
import { prepareCover } from "./story-cover.ts";
import { accounts, type AccountConfig } from "./accounts.ts";
import { digest, keyring, overhead, type Scope } from "./envelope.ts";
import {
  publicationFields,
  coverSource,
  story,
  storyId,
  record,
  listings,
} from "../../lib/story.ts";
import { isRevisionId } from "../../shared/revision-values.ts";

export interface Objects {
  eraseRevision?(key: string): Promise<void>;
  createEnvelope(key: string, bytes: Uint8Array): Promise<unknown>;
  getEnvelope(key: string, length: number): Promise<Uint8Array | null>;
}
type Ref = Scope & {
  id: number;
  request: string;
  base: string | null;
  mac: string;
  bytes: number;
  checksum: string | null;
};
function reference(v: unknown): Ref {
  if (
    !record(v) ||
    !storyId(v.id) ||
    !isRevisionId(v.owner) ||
    !isRevisionId(v.chapter) ||
    !isRevisionId(v.revision) ||
    !isRevisionId(v.object) ||
    !isRevisionId(v.request) ||
    (v.base !== null && !isRevisionId(v.base)) ||
    typeof v.bytes !== "number" ||
    !Number.isInteger(v.bytes) ||
    v.bytes <= overhead ||
    v.bytes > 262144 + overhead ||
    typeof v.mac !== "string" ||
    v.mac.length !== 64 ||
    (v.checksum !== null &&
      (typeof v.checksum !== "string" || v.checksum.length !== 64))
  )
    throw new Error("INVALID_REFERENCE");
  return {
    id: v.id,
    owner: v.owner,
    chapter: v.chapter,
    revision: v.revision,
    object: v.object,
    base: v.base,
    request: v.request,
    bytes: v.bytes,
    mac: v.mac,
    checksum: v.checksum,
  };
}
export function storyService(
  config: AccountConfig,
  objects: Objects,
  keys: ReturnType<typeof keyring>,
) {
  const auth = accounts(config);
  const rpc = auth.storyRpc;
  const fingerprint = (
    r: Pick<Ref, "owner" | "request" | "base">,
    text: string,
  ) => keys.fingerprint(1, r.owner, r.request, r.request, r.base, text);
  async function decode(r: Ref, bytes: Uint8Array) {
    const text = await keys.open(
      1,
      r,
      bytes,
      r.bytes,
      r.checksum ?? digest(bytes),
    );
    if ((await fingerprint(r, text)) !== r.mac) throw new Error("MISMATCH");
    const value = story(JSON.parse(text));
    if (!value) throw new Error("INVALID_STORY");
    return value;
  }
  async function backup(token: string, r: Ref, body?: Uint8Array) {
    const url =
      config.origin +
      "/storage/v1/object/" +
      (body ? "" : "authenticated/") +
      "nk-editions/" +
      r.object;
    const response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: {
        apikey: config.apiKey,
        authorization: "Bearer " + token,
        ...(body
          ? { "content-type": "application/octet-stream", "x-upsert": "false" }
          : {}),
      },
      ...(body ? { body: new Uint8Array(body) } : {}),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (body) {
      await response.body?.cancel();
      if (!response.ok && response.status !== 409 && response.status !== 400)
        throw new Error("COPY_FAILED");
      return;
    }
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error("COPY_MISSING");
    }
    const reader = response.body.getReader();
    const out = Buffer.alloc(r.bytes);
    let used = 0;
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        if (used + chunk.value.length > out.length)
          throw new Error("COPY_SIZE");
        out.set(chunk.value, used);
        used += chunk.value.length;
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    if (used !== r.bytes) throw new Error("COPY_SIZE");
    return out;
  }
  async function read(id: number, handle?: string, recover = false) {
    const viewer = handle ? await auth.identity(handle) : undefined;
    if ((handle !== undefined || recover) && !viewer) return;
    const row = await rpc(viewer ? "edit" : "public", viewer?.digest ?? "", {
      story: id,
      id: viewer?.id,
    });
    if (!row) return;
    const r = reference(row);
    if (!r.checksum || r.id !== id || (viewer && viewer.id !== r.owner))
      throw new Error("INVALID_HEAD");
    const path = "revisions/" + r.object;
    let bytes = await objects.getEnvelope(path, r.bytes);
    if (!bytes && recover && viewer) {
      const copy = await backup(viewer.token, r);
      if (!copy) throw new Error("COPY_MISSING");
      await decode(r, copy);
      await objects.createEnvelope(path, copy);
      bytes = await objects.getEnvelope(path, r.bytes);
    }
    if (!bytes) throw new Error("MISSING");
    const value = await decode(r, bytes);
    if (!viewer && !value.visible) return;
    return {
      id,
      version: r.revision,
      ...value,
      ...(record(row) && coverSource(row.cover) ? { cover: row.cover } : {}),
    };
  }
  async function write(handle: string, data: Record<string, unknown>) {
    const { request, base, book } = data;
    const parsed = story(data.content);
    if (
      !publicationFields(data) ||
      data.rights !== true ||
      !isRevisionId(request) ||
      !parsed ||
      (base !== null && !isRevisionId(base)) ||
      !(book === null ? base === null : storyId(book) && isRevisionId(base))
    )
      return;
    const actor = await auth.identity(handle);
    if (!actor || actor.name !== data.account) return;
    const artwork = await prepareCover(data.cover);
    if (!artwork) return "invalidCover";
    const text = JSON.stringify(parsed);
    const mac = await fingerprint({ owner: actor.id, request, base }, text);
    const args = {
      id: actor.id,
      story: book,
      coverIntent: artwork.coverIntent,
      base,
      request,
      mac,
      bytes: Buffer.byteLength(text) + overhead,
    };
    const row = await rpc("reserve", actor.digest, args);
    if (row === "denied") return;
    if (row === "limit" || row === "conflict") return row;
    const r = reference(row);
    if (
      r.owner !== actor.id ||
      r.request !== request ||
      r.mac !== mac ||
      r.base !== base ||
      (book !== null && r.id !== book)
    )
      throw new Error("INVALID_RESERVATION");
    if (!r.checksum) {
      const path = "revisions/" + r.object;
      const sealed = await keys.seal(1, r, text);
      await objects.createEnvelope(path, sealed);
      const primary = await objects.getEnvelope(path, r.bytes);
      if (!primary || JSON.stringify(await decode(r, primary)) !== text)
        throw new Error("VERIFY");
      await backup(actor.token, r, primary);
      const copy = await backup(actor.token, r);
      if (
        !copy ||
        !copy.equals(primary) ||
        JSON.stringify(await decode(r, copy)) !== text
      )
        throw new Error("COPY_VERIFY");
      const fresh = await auth.identity(handle);
      if (fresh?.id !== actor.id) throw new Error("EXPIRED");
      const committed = await rpc("finish", actor.digest, {
        ...args,
        ...artwork,
        story: r.id,
        title: parsed.title,
        count: parsed.chapters.length,
        visible: parsed.visible,
        checksum: digest(primary),
      });
      if (committed === "conflict") return committed;
      const saved = reference(committed);
      if (saved.revision !== r.revision || saved.checksum !== digest(primary))
        throw new Error("COMMIT");
    }
    return { id: r.id, version: r.revision };
  }
  async function erase(handle: string, data: Record<string, unknown>) {
    const { book, base, account } = data;
    if (
      data.action !== "eraseStory" ||
      data.confirm !== true ||
      Object.keys(data).sort().join() !== "account,action,base,book,confirm" ||
      !storyId(book) ||
      !isRevisionId(base) ||
      !objects.eraseRevision
    )
      return;
    const actor = await auth.identity(handle);
    if (!actor || actor.name !== account) return;
    const args = { story: book, base, id: actor.id };
    const batch = await rpc("erase", actor.digest, args);
    if (batch === "done" || batch === "conflict" || batch === "busy")
      return batch;
    if (batch === "denied") return;
    if (
      !Array.isArray(batch) ||
      !batch.length ||
      batch.length > 4 ||
      !batch.every(isRevisionId)
    )
      throw new Error("ERASE_BATCH");
    const removed: string[] = batch;
    // Only the locked database snapshot supplies keys. No client paths.
    const remove = objects.eraseRevision.bind(objects);
    await Promise.all(removed.map((id) => remove("revisions/" + id)));
    const response = await fetch(
      config.origin + "/storage/v1/object/nk-editions",
      {
        method: "DELETE",
        headers: {
          apikey: config.apiKey,
          authorization: "Bearer " + actor.token,
          "content-type": "application/json",
        },
        body: JSON.stringify({ prefixes: removed }),
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );
    await response.body?.cancel();
    if (!response.ok) throw new Error("ERASE_COPY");
    const result = await rpc("ack", actor.digest, { ...args, removed });
    if (result === "done") return result;
    if (Array.isArray(result) && result.length) return "more";
    throw new Error("ERASE_CHECK");
  }
  return {
    erase,
    read,
    write,
    async catalog() {
      return listings(await rpc("catalog", "", {})).filter(
        (item) => item.visible,
      );
    },
    profile: auth.profile,
    shelf(handle: string) {
      return auth.shelf(handle, "list");
    },
    async library(handle: string) {
      const [member, owned] = await Promise.all([
        this.shelf(handle),
        this.mine(handle),
      ]);
      if (member && owned) return { ...member, owned };
      return undefined;
    },
    async mine(handle: string) {
      const actor = await auth.identity(handle);
      if (!actor) return;
      return listings(await rpc("mine", actor.digest, { id: actor.id }));
    },
  };
}
