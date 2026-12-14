import { timing } from "../../scripts/recovery/timing.ts";
import { retentionDrill } from "../../scripts/recovery/retention.ts";
import { runCases } from "./run-cases.ts";
import { generationCases } from "./generation-cases.ts";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { capture, limits, recover } from "../../scripts/recovery/archive.ts";
import { validate, type Catalog } from "../../scripts/recovery/catalog.ts";
import { digest, keyring } from "../../src/infrastructure/postgres/envelope.ts";

const offline = randomBytes(32), owner = randomUUID(), chapter = randomUUID(), object = randomUUID();
const ticket = {owner,library:randomUUID(),generation:1,backup:randomUUID()};
const ring = () => ({active:2,keys:[1,2].map(id => ({id,raw:randomBytes(32)}))});
const config = {wrapping:ring(),fingerprints:ring()};
const keys = keyring(config);
const revision = randomUUID(), text = "\ufeffChữ ắ\r\n";
const bytes = await keys.seal(1,{owner,chapter,revision,object},text);
const fingerprint = await keys.fingerprint(1,owner,chapter,"a",null,text);
const base = {owner_id:owner,novel_id:randomUUID(),title:"Thử"};
const volume = {...base,volume_id:randomUUID(),position:1};
const request = {owner_id:owner,chapter_id:chapter,revision,object_id:object,parent:null,request_id:"a",
  kek:1,mac:1,bytes:bytes.length,format:1,conflict:false,fingerprint};
const catalog: Catalog = {
  novels:[{...base,created_at:"2026-12-12T01:02:03+00:00",source_ref:null,cover_object_id:null}],
  volumes:[volume],chapters:[{...volume,chapter_id:chapter,current_revision_id:null,source_ref:null}],
  requests:[request],commits:[{owner_id:owner,chapter_id:chapter,revision,digest:digest(bytes),seq:1}],
  counts:[1,1,1,1,1],heads:[revision],unsupported:false,
};
const read = async () => bytes;
await runCases(ticket,catalog,config,offline,bytes);
const sealed = await capture(ticket,catalog,config,offline,read);
const restored = await recover(ticket,sealed,offline,new Set());
assert.deepEqual(restored.catalog,catalog);
assert.ok(restored.objects.get("revisions/"+object)?.equals(bytes));
assert.ok(!sealed.manifest.includes(Buffer.from(text)) && !sealed.packet.includes(offline));
for (const change of [{generation:2},{owner:randomUUID()},{library:randomUUID()},{backup:randomUUID()},{version:1}])
  await assert.rejects(recover({...ticket,...change},sealed,offline,new Set()));
for (const key of [randomBytes(32),Buffer.alloc(0)]) await assert.rejects(recover(ticket,sealed,key,new Set()));
await assert.rejects(recover(ticket,sealed,offline,new Set([ticket.backup])));
for (const field of ["packet","manifest"] as const) {
  const body = sealed[field];
  const damaged = Buffer.from(body);
  damaged[14] = damaged.readUInt8(14)^1;
  for (const value of [damaged,body.subarray(0,-1),Buffer.alloc(limits[field]+1)]) {
    await assert.rejects(recover(ticket,{...sealed,[field]:value},offline,new Set()));
  }
}
const different = await capture(ticket,catalog,config,randomBytes(32),read);
await assert.rejects(recover(ticket,{...sealed,manifest:different.manifest},offline,new Set()));
for (const mutation of [
  {unsupported:true},{heads:[null]},{counts:[1,1,1,2,1]},{requests:[]},{commits:[]},
  {chapters:[{...catalog.chapters[0],current_revision_id:revision}]},
  {commits:[{...catalog.commits[0],seq:2}]},{requests:Array(65).fill(request)},
  {requests:[request,{...request,revision:randomUUID(),request_id:"b"}],counts:[1,1,1,2,1]},
  ...[{object_id:"../x"},{owner_id:randomUUID()},{format:2},{bytes:2097235},{parent:revision},
    {conflict:true},{kek:0},{mac:4294967296}].map(change => ({requests:[{...request,...change}]})),
]) assert.throws(() => validate({...catalog,...mutation},owner));
const many = Array.from({length:5},(_,i) => ({...request,request_id:String(i),object_id:randomUUID(),
  revision:randomUUID(),bytes:2097234}));
