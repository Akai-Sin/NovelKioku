import { connectivity } from "./connectivity.ts";
import { validCommand,type BookmarkAction } from "../../src/modules/reader/bookmarks.ts";
import type { ProgressAction } from "../../src/modules/reader/progress.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Browser, Page } from "playwright-core";
import ts from "typescript";
import type { ShelfTools,Listing, LoadListing, ReadChapter, ChapterView } from "../../src/modules/library/view.ts";
import { contrast, reflow, spacing } from "./accessibility.ts";

const asset = (name:string) => readFileSync(new URL("../../src/app/"+name,import.meta.url),"utf8");
const css = asset("_ui/private-shelf.css");
const js = ts.transpileModule(asset("_ui/private-shelf.ts"),{
  compilerOptions:{ module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022 },
}).outputText;
const progressJS=ts.transpileModule(asset("_ui/reading-progress.ts"),{
  compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},
}).outputText;
const bookJS=ts.transpileModule(asset("_ui/bookmark-controls.ts"),{
  compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},
}).outputText;
const searchJS=ts.transpileModule(asset("_ui/shelf-search.ts"),{
  compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},
}).outputText;
const origin="https://shelf.invalid/";
const bytes={ js:Buffer.byteLength(js),css:Buffer.byteLength(css) };

