import {acceptSearch} from "./accept-search.ts";
import {withReader} from "./verify-reader.ts";
import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import {chromium} from "playwright-core";
import {createCatalogServer,createStudioHistory,createDraftServer,createChapterServer,openEditorSession,
  reconcilePublication} from "../../src/infrastructure/server.ts";
import {editorPage} from "../../tests/support/editor-browser.ts";
import {synthetic,type loopback} from "../../tests/support/r2-loopback.ts";
import {check,type Catalog} from "./catalog.ts";
import {interchange,target,snapshot} from "./operator.ts";

type Settings=Pick<Parameters<typeof createDraftServer>[0],"auth"|"admittedOwner"|"encryption">;
type Drafts=ReturnType<typeof createDraftServer>;
type Writer=ReturnType<typeof createChapterServer>;
type Session=Awaited<ReturnType<typeof openEditorSession>>;
type Bucket=Awaited<ReturnType<typeof loopback>>;
type Sql=(s:string)=>string;
const login=()=>({host:"127.0.0.1",port:54322,database:"postgres",password:randomBytes(32).toString("hex")});
const body="\ufeffBản a\u0306\u0301 🌙\r\nBản  hai\n";
const selected="\ufeffBản a\u0306\u0301 🌙\r\nQuyển $& hai\n";