assert.throws(() => validate({...catalog,requests:many,counts:[1,1,1,5,1]},owner));
for (const field of ["wrapping","fingerprints"] as const) {
  await assert.rejects(capture(ticket,catalog,{...config,[field]:{active:2,keys:config[field].keys.slice(1)}},
    offline,async () => {throw new Error("unexpected IO");}),/RECOVERY_REJECTED/);
  await assert.rejects(capture(ticket,catalog,{...config,[field]:ring()},offline,read));
}
await assert.rejects(capture(ticket,catalog,config,offline,async () => null));
for (const broken of [Buffer.alloc(bytes.length),bytes.subarray(0,-1)]) {
  await assert.rejects(capture(ticket,catalog,config,offline,async () => broken));
}
const unfinished = {...catalog,commits:[],heads:[null],counts:[1,1,1,1,0]};
await assert.rejects(capture(ticket,unfinished,config,offline,async () => Buffer.alloc(bytes.length)));
const absent = await capture(ticket,unfinished,config,offline,async () => null);
assert.equal((await recover(ticket,absent,offline,new Set())).objects.size,0);
console.log("INDEPENDENT_PREFLIGHT_OK");

const location={owner_id:owner,chapter_id:chapter,revision,byte_offset:3,row_version:2147483647,
  locator_version:1,saved_at:"2026-12-13T01:02:03.001+00:00"};
const extended={...catalog,counts:[...catalog.counts,1],progress:[location]};
const archive2=await capture(ticket,extended,config,offline,read);
assert.deepEqual((await recover(ticket,archive2,offline,new Set())).catalog,extended);
const corrupt=Buffer.from(archive2.manifest);
corrupt[30]=corrupt.readUInt8(30)^1;
await assert.rejects(recover(ticket,{...archive2,manifest:corrupt},offline,new Set()));
for(const change of [{owner_id:randomUUID()},{chapter_id:randomUUID()},{revision:randomUUID()},
  {byte_offset:1},{byte_offset:bytes.length},{byte_offset:-1},{row_version:0},{row_version:2147483648},
  {saved_at:"2026-02-31T01:02:03+00:00"},{locator_version:2},{excerpt:"x"}])
  await assert.rejects(capture(ticket,{...extended,progress:[{...location,...change}]},config,offline,read));
await assert.rejects(capture(ticket,{...extended,progress:Array(65).fill(location),counts:[...catalog.counts,65]},config,offline,read));
await assert.rejects(capture(ticket,{...unfinished,progress:[location],counts:[...unfinished.counts,1]},config,offline,read));

const bookmark={owner_id:owner,chapter_id:chapter,revision,bookmark_id:randomUUID(),
  locator_version:1,byte_offset:3,saved_at:location.saved_at};
const marked={...extended,bookmarks:[bookmark],counts:[...extended.counts,1]};
const v3=await capture(ticket,marked,config,offline,read);
assert.deepEqual((await recover(ticket,v3,offline,new Set())).catalog,marked);
const damaged=Buffer.from(v3.manifest);
damaged[30]=damaged.readUInt8(30)^1;
await assert.rejects(recover(ticket,{...v3,manifest:damaged},offline,new Set()));
for(const change of [{owner_id:randomUUID()},{chapter_id:randomUUID()},{revision:randomUUID()},
  {bookmark_id:"invalid"},{byte_offset:1},{byte_offset:bytes.length},{byte_offset:-1},
  {saved_at:"yesterday"},{locator_version:2},{label:"x"}])
  await assert.rejects(capture(ticket,{...marked,bookmarks:[{...bookmark,...change}]},config,offline,read));
for(const extra of [{...bookmark,bookmark_id:randomUUID()},{...bookmark,byte_offset:0}])
  assert.throws(()=>validate({...marked,bookmarks:[bookmark,extra],counts:[...extended.counts,2]},owner));
assert.throws(()=>validate({...marked,commits:[],heads:[null],counts:[1,1,1,1,0,0,1],progress:[]},owner));
assert.throws(()=>validate({...catalog,bookmarks:[]},owner));
assert.throws(()=>validate({...marked,bookmarks:Array(65).fill(bookmark),counts:[...extended.counts,65]},owner));


const intent={owner_id:owner,chapter_id:chapter,draft_id:randomUUID(),request_id:randomUUID(),
  expected:0,base:revision,kek:1,mac:1,object_id:randomUUID()};
const candidate=await keys.seal(1,intent,text);
const draft={...intent,state:"saved",fingerprint:await keys.draftProof(intent,text),
  digest:digest(candidate),reserved_at:location.saved_at,bytes:candidate.length};
