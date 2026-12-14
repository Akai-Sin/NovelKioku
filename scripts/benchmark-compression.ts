import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes,randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { keyring,overhead } from "../src/infrastructure/postgres/envelope.ts";
import { environment,latencyMs,samples,warmup } from "../tests/support/baseline.ts";
import { chapter } from "../tests/support/benchmark-chapter.ts";
import { codecs,experiment,pack,utf8,type Codec } from "../tests/support/compression.ts";

const sizes=[16,64,256,2048];
const corpora=["v1","varied","noise"];
function fixture(kind:string,length:number,index:number) {
  if(kind==="v1") return chapter(length,index);
  let seed=0xace12345^index;
  const next=()=>{
    seed^=seed<<13; seed^=seed>>>17; seed^=seed<<5;
    return seed>>>0;
  };
  if(kind==="noise") {
    const data=Buffer.alloc(length);
    for(let i=0;i<length;i+=4) data.writeUInt32LE(next(),i);
    return data.toString("base64url").slice(0,length);
  }
  const out=Buffer.alloc(length,46);
  let offset=out.write("\ufeffChương "+(index+1)+" — a\u0306\u0301 🌙\r\n");
  const pick=(words:string[])=>words[next()%words.length];
  const who=["An","Hà","Minh","Người đưa thư","Cô bé","Ông lão","Bác lái đò","Chị Mai"];
  const action=["đọc thư","đợi chuyến tàu","gặp bạn cũ","nghe tiếng mưa","mở cửa","vẽ tranh","đi bộ"];
  const place=["ở phố cổ","trên cầu","bên hồ","gần sân ga","trước hiên","dưới tán cây","bên bờ sông"];
  while(offset<length) {
    const line=pick(who)+" "+pick(action)+" "+pick(place)+" lúc "+next()%24+" giờ "+next()%60+" phút.\r\n";
    const count=out.write(line,offset);
    if(!count) break;
    offset+=count;
  }
  return utf8(out);
}

async function run(kind:string,kib:number,codec:Codec) {
  const box=await experiment();
  const ring=()=>({active:1,keys:[{id:1,raw:randomBytes(32)}]});
  const keys=keyring({wrapping:ring(),fingerprints:ring()});
  const input=kib*1024;
  const encode:number[]=[],decode:number[]=[],write:number[]=[],read:number[]=[];
  let output=0,cpuUs=0,maxRss=0;
  for(let i=0;i<warmup+samples;i++) {
    const text=fixture(kind,input,i);
    const original=Buffer.from(text);
    assert.equal(original.length,input);
    const owner=randomUUID(),id=randomUUID();
    const scope=[owner,id,randomUUID(),randomUUID()].join("/");
    const cpu=process.cpuUsage();
    const start=performance.now();
    const proof=await keys.fingerprint(1,owner,id,"synthetic",null,text);
    const ready=performance.now();
    const packed=pack(codec,original);
    const compressed=performance.now();
    const {body,hash}=await box.seal(codec,scope,input,packed);
    const sealed=performance.now();
    const restored=await box.open(scope,body,hash);
    const verified=await keys.fingerprint(1,owner,id,"synthetic",null,restored.text);
    const end=performance.now();
    const spent=process.cpuUsage(cpu);
    assert.ok(body.length===packed.length+overhead && original.equals(restored.bytes) &&
      restored.text===text && proof===verified);
    if(i<warmup) continue;
    encode.push(compressed-ready);
    decode.push(restored.decodeMs);
    write.push(sealed-start);
    read.push(end-sealed);
    output+=packed.length;
    cpuUs+=spent.user+spent.system;
    maxRss=Math.max(maxRss,process.memoryUsage.rss());
  }
  const raw=input*samples;
  console.log("COMPRESSION_V1",JSON.stringify({...environment(),kind,kib,codec,raw,output,
    ratio:output/raw,stored:output+samples*overhead,saved:raw-output,
    encode:latencyMs(encode),decode:latencyMs(decode),write:latencyMs(write),read:latencyMs(read),
    cpuUs,maxRss,peakKiB:process.resourceUsage().maxRSS}));
}

const [kind,size,codec]=process.argv.slice(2);
if(kind===undefined) {
  const edge=["","Đ","\ufeffChào a\u0306\u0301 🌙\r\n"].map(text=>{
    const bytes=Buffer.from(text);
    return {input:bytes.length,packed:codecs.map(c=>pack(c,bytes).length)};
  });
  console.log("CODECS_OK",JSON.stringify({...environment(),zlib:process.versions.zlib,zstd:process.versions.zstd,edge}));
  for(const corpus of corpora) for(const kib of sizes) for(const algorithm of codecs) {
    const result=spawnSync(process.execPath,["--conditions=react-server","--max-old-space-size=256",
      fileURLToPath(import.meta.url),corpus,String(kib),algorithm],{encoding:"utf8",timeout:30000,maxBuffer:8192});
    assert.ok(result.status===0 && result.stdout.startsWith("COMPRESSION_V1 "),
      "Benchmark failed for "+[corpus,kib,algorithm].join("/"));
    process.stdout.write(result.stdout);
  }
} else {
  assert.ok(corpora.includes(kind) && sizes.includes(Number(size)));
  const algorithm=codecs.find(c=>c===codec);
  assert.ok(algorithm);
  await run(kind,Number(size),algorithm);
}
