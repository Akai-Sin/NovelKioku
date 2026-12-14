import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { presentation } from "../../src/infrastructure/postgres/presentation.ts";
import type { CatalogListQuery, CatalogPage, NovelMetadata } from "../../src/modules/library/catalog-contracts.ts";

const ownerId=randomUUID(), novelId=randomUUID(), volumeId=randomUUID();
const novel: NovelMetadata={ ownerId,novelId,title:"Đêm",sourceRef:"https://example.invalid/" };
const root: CatalogPage={ rows:[novel],next:{ operation:"listNovels",after:novelId } };
const part={ ownerId,novelId,volumeId,title:"Tập",position:42 };
const child={ ...part,chapterId:randomUUID(),sourceRef:null,title:"Chương",position:2147483647 };
let reads=0;
const session=presentation(async q=>{
  reads++;
  if (q.operation==="listNovels") return q.cursor ? {rows:[],next:null} : root;
  if (q.operation==="listVolumes") return {rows:[part],next:null};
  return { rows:[child],next:null };
},ownerId,1);
const home=await session.load(null);
const open=home?.items[0]?.open;
assert.ok(open && home.next);
assert.ok(!JSON.stringify(home).includes(ownerId) && !JSON.stringify(home).includes(novelId) &&
  !JSON.stringify(home).includes("example.invalid"));
const volumes=await session.load(open);
const chapters=volumes?.items[0]?.open;
assert.ok(chapters);
assert.deepEqual(await session.load(chapters),{kind:"chapters",items:[{title:"Chương",position:2147483647,open:null}],next:null});
assert.deepEqual((await session.load(home.next))?.items,[]);
for (const h of ["",ownerId,open+"x"]) await assert.rejects(session.load(h),/LIST_UNAVAILABLE/);
session.reset();
await assert.rejects(session.load(open),/LIST_UNAVAILABLE/);
assert.equal(reads,4);
assert.throws(()=>presentation(async()=>root,ownerId,51));
for (const bad of [
  { ...root,rows:[novel,novel] },{ ...root,rows:[{ ...novel,ownerId:randomUUID() }] },
  { ...root,rows:[{ ...novel,body:"x" }] },{ ...root, next:{ operation:"listNovels",after:randomUUID() } as const },
  { ...root,next:{operation:"listVolumes",novelId,after:1} as const },
]) await assert.rejects(presentation(async()=>bad,ownerId,1).load(null),{message:"LIST_UNAVAILABLE"});
for (const missing of [null,{ rows:[{ ...part,novelId:randomUUID() }],next:null }]) {
  const scope=presentation(async (q:CatalogListQuery)=>q.operation==="listNovels" ? root : missing,ownerId,1);
  const handle=(await scope.load(null))?.items[0]?.open;
  assert.ok(handle);
  if (missing===null) assert.equal(await scope.load(handle),null);
  else await assert.rejects(scope.load(handle),/LIST_UNAVAILABLE/);
}
let release: ((page:CatalogPage)=>void)|undefined;
const delayed=presentation(async()=>new Promise<CatalogPage>(resolve=>{release=resolve;}),ownerId,1);
const pending=delayed.load(null);
delayed.reset();
release?.(root);
await assert.rejects(pending,/LIST_UNAVAILABLE/);
console.log("PRIVATE_SHELF_PROJECTION_OK");


// Reader handles never carry raw selection IDs and expire on listing changes.
const revisionId=randomUUID();
const selected={ownerId,novelId,volumeId,chapterId:child.chapterId};
let intents=0, mode="ready";
const deferred=Promise.withResolvers<void>();
const make=()=>presentation(async q=>{
  if (q.operation==="listNovels") return root;
  if (q.operation==="listVolumes") return {rows:[part],next:null};
  return {rows:[child],next:null};
},ownerId,1,async selection=>{
  intents++;
  assert.deepEqual(selection,{novelId,volumeId,chapterId:child.chapterId});
  if(mode==="hold") await deferred.promise;
  if(mode==="missing") return {...selected,state:"unavailable"};
  const text=mode==="limit" ? "\u0001".repeat(2097152) : "\ufeffĐêm\r\na\u0306\u0301🌙";
  return {...selected,state:"published",chapterId:mode==="wrong"?randomUUID():child.chapterId,
    revisionId,text,byteLength:Buffer.byteLength(text)};
});
async function choice(s:ReturnType<typeof make>) {
  const next=async (id:string|null)=>{
    const handle=(await s.load(id))?.items[0]?.open;
    assert.ok(handle);
    return handle;
  };
  return next(await next(await next(null)));
}
const left=make(),right=make();
const handle=await choice(left);
await choice(right);
for(const bad of ["",ownerId,child.chapterId,revisionId,handle+"x"])
  await assert.rejects(left.open(bad),/READ_FAILED/);
