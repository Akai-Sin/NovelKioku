import {verifySearch} from "./recovery/verify-search.ts";
import {snapshot} from "./recovery/operator.ts";
import {seedPublications} from "./recovery/verify-publication.ts";
import { seedDrafts } from "./recovery/verify-drafts.ts";
import { portableDrill } from "./recovery/portable.ts";
import { exerciseWriter } from "./check-catalog-writes.ts";
import { backup } from "./recovery/fixture.ts";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { inspect } from "../tests/support/composed-storage.ts";
import { synthetic, loopback } from "../tests/support/r2-loopback.ts";
import { createChapterServer } from "../src/infrastructure/server.ts";
import { verifyOwner } from "../src/infrastructure/postgres/session.ts";
import { digest } from "../src/infrastructure/postgres/envelope.ts";
import { isRevisionId } from "../src/modules/storage/revision-validation.ts";

const apikey = process.env.NK_TEST_KEY;
assert.ok(apikey);
const auth = { origin: "http://127.0.0.1:54321", apiKey: apikey };
const signup = await fetch(auth.origin + "/auth/v1/signup", {
  method: "POST", headers: { apikey, "Content-Type": "application/json" }, redirect: "error",
  signal: AbortSignal.timeout(8000), body: JSON.stringify({ email: "nk-cipher@example.com", password: randomUUID() }),
});
assert.equal(signup.status, 200);
const result: unknown = await signup.json();
assert.ok(result && typeof result === "object" && "access_token" in result && typeof result.access_token === "string");
const token = result.access_token;
const owner = await verifyOwner(auth, token);
assert.ok(isRevisionId(owner));
for (const bearer of [apikey, token]) {
  const denied: Response = await fetch(auth.origin + "/rest/v1/requests?limit=0", {
    headers: { apikey, Authorization: "Bearer " + bearer, "Accept-Profile": "nk_cipher" },
    signal: AbortSignal.timeout(5000), redirect: "error",
  });
  assert.equal(denied.status, 406);
}
const chapter = randomUUID(), sibling = randomUUID();
const password = randomBytes(32).toString("hex");
const database = { host: "127.0.0.1", port: 54322, database: "postgres", password };
const old = 1, next = 4294967295;
const pair = () => [old, next].map(id => ({ id, raw: randomBytes(32) }));
const wrapping = pair(), fingerprints = pair();
function open(active: number, retain = true) {
  const ring = (keys: typeof wrapping) => ({ active, keys: keys.filter(k => retain || k.id === active) });
  return createChapterServer({ auth, bucket: synthetic, admittedOwner: owner, database,
    encryption: { wrapping: ring(wrapping), fingerprints: ring(fingerprints) } });
}
const bucket = await loopback();
const a = open(old), b = open(next), fresh = open(next, false);
const text = "\ufeffĐêm trên biển.\r\nChữ ắ và a\u0306\u0301.\n";
const history = () => inspect(`SELECT revision FROM nk_cipher.commits WHERE chapter_id='${chapter}' ORDER BY seq`);
const request = (id: string) => inspect(`SELECT 'revisions/'||object_id FROM nk_cipher.requests WHERE
  owner_id='${owner}' AND chapter_id='${chapter}' AND request_id='${id}'`);
inspect(`BEGIN;
  CREATE ROLE nk_server LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS PASSWORD '${password}';
  GRANT nk_publisher TO nk_server;
  COMMIT;`);
