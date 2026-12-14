import assert from "node:assert/strict";
import { randomBytes,randomUUID } from "node:crypto";
import type { Browser } from "playwright-core";
import { createLibrarySession,createSearchServer,type createChapterReader } from "../../src/infrastructure/server.ts";
import { privateView } from "../../src/infrastructure/http/private-view.ts";
import type { ChapterSelection } from "../../src/modules/reader/contracts.ts";
import { synthetic } from "../../tests/support/r2-loopback.ts";
import { shelfPage } from "../../tests/support/shelf-browser.ts";
import { connectivity } from "../../tests/support/connectivity.ts";
import { check } from "./catalog.ts";
import { interchange } from "./operator.ts";

type Options=Parameters<typeof createChapterReader>[0];
type Database=Options["database"];

// The only title writer is the disposable fixture operator. Studio uses a separate grant.
export async function acceptSearch(browser:Browser,settings:Pick<Options,"auth"|"admittedOwner"|"encryption">,
  reader:Database,database:Database,token:string,peer:string,q:ChapterSelection,body:string,
  publish:()=>Promise<void>,restore:()=>Promise<void>) {
  const start=performance.now(),cpu=process.cpuUsage();
  const login=()=>({...database,password:randomBytes(32).toString("hex")});
  const searchDatabase=login(),progress=login(),other=randomUUID();
  const {auth,admittedOwner,encryption}=settings;
  const filter={kind:"chapter",query:"đêm%_",scopeNovelId:q.novelId,scopeVolumeId:q.volumeId,pageSize:1,cursor:null};
  const config={auth,admittedOwner,reader,searchDatabase};
  const session=createLibrarySession(config,token,1,{database,encryption,bucket:synthetic,progress});
  const observer=createSearchServer({auth,admittedOwner,database:searchDatabase});
  const denied=createSearchServer({auth,admittedOwner:randomUUID(),database:searchDatabase});
  const scope=`owner_id='${admittedOwner}' AND novel_id='${q.novelId}' AND volume_id='${q.volumeId}'`;
  interchange(`BEGIN;
    CREATE ROLE nk_search_login LOGIN NOINHERIT PASSWORD '${searchDatabase.password}';
    GRANT nk_search_call TO nk_search_login WITH INHERIT FALSE, SET TRUE;
    CREATE ROLE nk_progress_login LOGIN NOINHERIT PASSWORD '${progress.password}';
    GRANT nk_progress_call TO nk_progress_login WITH INHERIT FALSE, SET TRUE;
    INSERT INTO novelkioku_private.chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
    VALUES ('${admittedOwner}','${q.novelId}','${q.volumeId}','${other}',15,'Dem%_');
    COMMIT;`);
  try {
    await assert.rejects(denied.search(token,filter),/SEARCH_UNAVAILABLE/);
    check(denied.usage().admissions===1 && !denied.usage().attempts);
    const first=await observer.search(peer,filter);
    check(first.state==="available" && first.rows[0]?.chapterId===q.chapterId && first.rows[0].rank===0 && first.next);
    const second=await observer.search(peer,{...filter,cursor:first.next});
    check(second.state==="available" && second.rows[0]?.chapterId===other && second.rows[0].rank===3 && !second.next);
    const {titles,find}=session.tools;
    const mark=session.progress;
    check(titles && find && mark && await session.load(null));
    const old=await titles("chapter",filter.query,false,null);
    check(old.state==="ready" && old.next && old.items[0]?.open);
    const prior=old.items[0].open;
    check(await session.load(null));
    check((await titles("chapter",filter.query,false,old.next)).state==="invalid");
    await assert.rejects(session.open(prior),/READ_FAILED/);
    check(session.usage().search?.calls===1 && !session.usage().chapters?.admissions);
    const editions:string[]=[];
    const stats=()=>JSON.stringify(session.usage());
    await shelfPage(browser,session.load,async page=>{
      const panel=page.locator(".shelf-search");
      const field=panel.locator("input[type=search]");
      const button=(name:string)=>page.getByRole("button",{name,exact:true});
      const article=page.locator("article");
      const summary=panel.locator("summary");
      async function search(title:string) {
        await summary.press("Enter");
        await page.getByLabel("Loại tiêu đề").selectOption("chapter");
        const before=stats();
        await field.fill(filter.query);
        check(stats()===before);
        await field.press("Enter");
        await button(title).waitFor();
        check(await panel.getByRole("status").evaluate(el=>document.activeElement===el));
      }
      await search("ĐÊM%_");
      await button("Kết quả tiếp theo").press("Enter");
      await button("Dem%_").waitFor();
      await button("Làm mới kết quả").press("Enter");
      await button("ĐÊM%_").waitFor();
      check(!session.usage().chapters?.objects.getAttempts);
      await button("ĐÊM%_").press("Enter");
      await article.waitFor();
      check(await article.textContent()===body);
      const local=stats();
      for (const width of [320,768,1440]) {
        await page.setViewportSize({width,height:840});
        await page.evaluate(()=>{document.documentElement.style.fontSize="200%";});
        check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      await page.emulateMedia({forcedColors:"active",reducedMotion:"reduce"});
      await summary.press("Enter");
      await field.fill("ắ 🌙");
      await field.press("Enter");
      await button("Đến vị trí").press("Enter");
      check(await article.evaluate(el=>{
        const s=getSelection();
        return document.activeElement===el && s?.anchorNode===el.firstChild &&
          s.toString()==="a\u0306\u0301 🌙" && new TextEncoder().encode(el.textContent?.slice(0,s.anchorOffset)).length===9;
      }));
      const dom=await page.locator("main *").count();
      check(dom<256 && stats()===local);
      await connectivity(page,true);
      await page.getByText(/Mất kết nối/).waitFor();
      await button("Tải lại chương").click();
      await publish();
      interchange(`UPDATE novelkioku_private.chapters SET title=CASE WHEN chapter_id='${other}' THEN 'Đêm%_' ELSE 'Sau Đêm%_' END
        WHERE ${scope} AND chapter_id IN ('${other}','${q.chapterId}')`);
      const latest=await observer.search(peer,filter);
      check(latest.state==="available" && latest.rows[0]?.chapterId===other);
      await connectivity(page,false);
      await page.getByText(/Hãy làm mới để kiểm tra/).waitFor();
      check(await article.textContent()===body && stats()===local);
      await button("Tải lại chương").click();
      await page.getByText("Bản dịch đã xuất bản còn trống.").waitFor();
      const initial=editions[0];
      check(initial && editions[1] && initial!==editions[1] && !await article.count());
      check((await find(initial,"ban")).state==="stale" && (await mark(initial,0)).state==="unavailable");
      await restore();
      await button("Làm mới thư viện").click();
      await search("Đêm%_");
      await button("Kết quả tiếp theo").press("Enter");
      await button("Sau Đêm%_").press("Enter");
      await article.waitFor();
      check(await article.textContent()===body && editions.length===3 && new Set(editions).size===3);
      check((await find(initial,"ban")).state==="stale" && (await mark(editions[1],0)).state==="unavailable");
      const current=editions[2];
      check(current && (await find(current,"ban")).state==="ready");
      await connectivity(page,true);
      await page.getByText(/Mất kết nối/).waitFor();
      const host=privateView(Date.now()+30000,session.close,async()=>{await page.evaluate(()=>Reflect.get(window,"closeShelf")());});
      const late=host.run(()=>find(current,"ban"));
      const rejected=assert.rejects(late,/VIEW_CLOSED/);
      await host.invalidate();
      await rejected;
      check(!await page.locator("main *").count() && (await find(current,"ban")).state==="stale");
      assert.throws(()=>session.load(null),/LIST_UNAVAILABLE/);
      const usage=session.usage(),used=process.cpuUsage(cpu);
      check(usage.chapters?.objects.getAttempts===3 && !usage.chapters.objects.putAttempts &&
        usage.search?.calls===6 && !usage.progress?.calls && !usage.active);
      console.log("SEARCH_LIFECYCLE_OK",JSON.stringify({usage,peer:observer.usage(),denied:denied.usage(),dom,
        ms:Math.round(performance.now()-start),cpuUs:used.user+used.system,rssMaxKiB:process.resourceUsage().maxRSS}));
    },12000,async key=>{
      const result=await session.open(key);
      if(result.state==="published") editions.push(result.revision);
      return result;
    },false,undefined,undefined,session.tools);
  } finally {
    await Promise.all([session.close(),observer.close(),denied.close()]);
    interchange(`DELETE FROM novelkioku_private.chapters WHERE ${scope} AND chapter_id='${other}';
      DROP ROLE nk_search_login,nk_progress_login;`);
  }
}
