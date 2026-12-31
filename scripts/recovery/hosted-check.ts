import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { digest, keyring } from "../../src/infrastructure/postgres/envelope.ts";
import { capture, restore, metadata, reconcileStories, verifyEditionCopies } from "./hosted.ts";
import { columns, query } from "./hosted-sql.ts";
import { verifyHostedStage } from "./verify-hosted-stage.ts";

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
const timestamp = "2026-01-01T00:00:00+00:00";
const edition = {
  ...row("editions"),
  created: timestamp,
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
  administrator: [
    {
      singleton: true,
      alias_hash: secret(),
      subject: owner,
      deadline: timestamp,
    },
  ],
  stories: [
    {
      ...row("stories"),
      id: 10001,
      author: owner,
      head: revision,
      scope: chapter,
      title: "Mưa",
      chapters: 1,
      visible: false,
      updated: timestamp,
    },
  ],
  editions: [edition],
};
const snapshot = JSON.stringify(fixture);
const erased = (value: string) => ({
  ...row("erased_requests"),
  fingerprint: "\\x" + createHash("sha256").update(value).digest("hex"),
  created: timestamp,
  first_edition: false,
});
for (const value of [
  owner + ":" + request,
  "done:" + owner + ":10001:" + revision,
]) {
  assert.throws(() =>
    metadata(JSON.stringify({ ...fixture, erased_requests: [erased(value)] })),
  );
}
assert.doesNotThrow(() =>
  metadata(
    JSON.stringify({ ...fixture, erased_requests: [erased(randomUUID())] }),
  ),
);
reconcileStories(snapshot, snapshot);
for (const change of [
  { stories: [], editions: [] },
  { stories: [{ ...fixture.stories[0], visible: true }] },
  { editions: [{ ...edition, object_id: randomUUID() }] },
  { erased_requests: [erased(randomUUID())] },
  { erased_requests: [{ ...erased(request), fingerprint: "bad" }] },
]) {
  assert.throws(() =>
    reconcileStories(snapshot, JSON.stringify({ ...fixture, ...change })),
  );
}
assert.doesNotMatch(
  query,
  /sessions|factor_codes|ticket|pending|challenge|select \*/,
);
assert.throws(() => metadata(JSON.stringify({ ...fixture, sessions: [] })));
assert.throws(() =>
  metadata(
    JSON.stringify({ ...fixture, profiles: Array(1025).fill(row("profiles")) }),
  ),
);
const many = Array.from({ length: 1024 }, () => ({
  ...row("profiles"), subject: randomUUID(), avatar: "a".repeat(1100),
}));
const expanded = JSON.stringify({ ...fixture, profiles: many });
assert.equal(metadata(expanded).profiles.length, 1024);
assert.throws(() => metadata(expanded + " ".repeat(3 * 1024 ** 2)));
assert.match(query, /limit 1025/);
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
// Check the current catalog projection against authenticated story content.
const artwork = "data:image/webp;base64,UklGRgAA";
for (const patch of [
  { chapters: 2 },
  { visible: true },
  { title: "Khác" },
  { cover: artwork },
  { thumbnail: artwork },
  { cover: artwork, thumbnail: "invalid" },
]) {
  await assert.rejects(
    capture(
      JSON.stringify({ ...fixture, stories: [{ ...fixture.stories[0], ...patch }] }),
      input,
      read,
    ),
    /Invalid recovery input/,
  );
}
await capture(
  JSON.stringify({
    ...fixture,
    stories: [{ ...fixture.stories[0], cover: artwork, thumbnail: artwork }],
  }),
  input,
  read,
);
const other = await capture(snapshot, input, read);
await assert.rejects(restore(other.archive, checkpoint));
const damaged = Buffer.from(archive);
damaged[27] = 1 ^ (damaged[27] ?? 0);
await assert.rejects(
  restore(damaged, checkpoint.replace(digest(archive), digest(damaged))),
);
await assert.rejects(restore(archive.subarray(0, -1), checkpoint));