// A Playwright binding supplies the typed data only. No listening socket,
// credentials in browser code, real host, remote request or public route.
export async function shelfPage(browser:Browser,load:LoadListing,exercise:(page:Page)=>Promise<void>,timeout=12000,read?:ReadChapter,touch=false,progress?:ProgressAction,books?:BookmarkAction,tools?:ShelfTools,
  prepare?:(page:Page)=>Promise<void>) {
  assert.ok(Buffer.byteLength(searchJS)<12288);
  assert.ok(bytes.js<16384 && bytes.css<8192);
  assert.ok(Buffer.byteLength(progressJS)<5120 && Buffer.byteLength(bookJS)<5120);
  const page=await browser.newPage({ hasTouch:touch,serviceWorkers:"block",viewport:{width:320,height:840} });
  page.setDefaultTimeout(5000);
  let unexpected=0, errors=0, assets=0;
  page.on("pageerror",()=>errors++);
  page.on("console",message=>{
    if (message.type()!=="warning" || /ĐÊM%_|Sau Đêm%_|SENSITIVE_MARKER|synthetic-provider-secret/i.test(message.text())) errors++;
  });
  page.on("websocket",()=>unexpected++);
  const html='<!doctype html><html lang="vi"><meta charset="utf-8"><title>Thư viện</title>'+
    '<link rel="stylesheet" href="/style"><main></main><script type="module" src="/ui"></script></html>';
  const content=new Map([
    [origin,["text/html",html]],
    [origin+"style",["text/css",asset("globals.css").replace('@import "tailwindcss";',"")+css]],
    [origin+"ui",["text/javascript",js+(tools?searchJS:"")+(progress?progressJS:"")+(books?bookJS:"")+"\nwindow.mountTestShelf=()=>window.closeShelf=mountShelf(document.querySelector('main'),window.loadShelf,"+timeout+",window.readChapter,window.progressAction?((el,id)=>readingProgress(el,id,window.progressAction,window.bookAction?((pos,jump)=>bookmarkControls(id,window.bookAction,pos,jump)):undefined)):undefined,{titles:window.searchTitles,find:window.findText},window.searchTitles||window.findText?mountShelfSearch:undefined);window.mountTestShelf();"]],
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
    if(books) await page.exposeFunction("bookAction",async (...args:unknown[])=>{
      const [handle,command]=args;
      if(args.length!==2 || typeof handle!=="string" || !validCommand(command)) return {state:"invalid"};
      try { return await books(handle,command); } catch { return {state:"unavailable"}; }
    });
    if(progress) await page.exposeFunction("progressAction",async (...args:unknown[])=>{
      const [handle,mark]=args;
      if(args.length!==2 || typeof handle!=="string" || (mark!==null && typeof mark!=="number"))
        return {state:"invalid"};
      try { return await progress(handle,mark); } catch { return {state:"unavailable"}; }
    });
    if (tools?.titles) await page.exposeFunction("searchTitles",tools.titles);
    if (tools?.find) await page.exposeFunction("findText",tools.find);
    // Establish a deterministic connected baseline before navigating the isolated origin.
    await connectivity(page,false);
    await prepare?.(page);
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
  await searchControls(browser);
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
  const replacement="\ufeffĐêm a\u0306\u0301 🌙\r\nÁnh trăng.";
  const prefix=Buffer.byteLength(replacement.split("Ánh")[0]??"");
  let changed=false,saved=false,marked=false,removed=false;
  const prior={handle:"o".repeat(32),offset:null};
  const latest={handle:"n".repeat(32),offset:prefix};
  await shelfPage(browser,async h=>pages[h??"root"]??null,async page=>{
    for(const name of ["Đêm","Tập 7 Mưa","Chương 1 Sông"])
      await page.getByRole("button",{name,exact:true}).press("Enter");
    // Force the reply to move focus before the activating key is released.
    await page.getByRole("button",{name:"Kiểm tra vị trí",exact:true}).focus();
    await page.keyboard.down("Enter");
    await page.locator("article:focus").waitFor();
    await page.keyboard.up("Enter");
    assert.equal(await page.locator(".save-location > p").first().textContent(),"Đã trở lại vị trí đã lưu.");
    await changeEdition(page,async()=>{changed=true;return replacement;},async()=>{});
  },12000,async()=>changed?{state:"published",text:replacement,revision:"new"}:ready,false,async(id,mark)=>{
    if(!changed) return {state:"current",index:0,byteOffset:0};
    if(id!=="new") return {state:"outdated"};
    if(mark===null) return saved?{state:"current",index:replacement.indexOf("Ánh"),byteOffset:prefix}:{state:"older"};
    saved=mark===prefix;
    return {state:saved?"saved":"invalid"};
  },async(id,c)=>{
    if(!changed) return {state:"created"};
    if(id!=="new") return {state:"outdated"};
    if(c.op==="list") return {state:"list",items:removed?[latest]:marked?[prior,latest]:[prior]};
    if(c.op==="create") {
      marked=c.mark===prefix;
      return {state:marked?"created":"invalid"};
    }
    if(c.op==="remove" && c.entry===prior.handle) { removed=true; return {state:"removed"}; }
    if(c.op==="resume" && c.entry===latest.handle) return {state:"current",index:replacement.indexOf("Ánh")};
    return {state:"invalid"};
  });
  assert.ok(saved && marked && removed);
  console.log("SYNTHETIC_EDITION_SWITCH_OK");
  const marks:(number|null)[]=[];
  await shelfPage(browser,async h=>pages[h??"root"]??null,async page=>{
    await page.setViewportSize({width:320,height:640});
    const button=(name:string)=>page.getByRole("button",{name,exact:true});
    for(const label of ["Đêm","Tập 7 Mưa","Chương 1 Sông","Kiểm tra vị trí"]) await button(label).press("Enter");
    await page.getByText("Đã trở lại vị trí đã lưu.").waitFor();
    assert.equal(await page.locator("article").evaluate(el=>getSelection()?.focusNode===el.firstChild && getSelection()?.focusOffset===1),true);
    await button("Lưu vị trí").click();
    await page.getByText("Vị trí không đổi.").waitFor();
    await button("Cuối chương").click();
    await button("Lưu vị trí").click();
    await page.getByText("Chưa xác nhận được. Hãy kiểm tra lại.").waitFor();
    assert.ok(await button("Lưu vị trí").isDisabled());
    await button("Kiểm tra vị trí").click();
    await button("Đầu chương").click();
    await button("Thay vị trí cũ").click();
    await page.getByText("Đã lưu vị trí.").waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  },12000,async()=>ready,false,async (id,mark)=>{
    if(id!=="opaque") throw new Error();
    marks.push(mark);
    switch(marks.length) {
      case 1:return {state:"current",byteOffset:3,index:1};
      case 2:return {state:"unchanged"};
      case 3:throw new Error();
      case 4:return {state:"older"};
      default:return {state:"saved"};
    }
  });
  assert.deepEqual(marks,[null,3,Buffer.byteLength(text),null,0]);
  console.log("SYNTHETIC_PROGRESS_OK");
  const actions:string[]=[];
  await shelfPage(browser,async h=>pages[h??"root"]??null,async page=>{
    const button=(name:string)=>page.getByRole("button",{name,exact:true});
    for(const label of ["Đêm","Tập 7 Mưa","Chương 1 Sông","Dấu trang"]) await button(label).press("Enter");
    await page.getByText("Dấu 2 · Phiên bản cũ").waitFor();
    assert.equal(await button("Đọc từ dấu 2").count(),0);
    assert.equal(await page.locator("article img").count(),0);
    await inspectLocatorControls(page);
    await button("Đọc từ dấu 1").press("Enter");
    await page.getByText("Đã đến dấu trang.").waitFor();
    assert.ok(await page.locator("article").evaluate(el=>document.activeElement===el && getSelection()?.focusOffset===1));
    await button("Đánh dấu vị trí").click();
    await page.getByText("Chưa xác nhận được. Hãy xem lại danh sách dấu trang.").waitFor();
    assert.ok(await button("Đánh dấu vị trí").isDisabled());
    await button("Dấu trang").click();
    await button("Xóa dấu 2").press("Enter");
    await page.getByText("Đã xóa dấu trang.").waitFor();
    assert.ok(await button("Dấu trang").evaluate(el=>document.activeElement===el));
  },12000,async()=>ready,false,async()=>({state:"missing"}),async(_,c)=>{
    actions.push(c.op);
    if(c.op==="list") return {state:"list",items:[{handle:"a".repeat(32),offset:3},{handle:"b".repeat(32),offset:null}]};
    if(c.op==="resume") return {state:"current",index:1};
    if(c.op==="create") { actions.push(String(c.mark)); throw new Error(); }
    return {state:"removed"};
  });
  assert.deepEqual(actions,["list","resume","create","3","list","remove"]);
  console.log("SYNTHETIC_BOOKMARK_OK",Buffer.byteLength(bookJS));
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
    await checkPreferences(page);
    assert.ok(calls===1 && await article.textContent()===text);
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
    assert.equal(await page.getByRole("combobox",{name:"Màu trang"}).inputValue(),"paper");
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
    await page.evaluate(()=>Reflect.get(window,"mountTestShelf")());
    mode="ready";
    await start();
    await article.waitFor();
    await button("Tùy chỉnh đọc").click();
    assert.equal(await page.getByRole("combobox",{name:"Màu trang"}).inputValue(),"midnight");
    console.log("PRIVATE_READING_BROWSER_OK",JSON.stringify({calls,ratios,bytes}));
  },900,async handle=>{
    calls++;
    if(mode==="hold") return new Promise<ChapterView>(resolve=>{release=resolve;});
    if(mode==="fault") throw new Error("SENSITIVE_MARKER");
    if(mode==="missing") return {state:"unavailable"};
    if(handle==="b") return {state:"unpublished"};
    return handle==="a" ? ready : {...ready,text:""};
  },true);
}


