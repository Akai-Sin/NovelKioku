import { archiveBytes, editionBytes } from "./limits.ts";
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  randomUUID,
} from "node:crypto";
import {
  digest,
  keyring,
  overhead,
} from "../../src/infrastructure/postgres/envelope.ts";
import { isRevisionId } from "../../src/shared/revision-values.ts";
import {
  manifest,
  partBytes,
  slotBytes,
} from "../../src/lib/story-transfer.ts";
import { coverSource, story } from "../../src/lib/story.ts";
import { metadata as parse, record, requireValid } from "./hosted-schema.ts";
import { isDeepStrictEqual } from "node:util";

// Match the bytea receipts written by nk_story_v3, including earlier editions.
export function metadata(snapshot: unknown) {
  const rows = parse(snapshot);
  const erased = new Set<string>();
  for (const { fingerprint } of rows.erased_requests) {
    requireValid(
      typeof fingerprint === "string" &&
        /^\\x[0-9a-f]{64}$/.test(fingerprint) &&
        !erased.has(fingerprint),
    );
    erased.add(fingerprint);
  }
  const present = (value: string) =>
    !erased.has("\\x" + digest(Buffer.from(value)));
  for (const { author, request, story, version } of rows.editions) {
    requireValid(
      isRevisionId(author) &&
        isRevisionId(request) &&
        isRevisionId(version) &&
        Number.isSafeInteger(story) &&
        present(author + ":" + request) &&
        present("done:" + author + ":" + story + ":" + version),
    );
  }
  return rows;
}

// Only compare with an independently verified, current projection during a write freeze.
export function reconcileStories(candidate: string, current: string) {
  const before = metadata(candidate),
    after = metadata(current);
  for (const [table, key] of [
    ["stories", "id"],
    ["editions", "version"],
    ["erased_requests", "fingerprint"],
  ] as const) {
    const index = (rows: typeof before) =>
      new Map(rows[table].map((row) => [row[key], row]));
    const saved = index(before),
      live = index(after);
    requireValid(
      saved.size === before[table].length &&
        live.size === after[table].length &&
        isDeepStrictEqual(saved, live),
    );
  }
  requireValid(
    after.stories.every((s) => s.erasing === null && isRevisionId(s.head)),
  );
}
function secret(value: unknown) {
  requireValid(typeof value === "string" && /^[a-f0-9]{64}$/.test(value));
  return value;
}
export function application(input: unknown) {
  record(input);
  const account = secret(input.account),
    wrap = secret(input.wrap),
    mac = secret(input.mac);
  requireValid(new Set([account, wrap, mac]).size === 3);
  return { account, wrap, mac };
}
type ReadObject = (id: string, size: number) => Promise<Buffer>;
export async function recover(
  snapshot: string,
  keys: ReturnType<typeof application>,
  read: ReadObject,
) {
  const rows = metadata(snapshot);
  const proof = createHmac("sha256", keys.account)
    .update("rpc\0v1")
    .digest("hex");
  requireValid(
    rows.settings.length === 1 &&
      rows.settings[0]?.fingerprint === digest(Buffer.from(proof)),
  );
  const ring = (hex: string) => ({
    active: 1,
    keys: [{ id: 1, raw: Buffer.from(hex, "hex") }],
  });
  const cipher = keyring({
    wrapping: ring(keys.wrap),
    fingerprints: ring(keys.mac),
  });
  const objects = new Map<string, Buffer>();
  let total = 0;
  const decoded = new Map<unknown, string>();
  const versions = new Map(rows.editions.map((e) => [e.version, e]));
  requireValid(versions.size === rows.editions.length);
  const heads = new Map(rows.stories.map((s) => [s.head, s]));
  requireValid(heads.size === rows.stories.length);
  for (const s of rows.stories) {
    requireValid(
      (s.cover === null && s.thumbnail === null) ||
        (coverSource(s.cover) && coverSource(s.thumbnail, 9600)),
    );
    requireValid(
      Number.isSafeInteger(s.id) &&
        s.erasing === null &&
        isRevisionId(s.head) &&
        isRevisionId(s.scope) &&
        rows.identities.some((i) => i.id === s.author) &&
        versions.get(s.head)?.story === s.id,
    );
    const chain = new Set<unknown>();
    let current: unknown = s.head;
    while (current !== null) {
      const e = versions.get(current);
      requireValid(
        e && e.story === s.id && e.segment === null && !chain.has(current),
      );
      chain.add(current);
      current = e.base;
    }
    requireValid(
      chain.size ===
        rows.editions.filter((e) => e.story === s.id && e.segment === null)
          .length,
    );
  }
  for (const e of rows.editions) {
    const s = rows.stories.find((s) => s.id === e.story);
    const {
      author,
      request,
      base,
      version,
      object_id: id,
      bytes,
      checksum,
    } = e;
    requireValid(
      s &&
        s.author === author &&
        isRevisionId(s.scope) &&
        isRevisionId(author) &&
        isRevisionId(request) &&
        isRevisionId(version) &&
        isRevisionId(id) &&
        !objects.has(id) &&
        (base === null || isRevisionId(base)) &&
        (e.segment === null ||
          (Number.isSafeInteger(e.segment) &&
            versions.get(base)?.segment === null &&
            versions.get(base)?.story === e.story)) &&
        typeof bytes === "number" &&
        Number.isInteger(bytes) &&
        bytes > overhead &&
        bytes <= slotBytes + overhead &&
        typeof checksum === "string" &&
        /^[a-f0-9]{64}$/.test(checksum),
    );
    total += bytes;
    requireValid(total <= editionBytes);
    const data = await read(id, bytes);
    const text = await cipher.open(
      1,
      { owner: author, chapter: s.scope, revision: version, object: id },
      data,
      bytes,
      checksum,
    );
    requireValid(
      (await cipher.fingerprint(1, author, request, request, base, text)) ===
        e.mac,
    );
    objects.set(id, data);
    decoded.set(version, text);
  }
  for (const e of rows.editions) {
    if (e.segment !== null) continue;
    const value: unknown = JSON.parse(decoded.get(e.version) ?? "");
    const info = manifest(value);
    const parts = rows.editions
      .filter((p) => p.base === e.version && p.segment !== null)
      .sort((a, b) => Number(a.segment) - Number(b.segment));
    const verifyStory = (data: unknown) => {
      const content = story(data);
      requireValid(content);
      const current = heads.get(e.version);
      if (current) {
        requireValid(
          current.chapters === content.chapters.length &&
            current.title === content.title &&
            current.visible === content.visible,
        );
      }
    };
    if (!info) {
      requireValid(!parts.length);
      verifyStory(value);
      continue;
    }
    requireValid(parts.length === Math.ceil(info.size / partBytes));
    const full = Buffer.concat(
      parts.map((p, i) => {
        requireValid(p.segment === i);
        const part = Buffer.from(decoded.get(p.version) ?? "", "base64");
        requireValid(
          part.length === Math.min(partBytes, info.size - i * partBytes),
        );
        return part;
      }),
    );
    requireValid(digest(full) === info.sha256);
    verifyStory(JSON.parse(new TextDecoder("utf8", { fatal: true }).decode(full)));
  }
  return { rows, objects };
}