await assert.rejects(right.open(handle),/READ_FAILED/);
assert.equal(intents,0);
const published=await left.open(handle);
assert.ok(published.state==="published" && published.revision!==revisionId);
assert.deepEqual(Object.keys(published).sort(),["revision","state","text"]);
assert.deepEqual(await left.open(handle),published);
mode="wrong";
await assert.rejects(left.open(handle),/READ_FAILED/);
mode="missing";
assert.deepEqual(await left.open(handle),{state:"unavailable"});
mode="limit";
const expanded=await left.open(handle);
assert.ok(expanded.state==="published" && expanded.text.length===2097152 &&
  left.usage().maxViewBytes>6*2097152 && left.usage().maxViewBytes<=6*2097152+128);
mode="hold";
const one=left.open(handle),two=left.open(handle);
await assert.rejects(left.open(handle),/READ_FAILED/);
assert.equal(left.usage().active,2);
await left.load(null);
await assert.rejects(left.open(handle),/READ_FAILED/);
deferred.resolve();
await Promise.all([one,two].map(p=>assert.rejects(p,/READ_FAILED/)));
assert.equal(left.usage().active,0);
const renewed=await choice(left);
left.reset();
await assert.rejects(left.open(renewed),/READ_FAILED/);
assert.equal(intents,7);
console.log("READING_HANDLES_OK",left.usage().maxViewBytes);


// Cursor and result handles live for one search page and one server session.
const wait=Promise.withResolvers<void>();
let searches=0;
const scopeSearch=presentation(async q=>q.operation==="listNovels"?root:{rows:[part],next:null},
  ownerId,1,async()=>({...selected,state:"published",text:"🌙a\u0306\u0301aaa",revisionId,byteLength:12}),
  ()=>{},async q=>{
    searches++;
    if (searches===1) await wait.promise;
    if (q.query==="missing") return {state:"unavailable"};
    const hit={novelId,volumeId:null,chapterId:null,rank:0 as const};
    return {state:"available",rows:[{...hit,ownerId,title:"Đêm"}],
      next:{...hit,kind:"novel",query:q.query,scopeNovelId:null,scopeVolumeId:null}};
  });
await scopeSearch.load(null);
const query=(term:string,after:string|null=null)=>scopeSearch.titles("novel",term,false,after);
const old=query("dem");
const latest=await query("đêm");
wait.resolve();
assert.equal((await old).state,"unavailable");
assert.ok(latest.state==="ready" && latest.next && latest.items[0]?.open);
assert.ok(!JSON.stringify(latest).includes(novelId));
assert.equal((await query("khác",latest.next)).state,"invalid");
assert.equal((await query("đêm",latest.next)).state,"invalid");
await assert.rejects(scopeSearch.load(latest.items[0].open),/LIST_UNAVAILABLE/);
assert.equal(searches,2);
await scopeSearch.load(null);
assert.equal((await query("\u0301")).state,"invalid");
assert.equal((await query("missing")).state,"unavailable");
const findSession=presentation(async q=>q.operation==="listNovels"?root:
  q.operation==="listVolumes"?{rows:[part],next:null}:{rows:[child],next:null},
  ownerId,1,async()=>({...selected,state:"published",text:"🌙a\u0306\u0301aaa",revisionId,byteLength:12}),()=>{});
const key=await choice(findSession);
const a=await findSession.open(key);
assert.ok(a.state==="published");
assert.deepEqual(await findSession.find(a.revision,"aa"),{state:"ready",revision:a.revision,truncated:false,
  spans:[{start:2,end:6},{start:5,end:7},{start:6,end:8}]});
assert.equal((await findSession.find(a.revision,"\u0301")).state,"invalid");
const b=await findSession.open(key);
assert.ok(b.state==="published" && b.revision!==a.revision);
assert.equal((await findSession.find(a.revision,"a")).state,"stale");
findSession.reset();
assert.equal((await findSession.find(b.revision,"a")).state,"stale");
console.log("SEARCH_HANDLES_OK");