// Measure only change dispatch through synchronous layout, excluding digest verification.
export async function adjustReading(page:Page) {
  const toggle=page.getByRole("button",{name:"Tùy chỉnh đọc"});
  if(await toggle.getAttribute("aria-expanded")==="false") await toggle.click();
  const measurements=await page.evaluate(async()=>{
    const article=document.querySelector("article");
    if (!article) throw new Error("Missing reading surface");
    const original=article.firstChild;
    const hash=async()=>{
      const bytes=new TextEncoder().encode(article.textContent??"");
      return new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)).join();
    };
    const initial=await hash();
    const changes=[...document.querySelectorAll<HTMLSelectElement>(".reader-fields select")];
    const values=["xl","loose","wide","sans","paper"];
    const ms:number[]=[];
    if(changes.length!==values.length) throw new Error("Preference count");
    for(const [i,select] of changes.entries()) {
      select.focus({preventScroll:true});
      const start=performance.now();
      select.value=values[i]??"";
      select.dispatchEvent(new Event("change",{bubbles:true}));
      void article.offsetHeight;
      ms.push(Math.round((performance.now()-start)*10)/10);
      if(document.activeElement!==select || !article.isConnected || article.firstChild!==original ||
         select.value!==values[i] || await hash()!==initial) throw new Error("Reading layout changed selection");
    }
    return ms;
  });
  return measurements;
}

