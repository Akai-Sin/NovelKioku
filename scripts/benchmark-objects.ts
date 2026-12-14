import assert from "node:assert/strict";
import { randomBytes,randomUUID } from "node:crypto";
import { keyring,digest } from "../src/infrastructure/postgres/envelope.ts";
import { environment,latencyMs,samples,warmup } from "../tests/support/baseline.ts";
import { chapter } from "../tests/support/benchmark-chapter.ts";
import { loopback } from "../tests/support/r2-loopback.ts";

const ring=()=>({active:1,keys:[{id:1,raw:randomBytes(32)}]});
const keys=keyring({wrapping:ring(),fingerprints:ring()});
const width=3;
assert.ok(warmup===width && samples%width===0);
const bucket=await loopback(4000,10000);
const {content,state,objects}=bucket;
async function fixture(kib:number,i:number) {
  const text=chapter(kib*1024,i);
  const scope={owner:randomUUID(),chapter:randomUUID(),revision:randomUUID(),object:randomUUID()};
  const body=await keys.seal(1,scope,text);
  const hash=digest(body);
  return {body,path:"revisions/"+scope.object,async verify(read:Uint8Array|null) {
    assert.ok(read && await keys.open(1,scope,read,body.length,hash)===text && body.equals(read));
  }};
}

try {
  for(const kib of [16,64,256,2048]) {
    const put:number[]=[],get:number[]=[];
    let cpuUs=0;
    let before=content.usage();
    for(let i=0;i<warmup+samples;i+=width) {
      const batch=await Promise.all(Array.from({length:width},(_,j)=>fixture(kib,i+j)));
      if(i===warmup) before=content.usage();
      const cpu=process.cpuUsage();
      await Promise.all(batch.map(async item=>{
        const start=performance.now();
        const result=await content.createEnvelope(item.path,item.body);
        if(i>=warmup) put.push(performance.now()-start);
        assert.equal(result,"created");
      }));
      const reads=await Promise.all(batch.map(async item=>{
        const start=performance.now();
        const read=await content.getEnvelope(item.path,item.body.length);
        if(i>=warmup) get.push(performance.now()-start);
        return {item,read};
      }));
      const used=process.cpuUsage(cpu);
      if(i>=warmup) cpuUs+=used.user+used.system;
      for(const {item,read} of reads) await item.verify(read);
      assert.equal(objects.size,width);
      objects.clear();
    }
    const after=content.usage();
    const puts=after.putAttempts-before.putAttempts,gets=after.getAttempts-before.getAttempts;
    const offered=after.offeredBytes-before.offeredBytes,received=after.receivedBytes-before.receivedBytes;
    assert.ok(puts===samples && gets===samples && offered===samples*(kib*1024+82) && received===offered);
    console.log("OBJECT_BATCH_OK",JSON.stringify({...environment(),kib,width,put:latencyMs(put),get:latencyMs(get),
      puts,gets,offered,received,retries:puts+gets-2*samples,cpuUs,peakKiB:process.resourceUsage().maxRSS}));
  }

  const item=await fixture(16,0);
  const {body,path}=item;
  const start=content.usage();
  state.fault="lost";
  assert.equal(await content.createEnvelope(path,body),"exists");
  assert.equal(content.usage().putAttempts-start.putAttempts,2);
  state.fault="";
  assert.equal(await content.createEnvelope(path,Buffer.alloc(body.length)),"exists");
  assert.equal(content.usage().preconditions-start.preconditions,2);
  const get=()=>content.getEnvelope(path,body.length);
  await item.verify(await get());
  const cases=[
    ["denied",1,/R2_DENIED/],["bucket",1,/R2_CONFIGURATION/],["throttle",3,/R2_UNAVAILABLE/],
    ["unavailable",3,/R2_UNAVAILABLE/],["transport",3,/R2_UNAVAILABLE/],
    ["oversize",1,/CONTENT_READ_LIMIT/],["truncated",1,/CONTENT_READ_TRUNCATED/],
  ] as const;
  const distribution=[];
  for(const [fault,expected,error] of cases) {
    state.fault=fault;
    const prior=content.usage();
    const started=performance.now();
    await assert.rejects(get(),error);
    const attempts=content.usage().getAttempts-prior.getAttempts;
    assert.equal(attempts,expected);
    distribution.push({fault,attempts,ms:Math.round(performance.now()-started)});
  }
  state.fault="missing";
  assert.equal(await get(),null);
  state.fault="tamper";
  const damaged=await get();
  assert.ok(damaged && !body.equals(damaged));
  await assert.rejects(item.verify(damaged),/INVALID_ENVELOPE/);
  state.fault="";
  await item.verify(await get());
  const end=content.usage();
  console.log("OBJECT_FAULTS_OK",JSON.stringify({distribution,putAttempts:end.putAttempts-start.putAttempts,
    preconditions:end.preconditions-start.preconditions,getAttempts:end.getAttempts-start.getAttempts,
    offered:end.offeredBytes-start.offeredBytes,received:end.receivedBytes-start.receivedBytes}));
} finally {bucket.close();}
