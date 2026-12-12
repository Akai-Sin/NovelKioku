import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createInterface } from "node:readline";
import type { createChapterServer } from "../../src/infrastructure/server.ts";
import type { RevisionRef } from "../../src/modules/storage/contracts.ts";
import { isRevisionId } from "../../src/modules/storage/revision-validation.ts";
import { decodeRecoveryManifest, encodeRecoveryManifest, MAX_MANIFEST_BYTES } from "../../src/modules/storage/recovery-manifest.ts";
import type { loopback } from "./r2-loopback.ts";
import { project, rowCap, verifyBound } from "./recovery-projection.ts";

// Administrative test observation only, limited to the disposable CLI container.
// No request or API can invoke this query. The SQL schema bounds every selected field.
function query(owner: string) {
  assert.ok(isRevisionId(owner));
  return `SELECT json_build_object('owner',c.owner_id,'chapter',c.chapter_id,'head',c.current_revision_id,
    'sequence',r.sequence_number,'parent',r.parent_revision_id,
    'ref',CASE WHEN o.object_id IS NOT NULL THEN json_build_object('id',r.revision_id,
      'objectKey',o.object_key,'byteLength',o.byte_length,'sha256',o.sha256,'format',o.format) END)
    FROM novelkioku_private.chapters c
    LEFT JOIN novelkioku_private.chapter_revisions r USING(owner_id,chapter_id)
    LEFT JOIN novelkioku_private.chapter_objects o
      ON (o.owner_id,o.chapter_id,o.object_id)=(r.owner_id,r.chapter_id,r.object_id)
    WHERE c.owner_id='${owner}' ORDER BY c.chapter_id,r.sequence_number LIMIT ${rowCap + 1};`;
}

function decodeRows(lines: string[]) {
  return lines.map((line): unknown => JSON.parse(line));
}

async function concurrentSnapshot(owner: string, publish: () => Promise<RevisionRef>) {
  const child = spawn("docker", ["exec", "-i", "supabase_db_nkverify", "psql",
    "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", "postgres"],
    { timeout: 30000, stdio: ["pipe", "pipe", "ignore"] });
  const done = once(child, "close");
  const lines = createInterface({ input: child.stdout });
  const stream = lines[Symbol.asyncIterator]();
  async function read() {
    const rows: string[] = [];
    child.stdin.write(query(owner) + "\n\\echo SNAPSHOT_END\n");
    while (rows.length <= rowCap) {
      const line = await stream.next();
      if (line.done) throw new Error("SNAPSHOT_SESSION_ENDED");
      if (line.value === "SNAPSHOT_END") return project(owner, decodeRows(rows));
      rows.push(line.value);
    }
    throw new Error("SNAPSHOT_OVERFLOW");
  }
  try {
    child.stdin.write("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\n" +
      "SET LOCAL statement_timeout='5s'; SET LOCAL idle_in_transaction_session_timeout='20s';\n");
    const old = await read();
    // First query has returned. Wait for a different connection's COMMIT, never a timer.
    const appended = await publish();
    assert.deepEqual(await read(), old);
    child.stdin.end("COMMIT;\n");
    assert.equal((await done)[0], 0);
    return { old, appended };
  } finally {
    if (!child.stdin.writableEnded) child.stdin.end("ROLLBACK;\n");
    lines.close();
    await done;
  }
}

