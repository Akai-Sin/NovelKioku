import { seedProgress } from "./verify-progress.ts";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createCatalogOrganizer, createLibrarySession, createCatalogWriter, createChapterServer, createPortableServer } from "../../src/infrastructure/server.ts";
import { importVietnamese } from "../../src/infrastructure/postgres/portable.ts";
import { digest, type Configuration } from "../../src/infrastructure/postgres/envelope.ts";
import type { AuthConfig } from "../../src/infrastructure/postgres/session.ts";
import { encodePortable, importPlan, type PortableNovel } from "../../src/modules/library/portable.ts";
import { synthetic, type loopback } from "../../tests/support/r2-loopback.ts";
import { check, type Catalog } from "./catalog.ts";
import { snapshot } from "./operator.ts";

const id = (n:number) => "00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const novelId = id(661), volumeId = id(662), chapterId = id(663);
const initial = "Đầu tiên.", latest = "Phiên bản mới.";
const pending = "Bản đang chờ.";
function sample(first=initial,last:string|null=null,packageId=id(660)): PortableNovel {
  return { version:1, language:"vi", packageId, novelId, title:"Thử nghiệm 🌙", sourceRef:"opaque:66",
    volumes:[{ volumeId,position:7,title:"Tập một",chapters:[
      first,"\ufeff  Đêm a\u0306\u0301 🌙\r\n\t", "", "Dòng cuối.\n", last,
    ].map((text,i)=>({ chapterId:id(663+i),position:1+i*3,title:"Chương "+(i+1),
      sourceRef:i===1 ? "https://example.invalid/provenance" : null,text })) },
    {volumeId:id(668),position:2147483647,title:"Tập trống",chapters:[]}] };
}
const finalBytes = () => encodePortable(sample(latest,null,id(669)));
const review = (bytes:Buffer) => ({ vietnameseOnly:true as const,sha256:digest(bytes) });
type Stack = {
  sql:(s:string)=>string; auth:AuthConfig; token:string; owner:string; encryption:Configuration;
  bucket:Awaited<ReturnType<typeof loopback>>;
};
type Session = ReturnType<typeof open>;

function open({ sql, auth, owner, encryption }:Stack) {
  const db = () => ({ host:"127.0.0.1",port:54322,database:"postgres",password:randomBytes(32).toString("hex") });
  const database=db(), reader=db(), writer=db();
  sql(`BEGIN;
    CREATE ROLE nk_server LOGIN NOINHERIT PASSWORD '${database.password}';
    GRANT nk_publisher TO nk_server;
    CREATE ROLE nk_reader LOGIN NOINHERIT PASSWORD '${reader.password}';
    GRANT nk_catalog_call TO nk_reader WITH INHERIT FALSE, SET TRUE;
    CREATE ROLE nk_catalog_writer LOGIN NOINHERIT PASSWORD '${writer.password}';
    GRANT nk_edit_call TO nk_catalog_writer WITH INHERIT FALSE, SET TRUE;
    COMMIT;`);
  const config = { auth,admittedOwner:owner,encryption,database,reader,writer,bucket:synthetic };
  const service = createPortableServer(config);
  const chapters = createChapterServer(config);
  const edits = createCatalogWriter(config);
  return { service,chapters,edits,emptyShelf:(token:string)=>createLibrarySession(config,token),async close() {
    await Promise.all([service.close(),chapters.close(),edits.close()]);
    sql("DROP ROLE nk_server,nk_reader,nk_catalog_writer;");
  } };
}

// Pessimistic headroom for this fixed tiny fixture, including pending and competing writes.
function capacity({ sql,owner }:Stack) {
  const prior = snapshot(sql,owner);
  check(prior.counts.every((n,i)=>n+([1,2,5,8,8,3,3,0][i] ?? 64)<=64));
  check(Buffer.byteLength(JSON.stringify(prior))+65536<=1048576 &&
    prior.requests.length+(prior.drafts?.length??0)+8<=64 &&
    [...prior.requests,...(prior.drafts??[])].reduce((n,r)=>n+r.bytes,0)+65536<=8*1048576 && finalBytes().length<4096);
  console.log("PORTABLE_PREFLIGHT_OK",prior.counts);
}

