import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createLibrarySession } from "../../src/infrastructure/server.ts";
import { shelfPage } from "../../tests/support/shelf-browser.ts";
import { check, type Catalog } from "./catalog.ts";

type Config = Parameters<typeof createLibrarySession>[0];

export async function verifyShelf(config:Config,token:string,restored:Catalog) {
  const denied=createLibrarySession(config,token+"bad");
  try {
    await assert.rejects(denied.load(null),{ message:"LIST_UNAVAILABLE" });
    check(denied.usage().reader.attempts===0);
  } finally { await denied.close(); }
  const owner=config.admittedOwner;
  const book=restored.novels.find(n=>n.novel_id===owner);
  check(book);
  const privateValues=[owner,token,...restored.novels.map(n=>n.novel_id),
    ...restored.volumes.map(v=>v.volume_id),...restored.chapters.map(c=>c.chapter_id),
    ...restored.requests.flatMap(r=>[r.object_id,r.revision]),
    "Đầu tiên.","Phiên bản mới.","Bản đang chờ.","Dòng cuối.","Đêm a\u0306\u0301","opaque:66"];
  const session=createLibrarySession(config,token,2);
  const browser=await chromium.launch({channel:"chrome"});
  const start=performance.now();
  let totalBytes=0;
  try {
    await shelfPage(browser,async handle=>{
      const view=await session.load(handle);
      const data=JSON.stringify(view);
      check(view && view.items.length<=2 && privateValues.every(value=>!data.includes(value)) &&
        !/ownerId|sourceRef|opaque\/|example\.invalid|chapterId|volumeId|novelId|revisions\/|password|nk_reader/.test(data));
      totalBytes+=Buffer.byteLength(data);
      return view;
    },async page=>{
      const button=(name:string)=>page.getByRole("button",{ name,exact:true });
      const next=button("Trang sau");
      const refresh=button("Làm mới thư viện");
      const title=button(book.title);
      async function find(label:string) {
        for (let i=0; i<3; i++) {
          await page.locator('section[aria-busy="false"]').waitFor();
          if (await button(label).count()) return;
          check(i<2);
          await next.click();
        }
      }
      await find(book.title);
      await title.click();
      await button("Tập 1 Tập hai").click();
      await page.getByText("Tập chưa có chương.").waitFor();
      await button("Quay lại").click();
      await next.click();
      await button("Tập 2147483647 Tập một").click();
      await page.getByText("Chương 1",{exact:true}).waitFor();
      check(await page.getByText("Chương 3",{exact:true}).count()===1);
      await next.click();
      await page.getByText("Chương 2147483647",{exact:true}).waitFor();
      check(await page.getByText("Một a\u0306\u0301 🌙",{exact:true}).count()===1);
      await refresh.click();
      await find("Trống");
      await button("Trống").click();
      await page.getByText("Truyện chưa có tập.").waitFor();
      await refresh.click();
      await find("Thử nghiệm 🌙");
      await button("Thử nghiệm 🌙").click();
      await button("Tập 7 Tập một").click();
      await page.locator(".shelf-text").filter({has:page.getByText("Chương 4",{exact:true})})
        .locator(".shelf-name").filter({hasText:/^Chương 2$/}).waitFor();
      const search=page.getByRole("searchbox");
      const before=session.usage().calls;
      await search.fill("chương 5");
      await page.getByText("Không có tiêu đề phù hợp trên trang này.").waitFor();
      await search.fill("CHƯƠNG 2");
      check(await page.locator("li:visible .shelf-name").textContent()==="Chương 2");
      await search.fill("");
      check(session.usage().calls===before);
      await next.click();
      await page.locator(".shelf-name").filter({hasText:/^Chương 3$/}).waitFor();
      await next.click();
      await page.locator(".shelf-name").filter({hasText:/^Chương 5$/}).waitFor();
      const labels=await page.locator(".shelf-text span").allTextContents();
      check(labels.join("|")==="Chương 13|Chương 5" && !await next.count());
      const html=await page.content();
      check(privateValues.every(value=>!html.includes(value)) && !html.includes("example.invalid") &&
        !html.includes("Phiên bản mới.") && !html.includes("opaque:66") && !html.includes("revisions/"));
    });
    const usage=session.usage();
    check(usage.calls===usage.reader.calls && usage.calls<=21 && usage.maxBytes<=524288);
    console.log("PRIVATE_SHELF_LIVE_OK",JSON.stringify({ ...usage,totalBytes,ms:Math.round(performance.now()-start) }));
  } finally {
    await session.close();
    await browser.close();
  }
}
