import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { decodeHistory } from "../../src/infrastructure/postgres/history.ts";
import { decodeHead } from "../../src/infrastructure/postgres/chapter-head.ts";

const scope={ownerId:randomUUID(),novelId:randomUUID(),volumeId:randomUUID(),chapterId:randomUUID()};
const head={owner_id:scope.ownerId,chapter_id:scope.chapterId,revision:randomUUID(),object_id:randomUUID(),
  request_id:"first",parent:null,kek:1,mac:1,bytes:2097234,format:1,conflict:false,
  fingerprint:"a".repeat(64),digest:"b".repeat(64)};
const frame={...scope,head};
const decode=(value:unknown)=>decodeHead(Buffer.from(JSON.stringify(value)),scope);
assert.deepEqual(decode(frame),head);
assert.equal(decode(null),"unavailable");
assert.equal(decode({...scope,head:null}),"unpublished");
for (const key of Object.keys(scope)) assert.throws(()=>decode({...frame,[key]:randomUUID()}));
for (const change of [{bytes:2097235},{bytes:81},{digest:null},{digest:""},{digest:undefined},
  {conflict:true},{owner_id:randomUUID()},{chapter_id:randomUUID()},{object_id:head.revision},
  {parent:head.revision},{kek:0},{mac:0},{request_id:" "},{fingerprint:"invalid"},{extra:1}])
  assert.throws(()=>decode({...scope,head:{...head,...change}}));
for (const bytes of [Buffer.alloc(2049,32),Buffer.from([255]),Buffer.from("[]")])
  assert.throws(()=>decodeHead(bytes,scope));
console.log("CHAPTER_HEAD_BOUNDS_OK");

const choice={novelId:scope.novelId,volumeId:scope.volumeId,chapterId:scope.chapterId,revisionId:head.revision};
const inspect=(value:unknown)=>decodeHistory(Buffer.from(JSON.stringify(value)),scope,choice);
assert.equal(inspect([1,frame])?.kind,"selected");
for (const bad of [[1,frame,0],[Number.MAX_SAFE_INTEGER+1,frame],[2,frame],
  [1,{...frame,head:{...head,revision:randomUUID()}}],[1,{...frame,head:{...head,bytes:81}}]])
  assert.throws(()=>inspect(bad));
assert.throws(()=>decodeHistory(Buffer.alloc(2049),scope,choice));
assert.throws(()=>decodeHistory(Buffer.alloc(4097),scope,{novelId:scope.novelId,volumeId:scope.volumeId,
  chapterId:scope.chapterId,pageSize:20,before:null}));
