import assert from "node:assert/strict";
import { randomBytes,randomUUID } from "node:crypto";
import { createChapterServer } from "../../src/infrastructure/server.ts";
import { digest } from "../../src/infrastructure/postgres/envelope.ts";
import { environment,latencyMs,samples,warmup } from "../../tests/support/baseline.ts";
import { chapter } from "../../tests/support/benchmark-chapter.ts";
import { loopback,synthetic } from "../../tests/support/r2-loopback.ts";
import { localIdentity } from "./identity.ts";
import { interchange } from "./operator.ts";

const sizes=[16,64,256,2048];
const width=3;
const series=sizes.map(kib=>({kib,publish:[] as number[],read:[] as number[],replay:[] as number[],
  concurrent:[] as number[],cpuUs:0,puts:0,gets:0,offered:0,received:0,sql:0,replyBytes:0,rss:0}));
const ring=()=>({active:1,keys:[{id:1,raw:randomBytes(32)}]});
const database={host:"127.0.0.1",port:54322,database:"postgres",password:randomBytes(32).toString("hex")};

async function measure() {
  assert.ok(process.env.GITHUB_ACTIONS==="true" && process.cwd().endsWith("/nkportable"));
  const retained=width*sizes.reduce((sum,kib)=>sum+kib*1024+82,0);
  assert.ok(retained<=8*1024*1024 && width*sizes.length<=64 && width===warmup && samples%width===0);
  const bucket=await loopback();
  interchange(`BEGIN; CREATE ROLE nk_server LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS PASSWORD '${database.password}';
    GRANT nk_publisher TO nk_server; COMMIT;`);
  let previous:string|undefined,refusals=0;
  try {
    for(let offset=0;offset<samples+warmup;offset+=width) {
      const owner=randomUUID();
      const {auth,token}=await localIdentity(owner,true);
      const ids=Array.from({length:width*sizes.length},()=>randomUUID());
      interchange(`BEGIN; SET LOCAL statement_timeout='5s';
        INSERT INTO novelkioku_private.novels(owner_id,novel_id,title) VALUES('${owner}','${owner}','Mùa hạ');
        INSERT INTO novelkioku_private.volumes(owner_id,novel_id,volume_id,position,title)
          VALUES('${owner}','${owner}','${owner}',1,'Tập một');
        INSERT INTO novelkioku_private.chapters(owner_id,novel_id,volume_id,chapter_id,position,title) VALUES
          ${ids.map((id,i)=>`('${owner}','${owner}','${owner}','${id}',${i+1},'Chương ${i+1}')`).join(",")};
        COMMIT;`);
      const server=createChapterServer({admittedOwner:owner,auth,database,bucket:synthetic,
        encryption:{wrapping:ring(),fingerprints:ring()}});
      try {
        for(const [index,s] of series.entries()) {
          const batch=ids.slice(index*width,(index+1)*width).map((id,j)=>({
            id,text:chapter(s.kib*1024,offset+j)}));
          const record=offset>=warmup;
          const prior=server.publicationUsage();
          const cpu=process.cpuUsage();
          let reply=0;
          for(const {id,text} of batch) {
            const start=performance.now();
            const receipt=await server.publish(token,id,null,text,"first");
            const published=performance.now();
            const value=await server.read(token,id);
            const read=performance.now();
            const replay=await server.publish(token,id,null,text,"first");
            const end=performance.now();
            const bytes=bucket.objects.get(receipt.objectKey);
            assert.ok(value===text && bytes?.length===s.kib*1024+82 && digest(bytes)===receipt.sha256);
            assert.deepEqual(receipt,replay);
            reply+=Buffer.byteLength(JSON.stringify(receipt));
            if(record) {
              s.publish.push(published-start);
              s.read.push(read-published);
              s.replay.push(end-read);
            }
          }
          const parallel=await Promise.allSettled(batch.map(async({id,text})=>{
            const start=performance.now();
            const value=await server.read(token,id);
            if(record) s.concurrent.push(performance.now()-start);
            assert.ok(value===text);
          }));
          assert.ok(parallel.every(r=>r.status==="fulfilled"));
          const spent=process.cpuUsage(cpu);
          const after=server.publicationUsage();
          const puts=after.objects.putAttempts-prior.objects.putAttempts;
          const gets=after.objects.getAttempts-prior.objects.getAttempts;
          const offered=after.objects.offeredBytes-prior.objects.offeredBytes;
          const received=after.objects.receivedBytes-prior.objects.receivedBytes;
          assert.ok(puts===width && gets===3*width && offered===width*(s.kib*1024+82) && received===3*offered &&
            after.objects.preconditions===0 && after.calls-prior.calls===3*width && after.admissions-prior.admissions===2*width);
          if(record) {
            s.cpuUs+=spent.user+spent.system;
            s.puts+=puts;s.gets+=gets;s.offered+=offered;s.received+=received;
            s.sql+=after.calls-prior.calls;
            s.replyBytes+=reply;
            s.rss=Math.max(s.rss,process.memoryUsage.rss());
          }
        }
        const id=ids[0];
        assert.ok(id);
        const before=bucket.calls.length;
        await assert.rejects(server.publish(token,id,null,chapter(16384,offset+1),"first"),/IDEMPOTENCY_MISMATCH/);
        refusals++;
        if(previous) {
          await assert.rejects(server.read(previous,id),/SESSION_REQUIRED/);
          await assert.rejects(server.publish(previous,id,null,"Khác","foreign"),/SESSION_REQUIRED/);
          refusals+=2;
        }
        assert.equal(bucket.calls.length,before);
        previous=token;
        assert.equal(interchange(`SELECT count(*) FROM nk_cipher.commits WHERE owner_id='${owner}'`),String(ids.length));
      } finally {await server.close();}
    }
    const owners=(samples+warmup)/width;
    assert.equal(refusals,owners+2*(owners-1));
    assert.equal(bucket.calls.length,owners*sizes.length*width*4);
    assert.equal(bucket.objects.size,owners*sizes.length*width);
    assert.equal([...bucket.objects.values()].reduce((sum,b)=>sum+b.length,0),owners*retained);
    for(const s of series) console.log("OBJECT_SERVICE_OK",JSON.stringify({...environment(),kib:s.kib,width,
      publish:latencyMs(s.publish),read:latencyMs(s.read),replay:latencyMs(s.replay),concurrent:latencyMs(s.concurrent),
      publicationSql:s.sql,puts:s.puts,gets:s.gets,retries:s.puts+s.gets-4*samples,
      offered:s.offered,received:s.received,receiptBytes:s.replyBytes,readBytes:s.kib*1024*samples,
      cpuUs:s.cpuUs,maxRssBytes:s.rss}));
    console.log("OBJECT_SERVICE_DRAINED",JSON.stringify({owners,refusals,retainedPerOwner:retained,
      retainedBytes:owners*retained,objects:bucket.objects.size,peakKiB:process.resourceUsage().maxRSS}));
  } finally {
    bucket.close();
    interchange("DROP ROLE nk_server;");
  }
}
try {await measure();} catch(error) {
  const line=error instanceof Error?error.stack?.match(/benchmark-service.ts:(\d+)/)?.[1]:undefined;
  const code=error instanceof Error && /^[A-Z][A-Z_0-9]{2,45}$/.test(error.message)?error.message:"REJECTED";
  throw new Error("OBJECT_SERVICE_"+code+"_"+(line??"unknown"));
}
