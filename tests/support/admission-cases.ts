import { randomBytes } from "node:crypto";
const ring = () => ({ active: 1, keys: [{ id: 1, raw: randomBytes(32) }] });
const encryption = { wrapping: ring(), fingerprints: ring() };
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mock } from "node:test";
import { createChapterReader, createCatalogOrganizer, createCatalogWriter, createCatalogServer, createChapterServer } from "../../src/infrastructure/server.ts";
import { decodeCatalog } from "../../src/infrastructure/postgres/catalog.ts";
import { createOrderPool, createWriterPool, createCatalogPool, createPool } from "../../src/infrastructure/postgres/pool.ts";
import { createAdmission } from "../../src/infrastructure/postgres/session.ts";
import { synthetic } from "./r2-loopback.ts";

const owner = randomUUID();
const auth = { origin: "http://127.0.0.1:54321", apiKey: "synthetic" };
const database = { host: "127.0.0.1", port: 1, database: "unused", password: "synthetic" };
for (const value of ["", "*", " ", "not-an-id", owner + " ", "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA",
  "00000000-0000-0000-0000-000000000000"]) {
  assert.throws(() => createChapterServer({ encryption, auth, database, bucket: synthetic, admittedOwner: value }), /ADMISSION_CONFIG/);
}
assert.throws(() => Reflect.apply(createChapterServer, undefined, [{ auth, database, bucket: synthetic }]), /ADMISSION_CONFIG/);
assert.throws(() => createAdmission({ ...auth, origin: "https://example.invalid" }, owner), /ADMISSION_CONFIG/);

// Construct only lazy pools. No remote connection or real credentials.
const origin = "https://" + "a".repeat(20) + ".supabase.co";
const host = "db." + new URL(origin).hostname;
for (const value of ["localhost", "127.0.0.1,other", "/tmp/socket", host + ".invalid", "user@" + host]) {
  assert.throws(() => createPool({ ...database, host: value }), /DATABASE_CONFIG/);
}
assert.throws(() => createPool({ ...database, password: " " }), /DATABASE_CONFIG/);
assert.throws(() => createAdmission({ origin, apiKey: "sb_secret_fixture" }, owner), /ADMISSION_CONFIG/);
assert.throws(() => createChapterServer({ encryption, admittedOwner: owner, bucket: synthetic, database,
  auth: { origin, apiKey: "sb_publishable_fixture" } }), /DATABASE_CONFIG/);
const orderPool = createOrderPool({ ...database, host, port: 5432 });
assert.equal(orderPool.options.user, "nk_organizer");
assert.deepEqual(orderPool.options.ssl, { rejectUnauthorized: true, servername: host });
await orderPool.end();
assert.throws(() => createOrderPool({ ...database, host, port: 6543 }), /DATABASE_CONFIG/);
assert.throws(() => createCatalogOrganizer({ auth, admittedOwner: owner, organizer: { ...database, host } }), /DATABASE_CONFIG/);
const writePool = createWriterPool({ ...database, host, port: 5432 });
assert.equal(writePool.options.user, "nk_catalog_writer");
assert.deepEqual(writePool.options.ssl, { rejectUnauthorized: true, servername: host });
await writePool.end();
assert.throws(() => createWriterPool({ ...database, host, port: 6543 }), /DATABASE_CONFIG/);
assert.throws(() => createCatalogWriter({ auth, admittedOwner: owner, writer: { ...database, host } }), /DATABASE_CONFIG/);
const reader = createCatalogPool({ ...database, host, port: 5432 });
assert.equal(reader.options.user, "nk_reader");
assert.deepEqual(reader.options.ssl, { rejectUnauthorized: true, servername: host });
await reader.end();
assert.throws(() => createCatalogPool({ ...database, host, port: 6543 }), /DATABASE_CONFIG/);
assert.throws(() => createCatalogServer({ auth, admittedOwner: owner, reader: { ...database, host, port: 5432 } }), /DATABASE_CONFIG/);
const remote = createPool({ ...database, host, port: 5432 });
try {
  assert.deepEqual(remote.options.ssl, { rejectUnauthorized: true, servername: host });
  assert.equal(remote.options.user, "nk_server");
} finally {
  await remote.end();
}

