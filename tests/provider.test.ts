import { summarize } from "./support/pg-plans.ts";
import { latencyMs } from "./support/baseline.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { head, publication } from "../src/infrastructure/postgres/validation.ts";
import { boundaryRule } from "./support/architecture-boundaries.ts";

test("baseline uses nearest ranks and rejects incomplete or invalid samples",()=>{
  const values=Array.from({length:30},(_,i)=>30-i);
  assert.deepEqual(latencyMs(values),{p50:15,p95:29});
  assert.equal(values[0],30);
  assert.throws(()=>latencyMs(values.slice(1)));
  for(const invalid of [NaN,Infinity,-1]) assert.throws(()=>latencyMs([...values.slice(1),invalid]));
});

test("PostgreSQL summaries omit parameters, exclude warmups and count inclusive root buffers once",()=>{
  const plan={"Node Type":"Limit","Actual Rows":1,"Actual Loops":1,"Shared Hit Blocks":2,
    "Shared Read Blocks":1,"Temp Read Blocks":0,"Temp Written Blocks":1,
    Plans:[{"Node Type":"Index Scan","Index Cond":"hidden","Shared Hit Blocks":2}]};
  const batch=Array.from({length:33},(_,i)=>[{Plan:plan,"Planning Time":1,"Execution Time":i<3?100:2}]);
  const result=summarize(batch,1);
  assert.deepEqual(result,{rows:1,loops:1,nodes:["Limit/Index Scan"],hits:60,reads:30,temp:30,
    execution:{p50:2,p95:2},planning:{p50:1,p95:1}});
  assert.throws(()=>summarize(batch,2));
  assert.throws(()=>summarize(batch.slice(1),1));
  assert.throws(()=>summarize([null,...batch.slice(1)],1));
});

const owner = randomUUID();
const chapter = randomUUID();
const id = randomUUID();
const revision = { id, objectKey: "revisions/" + id, sha256: "a".repeat(64),
  byteLength: 3, format: "text/plain; charset=utf-8" } as const;
const pending = { requestId: "probe", revision, expected: null, state: "pending" } as const;

test("database heads reject cross-owner, cross-chapter, corrupt or unexpected data", () => {
  const row = { ownerId: owner, chapterId: chapter, current: revision };
  assert.deepEqual(head(row, owner, chapter), row);
  assert.equal(head(null, owner, chapter), null);
  for (const invalid of [undefined, [], {}, { ...row, ownerId: chapter }, { ...row, chapterId: owner },
    { ...row, current: { ...revision, objectKey: "other" } }, { ...row, extra: true }]) {
    assert.throws(() => head(invalid, owner, chapter), /INVALID_STORAGE_METADATA/);
  }
});

test("reservation validates fingerprint and finalization requires a terminal matching key", () => {
  assert.deepEqual(publication(pending, "probe", pending), pending);
  assert.throws(() => publication({ ...pending, revision: { ...revision, byteLength: 8 } },
    "probe", pending), /INVALID_STORAGE_METADATA/);
  const done = { ...pending, state: "committed" };
  assert.deepEqual(publication(done, "probe"), done);
  for (const bad of [pending, null, { ...done, expected: "bad" }, { ...done, requestId: "other" },
    { ...done, state: "unknown" }, { ...done, privateData: "" }, { ...done, revision: null }]) {
    assert.throws(() => publication(bad, "probe"), /INVALID_STORAGE_METADATA/);
  }
});

test("driver and composition imports stay outside app, shared, domain and unrelated adapters", () => {
  for (const file of ["src/app/page.tsx", "src/lib/a.ts", "src/modules/storage/contracts.ts",
    "src/infrastructure/other.ts"]) {
    for (const spec of ["postgres", "postgres/src/index.js", "@/infrastructure/postgres/metadata",
      "@/infrastructure/http/browser", "@/infrastructure/server", "@/infrastructure/server.ts"]) assert.ok(boundaryRule(file, spec));
  }
  assert.ok(boundaryRule("src/app/page.tsx", "../infrastructure/postgres/pool.ts"));
  assert.ok(boundaryRule("src/infrastructure/server.ts", "./postgres/metadata.ts"));
  assert.ok(boundaryRule("src/infrastructure/server.ts", "../modules/storage/chapter-service.ts"));
  assert.ok(boundaryRule("src/infrastructure/postgres/pool.ts", "@/modules/storage/chapter-service.ts"));
});

test("server entry cannot load without the server condition", () => {
  const result = spawnSync(process.execPath, ["src/infrastructure/server.ts"], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /cannot be imported from a Client Component/);
});

test("single-owner admission fails closed on bad configuration, claims and provider failures", () => {
  const result = spawnSync(process.execPath, ["--conditions=react-server", "tests/support/admission-cases.ts"],
    { encoding: "utf8", timeout: 15000 });
  assert.equal(result.status, 0, result.stderr);
});

test("published crypto vectors, envelope boundaries, authentication and signed conditional transport", () => {
  const result = spawnSync(process.execPath, ["--conditions=react-server", "tests/support/envelope-cases.ts"],
    { encoding: "utf8", timeout: 30000 });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ENVELOPE_VECTORS_BOUNDS_R2_OK/);
});

test("independent recovery fails closed on damaged generations, lineage, budgets and keys", () => {
  const result = spawnSync(process.execPath, ["--conditions=react-server", "tests/support/independent-cases.ts"],
    { encoding: "utf8", timeout: 30000 });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /INDEPENDENT_PREFLIGHT_OK/);
  assert.match(result.stdout, /GENERATION_FILES_OK/);
  assert.match(result.stdout, /RECOVERY_CONTROL_OK/);
  assert.equal(result.stdout.match(/RETENTION_DRILL_OK/g)?.length,3);
});

test("private shelf scopes opaque handles, validates ancestry, strips metadata and rejects stale results", () => {
  const result = spawnSync(process.execPath, ["--conditions=react-server", "tests/support/shelf-cases.ts"],
    { encoding:"utf8", timeout:15000 });
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/PRIVATE_SHELF_PROJECTION_OK/);
});

test("reader rejects mismatched, uncommitted and oversized head records before object access", () => {
  const result=spawnSync(process.execPath,["--conditions=react-server","tests/support/head-cases.ts"],
    { encoding:"utf8",timeout:15000 });
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/CHAPTER_HEAD_BOUNDS_OK/);
});

test("progress requires scalar boundaries, live handles and explicit reconciliation",()=>{
  const result=spawnSync(process.execPath,["--conditions=react-server","tests/support/progress-cases.ts"],
    {encoding:"utf8",timeout:15000});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/PROGRESS_BOUNDS_OK/);
});

test("bookmarks isolate session handles, revoke pending results and bound actions",()=>{
  const result=spawnSync(process.execPath,["--conditions=react-server","tests/support/bookmark-cases.ts"],
    {encoding:"utf8",timeout:15000});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/BOOKMARK_SESSION_OK/);
});
