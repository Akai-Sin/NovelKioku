import { connectivity } from "./connectivity.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import type { Browser, Page } from "playwright-core";
import type { EditorView, EditorAction } from "../../src/modules/studio/editor.ts";
import { contrast, reflow, spacing } from "./accessibility.ts";

const origin="https://editor.invalid/";
const source=(name:string)=>readFileSync(new URL("../../src/"+name,import.meta.url),"utf8");
const assets=new Map<string,[string,string]>();
for (const name of ["app/_ui/private-studio.ts","app/_ui/studio-format.ts","modules/studio/formatting.ts","modules/studio/editor.ts","shared/revision-values.ts"]) {
  assets.set(origin+name,["text/javascript",ts.transpileModule(source(name),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext},
  }).outputText]);
}
assets.set(origin,["text/html",'<!doctype html><html lang="vi"><meta charset="utf-8"><title>Studio</title>'+
  '<link rel="stylesheet" href="/style"><main></main><script type="module" src="/boot"></script></html>']);
assets.set(origin+"style",["text/css",source("app/globals.css").replace('@import "tailwindcss";',"")+source("app/_ui/private-studio.css")]);
assets.set(origin+"boot",["text/javascript",'import {mountEditor} from "/app/_ui/private-studio.ts";'+
  'window.logoutEditor=mountEditor(document.querySelector("main"),await window.openView(),window.editorAction);']);

export async function editorPage(browser:Browser,view:EditorView,action:EditorAction,
  exercise:(page:Page)=>Promise<void>,clock=false,
  prepare?:(page:Page)=>Promise<void>,touch=true) {
  const page=await browser.newPage({serviceWorkers:"block",hasTouch:touch,viewport:{width:320,height:800}});
  let errors=0,opened=false;
  page.setDefaultTimeout(8000);
  page.on("pageerror",()=>errors++);
  page.on("websocket",()=>errors++);
  page.on("console",msg=>{if(msg.type()!=="warning") errors++;});
  try {
    if(clock) {
      await page.clock.install({time:new Date("2026-01-01T00:00:00Z")});
      await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
    }
    await page.route("**/*",async route=>{
      const asset=assets.get(route.request().url());
      if (!asset || route.request().method()!=="GET") {errors++; await route.abort(); return;}
      await route.fulfill({contentType:asset[0]+"; charset=utf-8",body:asset[1],headers:{
        "Cache-Control":"private, no-store","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'",
      }});
    });
    await page.exposeFunction("openView",()=>{
      if(opened) throw new Error("CLOSED");
      opened=true; return view;
    });
    await page.exposeFunction("editorAction",action);
    // Establish a deterministic connected baseline before navigating the isolated origin.
    await connectivity(page,false);
    await prepare?.(page);
    await page.goto(origin);
    await page.locator("textarea").waitFor();
    await exercise(page);
    assert.equal(errors,0);
    assert.deepEqual(await page.context().storageState({indexedDB:true}),{cookies:[],origins:[]});
    assert.equal(await page.evaluate(async()=> (await caches.keys()).length),0);
    assert.ok(await page.evaluate(()=>!localStorage.length && !sessionStorage.length && !document.cookie));
  } finally { await page.close(); }
}

