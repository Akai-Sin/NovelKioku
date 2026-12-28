import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { digest, keyring } from "../../src/infrastructure/postgres/envelope.ts";
import { capture, restore, metadata } from "./hosted.ts";
import { columns, query } from "./hosted-sql.ts";

const secret = () => randomBytes(32).toString("hex");
const input = { account: secret(), mac: secret(), wrap: secret() };
const ring = (hex: string) => ({
  active: 1,
  keys: [{ id: 1, raw: Buffer.from(hex, "hex") }],
});
const cipher = keyring({
  wrapping: ring(input.wrap),
  fingerprints: ring(input.mac),
});
const owner = randomUUID(),
  chapter = randomUUID(),
  revision = randomUUID(),
  object = randomUUID(),
  request = randomUUID();
const text = JSON.stringify({
  title: "Mưa",
  summary: "",
  visible: false,
  chapters: [{ title: "Trời mưa", text: "Một câu chuyện thử nghiệm." }],
});
const bytes = await cipher.seal(1, { owner, chapter, revision, object }, text);
const mac = await cipher.fingerprint(1, owner, request, request, null, text);
const fingerprint = digest(
  Buffer.from(
    createHmac("sha256", input.account).update("rpc\0v1").digest("hex"),
  ),
);
const row = (name: keyof typeof columns) =>
  Object.fromEntries(columns[name].split(",").map((k) => [k, null]));
const edition = {
  ...row("editions"),
  author: owner,
  request,
  story: 10001,
  version: revision,
  object_id: object,
  mac,
  checksum: digest(bytes),
  bytes: bytes.length,
};
const fixture = {
  ...Object.fromEntries(Object.keys(columns).map((k) => [k, []])),
  settings: [{ singleton: true, fingerprint }],
  identities: [{ id: owner }],
  stories: [
    {
      ...row("stories"),
      id: 10001,
      author: owner,
      head: revision,
      scope: chapter,
    },
  ],
  editions: [edition],
};
const snapshot = JSON.stringify(fixture);
assert.doesNotMatch(
  query,
  /sessions|factor_codes|ticket|pending|challenge|select \*/,
);
assert.throws(() => metadata(JSON.stringify({ ...fixture, sessions: [] })));
assert.throws(() =>
  metadata(
    JSON.stringify({ ...fixture, profiles: Array(65).fill(row("profiles")) }),
  ),
);
const read = async (id: string, size: number) => {
  assert.equal(id, object);
  assert.equal(size, bytes.length);
  return bytes;
};
for (const patch of [
  { base: revision },
  { author: randomUUID() },
  { checksum: null },
  { segment: 1 },
  { mac: secret() },
]) {
  await assert.rejects(
    capture(
      JSON.stringify({ ...fixture, editions: [{ ...edition, ...patch }] }),
      input,
      read,
    ),
  );
}
await assert.rejects(capture(snapshot, input, async () => Buffer.alloc(0)));
await assert.rejects(capture(snapshot, { ...input, account: secret() }, read));
const { archive, checkpoint } = await capture(snapshot, input, read);
for (const value of [input.account, owner, text, input.wrap, input.mac])
  assert.equal(archive.includes(value), false);
const recovered = await restore(archive, checkpoint);
assert.equal(recovered.snapshot, snapshot);
assert.deepEqual(recovered.keys, input);
assert.deepEqual(recovered.objects.get(object), bytes);
const other = await capture(snapshot, input, read);
await assert.rejects(restore(other.archive, checkpoint));
const damaged = Buffer.from(archive);
damaged[27] = 1 ^ (damaged[27] ?? 0);
await assert.rejects(
  restore(damaged, checkpoint.replace(digest(archive), digest(damaged))),
);
await assert.rejects(restore(archive.subarray(0, -1), checkpoint));

const large = Buffer.from(
  text.replace("Một câu chuyện thử nghiệm.", "a".repeat(270000)),
);
const pieces = [
  JSON.stringify({ size: large.length, sha256: digest(large) }),
  large.subarray(0, 196608).toString("base64"),
  large.subarray(196608).toString("base64"),
];
const objects = new Map<string, Buffer>();
const editions = await Promise.all(
  pieces.map(async (piece, index) => {
    const version = index ? randomUUID() : revision;
    const base = index ? revision : null;
    const object_id = randomUUID(),
      request = randomUUID();
    const body = await cipher.seal(
      1,
      { owner, chapter, revision: version, object: object_id },
      piece,
    );
    objects.set(object_id, body);
    return {
      ...edition,
      version,
      base,
      request,
      object_id,
      segment: index ? index - 1 : null,
      bytes: body.length,
      checksum: digest(body),
      mac: await cipher.fingerprint(1, owner, request, request, base, piece),
    };
  }),
);
const load = async (id: string) => objects.get(id) ?? Buffer.alloc(0);
const multi = await capture(
  JSON.stringify({ ...fixture, editions }),
  input,
  load,
);
assert.deepEqual(
  (await restore(multi.archive, multi.checkpoint)).objects,
  objects,
);
await assert.rejects(
  capture(
    JSON.stringify({ ...fixture, editions: editions.slice(0, 2) }),
    input,
    load,
  ),
);

import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  existsSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { daily, budget, backupDay, remote } from "./daily.ts";

assert.equal(backupDay(new Date("2026-01-01T17:00:00Z")), "2026-01-02");
assert.throws(() => budget([1024 ** 3], 1));
assert.throws(() => budget([-1], 0));
assert.throws(() => remote({ accountId: "bad" }));
const today = backupDay(new Date(recovered.created));
const dir = mkdtempSync(join(tmpdir(), "nk-daily-"));
try {
  const drive = join(dir, "drive"),
    custody = join(dir, "keys");
  mkdirSync(drive);
  mkdirSync(custody);
  let writes = 0,
    captures = 0;
  const copies = new Map<string, Buffer>();
  const store = {
    close() {},
    async list() {
      return [...copies].map(([key, b]) => ({ key, size: b.length }));
    },
    async create(key: string, b: Buffer) {
      assert(!copies.has(key));
      writes++;
      copies.set(key, b);
      throw Error("lost response");
    },
    async read(key: string) {
      return copies.get(key) ?? Buffer.alloc(0);
    },
  };
  const runDaily = () =>
    daily(
      today,
      drive,
      custody,
      store,
      async () => {
        captures++;
        return { archive, checkpoint };
      },
      () => {},
    );
  const ok = join(custody, "daily-" + today + ".ok");
  await assert.rejects(runDaily(), /lost response/);
  assert(!existsSync(ok));
  const id = "daily/" + today + ".nkb";
  copies.set(id, damaged);
  await assert.rejects(runDaily());
  assert(!existsSync(ok));
  copies.set(id, archive);
  await runDaily();
  assert(existsSync(ok));
  await runDaily();
  assert.equal(captures, 1);
  assert.equal(writes, 1);
  const next = "2099-01-01";
  writeFileSync(join(custody, "daily-" + next + ".key"), "partial");
  await assert.rejects(
    daily(
      next,
      drive,
      custody,
      store,
      async () => ({ archive, checkpoint }),
      () => {},
    ),
  );
  assert(!existsSync(join(drive, "daily-" + next + ".nkb")));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