const edits = await exerciseWriter(auth, token, owner, chapter, sibling, password, () => bucket.calls.length);
try {
  assert.equal(await a.read(token, chapter), null);
  await assert.rejects(a.publish(token+"bad", chapter, null, text, "bad"), /SESSION_REQUIRED/);
  const foreign = inspect(`SELECT chapter_id FROM chapters WHERE owner_id<>'${owner}' LIMIT 1`);
  assert.ok(isRevisionId(foreign));
  await assert.rejects(a.publish(token, foreign, null, text, "bad"), /CHAPTER_NOT_FOUND/);
  assert.equal(bucket.calls.length, 0);

  const initial = () => a.publish(token, chapter, null, text, "initial");
  bucket.state.fault = "denied";
  await assert.rejects(initial(), /R2_DENIED/);
  assert.equal(history(), "");
  assert.equal(bucket.objects.size, 0);
  const key = request("initial");
  assert.ok(key.startsWith("revisions/"));
  bucket.state.fault = "missing";
  await assert.rejects(initial(), /CONTENT_MISSING/);
  assert.equal(history(), "");
  bucket.state.fault = "";
  const bytes = bucket.objects.get(key);
  assert.ok(bytes && bytes.length === Buffer.byteLength(text) + 82 && !bytes.includes(Buffer.from(text)));
  await assert.rejects(fresh.publish(token, chapter, null, text, "initial"), /KEY_UNAVAILABLE/);
  await assert.rejects(b.publish(token, chapter, null, text.replace("Đêm","Đèn"), "initial"), /IDEMPOTENCY_MISMATCH/);
  const other = await a.publish(token, sibling, null, text, "initial");
  const swapped = bucket.objects.get(other.objectKey);
  assert.ok(swapped);
  for (const invalid of [swapped, Buffer.alloc(bytes.length)]) {
    bucket.objects.set(key, invalid);
    await assert.rejects(initial(), /INVALID_ENVELOPE/);
    assert.equal(history(), "");
    assert.ok(bucket.objects.get(key) === invalid);
  }
  bucket.objects.set(key, bytes);
  // Discard the first successful response, then reconcile from a fresh pool.
  await initial();
  const restart = open(next);
  try {
    const calls = bucket.calls.length;
    const first = await restart.publish(token, chapter, null, text, "initial");
    assert.equal(bucket.calls.length, calls);
    assert.equal(first.objectKey, key);
    assert.equal(first.sha256, digest(bytes));
    assert.equal(history(), first.id);
    assert.equal(await restart.read(token, chapter), text);
    await assert.rejects(fresh.read(token, chapter), /KEY_UNAVAILABLE/);
    const sql = inspect(`SELECT r.kek,r.mac,r.bytes,c.digest FROM nk_cipher.requests r
      JOIN nk_cipher.commits c USING(owner_id,chapter_id,revision) WHERE r.revision='${first.id}'`);
    assert.equal(sql, [old,old,bytes.length,digest(bytes)].join("|"));
    const metadata = inspect("SELECT to_jsonb(r) FROM nk_cipher.requests r; SELECT to_jsonb(c) FROM nk_cipher.commits c;");
    assert.ok(!metadata.includes("Đêm") && !metadata.includes(digest(Buffer.from(text))));
    bucket.objects.set(key, swapped);
    await assert.rejects(b.read(token, chapter), /INVALID_ENVELOPE/);
    bucket.objects.set(key, bytes);
    console.log("CIPHER_AUTH_ROTATION_RESTART_INTEGRITY_OK");

    const pending = () => b.publish(token, chapter, first.id, text, "pending");
    bucket.state.fault = "tamper";
    await assert.rejects(pending(), /INVALID_ENVELOPE/);
    assert.equal(history(), first.id);
    bucket.state.fault = "lost";
    const [one,two] = await Promise.all([a,b].map(server => server.publish(token, chapter, first.id, text, "race")));
    assert.ok(one && two);
    assert.deepEqual(one, two);
    bucket.state.fault = "";
    await assert.rejects(pending(), /REVISION_CONFLICT/);
    await assert.rejects(pending(), /REVISION_CONFLICT/);
    assert.equal(inspect("SELECT conflict FROM nk_cipher.requests WHERE request_id='pending'"), "t");
    const outcomes = await Promise.allSettled([a.publish(token, chapter, one.id, "Một", "changed"),
      b.publish(token, chapter, one.id, "Hai", "changed")]);
    const winner = outcomes.find(item => item.status === "fulfilled");
    const loser = outcomes.find(item => item.status === "rejected");
    assert.ok(winner && loser && loser.reason instanceof Error && loser.reason.message === "IDEMPOTENCY_MISMATCH");
    assert.equal(history(), [first.id, one.id, winner.value.id].join("\n"));
    assert.deepEqual(await initial(), first);
    assert.ok(bucket.objects.get(key) === bytes);
    const before = b.usage();
    const last = await b.publish(token, chapter, winner.value.id, "", "empty");
    assert.equal(last.byteLength, 82);
    assert.equal(b.usage().putAttempts - before.putAttempts, 1);
    assert.equal(b.usage().getAttempts - before.getAttempts, 1);
    assert.equal(await fresh.read(token, chapter), "");
    bucket.state.fault = "denied";
    await assert.rejects(b.publish(token,chapter,last.id,text,"absent"), /R2_DENIED/);
    bucket.state.fault = "missing";
    await assert.rejects(b.publish(token,chapter,last.id,text,"uploaded"), /CONTENT_MISSING/);
    bucket.state.fault = "";
    await edits.afterPublication();
    console.log("CIPHER_CONCURRENCY_CONFLICT_HISTORY_OK", JSON.stringify([a.usage(),b.usage()]));
  } finally {
    await restart.close();
  }
} finally {
  await Promise.all([a.close(),b.close(),fresh.close(),edits.close()]);
  inspect("DROP ROLE nk_server;");
}
try {
  const encryption = {wrapping:{active:next,keys:wrapping},fingerprints:{active:next,keys:fingerprints}};
  await portableDrill({ sql:inspect,auth,token,owner,encryption,bucket },"source");
  await seedDrafts(inspect,{auth,admittedOwner:owner,encryption},token,bucket);
  await seedPublications(inspect,{auth,admittedOwner:owner,encryption},token,bucket);
  await verifySearch(inspect,auth,token,owner,snapshot(inspect,owner),()=>bucket.calls.length,"SOURCE");
  await backup(owner,encryption,inspect,bucket);
} finally {
  bucket.close();
}
