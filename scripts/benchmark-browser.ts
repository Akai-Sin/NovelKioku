import assert from "node:assert/strict";
import { chromium,type Page,type CDPSession } from "playwright-core";
import { chapter } from "../tests/support/benchmark-chapter.ts";
import { environment,latencyMs,samples,warmup } from "../tests/support/baseline.ts";
import { shelfPage } from "../tests/support/shelf-browser.ts";
import { editorPage } from "../tests/support/editor-browser.ts";
import { contrast,reflow } from "../tests/support/accessibility.ts";

const profiles=[
  {name:"desktop",width:1440,height:900,touch:false},
  {name:"mobile",width:390,height:844,touch:true},
];
type Profile=typeof profiles[number];
const marker="Đốm sáng a\u0306\u0301 🌙";
const prefix="\ufeffMưa  đêm\r\n";
function workload(index:number,bytes:number) {
  const remaining=bytes-Buffer.byteLength(prefix+marker);
  const first=prefix+chapter(Math.floor(remaining/2),index);
  return first+marker+chapter(remaining-Math.floor(remaining/2),index+1);
}

function measurement(profile:Profile) {
  let session:CDPSession;
  let requests=0,bindings=0,sent=0,received=0;
  const responses:Promise<number>[]=[];
  const metrics:Record<string,number>={};
  const binding=(args:unknown,response:unknown)=>{
    bindings++;
    sent+=Buffer.byteLength(JSON.stringify(args));
    received+=Buffer.byteLength(JSON.stringify(response));
  };
  async function prepare(page:Page) {
    await page.setViewportSize({width:profile.width,height:profile.height});
    await page.emulateMedia({reducedMotion:"reduce"});
    session=await page.context().newCDPSession(page);
    await session.send("Performance.enable",{timeDomain:"threadTicks"});
    await page.addInitScript(()=>{
      const durations:number[]=[];
      const observer=new PerformanceObserver(list=>{
        for(const entry of list.getEntries()) durations.push(entry.duration);
      });
      observer.observe({type:"longtask",buffered:true});
      Reflect.set(window,"benchmarkTasks",()=>{
        for(const entry of observer.takeRecords()) durations.push(entry.duration);
        observer.disconnect();
        return durations;
      });
    });
    page.on("request",()=>requests++);
    page.on("response",response=>{
      responses.push(response.body().then(bytes=>response.ok() && response.headers()["cache-control"]?.includes("no-store")
        ?bytes.length:-1).catch(()=>-1));
    });
  }
  async function ready(page:Page) {
    const initial=await page.evaluate(async()=>{
      const ready=performance.now();
      await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
      const nav=performance.getEntriesByType("navigation")[0];
      if(!(nav instanceof PerformanceNavigationTiming)) throw new Error("Navigation missing");
      return {load:nav.loadEventEnd,ready};
    });
    metrics.load=initial.load;metrics.ready=initial.ready;
    assert.ok(initial.load>0 && await page.getByRole("main").count()===1);
  }
  async function time(key:string,action:()=>Promise<void>) {
    const start=performance.now();
    await action();
    metrics[key]=performance.now()-start;
  }
  async function inspect(page:Page) {
    const info=await page.evaluate(()=>{
      const controls=[...document.querySelectorAll("button,summary")].filter(el=>el.getClientRects().length);
      return {elements:document.querySelectorAll("*").length,
        targets:controls.every(el=>el.getBoundingClientRect().height>=44 && el.getBoundingClientRect().width>=44),
        motion:matchMedia("(prefers-reduced-motion: reduce)").matches && !document.getAnimations().length,
        overflow:document.documentElement.scrollWidth>innerWidth};
    });
    assert.ok(info.motion && !info.overflow && info.targets,JSON.stringify(info));
    metrics.dom=Math.max(metrics.dom??0,info.elements);
  }
  async function finish(page:Page,close:string) {
    const paint=await page.evaluate(()=>performance.getEntriesByName("first-contentful-paint")[0]?.startTime);
    if(paint!==undefined) metrics.fcp=paint;
    const {metrics:perf}=await session.send("Performance.getMetrics");
    const value=(name:string)=>{
      const item=perf.find(m=>m.name===name);
      assert.ok(item);
      return item.value;
    };
    metrics.task=value("TaskDuration")*1000;
    metrics.script=value("ScriptDuration")*1000;
    metrics.layout=value("LayoutDuration")*1000;
    metrics.heap=value("JSHeapUsedSize");
    const durations:number[]=await page.evaluate(()=>Reflect.get(window,"benchmarkTasks")());
    metrics.longTasks=durations.length;
    metrics.maxTask=Math.max(0,...durations);
    await time("teardown",async()=>{
      await page.evaluate(name=>Reflect.get(window,name)(),close);
      assert.equal(await page.locator("main *").count(),0);
    });
    const bytes=await Promise.all(responses);
    assert.ok(requests===bytes.length && bytes.every(n=>n>0));
    return {metrics,requests,responses:bytes.length,bytes:bytes.reduce((a,b)=>a+b,0),bindings,sent,received};
  }
  return {prepare,ready,inspect,time,finish,binding};
}
type Trial=Awaited<ReturnType<ReturnType<typeof measurement>["finish"]>>;
async function rotate(page:Page,profile:Profile,reading=false) {
  const visible=async()=>{
    if(reading) await page.waitForFunction(()=>{
      const s=getSelection();
      if(s?.rangeCount!==1) return false;
      const rect=s.getRangeAt(0).getBoundingClientRect();
      return rect.bottom>0 && rect.top<innerHeight;
    },undefined,{timeout:3000});
  };
  const zoom=await page.context().newCDPSession(page);
  try {
    await zoom.send("Emulation.setPageScaleFactor",{pageScaleFactor:2});
    assert.equal(await page.evaluate(()=>visualViewport?.scale),2);
    await zoom.send("Emulation.setPageScaleFactor",{pageScaleFactor:1});
  } finally {await zoom.detach();}
  await page.setViewportSize({width:profile.height,height:profile.width});
  await reflow(page);
  await visible();
  await page.setViewportSize({width:320,height:800});
  await page.evaluate(()=>{document.documentElement.style.fontSize="200%";});
  await reflow(page);
  await visible();
  await page.evaluate(()=>{document.documentElement.style.fontSize="";});
  await page.setViewportSize({width:profile.width,height:profile.height});
  await visible();
}
async function shelf(profile:Profile,text:string,checkLayout:boolean) {
  const m=measurement(profile);
  let trial:Trial|undefined;
  const start=text.indexOf(marker);
  await shelfPage(browser,async handle=>{
    const data={kind:"novels" as const,items:Array.from({length:20},(_,i)=>({
      title:(handle?"Biển ":"Trăng ")+(i+1),position:null,open:"item"+i})),next:handle?null:"next"};
    m.binding([handle],data);
    return data;
  },async page=>{
    const key=(name:string)=>page.getByRole("button",{name,exact:true});
    const enter=async(name:string)=>key(name).press("Enter");
    await key("Trăng 1").waitFor();
    await m.ready(page);
    await page.keyboard.press("Tab");
    assert.ok(await key("Làm mới thư viện").evaluate(el=>el.matches(":focus-visible") &&
      getComputedStyle(el).outlineStyle!=="none"));
    await m.inspect(page);
    if(checkLayout) await contrast(page);
    await m.time("page",async()=>{
      await enter("Trang sau");
      await key("Biển 1").waitFor();
    });
    await m.time("refresh",async()=>{
      await enter("Làm mới thư viện");
      await key("Trăng 1").waitFor();
    });
    const show=()=>page.locator(".shelf-search summary").press("Enter");
    const input=page.locator(".shelf-search input[type=search]");
    await show();
    await page.getByLabel("Loại tiêu đề").selectOption("chapter");
    await input.fill("Sông");
    await m.time("search",async()=>{
      await input.press("Enter");
      await key("Sông đêm").waitFor();
    });
    const article=page.getByRole("article",{name:"Sông đêm"});
    await m.time("open",async()=>{
      if(profile.touch) await key("Sông đêm").tap();
      else await enter("Sông đêm");
      await article.waitFor();
    });
    assert.ok(await article.textContent()===text);
    await m.inspect(page);
    await m.time("scroll",async()=>{
      assert.ok(await article.evaluate(async el=>{
        const from=scrollY;
        el.scrollIntoView({block:"end",behavior:"instant"});
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
        return scrollY>from && el.getBoundingClientRect().bottom<=innerHeight+1;
      }));
    });
    await show();
    await m.time("warmReload",async()=>{
      await enter("Tải lại chương");
      await article.waitFor();
    });
    assert.ok(await article.textContent()===text);
    await show();
    await input.fill(marker);
    await m.time("find",async()=>{
      await input.press("Enter");
      await enter("Đến vị trí");
    });
    const anchored=()=>article.evaluate((el,expected)=>{
      const s=getSelection();
      return s?.anchorNode===el.firstChild && s.anchorOffset===expected.start && s.toString()===expected.marker;
    },{start,marker});
    assert.ok(await anchored());
    if(checkLayout) {
      await rotate(page,profile,true);
      assert.ok(await anchored());
      await page.keyboard.press("Control+Home");
      await page.waitForFunction(()=>scrollY===0,undefined,{timeout:3000});
      await page.setViewportSize({width:768,height:840});
      await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      assert.equal(await page.evaluate(()=>scrollY),0);
    }
    trial=await m.finish(page,"closeShelf");
  },12000,async handle=>{
    assert.equal(handle,"open");
    const reply={state:"published" as const,text,revision:"edition"};
    m.binding([handle],reply);
    return reply;
  },profile.touch,undefined,undefined,{
    async titles(...args) {
      const result={state:"ready" as const,items:[{title:"Sông đêm",open:"open"}],next:null};
      m.binding(args,result);return result;
    },
    async find(revision,term) {
      assert.ok(term===marker && revision==="edition");
      const result={state:"ready" as const,revision,spans:[{start,end:start+marker.length}],truncated:false};
      m.binding([revision,term],result);return result;
    },
  },m.prepare);
  assert.ok(trial && trial.requests===3 && trial.bindings===7);
  return trial;
}

