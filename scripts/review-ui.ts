// Local review only. Fixed synthetic views, never navigate to a supplied URL.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, type Page } from "playwright-core";
import { shelfPage } from "../tests/support/shelf-browser.ts";
import { editorPage } from "../tests/support/editor-browser.ts";
import type { Listing } from "../src/modules/library/view.ts";

const folder = "out/review-12-1";
await mkdir(folder, { recursive: true });
const sizes = [
  { width: 1440, height: 960 }, { width: 768, height: 1024 }, { width: 390, height: 844 },
];
const text = [
  "Mưa đã tạnh. Từ mái hiên, những giọt nước cuối cùng rơi xuống mặt sân. Phía bên kia hồ, những ngọn đèn đã bắt đầu sáng.",
  "Tôi đặt tách trà lên bậu cửa. Trên mặt nước phẳng lặng, vầng trăng như một trang giấy mỏng, khẽ rung theo từng nhịp gió.",
  "“Ngày mai mình đi sớm nhé?”",
  "Tôi gật đầu. Mùa hạ năm ấy, chúng tôi vẫn thường men theo lối nhỏ ra bến thuyền, chờ chuyến đò đầu tiên chở nắng về qua dãy núi.",
].join("\n\n");
const titles = ["Sau cơn mưa", "Ánh đèn bên cửa sổ", "Mùa hạ năm ấy", "Gió qua miền nhớ", "Bên kia chân trời", "Đêm trên sông"];
const pages: Record<string, Listing> = {
  root: { kind: "novels", items: titles.map((title,i) => ({ title, position:null, open:"v"+i })), next:null },
  v0: { kind:"volumes", items:[{ title:"Mùa mưa", position:1, open:"chapters" }], next:null },
  chapters: { kind:"chapters", items:["Hiên nhà","Một tách trà","Chuyến đò sớm"].map((title,i) =>
    ({ title, position:i+1, open:"chapter"+i })), next:null },
};
async function shot(page:Page, name:string) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
  await page.screenshot({ path:folder+"/"+name+".png", animations:"disabled", timeout:8000 });
}

const origin = "http://127.0.0.1:3197";
const browser = await chromium.launch({ channel:"chrome" });
const server = spawn(process.execPath, [createRequire(import.meta.url).resolve("next/dist/bin/next"),
  "start","--hostname","127.0.0.1","--port","3197"], { env:{ ...process.env,NEXT_TELEMETRY_DISABLED:"1" } });
