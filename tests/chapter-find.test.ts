import assert from "node:assert/strict";
import test from "node:test";
import { byteOffsetToUtf16,resolveReaderLocator,type ReaderResult } from "../src/modules/reader/contracts.ts";
import { findInVerifiedChapter,parseChapterTerm } from "../src/modules/search/chapter.ts";

const id=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const scope={ownerId:id(1),novelId:id(2),volumeId:id(3),chapterId:id(4)};
function open(text:string):ReaderResult {
  return {...scope,state:"published",revisionId:id(5),text,byteLength:Buffer.byteLength(text)};
}
function find(text:string,q:string) { return findInVerifiedChapter(open(text),scope,q); }
function spans(text:string,q:string) {
  const result=find(text,q);
  assert.ok(result.state==="searched");
  return result.matches.map(({start,end,mode})=>{
    const part=text.slice(byteOffsetToUtf16(text,start),byteOffsetToUtf16(text,end));
    assert.ok(Buffer.from(part).equals(Buffer.from(text).subarray(start,end)));
    return [part,mode];
  });
}

test("find binds original UTF-8 bytes to immutable chapter scope and revision",()=>{
  const text="\ufeff🌙\r\nĐêm đe\u0302m dem\nđêm";
  assert.deepEqual(spans(text,"đêm"),[["Đêm","preserving"],["đe\u0302m","preserving"],["dem","folded"],["đêm","exact"]]);
  const r=find(text,"🌙");
  assert.ok(r.state==="searched");
  assert.deepEqual(r.matches,[{start:3,end:7,mode:"exact"}]);
  assert.equal(resolveReaderLocator({...scope,revisionId:r.revisionId,locatorVersion:1,byteOffset:3},
    {...open(text),revisionId:id(6)},scope).state,"outdated");
  assert.throws(()=>findInVerifiedChapter(open(text),{...scope,ownerId:id(8)},"a"));
  const published=open(text);
  assert.ok(published.state==="published");
  assert.throws(()=>findInVerifiedChapter({...published,byteLength:2},scope,"a"));
  assert.ok(!JSON.stringify(r).includes("🌙") && !("text" in r));
});

test("find uses whole starter-mark units, isolated casing, literal punctuation and spaces",()=>{
  assert.deepEqual(spans("\u0301a\u0306\u0301ắA","a"),[["a\u0306\u0301","folded"],["ắ","folded"],["A","preserving"]]);
  assert.deepEqual(spans("ΟΣ ος","οσ"),[["ΟΣ","preserving"]]);
  assert.deepEqual(spans("İ i\u0307","i"),[["İ","folded"],["i\u0307","folded"]]);
  assert.deepEqual(spans("a%_\\$& %_\\$&"," %_\\$&"),[[" %_\\$&","exact"]]);
  assert.deepEqual(spans("Đđ d","d"),[["Đ","folded"],["đ","folded"],["d","exact"]]);
  assert.deepEqual(spans("😀\r\n😀","😀😀"),[]);
  assert.deepEqual(spans("aaaa","aa"),[["aa","exact"],["aa","exact"],["aa","exact"]]);
  assert.deepEqual(spans("abababaca","ababaca"),[["ababaca","exact"]]);
  assert.deepEqual(spans("a\u0301","á"),[["a\u0301","preserving"]]);
});

test("find rejects malformed queries, unsupported repertoire, ambiguity and invalid bodies",()=>{
  for (const q of ["",null,{},false," ","\r","\u0085","\ud800","\u0301a","\u0301","a"+"\u0300".repeat(33),
    "\u{1fae0}","🌙".repeat(129)]) assert.throws(()=>parseChapterTerm(q));
  assert.equal(parseChapterTerm("🌙".repeat(128)),"🌙".repeat(128));
  assert.throws(()=>find("\ud800","a"));
  assert.throws(()=>find("a".repeat(2097153),"a"));
  assert.equal(find("","a").state,"empty");
  for (const state of ["unavailable","unpublished"] as const)
    assert.deepEqual(findInVerifiedChapter({...scope,state},scope,"x"),{...scope,state});
  assert.equal(find("a".repeat(21)+"\u{1fae0}","a").state,"unsupported");
  assert.equal(find("a".repeat(21)+"\u0301".repeat(33),"a").state,"limit");
  assert.equal(find("\u0301".repeat(1048576),"x").state,"limit");
});

test("find caps overlapping hits and checks the whole 2 MiB budget without returning text",()=>{
  for (const size of [20,21,2097152]) {
    const r=find("a".repeat(size),"a");
    assert.ok(r.state==="searched" && r.matches.length===20 && r.truncated===(size>20));
    assert.equal(r.matches.at(-1)?.end,20);
    assert.ok(Buffer.byteLength(JSON.stringify(r))<=2048);
  }
  const r=find("a".repeat(2097151)+"b","a".repeat(127)+"b");
  assert.ok(r.state==="searched" && !r.truncated);
  assert.deepEqual(r.matches,[{start:2097024,end:2097152,mode:"exact"}]);
});
