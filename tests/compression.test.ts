import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync,zstdCompressSync } from "node:zlib";
import { checksum,codecs,experiment,pack,unpack,utf8 } from "./support/compression.ts";
import { MAX_CHAPTER_BYTES as limit } from "../src/shared/revision-values.ts";

for(const codec of codecs) {
  test(codec+" experiment preserves empty, tiny and exact Vietnamese bytes",async()=>{
    const box=await experiment();
    for(const text of ["","a","Đ","\ufeffMưa 🌙\r\nắ a\u0306\u0301\n","Đ".repeat(limit/2)]) {
      const input=Buffer.from(text);
      const packed=pack(codec,input);
      const {body,hash}=await box.seal(codec,"one",input.length,packed);
      assert.equal(body.length,packed.length+82);
      const result=await box.open("one",body,hash);
      assert.ok(result.text===text && result.bytes.equals(input));
    }
  });
  test(codec+" rejects tampered headers, untrusted scope, wrong length and invalid UTF-8",async()=>{
    const box=await experiment();
    const input=Buffer.from("Gió");
    const packed=pack(codec,input);
    const {body,hash}=await box.seal(codec,"one",input.length,packed);
    await assert.rejects(box.open("two",body,hash),{name:"OperationError"});
    for(const position of [5,9,14,body.length-1]) {
      const altered=Buffer.from(body);
      altered[position]=position===5?(codecs.indexOf(codec)+1)%3:altered.readUInt8(position)^1;
      await assert.rejects(box.open("one",altered,hash),/INVALID_SAMPLE/);
      await assert.rejects(box.open("one",altered,checksum(altered)),{name:"OperationError"});
    }
    for(const length of [0,input.length-1,input.length+1]) {
      const wrong=await box.seal(codec,"one",length,packed);
      await assert.rejects(box.open("one",wrong.body,wrong.hash));
    }
    assert.throws(()=>pack(codec,Buffer.alloc(limit+1)),/INVALID_SAMPLE/);
    assert.throws(()=>unpack(codec,packed,limit+1),/INVALID_SAMPLE/);
    assert.throws(()=>unpack(codec,Buffer.alloc(limit+65537),limit),/INVALID_SAMPLE/);
    assert.throws(()=>unpack(codec,packed.subarray(0,-1),input.length));
    const invalid=Buffer.from([0xc3,0x28]);
    assert.throws(()=>utf8(invalid));
    const bad=await box.seal(codec,"one",invalid.length,pack(codec,invalid));
    await assert.rejects(box.open("one",bad.body,bad.hash),TypeError);
  });
}

test("bounded native decoders stop expanding before returning excess output",()=>{
  for(const codec of ["gzip","zstd"] as const) {
    const input=Buffer.alloc(limit+1,65);
    const bomb=codec==="gzip"?gzipSync(input):zstdCompressSync(input);
    for(const declared of [64,limit]) assert.throws(()=>unpack(codec,bomb,declared),{code:"ERR_BUFFER_TOO_LARGE"});
    const damaged=pack(codec,Buffer.alloc(1024,65));
    damaged[damaged.length-1]=damaged.readUInt8(damaged.length-1)^1;
    assert.throws(()=>unpack(codec,damaged,1024));
    assert.throws(()=>unpack(codec,Buffer.from("bad frame"),32));
  }
});
