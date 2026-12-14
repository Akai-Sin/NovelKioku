import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { digest,keyring } from "../src/infrastructure/postgres/envelope.ts";
import { loopback } from "../tests/support/r2-loopback.ts";
import { environment,latencyMs,samples,warmup } from "../tests/support/baseline.ts";

// Stable synthetic corpus v1. Identifiers, keys and encryption randomness stay fresh.
function chapter(bytes:number,index:number) {
  const lines=["Mưa nhẹ rơi trên mái ngói.\n","— Cậu còn nhớ chiếc thuyền ấy không?\r\n",
    "Ánh đèn dần tắt… 🌙\n","Một buổi sáng, Hà mở thư và mỉm cười.\n",
    "Gió lùa qua cửa sổ, mang theo hương cốm mới.\n\n"];
  let block="Chương "+(index+1)+"\n";
  let seed=index+1;
  for(let i=0;i<128;i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    block+=lines[seed%lines.length];
  }
  const width=Buffer.byteLength(block);
  let text=block.repeat(Math.floor(bytes/width));
  let remaining=bytes%width;
  for(const character of block) {
    const length=Buffer.byteLength(character);
    if(length>remaining) break;
    text+=character;
    remaining-=length;
  }
  return text+".".repeat(remaining);
}

const ring=()=>({active:1,keys:[{id:1,raw:randomBytes(32)}]});
const keys=keyring({wrapping:ring(),fingerprints:ring()});
const bucket=await loopback();
try {
  for(const kib of [16,64,256,2048]) {
    const plainBytes=kib*1024;
    const bodyBytes=plainBytes+82;
    const seal:number[]=[],put:number[]=[],get:number[]=[],open:number[]=[];
    let cpuUs=0,maxRssBytes=0,getAttempts=0,putAttempts=0,receivedBytes=0,offeredBytes=0;
    const hashes=new Set<string>();
    for(let i=0;i<warmup+samples;i++) {
      const text=chapter(plainBytes,i);
      assert.equal(Buffer.byteLength(text),plainBytes);
      hashes.add(digest(Buffer.from(text)));
      const scope={owner:randomUUID(),chapter:randomUUID(),revision:randomUUID(),object:randomUUID()};
      const path="revisions/"+scope.object;
      const before=bucket.content.usage();
      const cpu=process.cpuUsage();
      const start=performance.now();
      const body=await keys.seal(1,scope,text);
      const sealed=performance.now();
      const hash=digest(body);
      const write=performance.now();
      const result=await bucket.content.createEnvelope(path,body);
      const written=performance.now();
      const read=await bucket.content.getEnvelope(path,body.length);
      const fetched=performance.now();
      assert.ok(read);
      const decoded=await keys.open(1,scope,read,body.length,hash);
      const done=performance.now();
      const spent=process.cpuUsage(cpu);
      assert.ok(result==="created" && body.length===bodyBytes && decoded===text && body.equals(read));
      assert.equal(bucket.objects.size,1);
      bucket.objects.clear();
      if(i<warmup) continue;
      const after=bucket.content.usage();
      getAttempts+=after.getAttempts-before.getAttempts;
      putAttempts+=after.putAttempts-before.putAttempts;
      receivedBytes+=after.receivedBytes-before.receivedBytes;
      offeredBytes+=after.offeredBytes-before.offeredBytes;
      cpuUs+=spent.user+spent.system;
      maxRssBytes=Math.max(maxRssBytes,process.memoryUsage.rss());
      seal.push(sealed-start);
      put.push(written-write);
      get.push(fetched-written);
      open.push(done-fetched);
    }
    assert.equal(hashes.size,warmup+samples);
    assert.ok(getAttempts===samples && putAttempts===samples &&
      receivedBytes===samples*bodyBytes && offeredBytes===samples*bodyBytes);
    console.log("BASELINE_LOOPBACK_V1",JSON.stringify({...environment(),plainBytes,bodyBytes,
      seal:latencyMs(seal),put:latencyMs(put),get:latencyMs(get),open:latencyMs(open),
      getAttempts,putAttempts,retries:getAttempts+putAttempts-2*samples,receivedBytes,offeredBytes,
      cpuUs,maxRssBytes,processPeakKiB:process.resourceUsage().maxRSS}));
  }
} finally {bucket.close();}