// Only compare complete, edition-scoped inventories from the same snapshot.
// Unrelated buckets and manual backups are never in scope.
export function verifyEditionCopies(
  authenticated: ReadonlyMap<string, Buffer>,
  primary: ReadonlyMap<string, Buffer>,
  replica: ReadonlyMap<string, Buffer>,
) {
  for (const inventory of [primary, replica]) {
    requireValid(inventory.size === authenticated.size);
    for (const [id, bytes] of authenticated) {
      requireValid(inventory.get(id)?.equals(bytes));
    }
  }
}

const magic = Buffer.from("NKHOST01");
export const limit = archiveBytes;
export async function capture(
  snapshot: string,
  input: unknown,
  read: ReadObject,
) {
  const keys = application(input);
  const { objects } = await recover(snapshot, keys, read);
  const data = Object.fromEntries(
    [...objects].map(([id, b]) => [id, b.toString("base64")]),
  );
  const id = randomUUID(),
    key = randomBytes(32),
    iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(magic);
  const ciphertext = cipher.update(
    JSON.stringify({
      id,
      created: new Date().toISOString(),
      keys,
      snapshot,
      data,
    }),
  );
  const archive = Buffer.concat([
    magic,
    iv,
    ciphertext,
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  requireValid(archive.length <= limit);
  return {
    archive,
    checkpoint: JSON.stringify({
      id,
      key: key.toString("hex"),
      sha256: digest(archive),
    }),
    id,
  };
}

export async function restore(archive: Buffer, checkpoint: string) {
  const pin: unknown = JSON.parse(checkpoint);
  record(pin);
  requireValid(
    isRevisionId(pin.id) &&
      archive.length <= limit &&
      archive.subarray(0, 8).equals(magic) &&
      pin.sha256 === digest(archive),
  );
  const cipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(secret(pin.key), "hex"),
    archive.subarray(8, 20),
  );
  cipher.setAAD(magic);
  cipher.setAuthTag(archive.subarray(-16));
  const body: unknown = JSON.parse(
    Buffer.concat([
      cipher.update(archive.subarray(20, -16)),
      cipher.final(),
    ]).toString("utf8"),
  );
  record(body);
  const { id, snapshot, created, data } = body;
  requireValid(
    id === pin.id &&
      typeof snapshot === "string" &&
      typeof created === "string" &&
      Number.isFinite(Date.parse(created)),
  );
  record(data);
  const keys = application(body.keys);
  const stage = await recover(snapshot, keys, async (id) => {
    const raw = data[id];
    requireValid(typeof raw === "string");
    return Buffer.from(raw, "base64");
  });
  requireValid(stage.objects.size === Object.keys(data).length);
  return { ...stage, keys, snapshot, id, created };
}