const v4catalog={...marked,drafts:[draft],counts:[...marked.counts,1]};
const objectsFor=(body:Buffer)=>async(path:string)=>path.startsWith("drafts/")?body:bytes;
const v4=await capture(ticket,v4catalog,config,offline,objectsFor(candidate));
await generationCases(ticket,offline,[sealed,archive2,v3,v4],value=>
  capture(value,v4catalog,config,offline,objectsFor(candidate)));
const clock=[140,151,170,201,220,250];
assert.deepEqual(timing("100,120","130",clock),{samples:1,snapshotAgeMs:30,newestGapMs:20,newestAgeMs:10,
  setupMs:10,receiveMs:11,identityMs:19,failedAttemptsMs:31,cleanStageMs:19,validationMs:30,
  restoreMs:110,endToEndMs:120});
for (const sample of ["100,99","100,131","100,120,130","100,NaN",undefined])
  assert.throws(()=>timing(sample,"130",clock),/RECOVERY_REJECTED/);
assert.throws(()=>timing("100,120","130",[140,150,160,200,199,250]),/RECOVERY_REJECTED/);
const unpacked=await recover(ticket,v4,offline,new Set());
assert.deepEqual(unpacked.catalog,v4catalog);
await retentionDrill(owner,unpacked,"synthetic-only","interrupt");
await retentionDrill(owner,unpacked,"synthetic-only","conflict");
await retentionDrill(owner,unpacked,"synthetic-only");
assert.ok(unpacked.objects.get("drafts/"+draft.object_id)?.equals(candidate));
const altered=Buffer.from(v4.manifest);
altered[32]=altered.readUInt8(32)^1;
await assert.rejects(recover(ticket,{...v4,manifest:altered},offline,new Set()));
for (const change of [{state:"conflict"},{state:"pending"},{base:null},{base:randomUUID()},
  {expected:1},{expected:2147483647},{reserved_at:"2026-02-31T00:00:00+00:00"},
  {draft_id:randomUUID()},{owner_id:randomUUID()},{object_id:object},{request_id:randomUUID()},
  {bytes:81},{mac:2},{kek:3},{digest:"a".repeat(64)},{fingerprint:"a".repeat(64)},{body:text}]) {
  await assert.rejects(capture(ticket,{...v4catalog,drafts:[{...draft,...change}]},config,offline,objectsFor(candidate)));
}
const broken=Buffer.from(candidate);
broken[70]=broken.readUInt8(70)^1;
for (const other of [bytes,broken,await keys.seal(1,{...intent,object_id:randomUUID()},text)]) {
  await assert.rejects(capture(ticket,{...v4catalog,drafts:[{...draft,digest:digest(other)}]},
    config,offline,objectsFor(other)));
}
await assert.rejects(keys.open(1,{owner,chapter,revision,object},candidate,candidate.length,digest(candidate)));
await assert.rejects(capture(ticket,v4catalog,config,offline,async path=>path.startsWith("drafts/")?null:bytes));
const pendingDraft={...draft,state:"pending",digest:null};
for (const [n,size] of [[64,82],[4,2097234]] as const) {
  const drafts=Array.from({length:n},()=>({...pendingDraft,request_id:randomUUID(),object_id:randomUUID(),bytes:size}));
  assert.throws(()=>validate({...v4catalog,drafts,counts:[...marked.counts,n]},owner));
}
console.log("DRAFT_ARCHIVE_V4_OK");


// Construct a correctly authenticated NKDE body containing an invalid UTF-8 scalar.
const raw=config.wrapping.keys[0]?.raw;
assert.ok(raw);
const kek=await crypto.subtle.importKey("raw",raw,"AES-KW",false,["wrapKey"]);
const dek=await crypto.subtle.generateKey({name:"AES-GCM",length:256},true,["encrypt"]);
const iv=randomBytes(12);
const header=Buffer.concat([Buffer.from("4e4b444501010000000100000001","hex"),iv,
  Buffer.from(await crypto.subtle.wrapKey("raw",dek,kek,"AES-KW"))]);
const uid=(value:string)=>Buffer.from(value.replaceAll("-",""),"hex");
const additionalData=Buffer.concat([Buffer.from("NKDE/v1/draft-utf8\0"),
  ...[owner,chapter,intent.draft_id,intent.request_id,revision].map(uid),
  Buffer.from("000000000000000100000001","hex"),uid(intent.object_id),header]);
async function authenticatedByte(value:number) {
  return Buffer.concat([header,Buffer.from(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData},
    dek,new Uint8Array([value])))]);
}
const invalidBody=await authenticatedByte(255);
await assert.rejects(keys.open(1,intent,invalidBody,83,digest(invalidBody)),/INVALID_ENVELOPE/);
