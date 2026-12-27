import assert from "node:assert/strict";
import type { Browser, Page } from "playwright-core";

export async function spacing(page: Page) {
  await page.evaluate(() => {
    for (const node of document.querySelectorAll<HTMLElement>("body, body *")) {
      node.style.setProperty("line-height","1.5","important");
      node.style.setProperty("letter-spacing","0.12em","important");
      node.style.setProperty("word-spacing","0.16em","important");
      if (node.tagName === "P") node.style.setProperty("margin-bottom","2em","important");
    }
  });
}

export async function reflow(page: Page) {
  const clipped = await page.evaluate(() => {
    const issues: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth) issues.push("document");
    for (const el of document.querySelectorAll<HTMLElement>("main,section,article,h1,h2,h3,h4,p,button,a,dialog,textarea,.nk-field")) {
      if (!el.clientWidth || el.classList.contains("sr-only") || el.closest(".sr-only")) continue;
      if (el.scrollWidth > el.clientWidth + 1) issues.push(el.id || el.className || el.tagName);
    }
    return issues;
  });
  assert.deepEqual(clipped,[]);
}

export async function contrast(page: Page) {
  const minima = await page.evaluate(() => {
    function luminance(color: string) {
      // Chrome may serialize an opaque transition endpoint as rgba.
      color = color.replace(/^rgba\((\d+, \d+, \d+), 1\)$/, "rgb($1)");
      if (!color.startsWith("rgb(")) throw new Error("Check composited color " + color);
      return (color.match(/\d+/g) ?? []).reduce((sum,value,i) => {
        const s = Number(value)/255;
        return sum + ([0.2126,0.7152,0.0722][i] ?? 0)*(s<=0.04045 ? s/12.92 : ((s+0.055)/1.055)**2.4);
      },0);
    }
    function background(el: Element | null): string {
      if (!el) throw new Error("Missing background");
      const color = getComputedStyle(el).backgroundColor;
      return color === "rgba(0, 0, 0, 0)" ? background(el.parentElement) : color;
    }
    function ratio(a: string,b: string) {
      const x = luminance(a), y = luminance(b);
      return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);
    }
    let text = 21, border = 21, focus = 21;
    for (const el of document.querySelectorAll<HTMLElement>("main *")) {
      if (!el.getClientRects().length || el.closest(".sr-only")) continue;
      const style = getComputedStyle(el);
      if (el.matches("input,textarea,select") || [...el.childNodes].some(n=>n.nodeType===3 && n.textContent?.trim())) {
        text = Math.min(text,ratio(style.color,background(el)));
      }
      if (el.matches("input,button,textarea,select")) {
        border = Math.min(border,ratio(style.borderTopColor,background(el.parentElement)));
      }
      if (el.matches(":focus-visible") && style.outlineStyle !== "none") {
        focus = Math.min(focus,ratio(style.outlineColor,background(el.parentElement)));
      }
    }
    return {text,border,focus};
  });
  assert.ok(minima.text >= 4.5 && minima.border >= 3 && minima.focus >= 3,JSON.stringify(minima));
  return minima;
}