async function editSelected(session:Session,usage:()=>string) {
  const browser=await chromium.launch({channel:"chrome"});
  const idle=usage(),start=performance.now();
  let autos=0;
  try {
    check(session.view.version===1 && session.view.text===body);
    await editorPage(browser,session.view,async (...args)=>{
      if (args[1]==="auto") autos++;
      return session.action(...args);
    },async page=>{
      const area=page.locator("textarea");
      const click=(name:string)=>page.getByRole("button",{name,exact:true}).dispatchEvent("click");
      const choose=()=>area.evaluate((el:HTMLTextAreaElement)=>{
        el.setSelectionRange(el.value.lastIndexOf("Bản"),el.value.length);
      });
      await click("Công cụ tiếng Việt");
      await choose();
      await click("Gộp khoảng trắng");
      await click("Hủy xem trước");
      check(await page.locator("button.save").isDisabled());
      await choose();
      await click("Gộp khoảng trắng");
      await click("Áp dụng thay đổi");
      await click("Hoàn tác định dạng");
      check(await area.inputValue()===body.replace("\r\n","\n") && await page.locator("button.save").isDisabled());
      await choose();
      await click("Gộp khoảng trắng");
      await click("Áp dụng thay đổi");
      await page.locator("#term-from").fill("Bản");
      await page.locator("#term-to").fill("Quyển $&");
      await click("Thêm cặp từ");
      await choose();
      await click("Xem trước thay từ");
      await page.getByText(/Vùng chọn · 1 thay đổi/).waitFor();
      await click("Áp dụng thay đổi");
      check(await area.inputValue()===selected.replace("\r\n","\n"));
      await click("Tự động lưu");
      await page.clock.fastForward(4999);
      check(idle===usage() && !autos);
      await page.clock.fastForward(1);
      await page.getByText("Đã lưu bản nháp",{exact:true}).waitFor();
      const after=usage();
      await page.clock.fastForward(61000);
      check(autos===1 && after===usage() && await page.locator("button.save").isDisabled());
      await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
      check(!await page.locator("option,textarea").count());
    },true);
    console.log("STUDIO_SELECTED_AUTOSAVE_OK",JSON.stringify({autos,ms:Math.round(performance.now()-start)}));
  } finally {session.close();await browser.close();}
}
async function access(sql:Sql,settings:Settings,run:(s:{
  catalog:ReturnType<typeof createCatalogServer>;history:ReturnType<typeof createStudioHistory>;
},reader:ReturnType<typeof login>)=>Promise<void>) {
  const reader=login(),database=login();
  sql(`BEGIN;
    CREATE ROLE nk_reader LOGIN NOINHERIT PASSWORD '${reader.password}';
    CREATE ROLE nk_history_login LOGIN NOINHERIT PASSWORD '${database.password}';
    GRANT nk_catalog_call TO nk_reader WITH INHERIT FALSE,SET TRUE;
    GRANT nk_history_call TO nk_history_login WITH INHERIT FALSE,SET TRUE;
    COMMIT;`);
  const catalog=createCatalogServer({...settings,reader});
  const history=createStudioHistory({...settings,database,bucket:synthetic});
  try { await run({catalog,history},reader); }
  finally {
    await Promise.all([catalog.close(),history.close()]);
    sql("DROP ROLE nk_reader,nk_history_login;");
  }
}
function select(data:Catalog,owner:string) {
  const c=data.chapters.find(c=>c.position===2147483647 && c.novel_id===owner);
  check(c);
  return {novelId:c.novel_id,volumeId:c.volume_id,chapterId:c.chapter_id};
}
async function review(session:Session,restore?:string) {
  const response=await session.action(restore??session.view.handle,restore?"restore":"prepare",null);
  check(response.state==="review");
  return response.challenge;
}
export async function seedPublications(sql:Sql,settings:Settings,token:string,bucket:Bucket) {
  const owner=settings.admittedOwner;
  const before=snapshot(sql,owner);
  const scope=select(before,owner);
  const original=before.heads[before.chapters.findIndex(c=>c.chapter_id===scope.chapterId)];
  check(original);
  const q={...scope,draftId:randomUUID(),requestId:null};
  const old=new Map(bucket.objects);
  const database=login(),draft=login();
  sql(`BEGIN; CREATE ROLE nk_server LOGIN NOINHERIT PASSWORD '${database.password}';
    GRANT nk_publisher TO nk_server;
    CREATE ROLE nk_draft_login LOGIN NOINHERIT PASSWORD '${draft.password}';
    GRANT nk_draft_call TO nk_draft_login WITH INHERIT FALSE,SET TRUE; COMMIT;`);
  const drafts=createDraftServer({...settings,database:draft,bucket:synthetic});
  const config={...settings,database,bucket:synthetic};
  const publisher=createChapterServer(config);
  const first=createChapterServer({...config,encryption:{wrapping:{...settings.encryption.wrapping,active:1},
    fingerprints:{...settings.encryption.fingerprints,active:1}}});
  const start=performance.now();
  try {
    await access(sql,settings,async providers=>{
      const services={...providers,drafts,publisher};
      const open=()=>openEditorSession(services,token,q);
      await assert.rejects(openEditorSession(services,token+"bad",q));
      check(!providers.catalog.usage().calls && !providers.history.usage().admissions && !drafts.usage().admissions);
      await assert.rejects(openEditorSession(services,token,{...q,volumeId:randomUUID()}),/EDITOR_UNAVAILABLE/);
      for (const row of before.drafts??[]) {
        if (!["pending","unchanged","conflict"].includes(row.state)) continue;
        const chapter=before.chapters.find(c=>c.chapter_id===row.chapter_id);
        check(chapter);
        const session=await openEditorSession(services,token,{novelId:chapter.novel_id,volumeId:chapter.volume_id,
          chapterId:chapter.chapter_id,draftId:row.draft_id,requestId:row.request_id});
        const attempt=session.view.choices.at(-1);
        check(attempt && !attempt.historical);
        check((await session.action(attempt.handle,"restore",null)).state==="unavailable");
        check((await session.action(attempt.handle,"prepare",null)).state==="unavailable");
        if (row.state==="pending") check((await session.action(session.view.handle,"prepare",null)).state==="unavailable");
        session.close();
      }
      const initial=await open();
      check((await initial.action(initial.view.handle,"prepare",null)).state==="unavailable");
      const saved=await initial.action(initial.view.handle,"save",body);
      check(saved.state==="saved");
      initial.close();
      const stale=await open();
      const staleKey=await review(stale);
      await editSelected(await open(),()=>JSON.stringify([drafts.usage(),providers.catalog.usage(),
        providers.history.usage(),publisher.publicationUsage(),bucket.calls.length]));
      check((await stale.action(staleKey,"confirm",null)).state==="staleDraft");
      stale.close();
      const reopened=await open();
      check(reopened.view.version===2 && reopened.view.text===selected);
      reopened.close();
      for (const fault of ["missing","tamper"]) {
        const s=await open();
        const key=await review(s);
        bucket.state.fault=fault;
        try {check((await s.action(key,"confirm",null)).state==="sourceError");}
        finally {bucket.state.fault="";s.close();}
      }
      check(!publisher.publicationUsage().calls);
      const session=await openEditorSession({...services,publisher:{async publish(...args) {
        // A new version appears after source verification. Publish only the selected bytes.
        check((await drafts.save(token,{...q,requestId:randomUUID(),baseRevision:original,
          expectedVersion:2,text:body+"3"})).version===3);
        await first.publish(...args);
        throw new Error("ACK_LOST");
      }}},token,q);
      const key=await review(session);
      check((await session.action("bad","confirm",null)).state==="unavailable");
      check((await session.action(key,"confirm","body")).state==="unavailable");
      check((await session.action(session.view.handle,"save","edit")).state==="unavailable");
      check((await session.action(key,"confirm",null)).state==="publicationUnknown");
      const ref=session.recovery();
      check(ref);
      session.close();
      check((await reconcilePublication(services,token,{...ref,ticket:"bad"})).state==="unavailable");
      check((await reconcilePublication(services,token,ref)).state==="published");
      check(!publisher.usage().putAttempts);
      await assert.rejects(publisher.publish(token,q.chapterId,original,selected+"!",ref.ticket),/IDEMPOTENCY_MISMATCH/);
      check(await publisher.read(token,q.chapterId)===selected);
      await withReader(sql,settings,token,async reader=>{
        const head=await reader.read(token,scope);
        check(head.state==="published" && head.text===selected && head.revisionId!==original);
        console.log("STUDIO_READER_OK",JSON.stringify(reader.usage()));
      });
      const restore=await openEditorSession(services,token,{...q,draftId:randomUUID()});
      const item=restore.view.choices.find(c=>c.historical);
      check(item);
      const confirmation=await review(restore,item.handle);
      const result=await restore.action(confirmation,"confirm",null);
      check(result.state==="published");
      check((await restore.action(confirmation,"confirm",null)).state==="published");
      check((await restore.action(restore.view.handle,"save","late")).state==="unavailable");
      restore.close();
      check((await reconcilePublication(services,token,ref)).state==="published");
      check(await publisher.read(token,q.chapterId)==="" && publisher.usage().putAttempts===1);
      check((await drafts.read(token,q)).snapshot?.text===body+"3");
      // Reissue the transformed edition, then leave the original empty text current for locator tests.
      const base=before.commits.find(c=>c.revision===original);
      check(base);
      for (const [sequence,expected] of [[base.seq+1,selected],[base.seq,""]] as const) {
        const later=await openEditorSession(services,token,{...q,draftId:randomUUID()});
        const prior=later.view.choices.find(c=>c.historical && c.label==="Bản xuất bản "+sequence);
        check(prior);
        const permit=await review(later,prior.handle);
        check((await later.action(permit,"confirm",null)).state==="published");
        later.close();
        check(await publisher.read(token,q.chapterId)===expected);
      }
      console.log("PUBLICATION_SOURCE_OK",JSON.stringify({old:first.publicationUsage(),current:publisher.publicationUsage(),
        catalog:providers.catalog.usage(),history:providers.history.usage(),drafts:drafts.usage(),
        ms:Math.round(performance.now()-start),rssMaxKiB:process.resourceUsage().maxRSS}));
    });
  } finally {
    await Promise.all([publisher.close(),first.close(),drafts.close()]);
    sql("DROP ROLE nk_server,nk_draft_login;");
  }
  const after=snapshot(sql,owner);
  check(after.commits.length===before.commits.length+4 && after.requests.length===before.requests.length+4);
  for (const [path,value] of old) check(bucket.objects.get(path)?.equals(value));
  verifyProjection(after,owner,bucket);
}