// Reconcile the interrupted first step using the same IDs and the normal
// owner-admitted capabilities. No organizer login on either restore target.
async function prepareVolume({ sql,auth,owner,token,bucket }:Stack, edits:Session["edits"], bytes:Buffer) {
  const calls=bucket.calls.length;
  const organizer={host:"127.0.0.1",port:54322,database:"postgres",password:randomBytes(32).toString("hex")};
  sql(`BEGIN; CREATE ROLE nk_organizer LOGIN NOINHERIT PASSWORD '${organizer.password}';
    GRANT nk_order_call TO nk_organizer WITH INHERIT FALSE, SET TRUE; COMMIT;`);
  const order=createCatalogOrganizer({auth,admittedOwner:owner,organizer});
  try {
    const [book,volume]=importPlan(bytes);
    check(book?.create.operation==="createNovel" && volume?.create.operation==="createVolume");
    check(await edits.write(token,book.create)==="replayed");
    const ensure={operation:"ensureDefaultVolume",novelId,volumeId,entries:[]};
    await assert.rejects(order.arrange(token+"bad",ensure),/SESSION_REQUIRED/);
    check(order.usage().attempts===0);
    check(await order.arrange(token,ensure)==="created");
    check(await order.arrange(token,ensure)==="replayed");
    const edit={operation:"editVolume",novelId,volumeId,title:volume.create.title,expected:{title:"Tập mặc định"}};
    check(await edits.write(token,edit)==="edited");
    check(await edits.write(token,{...edit,title:"Bản cũ"})==="conflict");
    const move={operation:"orderVolumes",novelId,entries:[{id:volumeId,expected:1,position:volume.create.position}]};
    check(await order.arrange(token,move)==="ordered");
    check(await order.arrange(token,move)==="conflict");
    check(await edits.write(token,volume.create)==="replayed");
    check(bucket.calls.length===calls && order.usage().calls===4);
    console.log("LIBRARY_PREPARE_OK",JSON.stringify({order:order.usage(),writes:edits.usage(),objectCalls:0}));
  } finally {
    await order.close();
    sql("DROP ROLE nk_organizer;");
  }
}

async function failures(stack:Stack, session:Session) {
  const { token,bucket,sql,owner } = stack;
  const { service,chapters,edits } = session;
  const bytes = encodePortable(sample());
  const attempt = (raw=bytes) => service.importVietnamese(token,raw,review(raw));
  const before = service.usage();
  await assert.rejects(service.importVietnamese(token,Buffer.from("{"),review(bytes)),/INVALID_PORTABLE/);
  await assert.rejects(service.importVietnamese(token,bytes,review(finalBytes())),/PORTABLE_REVIEW_REQUIRED/);
  check((await service.importVietnamese(token+"bad",bytes,review(bytes)))[0]==="pending");
  await assert.rejects(service.exportVietnamese(token+"bad",novelId,id(660)),/PORTABLE_EXPORT_UNAVAILABLE/);
  assert.deepEqual(service.usage(),before);
  const foreign = sql(`SELECT novel_id FROM novelkioku_private.novels WHERE owner_id<>'${owner}' LIMIT 1`);
  for (const n of [foreign,randomUUID()]) check(await service.exportVietnamese(token,n,id(660))===null);
  const count = () => bucket.objects.size;
  const start = count();
  // Throw only after the real capability returns, simulating a lost acknowledgement.
  const lost = (step:"catalog"|"commit") => importVietnamese({
    catalog:async()=>{ throw new Error(); }, read:chapters.read,
    async write(t,q) {
      const result = await edits.write(t,q);
      if (step==="catalog") throw new Error("LOST");
      return result;
    },
    async publish(...args) { await chapters.publish(...args); throw new Error("LOST"); },
  },token,bytes,review(bytes));
  const partial = await lost("catalog");
  check(partial[0]==="pending" && partial.slice(1).every(x=>x==="unattempted") && count()===start);
  await prepareVolume(stack,edits,bytes);
  bucket.state.fault="denied";
  const reserved = await attempt();
  check(reserved[0]==="replayed" && reserved[1]==="replayed");
  check(reserved[2]==="pending" && reserved.slice(3).every(x=>x==="unattempted") && count()===start);
  bucket.state.fault="";
  check((await attempt(encodePortable(sample("Thay đổi."))))[2]==="conflict" && count()===start);
  bucket.state.fault="missing";
  const uploaded = await attempt();
  check(uploaded[2]==="pending" && count()===start+1);
  bucket.state.fault="";
  const committed = await lost("commit");
  check(committed[2]==="pending" && count()===start+1);
  const resumed = await attempt();
  check(resumed[2]==="replayed" && resumed.slice(3).every(x=>x==="completed") && count()===start+4);
  const puts = service.usage().objects.putAttempts;
  const replay = await attempt();
  check(replay.every(x=>x==="replayed") && service.usage().objects.putAttempts===puts);
  check((await service.exportVietnamese(token,novelId,id(660)))?.equals(bytes));
  bucket.state.fault="tamper";
  await assert.rejects(service.exportVietnamese(token,novelId,id(660)),/PORTABLE_EXPORT_UNAVAILABLE/);
  bucket.state.fault="";
  check((await attempt(encodePortable({ ...sample(),title:"Khác" })))[0]==="conflict");
  check((await attempt(encodePortable({ ...sample(),novelId:randomUUID() })))[0]==="conflict");
  const collision = sample();
  const v = collision.volumes[0];
  check(v);
  v.volumeId=randomUUID();
  check((await attempt(encodePortable(collision)))[1]==="conflict");
  const ticket = importPlan(bytes)[2]?.publication;
  check(ticket);
  const first = await chapters.publish(token,chapterId,null,initial,ticket.requestId);
  await seedProgress(stack,{novelId,volumeId,chapterId},()=>chapters.publish(token,chapterId,first.id,latest,"portable-next"));
  check((await chapters.publish(token,chapterId,null,initial,ticket.requestId)).id===first.id);
  check((await attempt())[2]==="conflict" && await chapters.read(token,chapterId)===latest);
  check(count()===start+5);
  // Preserve one uploaded, uncommitted encrypted reservation for clean recovery.
  const intent = encodePortable(sample(latest,pending,id(670)));
  const last = importPlan(intent)[6]?.publication;
  check(last && last.text===pending);
  bucket.state.fault="missing";
  await assert.rejects(chapters.publish(token,last.chapterId,null,pending,last.requestId),/CONTENT_MISSING/);
  bucket.state.fault="";
  check(count()===start+6 && await chapters.read(token,last.chapterId)===null);
  console.log("PORTABLE_STOP_RESUME_OK",JSON.stringify({ partial,reserved,uploaded,committed,resumed,replay,
    auxiliary:chapters.usage(),writes:edits.usage() }));
}