export async function syntheticEditor(browser:Browser) {
  const original="\ufeffDòng a\u0306\u0301 🌙\r\n<img src=x onerror=alert(1)>";
  const view:EditorView={title:"Bên kia chân trời",text:original,version:1,published:true,outdated:false,
    handle:"start",choices:[{handle:"old",label:"Bản cũ"}]};
  const attempts:string[]=[];
  const started=Promise.withResolvers<void>(),release=Promise.withResolvers<void>();
  await editorPage(browser,view,async(key,op,text)=>{
    if(op==="close") return {state:"unavailable"};
    attempts.push(text??"");
    if(attempts.length===1) throw new Error("LOST");
    started.resolve();
    await release.promise;
    return {state:"saved",version:2,handle:key+"x"};
  },async page=>{
    const area=page.locator("textarea");
    const button=(name:string)=>page.getByRole("button",{name,exact:true});
    await button("Tự động lưu").dispatchEvent("click");
    await area.fill("A");
    await connectivity(page,true);
    await page.getByText(/Mất kết nối/).waitFor();
    await area.press("Control+s");
    await page.clock.fastForward(61000);
    assert.ok(await button("Lưu bản nháp").isDisabled());
    await connectivity(page,false);
    await page.getByText(/Tự lưu vẫn tắt/).waitFor();
    await page.clock.fastForward(61000);
    assert.equal(attempts.length,0);
    await area.press("Control+s");
    const retry=button("Đối soát lần lưu");
    await retry.waitFor();
    await area.fill("B");
    await connectivity(page,true);
    await page.getByText(/Mất kết nối/).waitFor();
    assert.ok(await retry.isDisabled());
    await connectivity(page,false);
    await page.getByText(/Tự lưu vẫn tắt/).waitFor();
    await page.clock.fastForward(61000);
    assert.equal(attempts.length,1);
    assert.ok(await area.inputValue()==="B");
    await retry.dispatchEvent("click");
    await started.promise;
    await page.evaluate(()=>Reflect.get(window,"logoutEditor")());
    release.resolve();
    await page.clock.fastForward(61000);
    assert.deepEqual(attempts,["A","A"]);
    assert.equal(await page.locator("main *").count(),0);
    console.log("OFFLINE_STUDIO_OK",JSON.stringify({manual:attempts.length,automatic:0}));
  },true);
  const writes:string[]=[];
  let closed=false;
  const hold=Promise.withResolvers<void>(),began=Promise.withResolvers<void>();
  await editorPage(browser,view,async (key,op,text)=>{
    if (op==="close") {closed=true; return {state:"unavailable"};}
    if (op==="compare") return {state:"reference",text:original};
    if (typeof text!=="string") return {state:"unavailable"};
    writes.push(text);
    if (writes.length===1) {began.resolve(); await hold.promise;}
    if (writes.length===2) throw new Error("LOST");
    return {state:"saved",version:writes.length+1,handle:key+"x"};
  },async page=>{
    const area=page.getByLabel("Bản dịch tiếng Việt");
    const button=(name:string)=>page.getByRole("button",{name,exact:true});
    const click=async (name:string)=>button(name).evaluate(el=>{if(el instanceof HTMLElement) el.click();});
    const tick=(ms:number)=>page.clock.fastForward(ms);
    const status=page.getByRole("status");
    assert.ok(await area.evaluate(el=>el===document.activeElement));
    await page.keyboard.press("Tab");
    await contrast(page);
    for(const width of [320,768,1440]) {
      await page.setViewportSize({width,height:860});
      await reflow(page);
    }
    await page.setViewportSize({width:320,height:860});
    await page.evaluate(()=>{document.documentElement.style.fontSize="200%";});
    await spacing(page);
    await reflow(page);
    await page.emulateMedia({forcedColors:"active",reducedMotion:"reduce"});
    await reflow(page);
    assert.ok(await page.locator("button:visible,summary").evaluateAll(els=>els.every(el=>
      el.getBoundingClientRect().height>=44 && el.getBoundingClientRect().width>=44)));
    await page.locator("summary").evaluate(el=>{if(el instanceof HTMLElement) el.click();});
    await click("Bản cũ");
    await page.locator("pre").filter({hasText:"onerror"}).waitFor();
    assert.equal(await page.locator("img").count(),0);
    await click("Tự động lưu");
    await tick(31000);
    assert.equal(writes.length,0);
    const base=original.replace("\r\n","\n");
    await area.fill(base+"1");
    await tick(4500);
    await area.fill(base+"12");
    await tick(4999);
    assert.equal(writes.length,0);
    await tick(1);
    await began.promise;
    await area.fill(base+"123");
    assert.match(await status.innerText(),/bản trước/);
    hold.resolve();
    await page.getByText("Có thay đổi chưa lưu",{exact:true}).waitFor();
    assert.ok(writes[0]===original+"12");
    await tick(29999);
    assert.equal(writes.length,1);
    await tick(1);
    await page.getByText(/Chưa rõ kết quả/).waitFor();
    await area.fill(base+"1234");
    await tick(60000);
    assert.equal(writes.length,2);
    await click("Đối soát lần lưu");
    await page.getByText("Có thay đổi chưa lưu",{exact:true}).waitFor();
    assert.ok(writes[2]===writes[1] && writes[1]===original+"123");
    await area.press("Control+s");
    await page.getByText("Đã lưu bản nháp",{exact:true}).waitFor();
    assert.ok(writes[3]===original+"1234");
    await click("Tự động lưu");
    await area.fill("Mới");
    await tick(5000);
    await page.getByText("Đã lưu bản nháp",{exact:true}).waitFor();
    assert.ok(await button("Tự động lưu").isDisabled());
    await area.fill("Chưa lưu");
    page.once("dialog",dialog=>dialog.dismiss());
    await click("Đóng");
    assert.equal(await area.count(),1);
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    await tick(60000);
    assert.equal(writes.length,5);
    assert.ok(closed);
    assert.equal(await area.count(),0);
  },true);
  const inFlight=Promise.withResolvers<void>(),finish=Promise.withResolvers<void>();
  let late=0,revoke=0;
  await editorPage(browser,view,async (key,op)=>{
    if (op==="close") {revoke++;return {state:"unavailable"};}
    late++;
    inFlight.resolve();
    await finish.promise;
    return {state:"saved",version:2,handle:key+"z"};
  },async page=>{
    const area=page.locator("textarea");
    await page.getByText("Tự động lưu",{exact:true}).dispatchEvent("click");
    await area.fill("Thay đổi");
    await area.press("Control+s");
    await inFlight.promise;
    await area.fill("Nội dung mới");
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    finish.resolve();
    await page.clock.fastForward(61000);
    assert.ok(late===1 && revoke===1 && await area.count()===0);
  },true);
  await publicationControls(browser);
  await formattingControls(browser);
  console.log("EDITOR_BROWSER_OK");
}