try {
  let ready = false;
  server.stdout.on("data", chunk => { if(String(chunk).includes("Ready in")) ready = true; });
  for(let i=0;i<150 && !ready && server.exitCode===null;i++) await delay(100);
  assert.ok(ready && server.exitCode===null);
  for(const viewport of sizes) {
    const suffix = "-"+viewport.width;
    const page = await browser.newPage({viewport,serviceWorkers:"block",hasTouch:viewport.width<1024});
    await page.route("**/*",route => new URL(route.request().url()).origin===origin &&
      (route.request().method()==="GET" || (route.request().method()==="POST" && route.request().url()===origin+"/api/account")) ? route.continue() : route.abort());
    for (const [name,path] of Object.entries({home:"/",library:"/library",novel:"/novel/1001",reader:"/novel/1001/chapter/1",studio:"/novel/1001/studio",login:"/login",import:"/import-novel"})){
      const loaded=page.waitForResponse(response=>response.url()===origin+"/api/account" && response.request().method()==="POST", {timeout:20000});
      await page.goto(origin+path,{waitUntil:"domcontentloaded",timeout:15000});
      assert.equal((await loaded).status(),503);
      if(name==="login") await page.getByText("Chưa mở dịch vụ tài khoản trên môi trường này.").waitFor();
      await shot(page,"catalog-"+name+suffix);
      if(name==="login"){
        await page.getByText("Đăng ký",{exact:true}).click();
        await shot(page,"catalog-register"+suffix);
      }
    }
    await page.goto(origin+"/preview",{waitUntil:"networkidle",timeout:15000});
    for(const id of ["library","reader","studio"]) {
      if(id!=="library") await page.locator('.nk-workspace-nav a[href="#'+id+'-preview"]').click();
      await page.locator('.nk-workspace-nav [aria-current][href="#'+id+'-preview"]').waitFor({timeout:4000});
      await shot(page,"preview-"+id+suffix);
    }
    if(viewport.width===768) {
      for(const state of ["locked","stale","failed","recovery"]) {
        await page.locator("#studio-demo-state").selectOption(state);
        await shot(page,"preview-"+state);
      }
      await page.locator('.nk-workspace-nav a[href="#library-preview"]').click();
      await page.evaluate(()=>window.scrollTo(0,0));
      for(const state of ["empty","loading","error"]) {
        await page.locator("#library-demo-state").selectOption(state);
        await shot(page,"preview-"+state);
      }
    }
    await page.close();
    await shelfPage(browser,async handle=>pages[handle??"root"]??null,async shelf=>{
      await shelf.setViewportSize(viewport);
      const choose=(name:string)=>shelf.getByRole("button",{name,exact:true}).click();
      await shelf.locator(".shelf-list").waitFor();
      await shot(shelf,"library"+suffix);
      await choose("Sau cơn mưa");
      await choose("Tập 1 Mùa mưa");
      await shelf.locator(".shelf-list").waitFor();
      await shot(shelf,"chapters"+suffix);
      await choose("Chương 2 Một tách trà");
      await shelf.locator("article").waitFor();
      await shelf.evaluate(()=>window.scrollTo(0,0));
      await shot(shelf,"reader"+suffix);
      await choose("Tùy chỉnh đọc");
      await shot(shelf,"options"+suffix);
    },12000,async()=>({state:"published",revision:"sample",text}),viewport.width<1024);
    await editorPage(browser,{title:"Một tách trà",text,version:3,published:true,outdated:false,
      handle:"draft",choices:[{handle:"older",label:"Phiên bản 2"}]},
      async(_,op)=>op==="compare"?{state:"reference",text:text.slice(0,text.indexOf("\n"))}:{state:"conflict"},
      async editor=>{
        await editor.setViewportSize(viewport);
        await shot(editor,"studio"+suffix);
        await editor.locator("summary").click();
        await editor.getByRole("button",{name:"Phiên bản 2",exact:true}).click();
        await editor.locator("details pre").waitFor();
        await editor.evaluate(()=>window.scrollTo(0,0));
        await shot(editor,"history"+suffix);
        const draft = text+" Hôm ấy trời trong.";
        await editor.locator("textarea").fill(draft);
        await editor.getByRole("button",{name:"Lưu bản nháp",exact:true}).click();
        await editor.getByText(/Có bản mới hơn/).waitFor();
        assert.equal(await editor.locator("textarea").inputValue(),draft);
        await editor.locator("[data-tone=attention]").evaluate(el=>el.scrollIntoView({block:"center"}));
        await shot(editor,"conflict"+suffix);
      },false,undefined,viewport.width<1024);
  }
  const form = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:"block"});
  form.setDefaultTimeout(6000);
  await form.route("**/*", route=>{
    const req=route.request();
    if(req.url()===origin+"/api/account"){
      const data=JSON.parse(req.postData()??"{}") as {action:string};
      return data.action==="list"?route.fulfill({json:{name:"tacgia",books:[]}}):route.fulfill({status:409,json:{}});
    }
    return new URL(req.url()).origin===origin && req.method()==="GET"?route.continue():route.abort();
  });
  await form.goto(origin+"/import-novel");
  await form.getByLabel("Tên truyện",{exact:true}).fill("Một buổi sáng");
  await form.getByLabel("Tiêu đề chương 1").fill("Hoa nở");
  await form.getByLabel("Nội dung tiếng Việt").fill(text);
  await form.getByText("+ Thêm chương").click();
  await form.getByLabel("Tiêu đề chương 2").fill("Trời xanh");
  await form.getByLabel("Nội dung tiếng Việt").fill(text);
  await form.locator(".author input[type=checkbox]").first().check();
  await form.getByLabel("Công khai để mọi người đọc").uncheck();
  await form.getByRole("button",{name:"Lưu và ẩn truyện"}).click();
  await form.getByText(/Truyện đã được sửa/).waitFor();
  assert.equal(await form.getByLabel("Nội dung tiếng Việt").inputValue(),text);
  await shot(form,"author-conflict-390");
  await form.close();
  console.log("STORY_EDITOR_OK");
  console.log("UI_REVIEW_OK",browser.version());
} finally {
  server.kill();
  await browser.close();
}
