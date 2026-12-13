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