async function publicationControls(browser:Browser) {
  const view:EditorView={title:"Tháng tám",text:"Bản đã lưu",version:2,published:true,outdated:false,
    publication:true,handle:"edit",choices:[{handle:"old",label:"Bản xuất bản 1",historical:true}]};
  let confirmations=0;
  const release=Promise.withResolvers<void>(),started=Promise.withResolvers<void>();
  const act:EditorAction=async (key,op)=>{
    if (op==="prepare" || op==="restore")
      return {state:"review",head:2,source:op==="prepare"?"Bản nháp 2":"Bản lịch sử 1",challenge:"review"};
    if (op==="cancel") return {state:"cancelled"};
    if (op==="confirm" && key==="review") {
      confirmations++;
      if (confirmations===1) return {state:"publicationUnknown"};
      if (confirmations===3) {started.resolve(); await release.promise;}
      return {state:"published",sequence:3};
    }
    return {state:"unavailable"};
  };
  await editorPage(browser,view,act,async page=>{
    const area=page.locator("textarea");
    const publish=page.getByRole("button",{name:"Xuất bản bản nháp"});
    await area.fill("Sửa tiếp");
    assert.ok(await publish.isDisabled());
    await area.fill(view.text);
    await publish.press("Enter");
    const cancel=page.getByRole("button",{name:"Hủy",exact:true});
    await cancel.waitFor();
    assert.ok(await cancel.evaluate(el=>el===document.activeElement));
    assert.ok(!await area.isEditable());
    await cancel.press("Enter");
    await page.waitForSelector("textarea:focus");
    await page.locator("summary").click();
    await page.getByRole("button",{name:/Khôi phục thành bản mới/}).click();
    await page.getByText(/Bản lịch sử 1 →/).waitFor();
    for(const width of [1440,768,320]) {
      await page.setViewportSize({width,height:860});
      await reflow(page);
    }
    await contrast(page);
    await page.evaluate(()=>{document.documentElement.style.fontSize="200%";});
    await spacing(page);
    await page.emulateMedia({forcedColors:"active",reducedMotion:"reduce"});
    await reflow(page);
    await page.getByText("Xác nhận xuất bản",{exact:true}).press("Enter");
    await page.getByText("Đối soát xuất bản",{exact:true}).waitFor();
    assert.ok(await cancel.isDisabled());
    await page.keyboard.press("Enter");
    await page.getByText(/Đã xuất bản phiên bản 3/).waitFor();
    assert.ok(!await area.isEditable() && await page.getByRole("status").evaluate(el=>el===document.activeElement));
  });
  await editorPage(browser,view,act,async page=>{
    await page.getByText("Xuất bản bản nháp",{exact:true}).click();
    await page.getByText("Xác nhận xuất bản",{exact:true}).click();
    await started.promise;
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    release.resolve();
    assert.equal(await page.locator("main *").count(),0);
  });
  assert.equal(confirmations,3);
  console.log("PUBLICATION_CONTROLS_OK");
}