const now = Math.floor(Date.now() / 1000);
const base = { sub: owner, session_id: randomUUID(), iat: now, exp: now + 600 };
function token(fields: object) {
  return "test." + Buffer.from(JSON.stringify(fields)).toString("base64url") + ".signature";
}
const valid = token(base);
const profile = { id: owner, role: "authenticated", is_anonymous: false, user_metadata: { owner_id: randomUUID() } };
let respond: (signal: AbortSignal) => Response | Promise<Response> = () => Response.json(profile);
const requests = mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
  assert.equal(url, auth.origin + "/auth/v1/user");
  assert.equal(init.redirect, "error");
  assert.equal(init.cache, "no-store");
  assert.ok(init.signal);
  return respond(init.signal);
});
const admit = createAdmission(auth, owner);
const organizer = createCatalogOrganizer({ auth, admittedOwner: owner, organizer: database });
const ensure = { operation: "ensureDefaultVolume", novelId: owner, volumeId: randomUUID(), entries: [] };
await assert.rejects(organizer.arrange(valid, { ...ensure, owner }), /INVALID_CATALOG_ORDER/);
const writer = createCatalogWriter({ auth, admittedOwner: owner, writer: database });
const create = { operation: "createNovel", novelId: randomUUID(), title: "Thử", sourceRef: null };
await assert.rejects(writer.write(valid, { ...create, owner }), /INVALID_CATALOG_WRITE/);
const catalog = createCatalogServer({ auth, admittedOwner: owner, reader: database });
const query = { operation: "listNovels", pageSize: 1, cursor: null } as const;
for (const frame of [[], [[]], [[null]], [["[]"]], [[Buffer.from([255])]], [[Buffer.from("null")]],
  [[Buffer.from("[]"), 1]], [[Buffer.from("[]")], []], [[Buffer.from("[]".padEnd(524289))]]]) {
  assert.throws(() => decodeCatalog(frame, query, owner));
}
assert.equal(decodeCatalog([[Buffer.from("[]".padEnd(524288))]], query, owner).bytes, 524288);
await assert.rejects(catalog.read(valid, { ...query, owner }), /INVALID_CATALOG_REQUEST/);
const selected={novelId:owner,volumeId:owner,chapterId:randomUUID()};
const chapterReader=createChapterReader({encryption,auth,database,bucket:synthetic,admittedOwner:owner});
assert.ok(!("publish" in chapterReader));
await assert.rejects(chapterReader.read(valid,{...selected,ownerId:owner}),/INVALID_READER_CONTRACT/);
assert.equal(chapterReader.usage().admissions,0);
const server = createChapterServer({ encryption, auth, database, bucket: synthetic, admittedOwner: owner });
try {
  for (const malformed of ["", "invalid", "a.b.c\n", "x".repeat(16385)]) {
    await assert.rejects(catalog.read(malformed, query), /SESSION_REQUIRED/);
    await assert.rejects(admit(malformed), /SESSION_REQUIRED/);
  }
  assert.equal(requests.mock.callCount(), 0);
  assert.equal(await admit(valid), owner);
  for (const fields of [{ ...base, sub: randomUUID() }, { ...base, exp: now }, { ...base, exp: now + 3601 },
    { ...base, session_id: undefined }, { ...base, session_id: "bad" }, { ...base, iat: now + 120 }]) {
    await assert.rejects(catalog.read(token(fields), query), /SESSION_REQUIRED/);
    await assert.rejects(admit(token(fields)), /SESSION_REQUIRED/);
  }
  for (const reply of [
    () => Response.json({ ...profile, id: randomUUID(), user_metadata: { owner_id: owner } }),
    () => Response.json({ ...profile, is_anonymous: true }),
    () => Response.json({ ...profile, role: "service_role" }),
    () => Response.json({ ...profile, id: "bad" }),
    () => Response.json({ id: owner }),
    () => new Response("{"),
    () => new Response(JSON.stringify(profile), { headers: { "Content-Type": "text/plain" } }),
    () => Response.json(profile,{headers:{"Content-Length":"65537"}}),
    () => Response.json({ ...profile, padding: "x".repeat(65536) }),
    () => new Response(Buffer.concat([Buffer.from(JSON.stringify(profile).slice(0,-1)+',"extra":"'),
      Buffer.from([255]),Buffer.from('"}')]),{headers:{"Content-Type":"application/json"}}),
    () => new Response(null, { status: 401 }),
    () => new Response("SENSITIVE_MARKER", { status: 503 }),
    () => { throw new Error("SENSITIVE_MARKER"); },
  ]) {
    respond = reply;
    await assert.rejects(chapterReader.read(valid,selected),{message:"SESSION_REQUIRED"});
    await assert.rejects(organizer.arrange(valid, ensure), { message: "SESSION_REQUIRED" });
    await assert.rejects(writer.write(valid, create), { message: "SESSION_REQUIRED" });
    await assert.rejects(catalog.read(valid, query), { message: "SESSION_REQUIRED" });
    await assert.rejects(server.read(valid, randomUUID()), { message: "SESSION_REQUIRED" });
    await assert.rejects(server.publish(valid, randomUUID(), null, "Thử", "key"), { message: "SESSION_REQUIRED" });
  }
  let cancelled = false;
  respond = () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(65537)); },
    cancel() { cancelled = true; },
  }),{headers:{"Content-Type":"application/json"}});
  await assert.rejects(server.read(valid,randomUUID()),{message:"SESSION_REQUIRED"});
  assert.ok(cancelled);
  respond = signal => new Promise<Response>((_,reject) => {
    const guard = setTimeout(() => reject(new Error("Deadline missing")),8000);
    signal.addEventListener("abort",() => {
      clearTimeout(guard);
      reject(signal.reason);
    },{once:true});
  });
  const started = performance.now();
  const busy=[chapterReader.read(valid,selected),chapterReader.read(valid,selected)];
  await assert.rejects(chapterReader.read(valid,selected),/READER_UNAVAILABLE/);
  await Promise.all([...busy.map(p=>assert.rejects(p,/SESSION_REQUIRED/)),
    assert.rejects(server.read(valid,randomUUID()),{message:"SESSION_REQUIRED"})]);
  assert.ok(performance.now()-started < 7500);
  assert.equal(server.usage().getAttempts + server.usage().putAttempts, 0);
} finally {
  assert.deepEqual(catalog.usage(), { attempts: 0, calls: 0, maxBytes: 0 });
  assert.deepEqual(writer.usage(), { attempts: 0, calls: 0 });
  assert.deepEqual(organizer.usage(), { attempts: 0, calls: 0 });
  assert.ok(!chapterReader.usage().sql.attempts && !chapterReader.usage().objects.getAttempts);
  await chapterReader.close();
  await organizer.close();
  await writer.close();
  await catalog.close();
  requests.mock.restore();
  await server.close();
}
