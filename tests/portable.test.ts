import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { decodePortable, encodePortable, importPlan, type PortableNovel } from "../src/modules/library/portable.ts";

const chapter = { chapterId:randomUUID(),position:2,title:"Một",sourceRef:"opaque",text:"\ufeff  Đêm a\u0306\u0301\r\n" };
const volume = { volumeId:randomUUID(),position:2147483647,title:"Tập",chapters:[chapter] };
const novel: PortableNovel = { version:1, language:"vi", packageId:randomUUID(), novelId:randomUUID(),
  title:"Thử",sourceRef:null,volumes:[volume] };
const raw = encodePortable(novel);
function reject(v:unknown) {
  assert.throws(()=>decodePortable(Buffer.from(JSON.stringify(v))),/INVALID_PORTABLE_DOCUMENT/);
}
test("canonical byte identity, nested scope and stable publication tickets",()=>{
  const doc: PortableNovel = { ...novel,volumes:[{ ...volume, chapters:[chapter,
    { ...chapter,chapterId:randomUUID(),position:7,text:"",sourceRef:null },
    { ...chapter,chapterId:randomUUID(),position:8,text:null,sourceRef:null }] }] };
  const bytes = encodePortable(doc);
  assert.deepEqual(decodePortable(bytes),doc);
  assert.ok(encodePortable(decodePortable(bytes)).equals(bytes));
  const steps = importPlan(bytes);
  assert.deepEqual(steps,importPlan(bytes));
  assert.equal(steps.length,5);
  assert.equal(steps[2]?.publication?.requestId,"vi1-"+doc.packageId+"-"+chapter.chapterId);
  assert.equal(steps[3]?.publication?.text,"");
  assert.equal(steps[4]?.publication?.text,null);
});
test("reject duplicate keys, noncanonical encodings, compression, malformed bytes and oversized structures",()=>{
  const source = raw.toString();
  for (const bytes of [Buffer.alloc(0), Buffer.alloc(1048577), Buffer.from([255]),Buffer.from([31,139]),
    Buffer.from("\ufeff"+source), Buffer.from(source+"\n"), Buffer.from("[".repeat(30000)),
    Buffer.from(source.replace('{"version":','{"version":1,"version":')),
    Buffer.from(source.replace('"text":','"text":null,"text":')),
    Buffer.from(source.replace("opaque","\\u006fpaque"))])
    assert.throws(()=>decodePortable(bytes),/INVALID_PORTABLE_DOCUMENT/);
});
test("reject credentials, source fields, wrong language, invalid scope, UUIDs and ancestry collisions",()=>{
  for (const patch of [{ version:2 },{ language:"ja" },{ packageId: "bad" },{ novelId:"bad" },{ ownerId:randomUUID() },
    { sourceText:"" },{ original:null },{ auth:{} },{ key:"" },{ title:"\0" },{ title:"\ud800" },{ title:"  " },
    { sourceRef:"🌙".repeat(513) },{ volumes:[] },{ volumes:[volume,volume] },{ volumes:[{ ...volume,novelId:novel.novelId }] }])
    reject({ ...novel,...patch });
  for (const patch of [{ position:0 },{ position:2147483648 },{ position:1.1 },{ chapterId:null },{ sourceRef:"" },
    { volumeId:volume.volumeId },{ text:undefined },{ text:"\ud800" },{ text:String.fromCodePoint(0x3042) },
    { text:"x".repeat(131073) },{ body:"" },{ objectKey:"" },{ title:"x".repeat(513) }])
    reject({ ...novel,volumes:[{ ...volume,chapters:[{ ...chapter,...patch }] }] });
  for (const patch of [{ chapterId:randomUUID(),sourceRef:null },{ position:3,sourceRef:null },{ position:3,chapterId:randomUUID() }])
    reject({ ...novel,volumes:[{ ...volume,chapters:[chapter,{ ...chapter,...patch }] }] });
});
test("separate scalar, count, decoded and escaped byte ceilings",()=>{
  const make = (n:number,text:string) => ({ ...novel,volumes:[{ ...volume,chapters:Array.from({length:n},(_,i)=>
    ({ ...chapter,chapterId:randomUUID(),position:i+1,sourceRef:null,text })) }] });
  assert.ok(encodePortable(make(4,"x".repeat(131072))).length<1048576);
  assert.equal(importPlan(encodePortable(make(16,""))).length,18);
  reject(make(17,""));
  reject(make(5,"x".repeat(131072)));
  assert.throws(()=>encodePortable(make(2,"\u0001".repeat(131072))),/INVALID_PORTABLE_DOCUMENT/);
  reject({ ...novel,volumes:Array.from({ length:9 },(_,i)=>({ ...volume,volumeId:randomUUID(),position:i+1,chapters:[] })) });
});
