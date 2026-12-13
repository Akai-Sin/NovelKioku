import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import {chromium} from "playwright-core";
import {createCatalogServer,createStudioHistory,createDraftServer,openEditorSession,
  type createChapterServer} from "../../src/infrastructure/server.ts";
import {editorPage} from "../../tests/support/editor-browser.ts";
import {synthetic,type loopback} from "../../tests/support/r2-loopback.ts";
import {check,type Catalog} from "./catalog.ts";
import {interchange,target} from "./operator.ts";

type Settings=Pick<Parameters<typeof createDraftServer>[0],"auth"|"admittedOwner"|"encryption">;
type Fresh={writer:ReturnType<typeof createChapterServer>;bucket:Awaited<ReturnType<typeof loopback>>};
const login=()=>({host:"127.0.0.1",port:54322,database:"postgres",password:randomBytes(32).toString("hex")});

export async function verifyEditor(settings:Settings,token:string,catalog:Catalog,fresh?:Fresh) {
  const sql=fresh?interchange:target;
  const reader=login(),database=login(),draft=login();
  const browser=await chromium.launch({channel:"chrome"});
  sql(`BEGIN;
    CREATE ROLE nk_reader LOGIN NOINHERIT PASSWORD '${reader.password}';
    CREATE ROLE nk_history_login LOGIN NOINHERIT PASSWORD '${database.password}';
    CREATE ROLE nk_draft_login LOGIN NOINHERIT PASSWORD '${draft.password}';
    GRANT nk_catalog_call TO nk_reader WITH INHERIT FALSE,SET TRUE;
    GRANT nk_history_call TO nk_history_login WITH INHERIT FALSE,SET TRUE;
    GRANT nk_draft_call TO nk_draft_login WITH INHERIT FALSE,SET TRUE;
    COMMIT;`);
  const books=createCatalogServer({...settings,reader});
  const history=createStudioHistory({...settings,database,bucket:synthetic});
  const drafts=createDraftServer({...settings,database:draft,bucket:synthetic});
  const services={catalog:books,history,drafts};
  const start=performance.now();
  let renderMs=0;
  function select(position:number) {
    const c=catalog.chapters.find(row=>row.position===position && (fresh || row.novel_id===settings.admittedOwner));
    check(c);
    return {novelId:c.novel_id,volumeId:c.volume_id,chapterId:c.chapter_id,draftId:String(randomUUID()),requestId:null};
  }
  try {
    const q=select(fresh?4:1);
    const open=(selection:unknown)=>openEditorSession(services,token,selection);
    await assert.rejects(openEditorSession(services,token+"bad",q));
    await assert.rejects(open({...q,ownerId:settings.admittedOwner}));
    check(!books.usage().calls && !history.usage().admissions && !drafts.usage().admissions);
    await assert.rejects(open({...q,chapterId:randomUUID()}),/EDITOR_UNAVAILABLE/);
    if (fresh) {
      const other=interchange("SELECT id FROM auth.users WHERE id<>'"+settings.admittedOwner+"' LIMIT 1");
      await assert.rejects(open({...q,novelId:other,volumeId:other,chapterId:other}),/EDITOR_UNAVAILABLE/);
    }
    check(!history.usage().objects.getAttempts && !drafts.usage().admissions);
    const empty=await open(select(fresh?7:2147483647));
    check(empty.view.published && empty.view.text==="" && !empty.view.version);
    empty.close();
    if (!fresh) {
      const blank=await open(select(3));
      check(!blank.view.published && !blank.view.version && blank.view.text==="");
      blank.close();
      const retained=catalog.drafts?.find(r=>r.state==="conflict" && r.chapter_id===q.chapterId);
      check(retained);
      const session=await open({...q,draftId:retained.draft_id,requestId:retained.request_id});
      check(session.view.version===2 && session.view.text==="Bản mới");
      const begin=performance.now();
      await editorPage(browser,session.view,session.action,async page=>{
        const area=page.locator("textarea");
        check(await area.inputValue()==="Bản mới");
        renderMs=Math.round(performance.now()-begin);
        await page.locator("summary").click();
        await page.getByText("Lần lưu cần đối chiếu",{exact:true}).click();
        await page.locator("pre").filter({hasText:"Bản khác"}).waitFor();
        await page.locator("details button").first().click();
        await page.waitForFunction(()=>document.querySelector("pre")?.textContent?.startsWith("\ufeff"));
        check(await area.inputValue()==="Bản mới" && await page.locator("button.save").isDisabled());
      });
      session.close();
      const saved=catalog.drafts?.find(r=>r.chapter_id===q.chapterId && r.state==="saved" && r.expected===0);
      check(saved);
      const older=await open({...q,draftId:saved.draft_id,requestId:saved.request_id});
      const choice=older.view.choices.at(-1);
      check(choice);
      const result=await older.action(choice.handle,"compare",null);
      check(result.state==="reference" && result.text==="\ufeffDòng a\u0306\u0301 🌙\r\n");
      older.close();
      let present=0,absent=0;
      for (const attempt of catalog.drafts?.filter(row=>row.state==="pending")??[]) {
        const known=await open({...q,draftId:attempt.draft_id,requestId:attempt.request_id});
        const item=known.view.choices.at(-1);
        check(item);
        const candidate=await known.action(item.handle,"compare",null);
        if (candidate.state==="reference" && candidate.text===result.text) present++;
        if (candidate.state==="unavailable") absent++;
        known.close();
      }
      check(present===1 && absent===1 && !drafts.usage().objects.putAttempts);
    } else {
      const {writer,bucket}=fresh;
      const initial="\ufeff  Đêm a\u0306\u0301 🌙\r\n\t";
      const stale=await open(q);
      let lose=true;
      const session=await openEditorSession({...services,drafts:{read:drafts.read,async save(bearer,input) {
        const result=await drafts.save(bearer,input);
        if (lose) {lose=false;throw new Error("ACK_LOST");}
        return result;
      }}},token,q);
      check(session.view.text===initial && !session.view.version);
      const handle=session.view.handle;
      const before=drafts.usage().sql.calls;
      check((await session.action(stale.view.handle,"save","X")).state==="unavailable");
      check((await session.action(handle,"save","a".repeat(2097153))).state==="unavailable");
      check((await session.action(handle,"save",initial)).state==="unchanged" && drafts.usage().sql.calls===before);
      const began=performance.now();
      await editorPage(browser,session.view,session.action,async page=>{
        const area=page.locator("textarea");
        const display=initial.replace("\r\n","\n");
        check(await area.inputValue()===display);
        renderMs=Math.round(performance.now()-began);
        const click=async(name:string)=>page.getByRole("button",{name,exact:true}).dispatchEvent("click");
        await area.fill(display+"A");
        await area.press("Control+s");
        await page.getByText(/Chưa rõ kết quả/).waitFor();
        check((await session.action(handle,"save","Khác")).state==="mismatch");
        await area.fill(display+"AB");
        await click("Đối soát lần lưu");
        await page.getByText("Có thay đổi chưa lưu",{exact:true}).waitFor();
        check(drafts.usage().objects.putAttempts===1);
        await click("Tự động lưu");
        await page.clock.fastForward(4000);
        await area.fill(display+"ABC");
        await page.clock.fastForward(4999);
        check(drafts.usage().objects.putAttempts===1);
        const reached=Promise.withResolvers<void>(),release=Promise.withResolvers<void>();
        bucket.state.beforeGet=async()=>{
          bucket.state.beforeGet=undefined;
          reached.resolve();
          await release.promise;
        };
        try {
          await page.clock.fastForward(1);
          await Promise.race([reached.promise,new Promise<never>((_,reject)=>setTimeout(()=>reject(new Error("NO_AUTO")),5000))]);
          await area.fill(display+"ABCD");
        } finally { release.resolve(); bucket.state.beforeGet=undefined; }
        await page.getByText("Bản nháp · Phiên bản 2",{exact:true}).waitFor();
        check(await area.inputValue()===display+"ABCD" && drafts.usage().objects.putAttempts===2);
        await click("Tự động lưu");
        await page.clock.fastForward(31000);
        check(drafts.usage().objects.putAttempts===2);
        await area.press("Control+s");
        await page.getByText("Đã lưu bản nháp",{exact:true}).waitFor();
      },true);
      session.close();
      check((await session.action(handle,"save","x")).state==="unavailable");
      const reopened=await open(q);
      check(reopened.view.version===3 && reopened.view.text===initial+"ABCD");
      check((await stale.action(stale.view.handle,"save","Khác")).state==="conflict");
      const split=await stale.action(stale.view.handle,"fork",null);
      check(split.state==="fork" && stale.identity()?.draftId!==q.draftId);
      check((await stale.action(split.handle,"save","Khác")).state==="saved");
      stale.close();
      const base=catalog.heads[catalog.chapters.findIndex(c=>c.chapter_id===q.chapterId)];
      check(base);
      await writer.publish(token,q.chapterId,base,"Bản công bố mới","studio-next");
      check((await reopened.action(reopened.view.handle,"save","Đang sửa")).state==="outdated");
      reopened.close();
      const older=await open(q);
      check(older.view.outdated && older.view.text===initial+"ABCD");
      older.close();
      for (const fault of ["missing","tamper"]) {
        bucket.state.fault=fault;
        try { await assert.rejects(open(q)); } finally {bucket.state.fault="";}
      }
      const limited=await open(select(7));
      const calls=bucket.calls.length;
      check((await limited.action(limited.view.handle,"save","a".repeat(2097152))).state==="limit");
      check(bucket.calls.length===calls);
      limited.close();
    }
    console.log(fresh?"EDITOR_FRESH_OK":"EDITOR_RESTORED_OK",JSON.stringify({
      catalog:books.usage(),history:history.usage(),drafts:drafts.usage(),renderMs,
      ms:Math.round(performance.now()-start),rssMaxKiB:process.resourceUsage().maxRSS}));
  } finally {
    await Promise.all([browser.close(),books.close(),history.close(),drafts.close()]);
    sql("DROP ROLE nk_draft_login,nk_reader,nk_history_login;");
  }
}