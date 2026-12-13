import { randomBytes } from "node:crypto";
import { chromium } from "playwright-core";
import { createLibrarySession, type createChapterReader } from "../../src/infrastructure/server.ts";
import { digest } from "../../src/infrastructure/postgres/envelope.ts";
import type { ChapterSelection } from "../../src/modules/reader/contracts.ts";
import { synthetic, type loopback } from "../../tests/support/r2-loopback.ts";
import { adjustReading, shelfPage } from "../../tests/support/shelf-browser.ts";
import { check, type Catalog } from "./catalog.ts";

type Options=Parameters<typeof createChapterReader>[0];

export async function verifyReading(sql:(s:string)=>string,settings:Pick<Options,"auth"|"admittedOwner"|"encryption">,
  database:Options["database"],token:string,catalog:Catalog,q:ChapterSelection,expected:string,
  bucket?:Awaited<ReturnType<typeof loopback>>) {
  const reader={...database,password:randomBytes(32).toString("hex")};
  const {auth,admittedOwner,encryption}=settings;
  const novel=catalog.novels.find(n=>n.novel_id===q.novelId);
  const volume=catalog.volumes.find(v=>v.novel_id===q.novelId && v.volume_id===q.volumeId);
  check(novel && volume);
  const browser=await chromium.launch({channel:"chrome"});
  sql(`BEGIN; CREATE ROLE nk_reader LOGIN NOINHERIT PASSWORD '${reader.password}';
    GRANT nk_catalog_call TO nk_reader WITH INHERIT FALSE, SET TRUE; COMMIT;`);
  const session=createLibrarySession({auth,admittedOwner,reader},token,2,{database,encryption,bucket:synthetic});
  const start=performance.now();
  let renderMs=0;
  try {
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
      const layoutMs=await adjustReading(page);
      check(before===JSON.stringify(session.usage()));
      console.log("READING_LAYOUT_OK",JSON.stringify({bytes:Buffer.byteLength(expected),layoutMs,
        extraCalls:0,rssMaxKiB:process.resourceUsage().maxRSS}));
      if (bucket) check(await next.isDisabled());
      else {
        check(await prev.isDisabled());
        await next.click();
        await page.getByText("Chương chưa xuất bản.").waitFor();
        check(!await article.count());
        await next.click();
        await page.getByText("Bản dịch đã xuất bản còn trống.").waitFor();
        check(await next.isDisabled());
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
    },25000,async handle=>{
      const result=await session.open(handle);
      const keys=Object.keys(result).sort().join();
      check(keys===(result.state==="published"?"revision,state,text":"state"));
      if(result.state==="published") check(/^[\w-]{43}$/.test(result.revision));
      return result;
    });
    const stats=session.usage(), u=stats.chapters;
    check(u && u.admissions===(bucket?2:5) && u.admissions===u.sql.calls && u.objects.putAttempts===0 &&
      u.objects.getAttempts===(bucket?2:3) && stats.peakHandles<=256 && stats.calls<=12 && !stats.active);
    console.log(bucket?"READING_MAX_OK":"READING_RESTORED_OK",JSON.stringify({...stats,renderMs,
      ms:Math.round(performance.now()-start),rssMaxKiB:process.resourceUsage().maxRSS}));
  } finally {
    await session.close();
    await browser.close();
    sql("DROP ROLE nk_reader;");
  }
}
