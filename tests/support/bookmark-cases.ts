import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { bookmarkSession } from "../../src/infrastructure/postgres/bookmarks.ts";
import { decodeBookmarks,validCommand } from "../../src/modules/reader/bookmarks.ts";

const id=randomUUID(),text="\ufeff\r\na\u0306🌙";
const source={state:"published" as const,text,byteLength:Buffer.byteLength(text),ownerId:"o",novelId:"n",volumeId:"v",chapterId:"c",revisionId:"r"};
for(const [byte,index] of [[0,0],[3,1],[4,2],[5,3],[6,4],[8,5],[12,7]] as const)
  assert.deepEqual(decodeBookmarks("current:"+byte,text,"resume"),{state:"current",index});
for(const v of ["1","7","11","13","-0","03","NaN","", "2097153"]) {
  assert.throws(()=>decodeBookmarks("current:"+v,text,"resume"));
  assert.throws(()=>decodeBookmarks("list:"+id+":"+v,text,"list"));
}
for(const v of [null,[],{op:"create",mark:-0},{op:"create",mark:2097153},{op:"list",owner:"x"},{op:"remove",entry:id}])
  assert.equal(validCommand(v),false);
assert.throws(()=>decodeBookmarks("list:"+id+":0,"+id+":3",text,"list"));
assert.throws(()=>decodeBookmarks("list:"+Array.from({length:9},()=>randomUUID()+":0").join(),text,"list"));
assert.deepEqual(decodeBookmarks("current:0","","resume"),{state:"current",index:0});
let calls=0;
const make=()=>bookmarkSession(async(_,command)=>{
  calls++;
  if(command.op==="create") throw new Error();
  if(command.op==="list") return decodeBookmarks("list:"+id+":3",text,"list");
  assert.equal(command.entry,id);
  return {state:"current",index:1};
});
const a=make(),b=make();
for(const s of [a,b]) s.bind({handle:"h",source});
const list={op:"list" as const};
const result=await a.act("h",list);
assert.ok(result.state==="list" && result.items[0]);
const entry=result.items[0].handle;
assert.match(entry,/^[\w-]{32}$/);
assert.ok(!JSON.stringify(result).includes(id));
const jump={op:"resume" as const,entry};
assert.equal((await b.act("h",jump)).state,"unavailable");
assert.equal((await a.act("wrong",jump)).state,"unavailable");
assert.equal((await a.act("h",{op:"create",mark:1})).state,"invalid");
assert.equal(calls,1);
assert.equal((await a.act("h",jump)).state,"current");
const add={op:"create" as const,mark:3};
assert.equal((await a.act("h",add)).state,"unavailable");
assert.equal((await a.act("h",add)).state,"unavailable");
assert.equal(calls,3);
assert.equal((await a.act("h",list)).state,"list");
assert.equal((await a.act("h",jump)).state,"unavailable");
const pending=a.act("h",list),parallel=a.act("h",list);
a.bind();
assert.equal((await pending).state,"unavailable");
assert.equal((await parallel).state,"unavailable");
assert.equal((await a.act("h",list)).state,"unavailable");
assert.equal(calls,5);
a.bind({handle:"new",source});
for(let i=5;i<128;i++) assert.equal((await a.act("new",list)).state,"list");
assert.equal((await a.act("new",list)).state,"limit");
assert.equal(calls,128);
console.log("BOOKMARK_SESSION_OK");