export async function accessibility(browser: Browser, site: string) {
  const page = await browser.newPage({viewport:{width:320,height:720}});
  await page.goto(site + "/preview");
  await page.waitForFunction(() => Boolean(Reflect.get(window,"next")));
  const requests: string[] = [];
  page.on("request",request => requests.push(request.method()+" "+request.url()));
  const press = (key: string) => page.keyboard.press(key);
  const active = async (selector: string) => page.waitForFunction(s => document.activeElement?.matches(s),selector,{timeout:3000});
  const open = page.getByRole("button",{name:"Mở hộp thoại mẫu"});
  const dialog = page.getByRole("dialog");
  const draft = page.locator("#studio-demo-draft");
  await press("Tab");
  await active(".nk-skip");
  const normal = await contrast(page);
  assert.ok(normal.focus < 21);
  await press("Enter");
  await active("#library-preview");
  await press("Tab");
  await active("#library-demo-state");
  for (let i=0;i<40;i++) {
    const reached = await page.evaluate(() => {
      const el = document.activeElement;
      if (!(el instanceof HTMLElement) || !el.matches(":focus-visible") ||
          getComputedStyle(el).outlineStyle === "none") throw new Error("Keyboard focus lost");
      const rect = el.getBoundingClientRect();
      const x = (rect.left+rect.right)/2;
      const y = (Math.max(0,rect.top)+Math.min(innerHeight,rect.bottom))/2;
      if (rect.height < 44 || rect.width < 24 || !el.contains(document.elementFromPoint(x,y))) {
        throw new Error("Hidden or small focus target " + el.tagName + el.id);
      }
      return el.textContent === "AGPL-3.0";
    });
    if (reached) break;
    await press("Tab");
  }
  await active('a[href$="/LICENSE"]');
  await draft.fill("a\u0306\u0301".repeat(420));
  await press("Tab");
  await press("Enter");
  await active("#studio-complete");
  await press("Enter");
  await active("#studio-demo-draft");
  await draft.fill("  ");
  assert.equal(await draft.getAttribute("aria-invalid"),"true");
  assert.equal(await page.locator(".nk-studio-status [role=status]").textContent(),"Bản nháp trống. Nhập nội dung trước khi lưu.");
  await draft.fill("a\u0306\u0301".repeat(420));
  await open.hover();
  const hovered = await contrast(page);
  await open.press("Enter");
  await dialog.waitFor();
  await press("Tab");
  await active("dialog button:last-child");
  await press("Shift+Tab");
  await active("dialog button:first-child");
  await press("Shift+Tab");
  await active("dialog button:last-child");
  await press("Tab");
  await active("dialog button:first-child");
  await contrast(page);
  await press("Escape");
  assert.ok(await open.evaluate(el=>document.activeElement===el));
  await spacing(page);
  for (const width of [320,768,1440]) {
    await page.setViewportSize({width,height:720});
    await reflow(page);
  }
  await page.setViewportSize({width:320,height:230});
  await open.press("Enter");
  await dialog.waitFor();
  await reflow(page);
  await press("Tab");
  await active("dialog button:last-child");
  await press("Escape");
  await page.emulateMedia({forcedColors:"active",reducedMotion:"reduce"});
  assert.ok(await page.evaluate(()=>matchMedia("(forced-colors: active)").matches &&
    matchMedia("(prefers-reduced-motion: reduce)").matches && !document.getAnimations().length &&
    getComputedStyle(document.activeElement ?? document.body).outlineStyle === "solid"));
  assert.ok(requests.every(value=>value==="GET "+site+"/icon.png?v=094bda0e"),"Unexpected network activity");
  assert.ok(await page.evaluate(async()=>!localStorage.length && !sessionStorage.length &&
    !document.cookie && !(await indexedDB.databases()).length && !(await caches.keys()).length));
  console.log("ACCESSIBILITY_UI_OK", JSON.stringify({normal,hovered}));
  // Check approved identity and semantic wiring separately from contrast emulation.
  await page.emulateMedia({ forcedColors: "none", reducedMotion: "no-preference" });
  const identity = await page.evaluate(() => {
    const names = ["background","surface","border","primary","secondary","text","muted","control-border","success","warning","danger"];
    const style = getComputedStyle(document.documentElement);
    const ids = Array.from(document.querySelectorAll("[id]"), element => element.id);
    return {
      lang: document.documentElement.lang,
      colors: names.map(name => style.getPropertyValue("--nk-" + name).trim().toUpperCase()),
      uniqueIds: new Set(ids).size === ids.length,
      h1Count: document.querySelectorAll("h1").length,
      areas: Array.from(document.querySelectorAll(".nk-workspace-area"), element => element.id),
      missingLabelTargets: Array.from(document.querySelectorAll("[aria-labelledby], [aria-describedby], label[for]"))
        .flatMap(element => ["aria-labelledby", "aria-describedby", "for"].flatMap(name =>
          (element.getAttribute(name) ?? "").split(/\s+/).filter(Boolean)))
        .filter(id => !document.getElementById(id)),
    };
  });
  assert.deepEqual(identity, {
    lang: "vi",
    colors: ["#0F172A","#1E293B","#334155","#818CF8","#A78BFA","#E2E8F0","#94A3B8","#64748B","#86EFAC","#FCD34D","#FCA5A5"],
    uniqueIds: true,
    h1Count: 1,
    areas: ["library-preview", "reader-preview", "studio-preview"],
    missingLabelTargets: [],
  });
  console.log("DESIGN_SYSTEM_INTEGRATION_OK");
  await page.close();
}