async function formattingControls(browser:Browser) {
  const text="\ufeffĐêm  🌙\r\nĐêm\r\n\n\nDòng a\u0306\u0301";
  const display=text.replaceAll("\r\n","\n");
  const view:EditorView={title:"Biển đêm",text,version:1,published:true,outdated:false,
    handle:"edit",choices:[],publication:true};
  const writes:string[]=[];
  const replace="<img src=x>$&";
  await editorPage(browser,view,async (handle,op,value)=>{
    if (op==="close") return {state:"unavailable"};
    if (value===null) throw new Error("UNEXPECTED_IO");
    writes.push(value);
    if (writes.length===1) return {state:"uncertain"};
    if (writes.length===3) return {state:"conflict"};
    return {state:"saved",handle,version:2};
  },async page=>{
    const area=page.locator("textarea");
    const key=(name:string)=>page.getByRole("button",{name,exact:true});
    const click=(name:string)=>key(name).dispatchEvent("click");
    const apply="Áp dụng thay đổi",undo="Hoàn tác định dạng",preview="Xem trước thay từ";
    await key("Công cụ tiếng Việt").press("Enter");
    await click("Gộp khoảng trắng");
    await page.getByText(/Cả chương · 1 thay đổi/).waitFor();
    assert.ok(await key("Xuất bản bản nháp").isDisabled());
    await click("Hủy xem trước");
    assert.ok(await area.inputValue()===display);
    await click("Giữ tối đa một dòng trống");
    await click(apply);
    assert.ok(await area.inputValue()===display.replace("\n\n\n","\n\n"));
    await click(undo);
    assert.ok(await area.inputValue()===display && await key("Lưu bản nháp").isDisabled());
    await page.locator("#term-from").fill("Đêm");
    await page.locator("#term-to").fill(replace);
    await click("Thêm cặp từ");
    await click(preview);
    assert.equal(await page.locator("img").count(),0);
    await page.getByText(/Cả chương · 2 thay đổi/).waitFor();
    await contrast(page);
    for (const width of [1440,768,320]) {
      await page.setViewportSize({width,height:840});
      await reflow(page);
    }
    await page.evaluate(()=>{document.documentElement.style.fontSize="200%";});
    await spacing(page);
    await page.emulateMedia({forcedColors:"active",reducedMotion:"reduce"});
    await reflow(page);
    await area.evaluate(el=>{
      if (el instanceof HTMLTextAreaElement) el.setSelectionRange(1,4);
    });
    await page.locator(".format-sample").waitFor({state:"hidden"});
    await click(preview);
    await page.getByText(/Vùng chọn · 1 thay đổi/).waitFor();
    await area.fill(display+"!");
    assert.ok(await key(apply).isHidden() && await key(undo).isDisabled());
    await click("Tự động lưu");
    await click(preview);
    await page.clock.fastForward(60000);
    assert.equal(writes.length,0);
    await key(apply).press("Enter");
    assert.ok(await area.evaluate(el=>el===document.activeElement));
    await page.clock.fastForward(4999);
    assert.equal(writes.length,0);
    await page.clock.fastForward(1);
    await page.getByText(/Chưa rõ kết quả/).waitFor();
    assert.ok(await key(undo).isDisabled());
    await click("Đối soát lần lưu");
    await page.getByText("Đã lưu bản nháp",{exact:true}).waitFor();
    assert.ok(writes[0]===text.replaceAll("Đêm",()=>replace)+"!" && writes[1]===writes[0]);
    await click(undo);
    await area.press("Control+s");
    await page.getByText(/Có bản mới hơn/).waitFor();
    assert.ok(writes[2]===text+"!" && await key(preview).isDisabled());
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    assert.equal(await page.locator("option").count(),0);
  },true);
  console.log("STUDIO_FORMAT_BROWSER_OK");
}