function verifyProjection(data:Catalog,owner:string,bucket:Bucket) {
  const scope=select(data,owner);
  const commits=data.commits.filter(c=>c.chapter_id===scope.chapterId);
  const [original,published,restored,reissued,final]=commits.slice(-5);
  check(original && published && restored && reissued && final && final.seq===original.seq+4);
  const row=(revision:string)=>data.requests.find(r=>r.revision===revision);
  const a=row(original.revision),b=row(published.revision),c=row(restored.revision);
  check(a && b && c && b.parent===original.revision && c.parent===published.revision &&
    a.object_id!==c.object_id && a.revision!==c.revision && b.kek===1 && c.kek!==b.kek);
  const x=bucket.objects.get("revisions/"+a.object_id),y=bucket.objects.get("revisions/"+c.object_id);
  check(x && y && !x.subarray(14,26).equals(y.subarray(14,26)) && !x.subarray(26,66).equals(y.subarray(26,66)));
  check(data.progress?.some(p=>p.revision===original.revision) && data.bookmarks?.some(p=>p.revision===original.revision));
  const d=row(reissued.revision),e=row(final.revision);
  check(d && e && d.parent===c.revision && e.parent===d.revision &&
    new Set([a,b,c,d,e].map(r=>r.object_id)).size===5 &&
    data.heads[data.chapters.findIndex(ch=>ch.chapter_id===scope.chapterId)]===final.revision);
  return {scope,published,restored,reissued,final};
}
export async function restoredStudioDrafts(drafts:Drafts,token:string,data:Catalog,owner:string) {
  const scope=select(data,owner);
  const attempts=data.drafts?.filter(r=>r.chapter_id===scope.chapterId);
  if (!attempts?.length) return;
  check(attempts.length===3);
  for (const [index,text] of [body,selected,body+"3"].entries()) {
    const attempt=attempts.find(r=>r.expected===index);
    check(attempt && attempt.state==="saved" && attempt.draft_id===attempts[0]?.draft_id);
    const saved=await drafts.read(token,{...scope,draftId:attempt.draft_id,requestId:attempt.request_id});
    check(saved.snapshot?.text===text && saved.snapshot.version===index+1 && saved.snapshot.baseRevision===attempt.base);
  }
  console.log("STUDIO_ARCHIVE_DRAFTS_OK",JSON.stringify(drafts.usage()));
}