export async function checkRecovery(inspect: (sql: string) => string, server: ReturnType<typeof createChapterServer>,
  bucket: Awaited<ReturnType<typeof loopback>>, owner: { id: string; token: string }, chapter: string,
  first: RevisionRef, original: string, foreign: RevisionRef) {
  assert.ok(isRevisionId(owner.id) && isRevisionId(chapter));
  const empty = randomUUID();
  inspect(`INSERT INTO chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
    VALUES ('${owner.id}','${owner.id}','${owner.id}','${empty}',2,'Trống');`);
  const text = "Bản mới.\r\nĐường về nhà.\n";
  const write = (key: string) => server.publish(owner.token, chapter, first.id, text, key);
  try {
    bucket.state.fault = "missing";
    for (const key of ["pending", "conflict"]) await assert.rejects(write(key), /CONTENT_INTEGRITY/);
  } finally {
    bucket.state.fault = "";
  }
  const { old, appended } = await concurrentSnapshot(owner.id, () => write("concurrent"));
  await assert.rejects(write("conflict"), /REVISION_CONFLICT/);
  const fresh = project(owner.id, decodeRows(inspect(query(owner.id)).split("\n")));
  const expected = (head: RevisionRef, revisions: RevisionRef[]) => ({
    version: 1, chapters: [
      { chapterId: empty, currentRevisionId: null, revisions: [] },
      { chapterId: chapter, currentRevisionId: head.id, revisions },
    ].sort((a, b) => a.chapterId < b.chapterId ? -1 : 1),
  });
  assert.deepEqual(old, expected(first, [first]));
  assert.deepEqual(fresh, expected(appended, [first, appended]));
  const scope = `owner_id='${owner.id}' AND chapter_id='${chapter}'`;
  assert.equal(inspect(`SELECT state,count(*) FROM publish_requests WHERE ${scope} GROUP BY state ORDER BY state;
    SELECT current_revision_id FROM chapters WHERE ${scope};
    SELECT revision_id FROM chapter_revisions WHERE ${scope} ORDER BY sequence_number;`),
    ["committed|2", "conflict|1", "pending|1", appended.id, first.id, appended.id].join("\n"));
  console.log("RECOVERY_POSTGRES_SNAPSHOT_OK");

  const bytes = encodeRecoveryManifest(fresh);
  assert.deepEqual(encodeRecoveryManifest(decodeRecoveryManifest(bytes)), bytes);
  const budget = { maxObjectReads: 2, maxContentBytes: first.byteLength + appended.byteLength };
  const content = bucket.content;
  const before = bucket.calls.length;
  const substituted = encodeRecoveryManifest(expected(appended, [foreign, appended]));
  await assert.rejects(verifyBound(substituted, fresh, content, budget), /SNAPSHOT_MISMATCH/);
  for (const bad of [expected(appended, [first, first, appended]),
    expected(appended, [{ ...first, objectKey: "../bad" }, appended]), expected(appended, [first])]) {
    await assert.rejects(verifyBound(Buffer.from(JSON.stringify(bad)), fresh, content, budget), /INVALID_RECOVERY_MANIFEST/);
  }
  await assert.rejects(verifyBound(new Uint8Array(MAX_MANIFEST_BYTES + 1), fresh, content, budget),
    /RECOVERY_MANIFEST_TOO_LARGE/);
  for (const limit of [{ ...budget, maxObjectReads: 1 }, { ...budget, maxContentBytes: budget.maxContentBytes - 1 }]) {
    await assert.rejects(verifyBound(bytes, fresh, content, limit), /RECOVERY_BUDGET_EXCEEDED/);
  }
  assert.equal(bucket.calls.length, before);
  console.log("RECOVERY_PREFLIGHT_NO_IO_OK");
  try {
    for (const fault of ["missing", "tamper", "truncated"]) {
      bucket.state.fault = fault;
      await assert.rejects(verifyBound(bytes, fresh, content, budget),
        fault === "truncated" ? /CONTENT_READ_TRUNCATED/ : /RECOVERY_CONTENT_INTEGRITY/);
    }
  } finally {
    bucket.state.fault = "";
  }
  await verifyBound(encodeRecoveryManifest(old), old, content, budget);
  assert.deepEqual(await verifyBound(bytes, fresh, content, budget),
    { chapters: 2, revisions: 2, bytes: budget.maxContentBytes });
  assert.deepEqual(bucket.objects.get(first.objectKey), Buffer.from(original));
  assert.deepEqual(bucket.objects.get(appended.objectKey), Buffer.from(text));
  assert.deepEqual(bucket.calls.slice(before), Array(6).fill("GET"));
  console.log("RECOVERY_IMMUTABLE_CONTENT_OK");
}
