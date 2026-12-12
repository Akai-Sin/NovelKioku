import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { createChapterServer } from "../../src/infrastructure/server.ts";
import type { loopback } from "./r2-loopback.ts";
import { isRevisionId } from "../../src/modules/storage/revision-validation.ts";

type Server = ReturnType<typeof createChapterServer>;
type Bucket = Awaited<ReturnType<typeof loopback>>;
type Inspect = (statement: string) => string;
const tables = ["novels", "volumes", "chapters", "chapter_objects", "chapter_revisions", "publish_requests"];

function snapshot(inspect: Inspect, stage: string) {
  const counts = tables.map(name => `SELECT '${name}' AS name, count(*) AS exact_rows FROM ${name}`);
  const data = inspect(`WITH counts AS (${counts.join(" UNION ALL ")})
    SELECT name, exact_rows, pg_relation_size(c.oid), pg_indexes_size(c.oid),
      CASE WHEN reltoastrelid=0 THEN 0 ELSE pg_total_relation_size(reltoastrelid) END,
      pg_total_relation_size(c.oid), n_live_tup, n_dead_tup
    FROM counts JOIN pg_stat_user_tables s ON s.relname=name AND schemaname='novelkioku_private'
    JOIN pg_class c ON c.oid=s.relid ORDER BY name;
    SELECT pg_database_size(current_database());`);
  const lines = data.split("\n");
  const database = Number(lines.pop());
  assert.ok(Number.isSafeInteger(database) && database > 0);
  const rows = new Map<string, number>();
  let total = 0;
  for (const line of lines) {
    const [name, ...values] = line.split("|");
    assert.ok(name && tables.includes(name));
    const [count, heap, indexes, toast, bytes] = values.map(Number);
    assert.ok(values.length === 7 && values.every(v => /^\d+$/.test(v)));
    assert.ok(count !== undefined && bytes !== undefined && heap !== undefined &&
      indexes !== undefined && toast !== undefined && bytes >= heap + indexes + toast);
    rows.set(name, count);
    total += bytes;
  }
  assert.equal(rows.size, tables.length);
  console.log("NK_SIZE", stage, database, total, lines.join(";"));
  return { rows, total };
}

function latency(samples: number[]) {
  const ordered = samples.toSorted((a, b) => a - b);
  const quantile = (p: number) => {
    const value = ordered[Math.ceil(p * ordered.length) - 1];
    assert.ok(value !== undefined && Number.isFinite(value));
    return Number(value.toFixed(3));
  };
  return [quantile(0.5), quantile(0.95)];
}

export async function measureStorage(inspect: Inspect, server: Server, bucket: Bucket,
  owner: { id: string; token: string }) {
  assert.ok(isRevisionId(owner.id));
  let previous = snapshot(inspect, "baseline");
  function capture(stage: string, n: number, changed: string[]) {
    const after = snapshot(inspect, stage);
    for (const table of tables) {
      assert.equal(after.rows.get(table), Number(previous.rows.get(table)) + (changed.includes(table) ? n : 0));
    }
    console.log("NK_GROWTH", stage, n, after.total - previous.total, (after.total - previous.total) / n);
    previous = after;
  }

  const chapter = randomUUID();
  for (const n of [32, 128]) {
    inspect(`BEGIN;
      CREATE TEMP TABLE fixtures ON COMMIT DROP AS
        SELECT i, gen_random_uuid() AS id FROM generate_series(1,${n}) AS i;
      INSERT INTO novels(owner_id,novel_id,title)
        SELECT '${owner.id}',id,'Truyện ' || i FROM fixtures;
      INSERT INTO volumes(owner_id,novel_id,volume_id,position,title)
        SELECT '${owner.id}',id,id,1,'Tập' FROM fixtures;
      INSERT INTO chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
        SELECT '${owner.id}',id,id,CASE WHEN i=1 AND ${n}=32 THEN '${chapter}'::uuid ELSE id END,1,'Chương' FROM fixtures;
      COMMIT;`);
    capture("catalog-" + n, n, tables.slice(0, 3));
  }
  let expected: string | null = null;
  const retained = () => Array.from(bucket.objects.values()).reduce((sum, b) => sum + b.length, 0);
  for (const kib of [16, 64, 256]) {
    const bytes = kib * 1024;
    const line = "Đêm yên tĩnh ở Đà Nẵng.\n";
    const body = line.repeat(Math.floor((bytes - 4) / Buffer.byteLength(line)));
    for (const [mode, n] of [["warmup", 5], ["normal", 30], ["lost", 5]] as const) {
      const start = server.usage();
      const offset = bucket.calls.length;
      const kept = retained();
      const publish: number[] = [], read: number[] = [];
      const lost = mode === "lost";
      try {
        bucket.state.fault = lost ? "lost" : "";
        for (let i = 0; i < n; i++) {
          const input = body + String(i).padStart(bytes - Buffer.byteLength(body), " ");
          assert.equal(Buffer.byteLength(input), bytes);
          const t = performance.now();
          const ref = await server.publish(owner.token, chapter, expected, input, `measure-${kib}-${mode}-${i}`);
          const wall = performance.now();
          const output = await server.read(owner.token, chapter);
          read.push(performance.now() - wall);
          publish.push(wall - t);
          expected = ref.id;
          assert.equal(output, input);
        }
      } finally {
        bucket.state.fault = "";
      }
      const end = server.usage();
      const calls = bucket.calls.slice(offset);
      const put = end.putAttempts - start.putAttempts;
      const get = end.getAttempts - start.getAttempts;
      const offered = end.offeredBytes - start.offeredBytes;
      const consumed = end.receivedBytes - start.receivedBytes;
      const collisions = end.preconditions - start.preconditions;
      const stored = retained() - kept;
      assert.deepEqual([put, get], ["PUT", "GET"].map(method => calls.filter(m => m === method).length));
      assert.deepEqual([put, get, collisions], lost ? [2*n, 3*n, n] : [n, 2*n, 0]);
      assert.deepEqual([offered, consumed, stored], [put*bytes, get*bytes, n*bytes]);
      console.log("NK_BATCH", JSON.stringify({ kib, mode, n, publish: latency(publish), read: latency(read),
        put, get, retries: put - n, collisions, offered, consumed, stored, deletes: 0 }));
      capture(kib + "-" + mode, n, tables.slice(3));
    }
  }
  console.log("NK_MEASUREMENT_OK");
}
