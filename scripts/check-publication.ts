// Integration probe only. No remote URL, linked workspace or external dependencies.
import assert from "node:assert/strict";
import { checkLogin } from "../tests/support/role-denials.ts";
import { randomBytes } from "node:crypto";
import { createPool } from "../src/infrastructure/postgres/pool.ts";
import { metadata as bindMetadata } from "../src/infrastructure/postgres/metadata.ts";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import type { PublishRequest, RevisionRef } from "../src/modules/storage/contracts.ts";
import { ChapterService } from "../src/modules/storage/chapter-service.ts";
import { isRevisionRef } from "../src/modules/storage/revision-validation.ts";
import { MemoryContent } from "../tests/support/storage-prototype.ts";
import { loopback } from "../tests/support/r2-loopback.ts";

const local = process.argv[2];
const stack = local === "--stack";
assert.ok(stack || local === "--local17" || local === "--local18");
const command = stack ? "docker" : "psql";
const connection = stack
  ? ["exec", "-i", "supabase_db_nkverify", "psql", "-U", "supabase_admin", "-d", "postgres"]
  : ["-h", "127.0.0.1", "-p", local === "--local17" ? "55491" : "55492",
    "-U", "postgres", "-d", "novelkioku_schema_test"];

function session() {
  const child = spawn(command, [...connection, "-XqAt", "-v", "ON_ERROR_STOP=1"], {
    windowsHide: true, timeout: 30000,
    env: { NODE_ENV: "test", PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
      ...(stack ? {} : { PGPASSWORD: process.env.PGPASSWORD, PGCLIENTENCODING: "UTF8" }) },
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", chunk => { stdout += chunk.toString(); });
  child.stderr.on("data", chunk => { stderr += chunk.toString(); });
  const done = new Promise<string>((resolve, reject) => {
    child.on("error", reject);
    child.stdin.on("error", reject);
    child.on("close", code => {
      if (code === 0) resolve(stdout.trim());
      else reject(new Error(stderr.trim() || "PSQL_FAILED"));
    });
  });
  child.stdin.write("SET statement_timeout='15s'; SET idle_in_transaction_session_timeout='20s';\n");
  return { input: child.stdin, done };
}

function sql(statement: string) {
  const db = session();
  db.input.end(statement + "\n");
  return db.done;
}

// Only generated UUIDs and fixed synthetic fingerprint fields enter these probes.
function literal(value: string | number | null): string {
  if (value === null) return "NULL";
  assert.match(String(value), /^[a-zA-Z0-9_ /;=-]+$/);
  return typeof value === "number" ? String(value) : `'${value}'`;
}
const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const chapter = "00000000-0000-4000-8000-000000000031";
const second = "00000000-0000-4000-8000-000000000032";
const format = "text/plain; charset=utf-8";
const digest = "a".repeat(64);
const fn = "novelkioku_private.publication";
const call = (...args: (string | number | null)[]) => `SELECT ${fn}(${args.map(literal).join(",")});`;
const reserve = (key: string, base: string | null, sha = digest, size = 3, type = format) =>
  call("reserve", chapter, key, base, sha, size, type);
const finish = (key: string) => call("finish", chapter, key);
const begin = (identity: string) => `BEGIN ISOLATION LEVEL READ COMMITTED;
  SET LOCAL novelkioku.verified_owner = ${literal(identity)};
  SET LOCAL ROLE nk_publisher;`;
const run = (query: string, identity = owner) => sql(begin(identity) + query + "COMMIT;");

function result(raw: string): PublishRequest {
  const value: unknown = JSON.parse(raw);
  assert.ok(value && typeof value === "object" && "revision" in value && isRevisionRef(value.revision));
  assert.ok("state" in value && (value.state === "pending" || value.state === "committed" || value.state === "conflict"));
  assert.ok("requestId" in value && typeof value.requestId === "string");
  assert.ok("expected" in value && (value.expected === null || typeof value.expected === "string"));
  return { state: value.state, requestId: value.requestId, expected: value.expected, revision: value.revision };
}

// Wait for observable lock contention, never infer a race from elapsed time.
async function until(condition: string) {
  const deadline = Date.now() + 10000;
  do {
    if (await sql(`SELECT EXISTS (SELECT FROM pg_stat_activity a WHERE
      a.datname=current_database() AND a.application_name='nk_lock_holder' AND ${condition});`) === "t") return;
    await delay(30);
  } while (Date.now() < deadline);
  throw new Error("EXPECTED_LOCK_NOT_OBSERVED");
}

async function overlap(first: string, next: string) {
  const holder = session();
  const waiter = session();
  const both = Promise.all([holder.done, waiter.done]);
  const failed = both.then(() => { throw new Error("Sessions closed early"); });
  try {
    holder.input.write("SET application_name='nk_lock_holder';" + begin(owner) + first + "\n");
    await Promise.race([until("a.state='idle in transaction'"), failed]);
    waiter.input.end("SET application_name='nk_waiter';" + begin(owner) + next + "COMMIT;\n");
    await Promise.race([until(`EXISTS (SELECT FROM pg_stat_activity b
      WHERE b.application_name='nk_waiter' AND a.pid=ANY(pg_blocking_pids(b.pid)))`), failed]);
    holder.input.end("COMMIT;\n");
    const [one, two] = await both;
    return [result(one), result(two)] as const;
  } finally {
    holder.input.end();
    waiter.input.end();
    await both;
  }
}

assert.equal(await sql("SELECT current_database();"), stack ? "postgres" : "novelkioku_schema_test");
await sql(`BEGIN;
  SET LOCAL search_path=novelkioku_private, pg_catalog;
  INSERT INTO novels(owner_id,novel_id,title)
    SELECT id,id,'Mẫu' FROM auth.users WHERE id IN ('${owner}','${other}');
  INSERT INTO volumes(owner_id,novel_id,volume_id,position,title)
    SELECT owner_id,novel_id,novel_id,1,'Tập' FROM novels WHERE novel_id=owner_id;
  INSERT INTO chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
    VALUES ('${owner}','${owner}','${owner}','${chapter}',1,'Một'),
           ('${owner}','${owner}','${owner}','${second}',2,'Hai'),
           ('${other}','${other}','${other}','${chapter}',1,'Ba');
  COMMIT;`);

await assert.rejects(sql("BEGIN; SET LOCAL ROLE nk_publisher;" + call("head", chapter)), /IDENTITY_REQUIRED/);
await assert.rejects(run(call("reserve", second, "x", null, digest, 3, format), other), /CHAPTER_NOT_FOUND/);
assert.equal(await run(call("head", second), other), "");

const [pending, duplicate] = await overlap(reserve("first", null), reserve("first", null));
assert.equal(pending.state, "pending");
assert.deepEqual(pending, duplicate);
await assert.rejects(run(finish("first"), other), /REQUEST_NOT_FOUND/);
await assert.rejects(run(call("finish", second, "first")), /REQUEST_NOT_FOUND/);
for (const changed of [
  reserve("first", second), reserve("first", null, "b".repeat(64)),
  reserve("first", null, digest, 4), reserve("first", null, digest, 3, "text/html"),
]) await assert.rejects(run(changed), /IDEMPOTENCY_MISMATCH/);
const [initial, again] = await overlap(finish("first"), finish("first"));
assert.deepEqual(initial, { ...pending, state: "committed" });
assert.deepEqual(again, initial);
const base = initial.revision.id;
const [left, right] = await overlap(reserve("left", base), reserve("right", base));
assert.notEqual(left.revision.id, right.revision.id);
assert.equal(left.state, "pending");
assert.equal(right.state, "pending");
const [winner, loser] = await overlap(finish("left"), finish("right"));
assert.deepEqual(winner, { ...left, state: "committed" });
assert.deepEqual(loser, { ...right, state: "conflict" });
assert.deepEqual(result(await run(reserve("first", null))), initial);
assert.deepEqual(result(await run(reserve("right", base))), loser);
assert.deepEqual(result(await run(finish("right"))), loser);
await assert.rejects(run(reserve("stale", base)), /REVISION_CONFLICT/);
await assert.rejects(run(reserve("first", base)), /IDEMPOTENCY_MISMATCH/);
await assert.rejects(run(reserve("foreign", base), other), /REVISION_CONFLICT/);
const separate = result(await run(reserve("first", null), other));
assert.notEqual(separate.revision.id, base);
const scoped = result(await run(call("reserve", second, "first", null, digest, 3, format)));
assert.notEqual(scoped.revision.id, base);
console.log("PUBLICATION_CONCURRENCY_SCOPE_OK");

const head = winner.revision.id;
const waiting = result(await run(reserve("fault", head)));
const history = () => sql(`SELECT string_agg(revision_id::text,',' ORDER BY sequence_number)
  FROM novelkioku_private.chapter_revisions WHERE owner_id='${owner}' AND chapter_id='${chapter}';`);
const current = () => run(call("head", chapter));
const snapshot = await current();
assert.equal(await history(), [base,head].join(","));
await assert.rejects(run(finish("fault") + "SELECT 1/0;"), /division by zero/);
assert.equal(await current(), snapshot);
assert.equal(await history(), [base,head].join(","));
assert.deepEqual(result(await run(reserve("fault", head))), waiting);
// Discard a successful response after COMMIT and reconnect to recover the original outcome.
await run(finish("fault"));
const recovered = result(await run(finish("fault")));
assert.deepEqual(recovered, { ...waiting, state: "committed" });
assert.deepEqual(result(await run(reserve("fault", head))), recovered);
assert.equal(await history(), [base,head,recovered.revision.id].join(","));
console.log("PUBLICATION_ROLLBACK_REPLAY_OK");

// Administrative fixture setup only. The application pool has no table grants.
const password = randomBytes(32).toString("hex");
await sql(`CREATE ROLE nk_server LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS PASSWORD '${password}';
  GRANT nk_publisher TO nk_server;`).catch(() => { throw new Error("LOGIN_SETUP_FAILED"); });
const pool = createPool({
  host: "127.0.0.1", port: stack ? 54322 : Number(connection[3]),
  database: stack ? "postgres" : "novelkioku_schema_test", password,
});
try {
  const metadata = bindMetadata(pool, owner);
  const alternate = bindMetadata(pool, other);
  async function clean() {
    const [row] = await pool`select current_user as login, pg_backend_pid() as pid,
      nullif(current_setting('novelkioku.verified_owner', true), '') as owner`;
    assert.equal(row?.login, "nk_server");
    assert.equal(row?.owner, null);
    return row.pid;
  }
  const pid = await clean();
  if (stack) await checkLogin(pool, owner);
  assert.equal(await clean(), pid);
  await assert.rejects(pool`select * from novelkioku_private.chapters`, { code: "42501" });
  await assert.rejects(metadata.getHead(other, second), /ACCESS_DENIED/);
  await assert.rejects(metadata.finishPublish(owner, second, "bad'key"), /INVALID_REQUEST_ID/);
  await assert.rejects(metadata.finishPublish(owner, second, "missing"), /REQUEST_NOT_FOUND/);
  assert.equal(await clean(), pid);
  await assert.rejects(pool.begin(async tx => {
    await tx`set local role nk_publisher`;
    await tx`select set_config('novelkioku.verified_owner', ${owner}, true)`;
    await tx`select novelkioku_private.publication('reserve', ${second}::uuid, 'abort',
      null, ${digest}, 3, ${format})`;
    throw new Error("ROLLBACK_PROBE");
  }), /ROLLBACK_PROBE/);
  assert.equal(await clean(), pid);
  assert.equal(await sql("SELECT count(*) FROM novelkioku_private.publish_requests WHERE request_id='abort';"), "0");
  assert.equal(await alternate.getHead(other, second), null);
  assert.equal((await alternate.getHead(other, chapter))?.current, null);
  assert.equal((await metadata.getHead(owner, chapter))?.current?.id, recovered.revision.id);
  assert.equal(await clean(), pid);
  console.log("PUBLICATION_POOL_ISOLATION_OK");

  const content = new MemoryContent();
  const service = new ChapterService(metadata, content);
  const text = "Dữ liệu thử nghiệm";
  content.failAfterWrite = true;
  await assert.rejects(service.publish(owner, second, null, text, "service"), /UPLOAD_RESPONSE_LOST/);
  content.failAfterWrite = false;
  const revision: RevisionRef = await service.publish(owner, second, null, text, "service");
  assert.equal(content.objects.size, 1);
  assert.equal(await service.read(owner, second), text);
  assert.deepEqual(await service.publish(owner, second, null, text, "service"), revision);
  assert.equal(content.writes, 2);
  assert.equal((await metadata.getHead(owner, chapter))?.current?.id, recovered.revision.id);
  assert.equal(await sql(`SELECT count(*) FROM novelkioku_private.chapter_objects
    WHERE owner_id='${owner}' AND chapter_id='${chapter}';`), "4");
  const ledger = () => sql(`SELECT md5(string_agg(to_jsonb(p)::text,',' ORDER BY owner_id,chapter_id,request_id))
    FROM novelkioku_private.publish_requests p;`);
  const prior = await ledger();
  const [mine, theirs, mineAgain] = await Promise.all([
    metadata.getHead(owner, chapter), alternate.getHead(other, chapter), metadata.getHead(owner, second),
    assert.rejects(alternate.finishPublish(other, chapter, "fault"), { message: "REQUEST_NOT_FOUND" }),
    assert.rejects(metadata.finishPublish(owner, second, "fault"), { message: "REQUEST_NOT_FOUND" }),
    assert.rejects(metadata.finishPublish(owner, chapter, "service"), { message: "REQUEST_NOT_FOUND" }),
    assert.rejects(metadata.getHead(owner, "bad'id"), { message: "ACCESS_DENIED" }),
  ]);
  assert.equal(mine?.current?.id, recovered.revision.id);
  assert.equal(theirs?.ownerId, other);
  assert.equal(theirs?.current, null);
  assert.equal(mineAgain?.current?.id, revision.id);
  assert.equal(await clean(), pid);
  assert.equal(await ledger(), prior);
  console.log("AUTHZ_POOL_REQUEST_SCOPE_OK");
  console.log("PUBLICATION_SERVICE_OK");

  // A corrupt readback must leave PostgreSQL pending. A new service instance
  // can recover the same immutable object once readback is trustworthy again.
  const localBucket = await loopback();
  try {
    const publish = () => new ChapterService(bindMetadata(pool, owner), localBucket.content)
      .publish(owner, chapter, recovered.revision.id, text, "bounded-replay");
    const before = await history();
    const oldHead = await current();
    localBucket.state.fault = "tamper";
    await assert.rejects(publish(), /CONTENT_INTEGRITY/);
    assert.equal(await history(), before);
    assert.equal(await current(), oldHead);
    const state = () => sql(`SELECT state FROM novelkioku_private.publish_requests
      WHERE owner_id='${owner}' AND chapter_id='${chapter}' AND request_id='bounded-replay';`);
    assert.equal(await state(), "pending");
    const [reservedKey] = localBucket.objects.keys();
    assert.ok(reservedKey);
    localBucket.state.fault = "";
    const committed = await publish();
    assert.equal(committed.objectKey, reservedKey);
    assert.equal(await state(), "committed");
    assert.equal(await history(), before + "," + committed.id);
    assert.deepEqual(await publish(), committed);
    assert.deepEqual(localBucket.calls, ["PUT", "GET", "PUT", "GET", "GET"]);
    console.log("PUBLICATION_LOOPBACK_READBACK_OK");
  } finally {
    localBucket.close();
  }

} finally {
  await pool.end({ timeout: 5 });
  await sql("DROP ROLE nk_server;");
}
