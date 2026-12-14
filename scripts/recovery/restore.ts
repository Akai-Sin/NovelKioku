import { environment,latencyMs,samples,warmup } from "../../tests/support/baseline.ts";
import { tick,timing } from "./timing.ts";
import { retentionDrill } from "./retention.ts";
import {verifySearch} from "./verify-search.ts";
import {restoredPublications} from "./verify-publication.ts";
import { restoreDrafts } from "./verify-drafts.ts";
import { restoredRead } from "./verify-reader.ts";
import { normalize,relationFootprint } from "./operator.ts";
import { verifyCatalog } from "./verify-catalog.ts";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createChapterServer } from "../../src/infrastructure/server.ts";
import { digest } from "../../src/infrastructure/postgres/envelope.ts";
import { localIdentity } from "./identity.ts";
import { portableDrill, verifyPortableHistory } from "./portable.ts";
import { loopback, synthetic } from "../../tests/support/r2-loopback.ts";
import { inventoryObjects, canonical } from "./archive.ts";
import { check } from "./catalog.ts";
import { receiveBackup } from "./fixture.ts";
import { authorize,controlled,inventory } from "./orchestration.ts";
import { empty, snapshot, fenced, target } from "./operator.ts";

const events=[tick()];
const cpu=process.cpuUsage();
const start = performance.now();
authorize("stage");
const {owner,recoveredArchive,verify}=await receiveBackup();
events.push(tick());
const {config,objects}=recoveredArchive;
const legacy=recoveredArchive.catalog;
const catalog=normalize(legacy);
empty();
check(target("SELECT count(*) FROM auth.users") === "0");
const { auth,token,peerToken } = await localIdentity(owner);

async function upload(bucket: Awaited<ReturnType<typeof loopback>>,fault:"none"|"denied"|"rollback"|"lost") {
  return controlled("stage",bucket,async run=>{
    run.plan(catalog);
    await verify();
    check(bucket.objects.size===0);
    const baseline=canonical(catalog);
    const expected=JSON.stringify([...objects].map(([path,bytes])=>[path,digest(bytes)]).sort());
    await fenced("nkrestore",target,async live=>{
      for (const [path,bytes] of objects) {
        live();
        if (fault==="denied" && bucket.calls.length>=2) bucket.state.fault="denied";
        if (fault==="lost") bucket.state.fault="lost";
        await run.put(path,bytes);
        const read=await run.get(path,bytes.length);
        check(read && bytes.equals(read));
      }
      for (const r of inventoryObjects(catalog)) {
        if (!objects.has(r.path)) check(await run.get(r.path,r.bytes)===null);
      }
      await verify();
      check(inventory(bucket)===expected && canonical(catalog)===baseline);
      run.guard();
    },{owner,catalog,interrupt:fault==="rollback"});
    const recovered=snapshot(target,owner);
    check(canonical(recovered)===baseline && inventory(bucket)===expected);
    return recovered;
  });
}
events.push(tick());
const contaminated=await loopback();
try {
  const first=objects.entries().next();
  check(!first.done);
  contaminated.objects.set(first.value[0],first.value[1]);
  await assert.rejects(upload(contaminated,"none"),/RECOVERY_REJECTED/);
  check(!contaminated.calls.length);
  empty();
} finally {contaminated.close();}
const lost=await loopback();
try {
  await assert.rejects(upload(lost,"lost"),/AMBIGUOUS_OBJECT|R2_UNAVAILABLE/);
  check(lost.objects.size===1 && lost.calls.length<=3);
  empty();
  console.log("RESTORE_LOST_ACK_QUARANTINED",JSON.stringify(lost.content.usage()));
} finally {lost.close();}
const partial = await loopback();
try {
  await assert.rejects(upload(partial,"denied"),/R2_DENIED/);
  check(partial.objects.size === 1);
  empty();
} finally {
  partial.close();
}
const failed = await loopback();
try {
  await assert.rejects(upload(failed,"rollback"),/TARGET_SQL_FAILED/);
  empty();
  console.log("INDEPENDENT_QUARANTINE_ROLLBACK_OK",JSON.stringify([partial.content.usage(),failed.content.usage()]));
} finally {
  failed.close();
}

