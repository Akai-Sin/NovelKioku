import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Browser, Page } from "playwright-core";
import ts from "typescript";
import type { Listing, LoadListing } from "../../src/modules/library/view.ts";
import { contrast, reflow, spacing } from "./accessibility.ts";

const asset = (name:string) => readFileSync(new URL("../../src/app/"+name,import.meta.url),"utf8");
const css = asset("_ui/private-shelf.css");
const js = ts.transpileModule(asset("_ui/private-shelf.ts"),{
  compilerOptions:{ module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022 },
}).outputText;
const origin="https://shelf.invalid/";
const bytes={ js:Buffer.byteLength(js),css:Buffer.byteLength(css) };

// A Playwright binding supplies the typed data only. No listening socket,
// credentials in browser code, real host, remote request or public route.
export async function shelfPage(browser:Browser,load:LoadListing,exercise:(page:Page)=>Promise<void>,timeout=12000) {
  assert.ok(bytes.js<16384 && bytes.css<8192);
  const page=await browser.newPage({ serviceWorkers:"block",viewport:{width:320,height:840} });
  page.setDefaultTimeout(5000);
  let unexpected=0, errors=0, assets=0;
  page.on("pageerror",()=>errors++);
  page.on("websocket",()=>unexpected++);
  const html='<!doctype html><html lang="vi"><meta charset="utf-8"><title>Thư viện</title>'+
    '<link rel="stylesheet" href="/style"><main></main><script type="module" src="/ui"></script></html>';
  const content=new Map([
    [origin,["text/html",html]],
    [origin+"style",["text/css",asset("globals.css").replace('@import "tailwindcss";',"")+css]],
    [origin+"ui",["text/javascript",js+"\nmountShelf(document.querySelector('main'),window.loadShelf,"+timeout+");"]],
  ]);
  try {
    await page.route("**/*",async route=>{
      const pair=content.get(route.request().url());
      if (!pair?.[0] || !pair[1] || route.request().method()!=="GET") {
        unexpected++;
        await route.abort();
        return;
      }
      assets++;
      await route.fulfill({ contentType:pair[0]+"; charset=utf-8",body:pair[1],headers:{
        "Cache-Control":"private, no-store",
        "Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'",
      } });
    });
    await page.exposeFunction("loadShelf",async (handle:unknown)=>{
      if (handle!==null && typeof handle!=="string") throw new Error("Unavailable");
      try { return await load(handle); } catch { throw new Error("Unavailable"); }
    });
    await page.goto(origin);
    await exercise(page);
    assert.equal(assets,3);
    assert.equal(unexpected+errors,0);
    assert.deepEqual(await page.context().storageState({indexedDB:true}),{cookies:[],origins:[]});
    assert.equal(await page.evaluate(async()=>sessionStorage.length+(await caches.keys()).length),0);
    assert.equal(page.url(),origin);
  } finally { await page.close(); }
}

export async function syntheticShelf(browser:Browser) {
  const hostile='<img src="https://example.invalid/a" onerror="alert(1)">';
  const novels:Listing={ kind:"novels",items:[
    {title:"Đêm trên sông",position:null,open:"first"},
    {title:hostile,position:null,open:"second"},
    {title:"Á".repeat(512),position:null,open:"third"},
  ],next:"next" };
  let calls=0;
  let mode:"ready"|"fault"|"empty"|"timeout"|"hold"="ready";
  let release: ((value:Listing)=>void)|undefined;
  await shelfPage(browser,async handle=>{
    calls++;
    if (mode==="fault") throw new Error("SENSITIVE_MARKER");
    if (mode==="timeout" || mode==="hold") return new Promise<Listing>(resolve=>{ release=resolve; });
    if (mode==="empty") return { kind:"novels",items:[],next:null };
    if (handle==="next") return { kind:"novels",items:novels.items.slice(0,1),next:null };
    if (handle==="second") return null;
    if (handle!==null) return { kind:"volumes",items:[],next:null };
    return novels;
  },async page=>{
    const status=page.getByRole("status");
    const button=(name:string)=>page.getByRole("button",{ name,exact:true });
    const refresh=button("Làm mới thư viện");
    const retry=button("Thử lại");
    const back=button("Quay lại");
    const search=page.getByRole("searchbox",{name:"Lọc tiêu đề trên trang này"});
    const first=button("Đêm trên sông");
    const focused=async()=>page.evaluate(()=>document.activeElement?.textContent);
    await first.waitFor();
    assert.equal(await page.locator('.shelf-jacket[aria-hidden="true"]').count(),3);
    assert.equal(await page.locator("img,svg,iframe").count(),0);
    assert.equal(await status.getAttribute("aria-atomic"),"true");
    await page.keyboard.press("Tab");
    assert.equal(await focused(),"Làm mới thư viện");
    const ratios=await contrast(page);
    await page.keyboard.press("Tab");
    assert.ok(await search.evaluate(el=>el===document.activeElement));
    await search.fill("không có");
    assert.match(await status.innerText(),/Không có tiêu đề/);
    await search.fill("đêm");
    assert.equal(await page.locator("li:visible").count(),1);
    assert.equal(calls,1);
    await page.keyboard.press("Tab");
    assert.ok(await first.evaluate(el=>el===document.activeElement));
    await page.keyboard.press("Enter");
    await page.getByText("Truyện chưa có tập.").waitFor();
    await back.click();
    await first.waitFor();
    assert.ok(await first.evaluate(el=>el===document.activeElement));
    await button(hostile).click();
    await page.getByText("Không tìm thấy nội dung.").waitFor();
    await back.click();
    await button("Trang sau").click();
    await page.getByText(/Trang 2/).waitFor();
    await back.click();
    await button("Trang sau").waitFor();
    assert.equal(await focused(),"Trang sau");

    mode="fault";
    await refresh.click();
    await retry.waitFor();
    assert.equal(await focused(),"Thử lại");
    assert.doesNotMatch(await page.content(),/SENSITIVE_MARKER/);
    mode="empty";
    await retry.click();
    await page.getByText("Thư viện chưa có truyện.").waitFor();
    mode="timeout";
    await refresh.click();
    await page.getByText("Đang tải danh sách…").waitFor();
    await retry.waitFor();
    release?.(novels);
    mode="ready";
    await retry.click();
    await first.waitFor();
    mode="hold";
    await first.click();
    await page.getByText("Đang tải danh sách…").waitFor();
    mode="ready";
    await refresh.click();
    await first.waitFor();
    release?.({kind:"volumes",items:[],next:null});
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve())));
    assert.equal(await page.locator("h1").innerText(),"Thư viện");
    assert.equal(await first.count(),1);
    await page.emulateMedia({ reducedMotion:"reduce" });
    assert.equal(await page.evaluate(()=>document.getAnimations().length),0);
    for (const width of [320,768,1440]) {
      await page.setViewportSize({ width,height:840 });
      await reflow(page);
      await spacing(page);
      await reflow(page);
    }
    await page.emulateMedia({ forcedColors:"active" });
    await page.setViewportSize({width:320,height:840});
    await page.evaluate(()=>{ document.documentElement.style.fontSize="200%"; });
    await reflow(page);
    await page.keyboard.press("Tab");
    assert.ok(await page.evaluate(()=>matchMedia("(forced-colors: active)").matches &&
      !!document.querySelector(":focus-visible")));
    console.log("PRIVATE_SHELF_BROWSER_OK",JSON.stringify({ calls,bytes,ratios }));
  },900);
}