const large = Buffer.from(
  text.replace("Một câu chuyện thử nghiệm.", "a".repeat(60 * 196608)),
);
const pieces = [
  JSON.stringify({ size: large.length, sha256: digest(large) }),
  ...Array.from({ length: Math.ceil(large.length / 196608) }, (_, i) =>
    large.subarray(i * 196608, (i + 1) * 196608).toString("base64"),
  ),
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
const restoredParts = (await restore(multi.archive, multi.checkpoint)).objects;
assert.deepEqual(restoredParts, objects);
const replica = new Map([...objects].map(([id, part]) => [id, Buffer.from(part)]));
verifyEditionCopies(restoredParts, objects, replica);
const firstPart = editions[1]?.object_id;
assert.ok(firstPart);
const missing = new Map(replica);
missing.delete(firstPart);
const orphan = randomUUID();
const corrupt = Buffer.from(objects.get(firstPart) ?? []);
assert.ok(corrupt.length);
corrupt[0] = (corrupt[0] ?? 0) ^ 1;
for (const mismatch of [
  missing,
  new Map(replica).set(orphan, corrupt),
  new Map(missing).set(orphan, corrupt),
  new Map(replica).set(firstPart, corrupt),
]) {
  assert.throws(() => verifyEditionCopies(restoredParts, objects, mismatch));
  assert.throws(() => verifyEditionCopies(restoredParts, mismatch, replica));
}
await assert.rejects(
  capture(
    JSON.stringify({ ...fixture, stories: [{ ...fixture.stories[0], chapters: 2 }], editions }),
    input,
    load,
  ),
  /Invalid recovery input/,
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
assert.throws(() =>
  remote(
    { accountId: "bad" },
    registry([], async () => {}),
  ),
);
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
if (process.argv[2] !== "isolated") {
  const big = JSON.stringify({ ...fixture, editions, profiles: many });
  const total = editions.reduce((sum, e) => sum + e.bytes, 0);
  assert.ok(total > 15 * 1024 ** 2);
  let reads = 0;
  const oversized = JSON.stringify({
    ...fixture,
    editions: [
      ...editions,
      ...editions.slice(1, 6).map((e) => ({ ...e, object_id: randomUUID() })),
    ],
  });
  await assert.rejects(cloudCapture(today, pub, box, async () => oversized,
    async (id) => { reads++; return load(id); }));
  assert.equal(reads, 0);
  let active = 0, peak = 0;
  const sealed = await cloudCapture(today, pub, box, async () => big, async (id) => {
    active++;
    peak = Math.max(active, peak);
    const part = await load(id);
    active--;
    return part;
  });
  assert.equal(peak, 4);
  const stage = await openCloud(Buffer.concat([randomBytes(32), sealed]), today, priv);
  assert.deepEqual(stage.objects, objects);
  assert.equal(stage.rows.profiles.length, 1024);
}
const cloud = Buffer.concat([
  randomBytes(32),
  await cloudCapture(today, pub, box, async () => snapshot, read),
]);
const opened = await openCloud(cloud, today, priv);
assert.deepEqual(opened.keys, input);
assert.equal(opened.snapshot, snapshot);
assert.deepEqual(opened.objects.get(object), bytes);
if (process.argv[2] === "isolated") await verifyHostedStage(opened);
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
    async remove(key: string) {
      assert(items.delete(key));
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

// Rotate by authenticated ICT date, even if providers return different orders.
const left = bucket(false),
  right = bucket(false);
const dateFor = (i: number) => "2026-01-" + String(i).padStart(2, "0");
const fileFor = (i: number) => dateFor(i) + ".nkb";
const rotate = (i: number) =>
  replicate(
    dateFor(i),
    left.store,
    right.store,
    async () => Buffer.from(dateFor(i)),
    (bytes, date) => bytes.toString() === date,
  );
left.items.set("daily/manual.nkb", cloud);
right.items.set("daily-notes.nkb", cloud);
for (const i of [1, 2, 3, 4, 5]) await rotate(i);
assert.equal(left.items.size, 6);
const normalRead = right.store.read;
right.store.read = async () => Buffer.alloc(0);
await assert.rejects(rotate(6));
assert(left.items.has("daily/" + fileFor(1)));
assert(right.items.has("daily-" + fileFor(1)));
right.store.read = normalRead;
await rotate(6);
assert(!left.items.has("daily/" + fileFor(1)));
assert(!right.items.has("daily-" + fileFor(1)));
assert.equal(left.items.get("daily/manual.nkb"), cloud);
assert.equal(right.items.get("daily-notes.nkb"), cloud);

const removeDrive = right.store.remove;
right.store.remove = async () => {
  throw Error("interrupted cleanup");
};
await assert.rejects(rotate(7), /interrupted cleanup/);
assert(!left.items.has("daily/" + fileFor(2)));
assert(right.items.has("daily-" + fileFor(2)));
right.store.remove = removeDrive;
await rotate(7);
assert(!right.items.has("daily-" + fileFor(2)));
const retained = "daily-" + fileFor(6);
right.items.delete(retained);
await assert.rejects(rotate(8));
assert(left.items.has("daily/" + fileFor(3)));
right.items.set(retained, Buffer.from(dateFor(6)));
const oldest = "daily/" + fileFor(3);
left.items.set(oldest, Buffer.from("invalid"));
await assert.rejects(rotate(8));
assert(right.items.has("daily-" + fileFor(3)));
left.items.set(oldest, Buffer.from(dateFor(3)));
await rotate(8);
await rotate(8);
assert.equal(left.items.size, 6);
assert.equal(right.items.size, 6);
for (let i = 4; i <= 8; i++) {
  assert(left.items.has("daily/" + fileFor(i)));
  assert(right.items.has("daily-" + fileFor(i)));
}

import { registry } from "./ownership.ts";
const ledger = registry([], async () => {});
const manual = "daily-2026-01-01.nkb";
assert(!ledger.matches(manual, "manualID:1"));
await ledger.enroll(manual, "createdID:1");
assert(ledger.matches(manual, "createdID:1"));
assert(!ledger.matches(manual, "manualID:1"));
assert(!ledger.matches(manual, "createdID:2"));
await assert.rejects(ledger.enroll(manual, "manualID:1"));
const failed = registry([], async () => {
  throw Error("failed insert");
});
await assert.rejects(failed.enroll(manual, "createdID:1"));
assert(!failed.matches(manual, "createdID:1"));

const r2name = "daily/2026-01-01.nkb";
await ledger.enroll(r2name, "etag:time:marker");
assert(!ledger.matches(r2name, "etag:time:"));
assert(!ledger.matches(r2name, "etag:later:marker"));
import { driveStore, renewedDrive } from "./drive-store.ts";
const originalFetch = globalThis.fetch;
const folder = "synthetic-folder";
const owned = {
  id: "createdID",
  name: manual,
  version: "1",
  size: "9",
  ownedByMe: true,
  shared: false,
  trashed: false,
  parents: [folder],
};
const uploaded = { ...owned, id: "manualID" };
const deleted: string[] = [];
let changed = true;
try {
  const credentials = {
    folder,
    client_id: "test",
    client_secret: "test",
    refresh_token: "test",
  };
  assert.equal(renewedDrive(credentials, undefined), credentials);
  const renewal = {
    client_id: "test",
    client_secret: "new",
    refresh_token: "fresh",
  };
  const encodeGrant = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64");
  assert.deepEqual(renewedDrive(credentials, encodeGrant(renewal)), {
    folder,
    ...renewal,
  });
  for (const invalid of [
    null,
    {},
    { ...renewal, client_id: "web" },
    { ...renewal, refresh_token: "" },
    { ...renewal, folder: "different" },
  ]) {
    assert.throws(() => renewedDrive(credentials, encodeGrant(invalid)));
  }
  assert.throws(() => renewedDrive(credentials, ""));
  for (const [expected, response] of [
    [
      "drive-auth-grant",
      () => Response.json({ error: "invalid_grant" }, { status: 400 }),
    ],
    [
      "drive-auth-client",
      () => Response.json({ error: "invalid_client" }, { status: 401 }),
    ],
    [
      "drive-auth-rejected",
      () => Response.json({ error: "private-detail" }, { status: 400 }),
    ],
    [
      "drive-auth-provider",
      () => new Response("private-detail", { status: 503 }),
    ],
    [
      "drive-auth-network",
      () => {
        throw Error("private-detail");
      },
    ],
    ["drive-auth-response", () => new Response("invalid JSON")],
    [
      "drive-auth-scope",
      () => Response.json({ access_token: "test", scope: "unexpected" }),
    ],
  ] as const) {
    globalThis.fetch = async () => response();
    let stage = "";
    await assert.rejects(
      driveStore(credentials, ledger, (value) => {
        stage = value;
      }),
    );
    assert.equal(stage, expected);
  }
  globalThis.fetch = async (url, init) => {
    const path = String(url);
    if (init?.method === "DELETE") {
      deleted.push(path);
      return new Response(null, { status: 204 });
    }
    if (path.includes("oauth2.googleapis.com"))
      return Response.json({
        access_token: "test",
        scope: "https://www.googleapis.com/auth/drive.file",
      });
    if (path.includes("/" + folder + "?"))
      return Response.json({
        ...owned,
        name: "Database",
        mimeType: "application/vnd.google-apps.folder",
      });
    if (path.includes("/createdID?"))
      return Response.json(changed ? { ...owned, version: "2" } : owned);
    return Response.json({ files: [owned, uploaded] });
  };
  const adapter = await driveStore(credentials, ledger);
  assert.deepEqual(await adapter.list(), [{ key: manual, size: 9 }]);
  await assert.rejects(adapter.remove(manual));
  assert.equal(deleted.length, 0);
  changed = false;
  await adapter.remove(manual);
  assert.deepEqual(deleted, [
    "https://www.googleapis.com/drive/v3/files/createdID",
  ]);
  const next = "daily-2026-01-02.nkb";
  const data = Buffer.from("synthetic");
  const receipt = {
    ...owned,
    id: "newDriveID",
    name: next,
    headRevisionId: "original",
    sha256Checksum: createHash("sha256").update(data).digest("hex"),
  };
  let versions = ["1", "2", "2"];
  let override: Record<string, unknown> = {};
  const previous = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const path = String(url);
    if (path.includes("/upload/")) return Response.json(receipt);
    if (path.includes("/newDriveID?"))
      return Response.json({
        ...receipt,
        version: versions.shift() ?? "2",
        ...override,
      });
    if (path.includes("/files?"))
      return Response.json({
        files: [
          { ...receipt, version: "2", ...override },
          { ...receipt, id: "manualID", version: "2" },
        ],
      });
    return previous(url, init);
  };
  await adapter.create(next, data);
  assert(ledger.matches(next, "newDriveID:2"));
  assert.deepEqual(await adapter.list(), [{ key: next, size: data.length }]);
  override = { version: "3" };
  await assert.rejects(adapter.remove(next));
  assert.deepEqual(await adapter.list(), []);
  assert.equal(deleted.length, 1);
  for (const invalid of [
    { id: "manualID" },
    { headRevisionId: "replacement" },
    { sha256Checksum: "wrong" },
    { parents: ["other"] },
    { shared: true },
    { trashed: true },
    { ownedByMe: false },
    { name: "other" },
    { size: "0" },
    { version: "0" },
    {},
  ]) {
    const fresh = registry([], async () => {});
    const store = await driveStore(credentials, fresh);
    override = invalid;
    versions = Object.keys(invalid).length ? ["2", "2"] : ["2", "3", "4"];
    await assert.rejects(store.create(next, data));
    assert(!fresh.known(next));
  }
  const largeFile = Buffer.alloc(6 * 1024 ** 2, 1);
  const session = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=test";
  const response = {
    ...receipt, version: "2", size: String(largeFile.length),
    sha256Checksum: createHash("sha256").update(largeFile).digest("hex"),
  };
  let location = "https://example.invalid/upload";
  let sends = 0;
  const fresh = registry([], async () => {});
  const largeStore = await driveStore(credentials, fresh);
  globalThis.fetch = async (url, init) => {
    if (init?.method === "POST") {
      assert.match(String(url), /uploadType=resumable/);
      return new Response(null, { headers: { location } });
    }
    if (init?.method === "PUT") {
      sends++;
      assert.equal(String(url), session);
      assert.deepEqual(init.body, new Uint8Array(largeFile));
    } else assert.match(String(url), /newDriveID/);
    return Response.json(response);
  };
  await assert.rejects(largeStore.create(next, largeFile));
  assert.equal(sends, 0);
  assert(!fresh.known(next));
  location = session;
  await largeStore.create(next, largeFile);
  assert.equal(sends, 1);
  assert(fresh.matches(next, "newDriveID:2"));
} finally {
  globalThis.fetch = originalFetch;
}
