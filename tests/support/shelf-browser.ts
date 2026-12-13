import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Browser, Page } from "playwright-core";
import ts from "typescript";
import type { Listing, LoadListing, ReadChapter, ChapterView } from "../../src/modules/library/view.ts";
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
export async function shelfPage(browser:Browser,load:LoadListing,exercise:(page:Page)=>Promise<void>,timeout=12000,read?:ReadChapter) {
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
    [origin+"ui",["text/javascript",js+"\nwindow.closeShelf=mountShelf(document.querySelector('main'),window.loadShelf,"+timeout+",window.readChapter);"]],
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
    if (read) await page.exposeFunction("readChapter",async (handle:unknown)=>{
      if (typeof handle!=="string") throw new Error("Unavailable");
      try { return await read(handle); } catch { throw new Error("Unavailable"); }
    });
    await page.goto(origin);
    await exercise(page);
    await page.evaluate(()=>Reflect.get(window,"closeShelf")());
    assert.equal(await page.locator("main *").count(),0);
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
  await syntheticReading(browser);
}

async function syntheticReading(browser:Browser) {
  const text='\ufeff\r\nMưa a\u0306\u0301 🌙\n<img src=x onerror=alert(1)>\n'+"Đ".repeat(600);
  const item=(title:string,open:string,position:number|null)=>({title,open,position});
  const pages:Record<string,Listing>={
    root:{kind:"novels",items:[item("Đêm","v",null)],next:null},
    v:{kind:"volumes",items:[item("Mưa","c",7)],next:null},
    c:{kind:"chapters",items:[item("Sông","a",1),item("Biển","b",8)],next:"tail"},
    tail:{kind:"chapters",items:[item("Nắng","d",2147483647)],next:null},
  };
  let mode="ready",calls=0;
  let release:((view:ChapterView)=>void)|undefined;
  const ready:ChapterView={state:"published",text,revision:"opaque"};
  await shelfPage(browser,async h=>pages[h??"root"]??null,async page=>{
    const button=(name:string)=>page.getByRole("button",{name,exact:true});
    const next=button("Chương sau"),prev=button("Chương trước"),retry=button("Thử lại");
    const article=page.getByRole("article");
    const status=page.getByRole("status");
    const wait=(message:string)=>status.filter({hasText:message}).waitFor();
    const start=async()=>{
      await button("Đêm").click();
      await button("Tập 7 Mưa").click();
      await button("Chương 1 Sông").focus();
      await page.keyboard.press("Enter");
    };
    await start();
    await article.waitFor();
    assert.ok(await prev.isDisabled() && calls===1);
    assert.ok(await article.textContent()===text && !await page.locator("img").count());
    assert.ok(await page.locator("h1:focus").count() && await status.getAttribute("aria-atomic")==="true");
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.keyboard.press("Tab");
    const ratios=await contrast(page);
    for(const width of [320,768,1440]) {
      await page.setViewportSize({width,height:820});
      await reflow(page);
      await spacing(page);
      await reflow(page);
    }
    await page.emulateMedia({forcedColors:"active"});
    await page.setViewportSize({width:320,height:820});
    await reflow(page);
    assert.ok(await page.evaluate(()=>matchMedia("(forced-colors: active)").matches && !document.getAnimations().length));
    await next.click();
    await wait("Chương chưa xuất bản");
    assert.equal(await article.count(),0);
    await next.click();
    await wait("Bản dịch đã xuất bản còn trống");
    assert.ok(await next.isDisabled());
    await prev.click();
    await wait("Chương chưa xuất bản");
    mode="missing";
    await prev.click();
    await wait("Không tìm thấy chương");
    mode="fault";
    await next.click();
    await retry.waitFor();
    assert.ok(!await article.count() && !((await page.content()).includes("SENSITIVE_MARKER")));
    mode="hold";
    await retry.click();
    await wait("Đã hết thời gian");
    mode="ready";
    await retry.click();
    await wait("Chương chưa xuất bản");
    release?.(ready);
    await button("Mục lục").click();
    await button("Chương 8 Biển").waitFor();
    assert.ok(await button("Chương 8 Biển").evaluate(el=>el===document.activeElement));
    mode="hold";
    await button("Chương 1 Sông").click();
    await wait("Đang tải chương");
    mode="ready";
    await next.click();
    await wait("Chương chưa xuất bản");
    release?.(ready);
    await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>r())));
    assert.equal(await article.count(),0);
    await prev.click();
    await article.waitFor();
    await button("Làm mới thư viện").click();
    assert.equal(await article.count(),0);
    mode="hold";
    await start();
    await wait("Đang tải chương");
    await page.evaluate(()=>Reflect.get(window,"closeShelf")());
    release?.(ready);
    await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>r())));
    assert.equal(await page.locator("main *").count(),0);
    console.log("PRIVATE_READING_BROWSER_OK",JSON.stringify({calls,ratios,bytes}));
  },900,async handle=>{
    calls++;
    if(mode==="hold") return new Promise<ChapterView>(resolve=>{release=resolve;});
    if(mode==="fault") throw new Error("SENSITIVE_MARKER");
    if(mode==="missing") return {state:"unavailable"};
    if(handle==="b") return {state:"unpublished"};
    return handle==="a" ? ready : {...ready,text:""};
  });
}