const bucket = await loopback();
try {
  events.push(tick());
  const retry = performance.now();
  const recovered=await upload(bucket,"none");
  events.push(tick());
  check(canonical(recovered) === canonical(catalog));
  check(recovered.counts.length===8 && recovered.novels.some(n=>n.novel_id===owner && n.title!=="Sau thời điểm sao lưu"));
  const footprint=relationFootprint();
  // Compare against the authenticated snapshot before catalog paging adds fixtures.
  await verifySearch(target,auth,token,owner,catalog,()=>bucket.calls.length,"RESTORED",peerToken);
  const studio=catalog.requests.some(r=>r.request_id.startsWith("studio-"));
  if (studio) await restoredPublications({auth,admittedOwner:owner,encryption:config},token,catalog,bucket);
  if(legacy.bookmarks) {
    check(recovered.bookmarks?.length===3 && recovered.bookmarks.filter(b=>
      b.revision!==recovered.heads[recovered.chapters.findIndex(c=>c.chapter_id===b.chapter_id)]).length===(studio?2:1));
    console.log("BOOKMARK_RESTORED_EXACT_OK");
  }
  if (recoveredArchive.catalog.progress) {
    const older=recovered.progress?.filter(p=>p.revision!==recovered.heads[recovered.chapters.findIndex(c=>c.chapter_id===p.chapter_id)]);
    check(older?.length===(studio?2:1) && recovered.progress?.length===3);
    console.log("PROGRESS_RESTORED_EXACT_OK");
  }
  const pending=verifyPortableHistory(recovered,false);
  check(pending);
  check(catalog.novels.some(n => n.novel_id === owner && n.source_ref === "opaque/1") &&
    catalog.volumes.some(v => v.volume_id === owner && v.title === "Tập một" && v.position === 2147483647) &&
    catalog.chapters.some(c => c.position === 2147483647 && c.title === "Một a\u0306\u0301 🌙" && c.source_ref === "opaque/2"));
  check(catalog.volumes.some(v => v.novel_id !== owner && v.title === "Tập mặc định" && v.position === 1) &&
    catalog.volumes.some(v => v.novel_id === owner && v.title === "Tập hai" && v.position === 1) &&
    catalog.chapters.filter(c => c.novel_id === owner).length === 3 &&
    catalog.chapters.filter(c => c.novel_id === owner).every(c => c.volume_id === owner));
  console.log("CATALOG_ORDER_RESTORED_EXACT_OK");
  console.log("CATALOG_WRITE_RESTORED_EXACT_OK");
  const usage = bucket.content.usage();
  check(usage.getAttempts === inventoryObjects(catalog).length && usage.putAttempts === objects.size);
  const password = randomBytes(32).toString("hex");
  target(`BEGIN; CREATE ROLE nk_server LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS PASSWORD '${password}';
    GRANT nk_publisher TO nk_server; COMMIT;`);
  const server = createChapterServer({admittedOwner:owner,encryption:config,auth,bucket:synthetic,
    database:{host:"127.0.0.1",port:54322,database:"postgres",password}});
  try {
    const id = (position: number) => {
      const chapter = catalog.chapters.find(row => row.novel_id === owner && row.position === position);
      check(chapter);
      return chapter.chapter_id;
    };
    const chapter = id(2147483647);
    await assert.rejects(server.read(token+"bad",chapter),/SESSION_REQUIRED/);
    check(server.usage().getAttempts === 0);
    check(await server.read(token,id(3)) === null);
    check(await server.read(token,chapter) === "");
    const text = await server.read(token,id(1));
    check(text && text.startsWith("\ufeff") && text.includes("\r\n") &&
      digest(Buffer.from(text)) === "6ca34b1370524aa053d48751ed75a53d4e3f15efdd1786a7122df78e541a56e8");
    const first = await server.publish(token,chapter,null,text,"initial");
    check(first.id === catalog.commits.find(c => c.chapter_id === chapter && c.seq === 1)?.revision);
    await assert.rejects(server.publish(token,chapter,null,text+"!","initial"),/IDEMPOTENCY_MISMATCH/);
    await assert.rejects(server.publish(token,chapter,first.id,text,"pending"),/REVISION_CONFLICT/);
    check(server.usage().putAttempts === 0 && server.usage().getAttempts === 2);
    await restoredRead({auth,admittedOwner:owner,encryption:config},token,catalog,text);
    const calls = bucket.calls.length;
    await verifyCatalog(auth, token, owner, catalog, password);
    check(bucket.calls.length === calls);
    console.log("CATALOG_RESTORED_ZERO_R2_OK");
    console.log("INDEPENDENT_CLEAN_RESTORE_OK",JSON.stringify({stagingMs:Math.round(performance.now()-retry),
      totalMs:Math.round(performance.now()-start),objects:objects.size,usage,server:server.usage(),
      rssMaxKiB:process.resourceUsage().maxRSS}));
  } finally {
    await server.close();
    target("DROP ROLE nk_server;");
  }
  if (legacy.drafts?.length) await restoreDrafts({auth,admittedOwner:owner,encryption:config},token,catalog);
  await portableDrill({ sql:target, auth, token, owner, encryption:config, bucket },"restore");
  // The restored reservation and owner were validated as canonical UUIDs.
  check(target(`SELECT revision FROM nk_cipher.commits WHERE owner_id='${owner}'
    AND chapter_id='${pending.chapter_id}' AND seq=1`)===pending.revision);
  console.log("LIBRARY_RESUMED_REVISION_OK");
  check(process.env.NK_RETENTION_DRILL==="synthetic-only");
  await verify();
  events.push(tick());
  const spent=process.cpuUsage(cpu);
  const metrics=timing(process.env.NK_SAMPLE,process.env.NK_LOSS,events);
  const attempts=[contaminated,lost,partial,failed,bucket].map(b=>b.content.usage());
  await retentionDrill(owner,recoveredArchive,process.env.NK_RETENTION_DRILL);
  await verify();
  console.log("ISOLATED_RECOVERY_SAMPLE_OK",JSON.stringify({...metrics,...footprint,missedEdits:1,
    counts:catalog.counts,metadataBytes:Buffer.byteLength(canonical(catalog)),objects:objects.size,
    absent:inventoryObjects(catalog).length-objects.size,attempts,cpuUs:spent.user+spent.system,
    peakKiB:process.resourceUsage().maxRSS}));

  // After the timed restore. Only the previously verified synthetic owner and chapter.
  const execution:number[]=[],planning:number[]=[];
  for(let i=0;i<warmup+samples;i++) {
    const result:unknown=JSON.parse(target(`BEGIN READ ONLY; SET LOCAL statement_timeout='5s';
      EXPLAIN (ANALYZE, FORMAT JSON) SELECT revision FROM nk_cipher.commits
      WHERE owner_id='${owner}' AND chapter_id='${pending.chapter_id}' AND seq=1; COMMIT;`));
    check(Array.isArray(result) && result.length===1);
    const row:unknown=result[0];
    check(row && typeof row==="object" && "Plan" in row && "Execution Time" in row && "Planning Time" in row);
    const plan=row.Plan;
    check(plan && typeof plan==="object" && "Actual Rows" in plan && plan["Actual Rows"]===1);
    const run=row["Execution Time"],prepare=row["Planning Time"];
    check(typeof run==="number" && typeof prepare==="number");
    if(i>=warmup) {execution.push(run);planning.push(prepare);}
  }
  console.log("BASELINE_POSTGRES_V1",JSON.stringify({...environment(),...relationFootprint(),
    execution:latencyMs(execution),planning:latencyMs(planning),lookups:execution.length}));
} finally {
  bucket.close();
}
