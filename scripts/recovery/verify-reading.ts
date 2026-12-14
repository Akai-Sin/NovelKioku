import { randomBytes } from "node:crypto";
import { chromium } from "playwright-core";
import { createLibrarySession, type createChapterReader } from "../../src/infrastructure/server.ts";
import { digest } from "../../src/infrastructure/postgres/envelope.ts";
import type { ChapterSelection } from "../../src/modules/reader/contracts.ts";
import { synthetic, type loopback } from "../../tests/support/r2-loopback.ts";
import { adjustReading, shelfPage, inspectLocatorControls, changeEdition } from "../../tests/support/shelf-browser.ts";
import { check, type Catalog } from "./catalog.ts";

type Options=Parameters<typeof createChapterReader>[0];

export async function verifyReading(sql:(s:string)=>string,settings:Pick<Options,"auth"|"admittedOwner"|"encryption">,
  database:Options["database"],token:string,catalog:Catalog,q:ChapterSelection,expected:string,
  bucket?:Awaited<ReturnType<typeof loopback>>,publish?:()=>Promise<string>) {
  const reader={...database,password:randomBytes(32).toString("hex")};
  const {auth,admittedOwner,encryption}=settings;
  const novel=catalog.novels.find(n=>n.novel_id===q.novelId);
  const volume=catalog.volumes.find(v=>v.novel_id===q.novelId && v.volume_id===q.volumeId);
  check(novel && volume);
  const progress={...database,password:randomBytes(32).toString("hex")};
  const bookmarks={...database,password:randomBytes(32).toString('hex')};
  const emptyIndex=catalog.chapters.findIndex(c=>c.novel_id===q.novelId && c.position===2147483647);
  const emptyId=catalog.chapters[emptyIndex]?.chapter_id;
  const oldMark=catalog.bookmarks?.some(b=>b.chapter_id===emptyId && b.revision!==catalog.heads[emptyIndex]);
  const oldPosition=catalog.progress?.some(p=>p.chapter_id===emptyId && p.revision!==catalog.heads[emptyIndex]);
  const browser=await chromium.launch({channel:"chrome"});
  sql(`BEGIN; CREATE ROLE nk_reader LOGIN NOINHERIT PASSWORD '${reader.password}';
    CREATE ROLE nk_book_login LOGIN NOINHERIT PASSWORD '${bookmarks.password}';
    GRANT nk_book_call TO nk_book_login WITH INHERIT FALSE, SET TRUE;
    CREATE ROLE nk_progress_login LOGIN NOINHERIT PASSWORD '${progress.password}';
    GRANT nk_progress_call TO nk_progress_login WITH INHERIT FALSE, SET TRUE;
    GRANT nk_catalog_call TO nk_reader WITH INHERIT FALSE, SET TRUE; COMMIT;`);
  const session=createLibrarySession({auth,admittedOwner,reader},token,2,{database,encryption,bucket:synthetic,progress,bookmarks});
  const start=performance.now();
  let renderMs=0,handle="";
  const act=session.progress;
  const books=session.bookmarks;
  check(act && books);
  try {
    if (!bucket) {
      const title=catalog.chapters.find(row=>row.chapter_id===q.chapterId)?.title;
      check(title);
      const searchDatabase={...database,password:randomBytes(32).toString("hex")};
      sql(`BEGIN; CREATE ROLE nk_search_login LOGIN NOINHERIT PASSWORD '${searchDatabase.password}';
        GRANT nk_search_call TO nk_search_login WITH INHERIT FALSE, SET TRUE; COMMIT;`);
      const restored=createLibrarySession({auth,admittedOwner,reader,searchDatabase},token,20,
        {database,encryption,bucket:synthetic});
      try {
        check(await restored.load(null));
        const page=await restored.tools.titles?.("chapter",title,false,null);
        check(page?.state==="ready" && page.items[0]?.title===title && page.items[0].open &&
          !restored.usage().chapters?.admissions);
        const opened=await restored.open(page.items[0].open);
        check(opened.state==="published" && opened.text===expected);
        const before=JSON.stringify(restored.usage());
        const local=await restored.tools.find?.(opened.revision,"dem");
        check(local?.state==="ready" && local.spans.length===1 && local.spans[0]?.start===1 &&
          local.spans[0].end===4 && before===JSON.stringify(restored.usage()));
        check(restored.usage().chapters?.objects.getAttempts===1);
        console.log("SEARCH_RESTORED_SELECTION_OK",before);
      } finally {
        await restored.close();
        sql("DROP ROLE nk_search_login");
      }
    }
    await shelfPage(browser,session.load,async page=>{
      const button=(name:string)=>page.getByRole("button",{name,exact:true});
      const more=button("Trang sau");
      const next=button("Chương sau"),prev=button("Chương trước");
      const article=page.locator("article");
      const ready=()=>page.locator('section[aria-busy="false"]').waitFor();
      async function find(name:string) {
        for (let i=0;i<2;i++) {
          await ready();
          if (await button(name).count()) return;
          await more.click();
        }
      }
      await find(novel.title);
      await button(novel.title).click();
      if (!bucket) {
        await button("Tập 1 Tập hai").click();
        await page.getByText("Tập chưa có chương.").waitFor();
        await button("Quay lại").click();
      }
      const label="Tập "+volume.position+" "+volume.title;
      await find(label);
      await button(label).click();
      if (bucket) {
        await more.click();
        await more.click();
      }
      await ready();
      const choice=page.locator("li button").first();
      check(session.usage().chapters?.admissions===0);
      if (bucket) {
        bucket.state.fault="tamper";
        try {
          await choice.click();
          await button("Thử lại").waitFor();
          check(!await article.count() && session.usage().chapters?.objects.getAttempts===1);
        } finally { bucket.state.fault=""; }
      }
      const began=performance.now();
      await (bucket ? button("Thử lại") : choice).click();
      await article.waitFor({timeout:20000});
      const hash=await article.evaluate(async el=>{
        const bytes=new TextEncoder().encode(el.textContent??"");
        const sum=await crypto.subtle.digest("SHA-256",bytes);
        return Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,"0")).join("");
      });
      renderMs=Math.round(performance.now()-began);
      check(hash===digest(Buffer.from(expected)) && !await page.locator("img,iframe").count());
      const before=JSON.stringify(session.usage());
      const panel=page.locator(".shelf-search");
      const field=panel.locator("input");
      const summary=panel.locator("summary");
      await summary.press("Enter");
      const findStart=performance.now(),cpu=process.cpuUsage();
      await field.fill("dem");
      check(!await button("Đến vị trí").count());
      await field.press("Enter");
      await button("Đến vị trí").waitFor();
      const readyMs=Math.round(performance.now()-findStart);
      await button("Đến vị trí").press("Enter");
      check(await article.evaluate(el=>getSelection()?.anchorNode===el.firstChild &&
        getSelection()?.anchorOffset===1 && getSelection()?.toString()==="Đêm"));
      const jumpMs=Math.round(performance.now()-findStart)-readyMs;
      await field.fill("ắ");
      await field.press("Enter");
      await panel.getByText(bucket?/Chỉ hiện 20/:/Tìm thấy 3/).waitFor();
      if (!bucket) await button("Vị trí trước").click();
      else await button("Đến vị trí").click();
      check(await article.evaluate(()=>getSelection()?.toString()==="a\u0306\u0301"));
      const used=process.cpuUsage(cpu);
      check(await article.textContent()===expected && before===JSON.stringify(session.usage()));
      console.log("FIND_UI_OK",JSON.stringify({bytes:Buffer.byteLength(expected),readyMs,jumpMs,
        dom:await panel.locator("*").count(),extraCalls:0,cpuUs:used.user+used.system,
        rssMaxKiB:process.resourceUsage().maxRSS}));
      await field.fill("");
      await summary.press("Enter");
      const layoutMs=await adjustReading(page);
      check(before===JSON.stringify(session.usage()));
      console.log("READING_LAYOUT_OK",JSON.stringify({bytes:Buffer.byteLength(expected),layoutMs,
        extraCalls:0,rssMaxKiB:process.resourceUsage().maxRSS}));
      const list=button("Dấu trang"),create=button("Đánh dấu vị trí"),resume=button("Đọc từ dấu 1");
      const beganBooks=performance.now();
      if(bucket || catalog.bookmarks?.length) {
        if(bucket) {
          await button("Cuối chương").click();
          await create.click();
          await page.getByText("Đã thêm dấu trang.").waitFor();
        }
        await list.press("Enter");
        if(!bucket) {
          await resume.waitFor();
          const idle=JSON.stringify(session.usage());
          await inspectLocatorControls(page);
          check(idle===JSON.stringify(session.usage()));
        }
        await resume.press("Enter");
        await page.getByText("Đã đến dấu trang.").waitFor();
        const index=await article.evaluate(el=>getSelection()?.focusNode===el.firstChild?getSelection()?.focusOffset:-1);
        check(index===(bucket?expected.length:1));
        await create.click();
        await page.getByText("Vị trí này đã được đánh dấu.").waitFor();
        if(bucket) {
          await list.click();
          await button("Xóa dấu 1").click();
          await page.getByText("Đã xóa dấu trang.").waitFor();
        }
        check(session.usage().progress?.calls===0 && session.usage().chapters?.objects.getAttempts===(bucket?2:1));
        console.log("BOOKMARK_RESUME_OK",JSON.stringify({ms:Math.round(performance.now()-beganBooks),
          rssMaxKiB:process.resourceUsage().maxRSS,extraGets:0}));
      }
      const inspect=button("Kiểm tra vị trí"),save=button("Lưu vị trí");
      check(await save.isDisabled());
      await inspect.focus();
      await page.keyboard.press("Enter");
      if (!bucket && catalog.progress?.length===0) {
        await page.getByText(/Chưa lưu vị trí/).waitFor();
      } else if (bucket) {
        await page.getByText(/Chưa lưu vị trí/).waitFor();
        await button("Cuối chương").click();
        await save.click();
        await page.getByText("Đã lưu vị trí.").waitFor();
        await inspect.click();
        await page.getByText("Đã trở lại vị trí đã lưu.").waitFor();
        check(await next.isDisabled());
        check(publish);
        const prior=handle;
        const before=session.usage().chapters?.objects.getAttempts;
        const began=performance.now();
        await changeEdition(page,publish,async()=>{
          const at=JSON.stringify(session.usage());
          check((await session.tools.find?.(prior,"dem"))?.state==="stale");
          check(handle!==prior && (await act(prior,0)).state==="unavailable" &&
            (await books(prior,{op:"list"})).state==="unavailable" && at===JSON.stringify(session.usage()));
        });
        check(before===2 && session.usage().chapters?.objects.getAttempts===before+1);
        console.log("READER_EDITION_SWITCH_OK",JSON.stringify({selectedGets:1,ms:Math.round(performance.now()-began),
          rssMaxKiB:process.resourceUsage().maxRSS}));
      }
      else {
        await page.getByText("Đã trở lại vị trí đã lưu.").waitFor();
        check(await article.evaluate(el=>getSelection()?.focusNode===el.firstChild && getSelection()?.focusOffset===1));
        await save.click();
        await page.getByText("Vị trí không đổi.").waitFor();
        check(await prev.isDisabled());
        await next.click();
        await page.getByText("Chương chưa xuất bản.").waitFor();
        check(!await article.count() && !await inspect.count() && !await list.count());
        await next.click();
        await page.getByText("Bản dịch đã xuất bản còn trống.").waitFor();
        if(catalog.bookmarks?.length) {
          await list.click();
          if (oldMark) {
            await page.getByText("Dấu 1 · Phiên bản cũ",{exact:true}).waitFor();
            check(!await resume.count());
          } else {
            await resume.click();
            await page.getByText("Đã đến dấu trang.").waitFor();
          }
        }
        check(await next.isDisabled());
        await inspect.click();
        if (oldPosition) {
          await page.getByText(/Vị trí thuộc phiên bản cũ/).waitFor();
          check(await button("Thay vị trí cũ").isEnabled() && !await save.count());
          console.log("PUBLICATION_HISTORICAL_LOCATORS_OK");
        } else {
          await page.getByText("Đã trở lại vị trí đã lưu.").waitFor();
          await save.click();
          await page.getByText("Vị trí không đổi.").waitFor();
        }
        await prev.click();
        await page.getByText("Chương chưa xuất bản.").waitFor();
        await prev.click();
        await article.waitFor();
        check(await article.textContent()===expected);
        check(await page.getByRole("combobox",{name:"Màu trang"}).inputValue()==="paper");
      }
      await button("Làm mới thư viện").click();
      await ready();
      check(!await article.count());
    },25000,async selected=>{
      const result=await session.open(selected);
      const keys=Object.keys(result).sort().join();
      check(keys===(result.state==="published"?"revision,state,text":"state"));
      if(result.state==="published") handle=result.revision;
      if(result.state==="published") check(/^[\w-]{43}$/.test(result.revision));
      return result;
    },false,act,books,session.tools);
    const usage=session.usage().bookmarks;
    check(usage && usage.calls===(bucket?16:oldMark?4:catalog.bookmarks?.length?5:0) && usage.calls===usage.admissions);
    check((await books(handle,{op:"list"})).state==="unavailable" && session.usage().bookmarks?.calls===usage.calls);
    console.log("BOOKMARK_BROWSER_OK",JSON.stringify(usage));
    const calls=session.usage().progress?.calls;
    check((await act(handle,0)).state==="unavailable" && calls===session.usage().progress?.calls);
    check(calls===(bucket?7:oldPosition?3:catalog.progress?.length?4:1));
    console.log("PROGRESS_BROWSER_OK",JSON.stringify(session.usage().progress));
    const stats=session.usage(), u=stats.chapters;
    check(u && u.admissions===(bucket?3:catalog.progress?.length?5:1) && u.admissions===u.sql.calls && u.objects.putAttempts===0 &&
      u.objects.getAttempts===(bucket?3:catalog.progress?.length?3:1) && stats.peakHandles<=256 && stats.calls<=12 && !stats.active);
    check(stats.reader.calls===stats.reader.attempts && stats.reader.calls===stats.calls &&
      stats.progress?.attempts===calls && usage.calls===usage.attempts);
    console.log("READER_SESSION_OK",JSON.stringify({admitted:stats.reader.attempts+u.admissions+usage.admissions+calls,
      catalog:stats.reader.calls,heads:u.sql.calls,progress:calls,bookmarks:usage.calls,
      gets:u.objects.getAttempts,receivedBytes:u.objects.receivedBytes,puts:u.objects.putAttempts}));
    console.log(bucket?"READING_MAX_OK":"READING_RESTORED_OK",JSON.stringify({...stats,renderMs,
      ms:Math.round(performance.now()-start),rssMaxKiB:process.resourceUsage().maxRSS}));
  } finally {
    await session.close();
    await browser.close();
    sql("DROP ROLE nk_reader,nk_progress_login,nk_book_login;");
  }
}