export async function portableDrill(stack:Stack, mode:"source"|"restore"|"clean", input?:Buffer) {
  const start = performance.now(), calls = stack.bucket.calls.length;
  if (mode!=="restore") capacity(stack);
  const session = open(stack);
  const { token } = stack, { service } = session;
  try {
    if (mode==="source") await failures(stack,session);
    if (mode==="clean") {
      const shelf=session.emptyShelf(token);
      try {
        const page=await shelf.load(null);
        check(page?.kind==="novels" && !page.items.length && !page.next);
        console.log("PRIVATE_SHELF_EMPTY_OK",JSON.stringify(shelf.usage()));
      } finally { await shelf.close(); }
      check(input?.equals(finalBytes()));
      check(input);
      const result = await service.importVietnamese(token,input,review(input));
      check(result.every(x=>x==="completed"));
      check(stack.bucket.objects.size===4);
    }
    const bytes = await service.exportVietnamese(token,novelId,id(669));
    check(bytes && bytes.equals(finalBytes()));
    if (mode==="source") {
      // FD 3 is a private pipe to the supervising shell, never a log or artifact.
      writeFileSync(3,bytes.toString("base64"));
    }
    if (mode==="restore") {
      const size = stack.bucket.objects.size;
      const intent = encodePortable(sample(latest,pending,id(670)));
      const result = await service.importVietnamese(token,intent,review(intent));
      check(result[6]==="completed" && stack.bucket.objects.size===size);
      const puts=service.usage().objects.putAttempts;
      check((await service.importVietnamese(token,intent,review(intent))).every(x=>x==="replayed"));
      check(service.usage().objects.putAttempts===puts);
      check((await service.exportVietnamese(token,novelId,id(670)))?.equals(intent));
    }
    console.log("PORTABLE_"+mode.toUpperCase()+"_OK",JSON.stringify({
      bytes:bytes.length,ms:Math.round(performance.now()-start),rssMaxKiB:process.resourceUsage().maxRSS,
      objectCalls:stack.bucket.calls.length-calls,usage:service.usage() }));
  } finally { await session.close(); }
}

export function verifyPortableHistory(state:Catalog,clean:boolean) {
  // Portable import recreates only current text. Encrypted recovery also
  // preserves the previous commit and the pending fifth chapter.
  const history=state.commits.filter(c=>c.chapter_id===chapterId);
  const waiting=state.requests.filter(r=>r.chapter_id===id(667));
  const head=history.at(-1);
  check(head && head.seq===(clean?1:2) && history.length===head.seq &&
    state.heads[state.chapters.findIndex(c=>c.chapter_id===chapterId)]===head.revision);
  check(waiting.length===(clean?0:1) && !state.commits.some(c=>c.chapter_id===id(667)));
  if (clean) return null;
  const reservation=waiting[0];
  check(reservation && !reservation.conflict && reservation.parent===null &&
    reservation.request_id===importPlan(encodePortable(sample(latest,pending,id(670))))[6]?.publication?.requestId);
  return reservation;
}