async function checkPreferences(page:Page) {
  const toggle=page.getByRole("button",{name:"Tùy chỉnh đọc"});
  const controls=page.getByRole("combobox");
  const values=()=>controls.evaluateAll(items=>items.map(el=>(el as HTMLSelectElement).value));
  const defaults=["normal","normal","normal","serif","midnight"];
  const style=()=>page.locator("article").evaluate(el=>{
    const s=getComputedStyle(el);
    return [s.fontSize,s.lineHeight,s.width,s.fontFamily,s.color,s.backgroundColor];
  });
  await page.setViewportSize({width:1440,height:840});
  await toggle.focus();
  await page.keyboard.press("Enter");
  assert.equal(await toggle.getAttribute("aria-expanded"),"true");
  assert.deepEqual(await values(),defaults);
  const original=await style();
  const allowed=[["small","normal","large","xl"],["tight","normal","loose"],
    ["narrow","normal","wide"],["serif","sans"],["midnight","paper"]];
  assert.deepEqual(await controls.evaluateAll(els=>els.map(el=>
    Array.from(el.querySelectorAll("option"),o=>o.value))),allowed);
  for (const [i,name] of ["Cỡ chữ","Giãn dòng","Độ rộng trang","Phông chữ","Màu trang"].entries()) {
    const field=page.getByRole("combobox",{name,exact:true});
    for(const value of allowed[i]??[]) {
      await field.selectOption(value);
      assert.equal(await field.inputValue(),value);
    }
    await field.evaluate(el=>{
      if(!(el instanceof HTMLSelectElement)) throw new Error();
      el.add(new Option("Invalid","url(https://example.invalid)"));
      el.selectedIndex=el.length-1;
      el.dispatchEvent(new Event("change"));
      el.remove(el.length-1);
    });
    assert.equal(await field.inputValue(),defaults[i]);
  }
  assert.deepEqual(await style(),original);
  await toggle.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowDown");
  assert.equal(await controls.first().inputValue(),"large");
  assert.ok(await controls.first().evaluate(el=>el.matches(":focus-visible")));
  await page.getByText("Cỡ chữ · Lớn").waitFor();
  const night=await contrast(page);
  const width=controls.nth(2);
  await width.selectOption("narrow");
  assert.notEqual((await style())[2],original[2]);
  await width.selectOption("normal");
  const timings=await adjustReading(page);
  const changed=await style();
  for(const i of [0,1,3,4,5]) assert.notEqual(changed[i],original[i]);
  const paper=await contrast(page);
  const reset=page.getByRole("button",{name:"Đặt lại"});
  await reset.focus();
  await page.keyboard.press("Space");
  assert.deepEqual(await values(),defaults);
  assert.deepEqual(await style(),original);
  await page.getByText("Đã đặt lại tùy chọn đọc.").waitFor();
  assert.ok(await reset.evaluate(el=>el===document.activeElement));
  await adjustReading(page);
  for(const w of [320,768,1440]) {
    await page.setViewportSize({width:w,height:840});
    await page.evaluate(()=>{document.documentElement.style.fontSize="200%";});
    await reflow(page);
    assert.ok(await page.locator(".reader-options :is(button,select)").evaluateAll(els=>els.length===7 &&
      els.every(el=>el.clientWidth>=42 && el.clientHeight>=42 && el.getBoundingClientRect().height>=44 &&
        el.getBoundingClientRect().width>=44 && el.scrollWidth<=el.clientWidth+1)));
    await page.evaluate(()=>{document.documentElement.style.fontSize="";});
  }
  await toggle.tap();
  assert.equal(await toggle.getAttribute("aria-expanded"),"false");
  await toggle.tap();
  assert.equal(await toggle.getAttribute("aria-expanded"),"true");
  console.log("READING_PREFERENCES_OK",JSON.stringify({night,paper,timings}));
}

