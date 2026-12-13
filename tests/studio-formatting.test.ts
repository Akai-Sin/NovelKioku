import test from "node:test";
import assert from "node:assert/strict";
import {maxEntries,previewTransform as preview,terminology} from "../src/modules/studio/formatting.ts";
import {displayText} from "../src/modules/studio/editor.ts";
import {MAX_CHAPTER_BYTES} from "../src/shared/revision-values.ts";

test("formatting maps display ranges to exact mixed line endings and scalar boundaries",()=>{
  const prefix="\ufeff🌙  \r\nA\r";
  const original=prefix+"a\u0306\u0301   Việt\t Nam  \n";
  const start=displayText(prefix).length;
  const review=preview(original,start,start+10,"spaces");
  assert.equal(review.result,prefix+"a\u0306\u0301 Việt\t Nam  \n");
  assert.equal(review.count,1);
  assert.equal(review.bytes,Buffer.byteLength(review.result));
  assert.equal(preview("\r\n\r\n\n\nĐêm\r\r\r",0,0,"breaks").result,"\r\n\r\nĐêm\r\r");
  for (const index of [-1,2,1.5,displayText(original).length+1,Infinity])
    assert.throws(()=>preview(original,index,index,"spaces"),/SELECTION/);
  assert.throws(()=>preview(original,3,1,"spaces"));
  assert.throws(()=>preview("\ud800",0,0,"breaks"));
  assert.equal(preview("",0,0,"breaks").count,0);
  assert.equal(preview("Một dòng",0,0,"spaces").count,0);
});

test("terms are case-sensitive literal nonoverlapping substrings with no normalization or expansion",()=>{
  const s="aaAaaa aa Ắ A\u0306\u0301 .* .*";
  assert.equal(preview(s,0,0,"term","aa","X").result,"XAXa X Ắ A\u0306\u0301 .* .*");
  assert.equal(preview(s,0,0,"term","Ắ","á").result,"aaAaaa aa á A\u0306\u0301 .* .*");
  assert.equal(preview(s,0,0,"term",".*","$&$1$$🌙").result,"aaAaaa aa Ắ A\u0306\u0301 $&$1$$🌙 $&$1$$🌙");
  assert.equal(preview("aaaaa",1,4,"term","aa","aaa").result,"aaaaaa");
  assert.equal(preview("Hà Nội",1,4,"term","Hà","Đà").count,0);
  assert.throws(()=>preview(s,0,0,"term","","x"));
  assert.throws(()=>preview(s,0,0,"term","x","x"));
  assert.throws(()=>preview(s,0,0,"spaces","x","y"));
});

test("session terms reject invalid, duplicate, conflicting and excess pairs",()=>{
  const list=terminology();
  for (const bad of [null,{},4,""," a","a ","a\nb","\ufeff","\udfff","x".repeat(65)])
    assert.equal(list.add(bad,"y"),"invalid");
  assert.equal(list.add("x","x"),"invalid");
  for(let i=0;i<maxEntries;i++) assert.equal(list.add("t"+i,"T"+i),"added");
  assert.equal(list.add("t0","T0"),"duplicate");
  assert.equal(list.add("t0","T"),"conflict");
  assert.equal(list.add("khác","Khác"),"full");
  assert.equal(list.get("t0")?.to,"T0");
  assert.ok(list.remove("t0"));
  assert.equal(list.add("khác","Khác"),"added");
  list.clear();
  assert.equal(list.get("khác"),undefined);
});

test("2 MiB exact ceiling, repetitive input, fixed match budget and bounded samples",()=>{
  const max="a".repeat(MAX_CHAPTER_BYTES-1)+"x";
  assert.equal(preview(max,0,0,"term","x","b").bytes,MAX_CHAPTER_BYTES);
  assert.throws(()=>preview(max,0,0,"term","x","Đ"),/SIZE/);
  assert.throws(()=>preview(max+"a",0,0,"spaces"),/SIZE/);
  assert.throws(()=>preview(max,0,0,"term","a","b"),/MATCH_LIMIT/);
  assert.equal(preview(max,0,0,"term","a".repeat(63)+"z","x").count,0);
  const many=preview("a".repeat(4096),0,0,"term","a","🌙".repeat(32));
  assert.equal(many.examples.length,3);
  assert.equal(many.count,4096);
  assert.equal(preview(" ".repeat(MAX_CHAPTER_BYTES),0,0,"spaces").result," ");
});