export async function restoredPublications(settings:Settings,token:string,data:Catalog,bucket:Bucket) {
  const {scope,published,restored,reissued,final}=verifyProjection(data,settings.admittedOwner,bucket);
  await access(target,settings,async ({history})=>{
    for (const [commit,text] of [[published,selected],[restored,""],[reissued,selected],[final,""]] as const) {
      const read=await history.read(token,{...scope,revisionId:commit.revision});
      check(read.state==="committed" && read.text===text);
    }
    console.log("PUBLICATION_RESTORED_OK",JSON.stringify(history.usage()));
  });
}

export async function stressPublication(settings:Settings,token:string,drafts:Drafts,publisher:Writer,
  bucket:Bucket,q:{novelId:string;volumeId:string;chapterId:string;draftId:string},large:string,peerToken:string) {
  await access(interchange,settings,async (providers,reader)=>{
    const services={...providers,drafts,publisher};
    const max=await openEditorSession(services,token,{...q,requestId:null});
    check(max.view.text===large);
    const challenge=await review(max);
    const counters=()=>[publisher.publicationUsage().admissions,drafts.usage().admissions,providers.history.usage().admissions,
      publisher.publicationUsage().calls,drafts.usage().sql.calls,providers.history.usage().sql.calls,
      ...[publisher.usage(),drafts.usage().objects,providers.history.usage().objects].flatMap(u=>
        [u.putAttempts,u.getAttempts,u.offeredBytes,u.receivedBytes])];
    const before=counters(),start=performance.now();
    check((await max.action(challenge,"confirm",null)).state==="published");
    const diff=counters().map((n,i)=>n-(before[i]??0));
    check(diff[6]===1 && diff[7]===1 && diff[11]===1 && diff[15]===1);
    console.log("PUBLICATION_MAX_OK",JSON.stringify({admissions:diff.slice(0,3),sql:diff.slice(3,6),
      publisher:diff.slice(6,10),draft:diff.slice(10,14),history:diff.slice(14),ms:Math.round(performance.now()-start),
      rssMaxKiB:process.resourceUsage().maxRSS}));
    max.close();
    const head=await providers.history.page(token,{novelId:q.novelId,volumeId:q.volumeId,chapterId:q.chapterId,
      pageSize:1,before:null});
    check(head.state==="available" && head.rows[0]);
    const calls=bucket.calls.length;
    check((await drafts.save(token,{...q,draftId:randomUUID(),baseRevision:head.rows[0].revisionId,
      expectedVersion:0,requestId:randomUUID(),text:large})).state==="limit" && bucket.calls.length===calls);
    // Chapter 13 still has the maximum-size historical edition from the reader race.
    const prior=interchange("SELECT chapter_id FROM novelkioku_private.chapters WHERE owner_id='"+
      settings.admittedOwner+"' AND position=13");
    const limited=await openEditorSession(services,token,{...q,chapterId:prior,requestId:null});
    const choice=limited.view.choices.find(item=>item.label==="Bản xuất bản 2");
    check(choice);
    const key=await review(limited,choice.handle);
    const puts=publisher.usage().putAttempts;
    check((await limited.action(key,"confirm",null)).state==="limit" && publisher.usage().putAttempts===puts);
    limited.close();

    const extra={...q,chapterId:randomUUID(),draftId:randomUUID(),requestId:null};
    interchange(`INSERT INTO novelkioku_private.chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
      VALUES ('${settings.admittedOwner}','${q.novelId}','${q.volumeId}','${extra.chapterId}',14,'ĐÊM%_');`);
    const open=()=>openEditorSession(services,token,extra);
    const initial=await open();
    check(!initial.view.published);
    const saved=await initial.action(initial.view.handle,"save",body);
    check(saved.state==="saved");
    const prepared=await initial.action(saved.handle,"prepare",null);
    check(prepared.state==="review" && prepared.head===0);
    check((await initial.action(prepared.challenge,"confirm",null)).state==="published");
    initial.close();
    const blank={...extra,draftId:randomUUID()};
    const second=await openEditorSession(services,peerToken,blank);
    check(second.view.text===body);
    const empty=await second.action(second.view.handle,"save","");
    check(empty.state==="saved");
    second.close();
    const browser=await chromium.launch({channel:"chrome"});
    try {
      await withReader(interchange,settings,token,async(_,database)=>{
        await acceptSearch(browser,settings,reader,database,token,peerToken,extra,body,async()=>{
          const session=await openEditorSession(services,peerToken,blank);
          let lost=true;
          await editorPage(browser,session.view,async (...args)=>{
            const result=await session.action(...args);
            if (result.state==="published" && lost) {lost=false;throw new Error("LOST");}
            return result;
          },async page=>{
            await page.getByRole("button",{name:"Xuất bản bản nháp"}).click();
            await page.getByText("Xác nhận xuất bản",{exact:true}).click();
            await page.getByText("Đối soát xuất bản",{exact:true}).click();
            await page.getByText(/Đã xuất bản phiên bản 2/).waitFor();
          });
          session.close();
        },async()=>{
          const restore=await openEditorSession(services,peerToken,{...extra,draftId:randomUUID()});
          check(restore.view.text==="");
          await editorPage(browser,restore.view,restore.action,async page=>{
            await page.locator("summary").click();
            await page.getByRole("button",{name:/Khôi phục thành bản mới/}).click();
            await page.getByText("Xác nhận xuất bản",{exact:true}).click();
            await page.getByText(/Đã xuất bản phiên bản 3/).waitFor();
          });
          restore.close();
        });
      });
    } finally { await browser.close(); }
    check(await publisher.read(token,extra.chapterId)===body);
    const restore=await openEditorSession({...services,publisher:{async publish(...args) {
      const result=await publisher.publish(...args);
      bucket.state.fault="tamper";
      return result;
    }}},token,{...extra,draftId:randomUUID()});
    const old=restore.view.choices.find(i=>i.label==="Bản xuất bản 1");
    check(old);
    const confirmation=await review(restore,old.handle);
    try {check((await restore.action(confirmation,"confirm",null)).state==="publicationUnknown");}
    finally {bucket.state.fault="";}
    const ticket=restore.recovery();
    check(ticket);
    const putCount=publisher.usage().putAttempts;
    bucket.state.fault="missing";
    try {check((await reconcilePublication(services,token,ticket)).state==="publicationUnknown");}
    finally {bucket.state.fault="";}
    check((await reconcilePublication(services,token,ticket)).state==="published" && publisher.usage().putAttempts===putCount);
    restore.close();
    // Hold the finalizer behind a competing publication on the same chapter.
    const latest=await providers.history.page(token,{novelId:q.novelId,volumeId:q.volumeId,
      chapterId:extra.chapterId,pageSize:1,before:null});
    check(latest.state==="available" && latest.rows[0]);
    const parent=latest.rows[0].revisionId;
    const race=await openEditorSession(services,token,{...extra,draftId:randomUUID()});
    const selection=race.view.choices.find(item=>item.historical);
    check(selection);
    const permit=await review(race,selection.handle);
    let reads=0;
    const reached=Promise.withResolvers<void>(),release=Promise.withResolvers<void>();
    bucket.state.beforeGet=async()=>{
      if (++reads===2) {
        bucket.state.beforeGet=undefined;
        reached.resolve();
        await release.promise;
      }
    };
    const delayed=race.action(permit,"confirm",null);
    try {
      await Promise.race([reached.promise,delayed.then(()=>{throw new Error("PUBLICATION_RACE_MISSED");})]);
      await publisher.publish(peerToken,extra.chapterId,parent,"Bản khác","competing-publication");
    } finally { bucket.state.beforeGet=undefined; release.resolve(); }
    check((await delayed).state==="outdated" && await publisher.read(token,extra.chapterId)==="Bản khác");
    race.close();
    console.log("PUBLICATION_BROWSER_CAPACITY_OK",JSON.stringify({writer:publisher.publicationUsage(),
      history:providers.history.usage(),catalog:providers.catalog.usage()}));
  });
}