// Exercise the same browser interactions on the real disposable adapters and on both smoke runners.
export async function inspectLocatorControls(page:Page) {
  await page.emulateMedia({reducedMotion:"reduce"});
  const jump=page.getByRole("button",{name:"Đọc từ dấu 1",exact:true});
  await jump.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  assert.ok(await jump.evaluate(el=>el===document.activeElement && el.matches(":focus-visible")));
  const ratios=await contrast(page);
  assert.ok(ratios.focus<21);
  for(const width of [320,768,1440]) {
    await page.setViewportSize({width,height:840});
    await page.evaluate(()=>document.documentElement.style.fontSize="200%");
    await reflow(page);
    assert.ok(await page.locator(".save-location button").evaluateAll(buttons=>buttons.length>=8 &&
      buttons.every(b=>b.getBoundingClientRect().width>=44 && b.getBoundingClientRect().height>=44)));
  }
  await page.setViewportSize({width:320,height:840});
  await page.emulateMedia({forcedColors:"active",reducedMotion:"reduce"});
  await spacing(page);
  await reflow(page);
  assert.ok(await page.evaluate(()=>matchMedia("(forced-colors: active)").matches &&
    matchMedia("(prefers-reduced-motion: reduce)").matches && !document.getAnimations().length));
  await page.evaluate(()=>document.documentElement.style.fontSize="");
  await page.emulateMedia({forcedColors:"none",reducedMotion:"no-preference"});
  console.log("READER_LOCATOR_ACCESS_OK",JSON.stringify(ratios));
}

export async function changeEdition(page:Page,publish:()=>Promise<string>,revoked:()=>Promise<void>) {
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const wait=(message:string)=>page.getByText(message,{exact:true}).waitFor();
  const article=page.locator("article");
  const list=button("Dấu trang"),create=button("Đánh dấu vị trí"),inspect=button("Kiểm tra vị trí");
  await create.click();
  await wait("Đã thêm dấu trang.");
  const expected=await publish();
  await button("Lưu vị trí").click();
  await wait("Chương đã thay đổi. Hãy mở lại.");
  await create.click();
  await wait("Chương đã đổi. Hãy mở lại chương.");
  assert.ok(await create.isDisabled() && await button("Lưu vị trí").isDisabled());
  await button("Mục lục").click();
  await page.locator("li button").first().press("Enter");
  await article.waitFor({timeout:20000});
  assert.ok(await article.textContent()===expected);
  await revoked();
  await inspect.click();
  await wait("Vị trí thuộc phiên bản cũ. Chọn vị trí mới nếu muốn thay thế.");
  await list.click();
  await wait("Dấu 1 · Phiên bản cũ");
  assert.equal(await button("Đọc từ dấu 1").count(),0);
  assert.ok(await article.evaluate(el=>!el.contains(getSelection()?.focusNode??null)));

  // Choose the scalar boundary after the BOM, combining marks, supplementary scalar and CRLF.
  const index=expected.indexOf("\r\n")+2;
  assert.ok(index>1 && index<expected.length);
  await article.evaluate((el,index)=>{
    if(!el.firstChild) throw new Error("Missing text");
    el.focus();
    getSelection()?.collapse(el.firstChild,index);
    el.dispatchEvent(new KeyboardEvent("keyup",{key:"ArrowRight"}));
  },index);
  await wait("Đã chọn vị trí trong chương.");
  await button("Thay vị trí cũ").click();
  await wait("Đã lưu vị trí.");
  await create.click();
  await wait("Đã thêm dấu trang.");
  const exact=async()=>assert.ok(await article.evaluate((el,index)=>document.activeElement===el &&
    getSelection()?.focusNode===el.firstChild && getSelection()?.focusOffset===index,index));
  await button("Đầu chương").click();
  await inspect.click();
  await wait("Đã trở lại vị trí đã lưu.");
  await exact();
  await button("Cuối chương").click();
  await list.click();
  await wait("Dấu 2 · Byte "+Buffer.byteLength(expected.slice(0,index)));
  await button("Đọc từ dấu 2").press("Enter");
  await wait("Đã đến dấu trang.");
  await exact();
  await list.click();
  await button("Xóa dấu 1").click();
  await wait("Đã xóa dấu trang.");
  await list.click();
  await wait("Số dấu trong chương là 1.");
  await button("Đọc từ dấu 1").click();
  await wait("Đã đến dấu trang.");
  await exact();
}

