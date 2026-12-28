import { identify } from "../../lib/volumes.ts";
import "server-only";
import {
  manifest,
  partBytes,
  slotBytes,
  type Manifest,
  transfer,
} from "../../lib/story-transfer.ts";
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
    return text;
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
    const text = await loadObject(r, recover ? viewer?.token : undefined);
    const decoded: unknown = JSON.parse(text);
    const info = manifest(decoded);
    const value = info
      ? await assemble(
          r,
          info,
          viewer ? "editParts" : "publicParts",
          viewer?.digest ?? "",
          recover ? viewer?.token : undefined,
        )
      : story(decoded);
    if (!value) throw new Error("INVALID_STORY");
    if (!viewer && !value.visible) return;
    return {
      id,
      version: r.revision,
      ...value,
      ...(record(row) && coverSource(row.cover) ? { cover: row.cover } : {}),
    };
  }
  async function loadObject(r: Ref, token?: string) {
    if (!r.checksum) throw new Error("NOT_SEALED");
    const path = "revisions/" + r.object;
    let bytes = await objects.getEnvelope(path, r.bytes);
    if (!bytes && token) {
      const copy = await backup(token, r);
      if (!copy) throw new Error("COPY_MISSING");
      await decode(r, copy);
      await objects.createEnvelope(path, copy);
      bytes = await objects.getEnvelope(path, r.bytes);
    }
    if (!bytes) throw new Error("MISSING");

    return decode(r, bytes);
  }

  async function storeObject(r: Ref, text: string, token: string) {
    const path = "revisions/" + r.object;
    const sealed = await keys.seal(1, r, text);
    await objects.createEnvelope(path, sealed);
    const primary = await objects.getEnvelope(path, r.bytes);
    if (!primary || (await decode(r, primary)) !== text)
      throw new Error("VERIFY");
    await backup(token, r, primary);
    const copy = await backup(token, r);
    if (!copy || !copy.equals(primary) || (await decode(r, copy)) !== text)
      throw new Error("COPY_VERIFY");

    return digest(primary);
  }

  async function assemble(
    root: Ref,
    info: Manifest,
    op: "editParts" | "publicParts" | "stagedParts",
    handle: string,
    token?: string,
  ) {
    const count = Math.ceil(info.size / partBytes);
    const chunks: Buffer[] = [];
    for (let offset = 0; offset < count; offset += 64) {
      const page = await rpc(op, handle, {
        id: root.owner,
        story: root.id,
        base: root.revision,
        request: root.request,
        segment: offset,
      });
      if (!Array.isArray(page) || page.length !== Math.min(count - offset, 64))
        throw new Error("INCOMPLETE");
      for (let start = 0; start < page.length; start += 3) {
        const group: unknown[] = page.slice(start, start + 3);
        chunks.push(
          ...(await Promise.all(
            group.map(async (row, i) => {
              const part = reference(row);
              const index = offset + start + i;
              if (
                !record(row) ||
                row.segment !== index ||
                part.owner !== root.owner ||
                part.id !== root.id ||
                part.base !== root.revision
              )
                throw new Error("WRONG_PART");
              const chunk = Buffer.from(
                await loadObject(part, token),
                "base64",
              );
              if (
                chunk.length !==
                Math.min(partBytes, info.size - index * partBytes)
              )
                throw new Error("PART_LENGTH");
              return chunk;
            }),
          )),
        );
      }
    }
    const bytes = Buffer.concat(chunks);
    if (bytes.length !== info.size || digest(bytes) !== info.sha256)
      throw new Error("PART_DIGEST");
    const value = story(
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
    );
    if (!value) throw new Error("INVALID_STORY");
    return value;
  }

  async function write(
    handle: string,
    data: Record<string, unknown>,
  ): Promise<
    | { id: number; version: string }
    | "staged"
    | "invalidCover"
    | "limit"
    | "conflict"
    | undefined
  > {
    const { request, base, book, content } = data;
    if (
      !publicationFields(data) ||
      data.rights !== true ||
      !isRevisionId(request) ||
      (base !== null && !isRevisionId(base)) ||
      !(book === null ? base === null : storyId(book) && isRevisionId(base))
    )
      return;
    const info = manifest(content);
    let parsed = story(content);
    if (!info && !parsed) return;
    const text = JSON.stringify(info ?? parsed);
    if (parsed && Buffer.byteLength(text) > slotBytes) {
      if (
        data.cover !== undefined &&
        data.cover !== null &&
        typeof data.cover !== "string"
      )
        return;
      const { cover, ...fields } = data;
      for await (const chunk of transfer(parsed, cover)) {
        const result = await write(handle, {
          ...("part" in chunk ? fields : data),
          content: chunk,
        });
        if (result !== "staged") return result;
      }
      return;
    }
    const actor = await auth.identity(handle);
    if (!actor || actor.name !== data.account) return;
    const piece =
      info && record(content) && "part" in content ? content : undefined;
    const artwork = piece
      ? { coverIntent: piece.intent }
      : await prepareCover(data.cover);
    if (
      !artwork ||
      typeof artwork.coverIntent !== "string" ||
      !/^(keep|remove|[0-9a-f]{64})$/.test(artwork.coverIntent)
    )
      return "invalidCover";
    if (info && record(content)) {
      if (piece) {
        const { index, part } = piece;
        if (
          Object.keys(piece).sort().join() !==
            "index,intent,part,sha256,size" ||
          data.cover !== undefined ||
          typeof index !== "number" ||
          !Number.isSafeInteger(index) ||
          index < 0 ||
          index >= Math.ceil(info.size / partBytes) ||
          typeof part !== "string" ||
          part.length > slotBytes ||
          Buffer.from(part, "base64").toString("base64") !== part ||
          Buffer.from(part, "base64").length !==
            Math.min(partBytes, info.size - index * partBytes)
        )
          return;
      } else if (Object.keys(content).sort().join() !== "sha256,size") return;
    }
    const mac = await fingerprint({ owner: actor.id, request, base }, text);
    const args = {
      id: actor.id,
      story: book,
      coverIntent: artwork.coverIntent,
      // Reject a transfer before staging if even the complete free space cannot hold it.
      projected: info
        ? 4 * Math.ceil(info.size / 3) +
          overhead * Math.ceil(info.size / partBytes)
        : 0,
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
      if (
        piece &&
        typeof piece.part === "string" &&
        typeof piece.index === "number"
      ) {
        const raw = digest(Buffer.from(r.revision + "/" + piece.index));
        const key = [
          raw.slice(0, 8),
          raw.slice(8, 12),
          "4" + raw.slice(13, 16),
          "8" + raw.slice(17, 20),
          raw.slice(20, 32),
        ].join("-");
        const partMac = await fingerprint(
          { owner: actor.id, request: key, base: r.revision },
          piece.part,
        );
        const options = {
          id: actor.id,
          story: r.id,
          base: r.revision,
          segment: piece.index,
          request: key,
          bytes: piece.part.length + overhead,
          mac: partMac,
        };
        const result = await rpc("segment", actor.digest, options);
        if (result === "limit") return result;
        const segment = reference(result);
        if (
          segment.owner !== actor.id ||
          segment.request !== key ||
          segment.base !== r.revision ||
          segment.id !== r.id ||
          segment.mac !== partMac
        )
          throw new Error("PART_SCOPE");
        if (!segment.checksum) {
          const checksum = await storeObject(segment, piece.part, actor.token);
          const sealed = reference(
            await rpc("sealPart", actor.digest, { ...options, checksum }),
          );
          if (
            sealed.checksum !== checksum ||
            sealed.revision !== segment.revision
          )
            throw new Error("PART_COMMIT");
        }
        return "staged";
      }
      if (info) parsed = await assemble(r, info, "stagedParts", actor.digest);
      if (!parsed) return;
      const checksum = await storeObject(r, text, actor.token);
      const fresh = await auth.identity(handle);
      if (fresh?.id !== actor.id) throw new Error("EXPIRED");
      const committed = await rpc("finish", actor.digest, {
        ...args,
        ...artwork,
        story: r.id,
        title: parsed.title,
        discovery: parsed.discovery,
        count: parsed.chapters.length,
        ...(parsed.visible ? {chapterIds:identify(parsed.chapters).map(c=>c.id)} : {}),
        visible: parsed.visible,
        checksum,
      });
      if (committed === "conflict") return committed;
      const saved = reference(committed);
      if (saved.revision !== r.revision || saved.checksum !== checksum)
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
  async function gallery(op: "catalog" | "mine", handle = "", id?: string) {
    const rows: ReturnType<typeof listings> = [];
    for (;;) {
      const page = listings(await rpc(op, handle, { id, offset: rows.length }));
      rows.push(...page);
      if (page.length < 64) return rows;
    }
  }
  return {
    erase,
    read,
    write,
    async canExport(handle: string, id: number, version: string) {
      if (!handle || !storyId(id) || !isRevisionId(version)) return false;
      const actor = await auth.identity(handle);
      if (!actor) return false;
      const row = await rpc("edit", actor.digest, { story: id, id: actor.id });
      if (!row) return false;
      const head = reference(row);
      return !!head.checksum && head.owner === actor.id && head.id === id && head.revision === version;
    },
    async catalog() {
      return (await gallery("catalog")).filter((item) => item.visible);
    },
    profile: auth.profile,
    reading: auth.reading,
    personal:auth.personal,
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
      return gallery("mine", actor.digest, actor.id);
    },
  };
}