async function studio(profile:Profile,text:string,checkLayout:boolean) {
  const m=measurement(profile);
  let trial:Trial|undefined,saves=0;
  const view={title:"Sông đêm",text,version:1,published:true,outdated:false,handle:"editor",choices:[]};
  m.binding([],view);
  await editorPage(browser,view,async(handle,op,value)=>{
    if(op==="close") return {state:"unavailable"};
    assert.ok(op==="save" && value===text+["!","!?","!?…"][saves]);
    const result=++saves<=2?{state:"saved" as const,version:saves+1,handle:"again"+saves}:{state:"conflict" as const};
    m.binding([handle,op,value],result);
    return result;
  },async page=>{
    const area=page.getByRole("textbox",{name:"Bản dịch tiếng Việt"});
    const key=(name:string)=>page.getByRole("button",{name,exact:true});
    const display=text.replaceAll("\r\n","\n");
    await area.waitFor();
    await m.ready(page);
    assert.ok(await area.inputValue()===display);
    await m.inspect(page);
    await area.press("Control+End");
    await m.time("input",async()=>{
      await page.keyboard.insertText("!");
      await page.getByText("Có thay đổi chưa lưu",{exact:true}).waitFor();
    });
    await key("Công cụ tiếng Việt").press("Enter");
    await m.time("preview",async()=>{
      await key("Gộp khoảng trắng").press("Enter");
      await page.getByText(/Cả chương · 1 thay đổi/).waitFor();
    });
    if(checkLayout) {
      await contrast(page);
      await rotate(page,profile);
    }
    await key("Hủy xem trước").press("Enter");
    assert.ok(await area.inputValue()===display+"!");
    await m.time("save",async()=>{
      await area.press("Control+s");
      await page.getByText("Đã lưu bản nháp",{exact:true}).waitFor();
    });
    await area.press("Control+End");
    await page.keyboard.insertText("?");
    await m.time("warmSave",async()=>{
      await area.press("Control+s");
      await page.getByText("Bản nháp · Phiên bản 3",{exact:true}).waitFor();
    });
    await area.press("Control+End");
    await page.keyboard.insertText("…");
    await m.time("conflict",async()=>{
      await area.press("Control+s");
      await page.getByText(/Có bản mới hơn/).waitFor();
    });
    assert.ok(await area.inputValue()===display+"!?…" && await key("Lưu bản nháp").isDisabled());
    trial=await m.finish(page,"logoutEditor");
  },false,m.prepare,profile.touch);
  assert.ok(trial && trial.requests===8 && trial.bindings===4 && saves===3);
  return trial;
}
const browser=await chromium.launch({channel:"chrome"});
const deadline=setTimeout(()=>{void browser.close();},240000);
try {
  for(const profile of profiles) for(const exercise of [shelf,studio]) {
    const results:Trial[]=[];
    const cpu=process.cpuUsage();
    for(let i=0;i<warmup+samples;i++) {
      const text=workload(i,65536);
      assert.equal(Buffer.byteLength(text),65536);
      const result=await exercise(profile,text,i===0);
      if(i>=warmup) results.push(result);
    }
    const spent=process.cpuUsage(cpu);
    const first=results[0];
    assert.ok(first);
    const summary:Record<string,unknown>={fcpSamples:results.filter(r=>r.metrics.fcp!==undefined).length,
      longTaskCount:results.reduce((sum,r)=>sum+(r.metrics.longTasks??0),0),
      longestTask:Math.max(...results.map(r=>r.metrics.maxTask??0))};
    for(const key of Object.keys(first.metrics)) {
      const values=results.map(r=>r.metrics[key]).filter((x):x is number=>x!==undefined);
      if(key==="fcp" && values.length!==samples) continue;
      summary[key]=latencyMs(values);
    }
    const sum=(key:Exclude<keyof Trial,"metrics">)=>results.reduce((n,r)=>n+r[key],0);
    console.log("BROWSER_PROFILE_OK",JSON.stringify({...environment(),chrome:browser.version(),profile,area:exercise.name,
      ...summary,requests:sum("requests"),responses:sum("responses"),assetBytes:sum("bytes"),
      bindings:sum("bindings"),sent:sum("sent"),received:sum("received"),
      cpuUs:spent.user+spent.system,peakKiB:process.resourceUsage().maxRSS}));
    await exercise(profile,workload(0,262144),true);
  }
  console.log("BROWSER_LONG_CONTENT_OK");
} finally {clearTimeout(deadline);await browser.close();}