async function searchControls(browser:Browser) {
  const hostile="<img src=x onerror=alert(1)>%_$";
  const late=Promise.withResolvers<void>();
  let titles=0,opens=0,finds=0;
  const text="\ufeff🌙Đe\u0302m";
  await shelfPage(browser,async()=>({kind:"novels",items:[],next:null}),async page=>{
    const button=(name:string)=>page.getByRole("button",{name,exact:true});
    const show=async()=>page.locator(".shelf-search summary").press("Enter");
    const input=page.locator(".shelf-search input[type=search]");
    const note=page.locator(".shelf-search [role=status]");
    const submit=async(term:string)=>{
      await input.fill(term);
      await input.press("Enter");
    };
    await show();
    await submit(" ");
    await page.getByText(/Nhập từ khóa hợp lệ/).waitFor();
    await input.fill(hostile);
    assert.equal(titles,0);
    await page.getByLabel("Loại tiêu đề").selectOption("chapter");
    await input.press("Enter");
    await page.getByText("Đang tìm…").waitFor();
    await button("Làm mới kết quả").click();
    await button(hostile).waitFor();
    late.resolve();
    await page.getByText(/Còn trang sau/).waitFor();
    assert.ok(await note.evaluate(el=>el===document.activeElement));
    assert.equal(await page.locator("img,iframe").count(),0);
    for(const width of [320,768,1440]) {
      await page.setViewportSize({width,height:840});
      await page.evaluate(()=>{document.documentElement.style.fontSize="200%";});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.emulateMedia({forcedColors:"active",reducedMotion:"reduce"});
    await button("Kết quả tiếp theo").press("Enter");
    await page.getByText(/Trang cuối/).waitFor();
    await submit("trống");
    await page.getByText("Không có kết quả.").waitFor();
    await submit("lớn");
    await page.getByText(/Phạm vi không khả dụng/).waitFor();
    await submit("lỗi");
    await page.getByText(/Không thể tìm/).waitFor();
    await submit("chậm");
    await page.getByText(/Đã hết thời gian tìm/).waitFor();
    await submit(hostile);
    await button(hostile).press("Enter");
    await page.locator("article").waitFor();
    await show();
    await input.fill("dem");
    assert.equal(finds,0);
    await input.press("Enter");
    await button("Đến vị trí").press("Enter");
    assert.equal(await page.evaluate(()=>getSelection()?.toString()),"Đe\u0302m");
    const before=[titles,finds,opens];
    await connectivity(page,true);
    await page.getByText(/Mất kết nối/).waitFor();
    await button("Tải lại chương").click();
    assert.ok(await page.evaluate(()=>document.activeElement?.textContent?.startsWith("Mất kết nối")));
    await input.press("Enter");
    assert.ok(await page.locator("article").textContent()===text);
    await connectivity(page,false);
    await page.getByText(/Hãy làm mới để kiểm tra/).waitFor();
    assert.deepEqual([titles,finds,opens],before);
    const features=await page.evaluate(async()=>{
      const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
      return {secure:isSecureContext,isolated:crossOriginIsolated,worker:typeof Worker==="function",
        wasm:typeof WebAssembly==="object",opfs:typeof navigator.storage.getDirectory==="function",
        nonExportable:!key.extractable,databases:(await indexedDB.databases()).length,
        registrations:(await navigator.serviceWorker.getRegistrations()).length};
    });
    assert.equal(features.databases+features.registrations,0);
    console.log("OFFLINE_READER_OK",JSON.stringify(features));
    await button("Tải lại chương").click();
    await page.locator("article").waitFor();
    await show();
    assert.equal(await input.inputValue(),"");
    assert.equal(await button("Vị trí sau").count(),0);
    await submit("dem");
    await page.getByText(/Bản đang mở đã thay đổi/).waitFor();
    assert.equal(opens,2);
    await page.evaluate(()=>Reflect.get(window,"closeShelf")());
    assert.equal(await page.locator("article,input,option").count(),0);
  },900,async()=>({state:"published",text,revision:"revision"+(++opens)}),false,undefined,undefined,{
    async titles(kind,term,local,after) {
      assert.equal(kind,"chapter"); assert.ok(!local);
      titles++;
      if(titles===1) {await late.promise;return {state:"ready",items:[],next:null};}
      if(term==="chậm") await new Promise(resolve=>setTimeout(resolve,1100));
      if(term==="lớn") return {state:"unavailable"};
      if(term==="lỗi") return {state:"error"};
      return {state:"ready",items:term==="trống"?[]:[{title:hostile,open:"chapter"}],
        next:after || term==="trống"?null:"next"};
    },
    async find(revision) {
      finds++;
      if(revision!=="revision1") return {state:"stale"};
      return {state:"ready",revision,spans:[{start:3,end:text.length}],truncated:false};
    }
  });
  console.log("SHELF_SEARCH_BROWSER_OK",JSON.stringify({titles,finds,opens,js:Buffer.byteLength(searchJS)}));
}
