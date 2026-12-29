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

import { generateKeyPairSync } from "node:crypto";
import { seal, cloudCapture } from "./cloud-seal.ts";
import { openCloud } from "./cloud-open.ts";
import { replicate, type CopyStore } from "./replicate.ts";
import { backupDay, budget, remote } from "./daily.ts";
const today = backupDay(new Date("2026-01-01T17:00:00Z"));
assert.equal(today, "2026-01-02");
assert.throws(() => budget([1024 ** 3], 1));
assert.throws(() => budget([-1], 0));
assert.throws(() => remote({ accountId: "bad" }));
const pair = generateKeyPairSync("rsa", { modulusLength: 3072 });
const pub = pair.publicKey
  .export({ format: "der", type: "spki" })
  .toString("base64");
const priv = pair.privateKey
  .export({ format: "der", type: "pkcs8" })
  .toString("base64");
const box = (await seal(pub, "application", JSON.stringify(input))).toString(
  "base64",
);
const cloud = Buffer.concat([
  randomBytes(32),
  await cloudCapture(today, pub, box, async () => snapshot, read),
]);
const opened = await openCloud(cloud, today, priv);
assert.deepEqual(opened.keys, input);
assert.equal(opened.snapshot, snapshot);
assert.deepEqual(opened.objects.get(object), bytes);
await assert.rejects(openCloud(cloud, "2026-01-03", priv));
await assert.rejects(openCloud(cloud.subarray(0, -1), today, priv));
await assert.rejects(
  cloudCapture(
    today,
    pub,
    box,
    async () => snapshot,
    async () => Buffer.alloc(bytes.length),
  ),
);
let rounds = 0;
await assert.rejects(
  cloudCapture(
    today,
    pub,
    box,
    async () => (rounds++ ? snapshot + " " : snapshot),
    read,
  ),
);
function bucket(lost: boolean) {
  const items = new Map<string, Buffer>();
  const store: CopyStore = {
    async list() {
      return [...items].map(([key, b]) => ({ key, size: b.length }));
    },
    async create(key, b) {
      assert(!items.has(key));
      items.set(key, b);
      if (lost) throw Error("lost reply");
    },
    async read(key) {
      return items.get(key) ?? Buffer.alloc(0);
    },
  };
  return { items, store };
}
const a = bucket(true),
  b = bucket(false);
let captures = 0;
const sync = () =>
  replicate(
    today,
    a.store,
    b.store,
    async () => {
      captures++;
      return cloud;
    },
    (data) => data.equals(cloud),
  );
await assert.rejects(sync(), /lost reply/);
assert.equal(b.items.size, 0);
assert.equal(await sync(), cloud.length);
assert.equal(await sync(), cloud.length);
assert.equal(captures, 1);
b.items.set("daily-" + today + ".nkb", damaged);
await assert.rejects(sync());
assert.equal(captures, 1);

import { readDriveBytes } from "./drive-store.ts";
const streamed = () =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2]));
        controller.enqueue(new Uint8Array([3]));
        controller.close();
      },
    }),
  );
await assert.rejects(readDriveBytes(streamed(), 2));
await assert.rejects(readDriveBytes(streamed(), 4));
assert.deepEqual(await readDriveBytes(streamed(), 3), Buffer.from([1, 2, 3]));

import { validJob } from "./job.ts";
const jobKey = secret();
const stamp = "1800000000";
const proof = createHmac("sha256", jobKey)
  .update("nk-daily-backup:" + stamp)
  .digest("hex");
const valid = (time: number, token: string | null = proof) =>
  validJob(jobKey, stamp, token, Number(stamp) + time);
assert.equal(valid(1), true);
assert.equal(valid(-65), false);
assert.equal(valid(65), false);
assert.equal(valid(0, jobKey), false);
assert.equal(valid(0, null), false);
assert.equal(validJob(jobKey, null, proof, Number(stamp)), false);
assert.equal(validJob(jobKey, "1800000001", proof, Number(stamp)), false);
