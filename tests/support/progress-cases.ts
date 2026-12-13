import assert from "node:assert/strict";
import { progressSession } from "../../src/infrastructure/postgres/progress.ts";
import { decodeProgress, maxVersion, validMark, validVersion } from "../../src/modules/reader/progress.ts";

const text="\ufeff\r\na\u0306🌙";
const source={state:"published" as const,text,byteLength:Buffer.byteLength(text),ownerId:"o",novelId:"n",volumeId:"v",chapterId:"c",revisionId:"r"};
for(const [mark,index] of [[0,0],[3,1],[4,2],[5,3],[6,4],[8,5],[12,7]] as const)
  assert.deepEqual(decodeProgress("current:1:"+mark,text,null).view,{state:"current",byteOffset:mark,index});
for(const raw of [null,1,"current:1:1","current:1:7","current:1:10","current:1:13","older:1:0","older:2147483648","current:0:0"])
  assert.throws(()=>decodeProgress(raw,text,null));
for(const n of [null,-0,-1,0.2,NaN,Infinity,maxVersion+1]) assert.ok(!validVersion(n));
assert.ok(validMark(2097152) && !validMark(2097153));
assert.throws(()=>decodeProgress("saved",text,maxVersion));
assert.equal(decodeProgress("unchanged",text,maxVersion).version,maxVersion);
let calls=0;
const session=progressSession(async (_,expected,mark)=>{
  calls++;
  if(mark!==null) throw new Error();
  return decodeProgress("missing",text,expected);
});
const bind=()=>session.bind({handle:"h",source});
const act=(n:number|null)=>session.act("h",n);
bind();
assert.equal((await act(0)).state,"conflict");
assert.equal((await act(null)).state,"missing");
assert.equal((await act(1)).state,"invalid");
assert.equal((await act(3)).state,"unavailable");
assert.equal((await act(3)).state,"conflict");
const pending=act(null);
const duplicate=act(null);
session.bind();
assert.equal((await pending).state,"unavailable");
assert.equal((await duplicate).state,"unavailable");
assert.equal((await act(null)).state,"unavailable");
assert.equal(calls,3);
bind();
for(let i=3;i<128;i++) assert.equal((await act(null)).state,"missing");
assert.equal((await act(null)).state,"limit");
assert.equal(calls,128);
console.log("PROGRESS_BOUNDS_OK");
