import { readerSync } from "./reader-sync.ts";
import { environment,latencyMs,samples,warmup } from "./baseline.ts";
import { privateView } from "../../src/infrastructure/http/private-view.ts";
import { syntheticShelf } from "./shelf-browser.ts";
import { accessibility } from "./accessibility.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer, request, type Server } from "node:http";
import { chromium, type Browser } from "playwright-core";
import { documentPolicy } from "../../src/lib/csp.ts";
import {
  allowed, browserSessions, callbackState, flowName, input, privateHeaders, sessionName, type Entry, type Custody,
} from "../../src/infrastructure/http/browser.ts";

async function preview(browser: Browser) {
  const site = process.argv[2];
  assert.equal(site, "http://127.0.0.1:3100");
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.name));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", event => {
      document.documentElement.dataset[event.effectiveDirective.startsWith("script") ? "script" : "other"] =
        event.effectiveDirective;
    });
  });
  let previous = "";
  const loads:number[]=[];
  let documentBytes=0;
  for (let i = 0; i < warmup+samples; i++) {
    const start=performance.now();
    const response = await page.goto(site + "/preview");
    const elapsed=performance.now()-start;
    assert.ok(response && response.ok());
    assert.match(response.headers()["cache-control"] ?? "", /no-store/);
    const nonce = response.headers()["content-security-policy"]?.match(/nonce-([^']+)/)?.[1];
    assert.ok(nonce && nonce !== previous);
    previous = nonce;
    if (i>=warmup) {
      loads.push(elapsed);
      documentBytes+=(await response.body()).length;
    }
    if (i>=2 && i!==warmup+samples-1) continue;
    await page.waitForFunction(() => Boolean(Reflect.get(window, "next")), undefined, { timeout: 8000 });
    assert.ok(await page.evaluate(expected => Array.from(document.scripts)
      .some(script => script.src && script.nonce === expected), nonce));
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(15, 23, 42)");
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).color), "rgb(226, 232, 240)");
    // The progress and typography regions share the surface token; verify both.
    assert.deepEqual(await page.locator(".nk-panel").evaluateAll(elements =>
      elements.map(element => ({
        region: element.getAttribute("aria-labelledby"),
        background: getComputedStyle(element).backgroundColor,
      }))), [
      { region: "development-progress", background: "rgb(30, 41, 59)" },
      { region: "reading-typography", background: "rgb(30, 41, 59)" },
      { region: "component-preview", background: "rgb(30, 41, 59)" },
    ]);
    const image = page.locator('.nk-brand img').first();
    await image.scrollIntoViewIfNeeded();
    assert.deepEqual(await image.evaluate(async element => {
      if (!(element instanceof HTMLImageElement)) throw new Error("Expected preview icon");
      await element.decode();
      return [element.naturalWidth, element.naturalHeight];
    }), [192, 192]);
    assert.deepEqual(await page.evaluate(() => ({ ...document.documentElement.dataset })), {});
    assert.deepEqual(errors, []);
  }
  console.log("BASELINE_PREVIEW_V1",JSON.stringify({...environment(),chromium:browser.version(),
    load:latencyMs(loads),documentBytes,navigations:loads.length}));
  // Verify actual visible DOM rows, not duplicate strings in serialized RSC payloads.
  const rows = page.locator('section[aria-labelledby="development-progress"] dl > div');
  const expected = [
    ["Phase 01 · Foundation", "Đã nghiệm thu · 10/10"],
    ["Phase 02 · System Architecture", "Đã nghiệm thu · 6/6"],
    ["Phase 03 · Database & Storage", "Đã nghiệm thu · 8/8"],
    ["Phase 04 · Security & Encryption", "Đã nghiệm thu · 8/8"],
    ["Phase 05 · UI/UX & Design System", "Đã nghiệm thu · 8/8"],
    ["Phase 06 · Novel Library", "Đã nghiệm thu · 8/8"],
    ["Phase 07 · Novel Reader", "Đã nghiệm thu · 8/8"],
    ["Phase 08 · Translation Studio", "Đã nghiệm thu · 8/8"],
    ["Phase 09 · Search, Sync & Offline", "Đã nghiệm thu · 7/7"],
    ["Phase 10 · Backup & Disaster Recovery", "Đã nghiệm thu · 5/5"],
    ["Phase 11 · Performance, Testing & Audit", "Đã nghiệm thu · 7/7"],
  ];
  assert.ok(await page.getByText("Đã nghiệm thu 11/12 giai đoạn · 98% theo trọng số lộ trình",{exact:true}).isVisible());
  assert.equal(await rows.count(), expected.length);
  for (const [index, pair] of expected.entries()) {
    const row = rows.nth(index);
    const label = row.locator("dt");
    const status = row.locator("dd");
    assert.equal(await label.count(), 1);
    assert.equal(await status.count(), 1);
    assert.ok(await label.isVisible() && await status.isVisible());
    assert.deepEqual([await label.textContent(), await status.textContent()], pair);
  }
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "Preview must reflow without horizontal scrolling");
  }
  const reading = page.locator(".nk-reading-text");
  const sample = "Thử dấu tiếng Việt: ă â ê ô ơ ư đ, ắ ằ ẵ ẳ ặ, ế ề ễ ể ệ, ớ ờ ỡ ở ợ, ứ ừ ữ ử ự; a\u0306\u0301.";
  assert.equal(await reading.locator("p").nth(1).textContent(), sample);
  assert.ok(await reading.evaluate(element => {
    const style = getComputedStyle(element);
    return parseFloat(style.fontSize) >= 18 &&
      parseFloat(style.lineHeight) / parseFloat(style.fontSize) >= 1.79 &&
      style.maxInlineSize !== "none";
  }), "Reading typography must have comfortable line height and a bounded measure");
  assert.ok(await page.locator(".nk-touch-link").evaluateAll(elements =>
    elements.length === 10 && elements.every(element => element.getBoundingClientRect().height >= 44)));
  // Exercise text resizing independently of browser zoom; no CSP exceptions.
  await page.setViewportSize({ width: 320, height: 900 });
  const resize = await page.evaluate(() => {
    const root = document.documentElement;
    const paragraph = document.querySelector(".nk-reading-text p");
    if (!(paragraph instanceof HTMLElement)) throw new Error("Reading sample missing");
    const original = paragraph.textContent;
    const prior = root.style.fontSize;
    try {
      const before = parseFloat(getComputedStyle(paragraph).fontSize);
      root.style.fontSize = "200%";
      paragraph.textContent = "TiếngViệt".repeat(48);
      const after = parseFloat(getComputedStyle(paragraph).fontSize);
      return {
        scale: after / before,
        reflows: root.scrollWidth <= window.innerWidth && paragraph.scrollWidth <= paragraph.clientWidth,
      };
    } finally {
      paragraph.textContent = original;
      root.style.fontSize = prior;
    }
  });
  assert.ok(resize.scale >= 1.99 && resize.reflows, "Long text must reflow at 200% text size");
  assert.equal(await reading.locator("p").nth(1).textContent(), sample);
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log("RESPONSIVE_TYPOGRAPHY_OK");
  await page.keyboard.press("Tab");
  assert.ok(await page.evaluate(() => {
    const active = document.activeElement;
    return active instanceof HTMLAnchorElement && getComputedStyle(active).outlineStyle === "solid";
  }), "Keyboard link focus must be visible");
  console.log("MIDNIGHT_MEMORY_PREVIEW_OK");
  const field = page.getByRole("textbox", { name: "Tiêu đề mẫu" });
  const clear = page.getByRole("button", { name: "Xóa nội dung mẫu" });
  const opener = page.getByRole("button", { name: "Mở hộp thoại mẫu" });
  const dialog = page.getByRole("dialog", { name: "Hộp thoại mẫu" });
  assert.equal(await field.getAttribute("aria-describedby"), "preview-title-description");
  assert.ok(await clear.isDisabled());
  assert.ok(await page.getByRole("button", { name: "Chưa khả dụng" }).isDisabled());
  await field.fill("Tiếng Việt — mẫu");
  assert.equal(await field.inputValue(), "Tiếng Việt — mẫu");
  await clear.click();
  assert.ok(await field.evaluate(el=>el===document.activeElement));
  await page.waitForFunction(() => {
    const input = document.getElementById("preview-title");
    return input instanceof HTMLInputElement && input.value === "";
  });
  assert.ok(await clear.isDisabled());
  assert.ok(await page.getByRole("navigation", { name: "Điều hướng mẫu" }).isVisible());
  assert.equal(await page.getByRole("link", { name: "Components", exact: true }).getAttribute("href"), "#component-preview");
  await page.setViewportSize({ width: 320, height: 900 });
  await opener.focus();
  await opener.press("Enter");
  await dialog.waitFor({ state: "visible" });
  assert.ok(await dialog.evaluate(element => element.contains(document.activeElement)));
  assert.ok(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth));
  await page.keyboard.press("Tab");
  assert.ok(await dialog.evaluate(element => element.contains(document.activeElement)));
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.ok(await opener.evaluate(element => document.activeElement === element));
  await opener.click();
  await dialog.waitFor({ state: "visible" });
  await dialog.getByRole("button", { name: "Đóng hộp thoại" }).click();
  await dialog.waitFor({ state: "hidden" });
  assert.ok(await opener.evaluate(element => document.activeElement === element));
  assert.ok(await page.locator(".nk-component-stack .nk-button, .nk-component-stack .nk-input").evaluateAll(elements =>
    elements.length === 4 && elements.every(element => element.getBoundingClientRect().height >= 44)));
  assert.deepEqual(await page.evaluate(() => ({ ...document.documentElement.dataset })), {});
  assert.deepEqual(errors, []);
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log("REUSABLE_UI_COMPONENTS_OK");
  const workspaceNav = page.getByRole("navigation", { name: "Không gian làm việc mẫu" });
  const workspaceContent = page.locator(".nk-workspace-content");
  const destinations = [
    ["Thư viện", "library-preview"],
    ["Đọc truyện", "reader-preview"],
    ["Bàn dịch", "studio-preview"],
  ];
  assert.equal(await workspaceNav.getByRole("link").count(), destinations.length);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const navBox = await workspaceNav.boundingBox();
    const contentBox = await workspaceContent.boundingBox();
    assert.ok(navBox && contentBox);
    if (width === 1440) {
      assert.ok(navBox.x + navBox.width <= contentBox.x, "Desktop navigation must sit beside content");
    } else {
      assert.ok(navBox.y + navBox.height <= contentBox.y, "Narrow navigation must sit above content");
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await workspaceNav.getByRole("link", { name:"Bàn dịch" }).click();
  await page.waitForFunction(() => location.hash === "#studio-preview");
  assert.ok(await page.evaluate(() => {
    const nav = document.querySelector(".nk-workspace-nav")?.getBoundingClientRect();
    const area = document.getElementById("studio-preview")?.getBoundingClientRect();
    return nav && area && nav.top >= 0 && nav.bottom <= area.top;
  }));
  await page.setViewportSize({ width: 320, height: 900 });
  for (const [name, id] of destinations) {
    assert.ok(name && id);
    const link = workspaceNav.getByRole("link", { name, exact: true });
    assert.equal(await link.getAttribute("href"), "#" + id);
    await link.focus();
    await link.press("Enter");
    await page.waitForFunction(expected => location.hash === "#" + expected &&
      document.activeElement?.id === expected, id, { timeout: 3000 });
    assert.ok(await page.locator("#" + id).isVisible());
    await page.waitForFunction(key => document.querySelector('.nk-workspace-nav [aria-current="location"]')
      ?.getAttribute("href") === "#" + key, id);
  }
  await workspaceNav.getByRole("link", { name: "Thư viện", exact: true }).click();
  await page.waitForFunction(() => location.hash === "#library-preview");
  assert.equal(new URL(page.url()).pathname, "/preview");
  assert.deepEqual(await page.evaluate(() => ({ ...document.documentElement.dataset })), {});
  assert.deepEqual(errors, []);
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log("APPLICATION_SHELL_NAVIGATION_OK");
  const library = page.getByRole("region", { name: "Thư viện", exact: true });
  const reader = page.getByRole("region", { name: "Đọc truyện", exact: true });
  const search = library.getByRole("textbox", { name: "Tìm truyện mẫu" });
  await search.fill("ánh đèn");
  await library.getByRole("button", { name: "Xem chương: Ánh đèn bên cửa sổ" }).click();
  assert.equal(await library.locator(".nk-catalog-list li").count(), 1);
  assert.equal(await library.locator(".nk-chapter-list li").count(), 1);
  await search.fill("không tìm thấy");
  await library.getByText("Không tìm thấy truyện phù hợp.", { exact: true }).waitFor();
  await search.fill("");
  await library.getByRole("button", { name: "Xem chương: Sau cơn mưa" }).click();
  assert.equal(await library.locator(".nk-catalog-list li").count(), 2);
  assert.equal(await library.locator(".nk-chapter-list li").count(), 2);
  for (const region of [library, reader]) {
    const state = region.getByRole("combobox", { name: "Trạng thái mô phỏng" });
    for (const [value, message] of [["empty", "Không có nội dung mẫu."], ["loading", "Đang tải (mô phỏng)."], ["error", "Không tải được nội dung (mô phỏng)."]] as const) {
      await state.selectOption(value);
      await region.getByText(message, { exact: true }).waitFor();
      await region.getByRole("button", { name: "Trở về dữ liệu mẫu" }).click();
      assert.ok(await state.evaluate(el=>document.activeElement===el));
      assert.equal(await state.inputValue(), "ready");
    }
  }
  const prev = reader.getByRole("button", { name: "Chương trước" });
  const next = reader.getByRole("button", { name: "Chương sau" });
  assert.ok(await prev.isDisabled());
  await next.click();
  await reader.getByRole("heading", { name: "Chương 2 — Một tách trà" }).waitFor();
  await page.waitForSelector("#reader-demo-chapter:focus");
  assert.ok(await next.isDisabled());
  const resume = library.getByRole("link", {name:"Đọc tiếp"});
  await resume.click();
  await page.waitForSelector("#reader-preview:focus");
  await reader.getByRole("heading", { name: "Chương 2 — Một tách trà" }).waitFor();
  await prev.click();
  await reader.getByRole("heading", { name: "Chương 1 — Hiên nhà" }).waitFor();
  const readerBody = reader.locator(".nk-reader-body");
  const oldSize = await readerBody.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
  await reader.getByRole("button", { name: "Tăng cỡ chữ" }).click();
  assert.ok(await readerBody.evaluate(element => parseFloat(getComputedStyle(element).fontSize)) > oldSize);
  await reader.getByRole("button", { name: "Tăng giãn dòng" }).click();
  assert.ok(await readerBody.evaluate(element => {
    const style = getComputedStyle(element);
    return parseFloat(style.lineHeight) / parseFloat(style.fontSize) >= 2.09;
  }));
  await reader.getByRole("button", { name: "Cỡ chữ mặc định" }).click();
  await reader.getByRole("button", { name: "Giãn dòng mặc định" }).click();
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  }
  assert.deepEqual(await page.evaluate(() => ({ ...document.documentElement.dataset })), {});
  assert.deepEqual(errors, []);
  console.log("LIBRARY_READER_PREVIEW_OK");
  const studio = page.getByRole("region", { name: "Bàn dịch", exact: true });
  const draft = studio.getByRole("textbox", { name: "Bản dịch tiếng Việt (mẫu)" });
  const scenario = studio.getByRole("combobox", { name: "Tình huống mô phỏng" });
  const save = studio.getByRole("button", { name: "Lưu mô phỏng", exact: true });
  const revision = studio.getByRole("combobox", { name: "Chọn phiên bản để xem" });
  const previewText = studio.getByTestId("studio-draft-preview");
  const originalDraft = await draft.inputValue();
  assert.ok(await save.isDisabled());
  const sampleDraft = 'Bản nháp tiếng Việt — ă, ơ, ư, a\u0306\u0301.\n<b>Chỉ là văn bản</b>';
  await draft.fill(sampleDraft);
  assert.equal(await previewText.textContent(), sampleDraft);
  assert.equal(await previewText.locator("b").count(), 0);
  await save.click();
  assert.ok(await draft.getAttribute("readonly") !== null);
  await studio.getByText("Đang lưu (mô phỏng). Chưa ghi dữ liệu.", { exact: true }).waitFor();
  await studio.getByRole("button", { name: "Hoàn tất lưu mẫu" }).click();
  await studio.getByText("Đã lưu mẫu trong bộ nhớ của trang. Không ghi lên máy chủ.", { exact: true }).waitFor();
  assert.equal(await draft.inputValue(), sampleDraft);
  assert.ok(await save.isDisabled());
  const changed = sampleDraft + " — Chỉnh sửa.";
  await draft.fill(changed);
  for (const state of ["locked", "unlocking", "unavailable", "conflict", "stale", "failed", "recovery"]) {
    await scenario.selectOption(state);
    assert.equal(await draft.inputValue(), changed);
    assert.ok(await save.isDisabled());
    assert.equal(await draft.getAttribute("readonly"), "");
    await studio.getByRole("button", { name: "Tiếp tục bản nháp mẫu" }).click();
    await page.waitForSelector("#studio-demo-draft:focus");
    assert.equal(await scenario.inputValue(), "ready");
    assert.equal(await draft.inputValue(), changed);
    assert.equal(await draft.getAttribute("readonly"), null);
  }
  await revision.selectOption("r1");
  const oldRevision = await studio.getByTestId("studio-revision-text").textContent();
  assert.ok(oldRevision);
  assert.equal(await draft.inputValue(), changed);
  await studio.getByRole("button", { name: "Thay bản nháp bằng phiên bản mẫu" }).click();
  await page.waitForSelector("#studio-demo-draft:focus");
  assert.equal(await draft.inputValue(), oldRevision);
  await revision.selectOption("r2");
  assert.equal(await studio.getByTestId("studio-revision-text").textContent(), originalDraft);
  assert.equal(await draft.inputValue(), oldRevision);
  await draft.fill("");
  assert.ok(await save.isDisabled());
  await previewText.getByText("Bản nháp mẫu trống.", { exact: true }).waitFor();
  await draft.fill("TiếngViệt".repeat(48));
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    assert.ok(await studio.locator(".nk-studio-grid").evaluate(element => element.scrollWidth <= element.clientWidth));
  }
  assert.ok(await studio.locator("button, select").evaluateAll(elements =>
    elements.every(element => element.getBoundingClientRect().height >= 44)));
  assert.deepEqual(await page.evaluate(() => ({ ...document.documentElement.dataset })), {});
  assert.deepEqual(errors, []);
  // Reload verifies demo changes never survive the page lifecycle.
  await page.reload();
  await draft.waitFor({ state: "visible" });
  assert.equal(await draft.inputValue(), originalDraft);
  assert.equal(await scenario.inputValue(), "ready");
  console.log("TRANSLATION_STUDIO_PREVIEW_OK");
  // Simulate reflected markup at parse time. strict-dynamic trusts script-created nodes.
  await page.route(site + "/preview", async route => {
    const response = await route.fetch();
    const attack = "<script>document.title='injected'</script><style>body{display:none!important}</style>";
    await route.fulfill({ response, body: (await response.text()).replace("</body>", attack + "</body>") });
  });
  await page.goto(site + "/preview");
  await page.waitForFunction(() => document.documentElement.dataset.script === "script-src-elem" &&
    document.documentElement.dataset.other === "style-src-elem", undefined, { timeout: 3000 });
  assert.notEqual(await page.title(), "injected");
  assert.ok(await page.locator("body").isVisible());
  await page.close();
  for (const headers of [{ RSC: "1" }, { RSC: "1", "Next-Router-Prefetch": "1" }]) {
    const response = await fetch(site, { headers });
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    await response.arrayBuffer();
  }
  console.log("BROWSER_CSP_NEXT_OK", browser.version());
}

async function listen(server: Server) {
  server.requestTimeout = 5000;
  server.headersTimeout = 5000;
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return "http://127.0.0.1:" + address.port;
}

const records: Map<string, Entry> = new Map();
let queue = Promise.resolve();
let now = Date.now(), reads = 0, checks = 0;
let admitted = true;
const shared: Custody = {
  exclusive(work) {
    const result = queue.then(() => work(records));
    queue = result.then(() => undefined, () => undefined);
    return result;
  },
};
const mounted=new Map<string,ReturnType<typeof privateView>>();
function retire(key:string) {
  void mounted.get(key)?.invalidate();
  mounted.delete(key);
}
const firstWorker = browserSessions(shared, () => now,retire);
const secondWorker = browserSessions(shared, () => now,retire);
let alternate = false;
let unavailable = false;
const tokens = "synthetic-provider-secret";
const payload = '<img src=x onerror="document.title=1"><script>document.title=2</script>javascript:alert(1)';
const chapterFixture = { id: "12345678-1234-4123-8123-123456789abc" };
const canonical = JSON.stringify(chapterFixture);
const challenges = new Map<string, string>();
let origin = "";

const fixture = createServer(async (req, res) => {
  alternate = !alternate;
  const sessions = alternate ? firstWorker : secondWorker;
  const headers = privateHeaders();
  const send = (status: number, body = "{}") => {
    res.writeHead(status, Object.fromEntries(headers));
    res.end(body);
  };
  const incoming = new Headers();
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    incoming.append(req.rawHeaders[i] ?? "", req.rawHeaders[i + 1] ?? "");
  }
  try {
    const path = req.url;
    if (path === "/" && req.method === "GET") {
      const { nonce, policy } = documentPolicy();
      headers.set("Content-Type", "text/html; charset=utf-8");
      headers.set("Content-Security-Policy", policy);
      return send(200, '<!doctype html><title>fixture</title><pre></pre><script nonce="' +
        nonce + '">window.renderText = text => document.querySelector("pre").textContent = text</script>');
    }
    const state = callbackState(req.method, path, incoming);
    if (state) {
      const cookies = await sessions.finish(incoming, state, async verifier => {
        const challenge = challenges.get(state);
        challenges.delete(state);
        if (challenge === createHash("sha256").update(verifier).digest("base64url")) return tokens;
        return undefined;
      });
      if (!cookies) return send(403);
      res.setHeader("Set-Cookie", cookies);
      headers.set("Location", "/");
      return send(303, "");
    }
    if (!allowed(req.method, incoming, origin)) return send(403);
    const id = await input(incoming, req.iterator({ destroyOnReturn: false }));
    if (!id) {
      headers.set("Connection", "close");
      return send(400);
    }
    if (path === "/begin") {
      const flow = await sessions.begin();
      challenges.set(flow.state, flow.challenge);
      res.setHeader("Set-Cookie", flow.cookie);
      return send(200, JSON.stringify({ callback: "/callback?state=" + flow.state + "&code=fixture" }));
    }
    if (path !== "/csrf" && path !== "/read" && path !== "/logout" && path !== "/rotate") return send(403);
    const action = path === "/csrf" ? "csrf" : path === "/rotate" ? "rotate" : path === "/logout" ? "logout" : "read";
    const result = await sessions.operate(incoming, action, async value => {
      checks++;
      if (unavailable) throw new Error("offline");
      return admitted && value === tokens ? tokens : undefined;
    }, async () => {
      reads++;
      return JSON.stringify({ id }) === canonical ? payload : undefined;
    }, async () => { throw new Error("offline"); });
    if (!result) return send(403);
    if (result.cookie) res.setHeader("Set-Cookie", result.cookie);
    return send(200, JSON.stringify({ csrf: result.csrf, text: result.text }));
  } catch {
    send(500);
  }
});

async function exercise(browser: Browser, sibling: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(origin);
  const post = async (path: string, csrf = "", body = canonical, method = "POST", type = "application/json") => {
    const result = await page.evaluate(async args => {
      const response = await fetch(args.path, { method: args.method, body: args.body,
        headers: { "Content-Type": args.type, "X-CSRF-Token": args.csrf } });
      return { status: response.status, cache: response.headers.get("cache-control"), body: await response.text() };
    }, { path, csrf, body, method, type });
    assert.match(result.cache ?? "", /private, no-store/);
    assert.ok(!result.body.includes(tokens));
    if (result.status !== 200) assert.equal(result.body, "{}");
    return result;
  };
  const getCookie = async (name: string) => {
    const value = (await context.cookies()).find(item => item.name === name);
    assert.ok(value?.secure && value.httpOnly && value.path === "/" && value.domain === "127.0.0.1");
    assert.equal(value.sameSite, name === flowName ? "Lax" : "Strict");
    assert.match(value.value, /^[\w-]{43}$/);
    return value.value;
  };
  async function login() {
    const callback: unknown = JSON.parse((await post("/begin")).body).callback;
    assert.ok(typeof callback === "string" && callback.startsWith("/callback?"));
    const flow = await getCookie(flowName);
    const options = { headers: { Cookie: flowName + "=" + flow }, redirect: "manual" } as const;
    for (const url of [callback + "&next=https://invalid.example", callback.replace(/state=.{43}/, "state=" + "a".repeat(43))]) {
      assert.equal((await fetch(origin + url, options)).status, 403);
    }
    assert.equal((await fetch(origin + callback, {
      ...options, headers: { ...options.headers, "Sec-Purpose": "prefetch" },
    })).status, 403);
    const response = await page.goto(origin + callback);
    assert.equal(response?.url(), origin + "/");
    const redirect = await response?.request().redirectedFrom()?.response();
    assert.equal(redirect?.status(), 303);
    assert.match(redirect.headers()["cache-control"] ?? "", /no-store/);
    assert.equal((await fetch(origin + callback, options)).status, 403);
    assert.equal(await page.evaluate(() => document.cookie), "");
    const csrf: unknown = JSON.parse((await post("/csrf")).body).csrf;
    assert.ok(typeof csrf === "string");
    return csrf;
  }
  const fixed = "b".repeat(43);
  await context.addCookies([{ url: origin.replace("http:", "https:") + "/", name: sessionName, value: fixed, secure: true, httpOnly: true, sameSite: "Strict" }]);
  assert.equal(await getCookie(sessionName), fixed);
  assert.equal((await post("/csrf")).status, 403);
  const csrf = await login();
  const handle = await getCookie(sessionName);
  assert.notEqual(handle, fixed);
  const base = { Origin: origin, Cookie: sessionName + "=" + handle, "Content-Type": "application/json", "X-CSRF-Token": csrf };
  const http = async (headers: Record<string, string>, status = 403) => {
    const response = await fetch(origin + "/read", { method: "POST", headers, body: canonical });
    assert.equal(response.status, status);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(await response.text(), "{}");
  };
  const initial = checks;
  for (const value of ["null", sibling, "https://other.example"]) {
    await http({ ...base, Origin: value, "X-Forwarded-Host": new URL(value === "null" ? origin : value).host });
  }
  await http({ Cookie: base.Cookie, "Content-Type": "application/json", "X-CSRF-Token": csrf });
  for (const name of ["RSC", "Next-Router-Prefetch", "Sec-Purpose", "X-HTTP-Method-Override"]) {
    await http({ ...base, [name]: "1" });
  }
  await http({ ...base, Cookie: base.Cookie + "; " + base.Cookie });
  for (const invalid of ["", fixed]) assert.equal((await post("/read", invalid)).status, 403);
  assert.equal((await post("/read", csrf, canonical, "PUT")).status, 403);
  assert.equal((await post("/read", csrf, canonical, "POST", "text/plain")).status, 403);
  for (const body of ["{", "[]", '{"owner":1}', '{"id":"\\ud800"}', JSON.stringify({ ...chapterFixture, provider: "x" }),
    canonical + " ".repeat(1100)]) assert.equal((await post("/read", csrf, body)).status, 400);
  const hostile = await context.newPage();
  await hostile.goto(sibling);
  const denied = page.context().waitForEvent("response", response => response.url() === origin + "/read");
  await hostile.evaluate(async url => {
    await fetch(url + "/read", { mode: "no-cors", credentials: "include", method: "POST", body: "{}" });
  }, origin);
  assert.equal((await denied).status(), 403);
  await hostile.close();
  for (const part of [Buffer.alloc(2000), Buffer.from([255])]) {
    const req = request(origin + "/read", { method: "POST", headers: base });
    const received = once(req, "response");
    req.write(canonical);
    req.end(part);
    const [response] = await received;
    assert.equal(response.statusCode, 400);
    response.resume();
  }
  for (const rejected of [Buffer.alloc(0), Buffer.alloc(1025)]) {
    let closed = false, advanced = false;
    assert.equal(await input(new Headers(), (async function* () {
      try {
        yield rejected;
        advanced = true;
        yield Buffer.from(canonical);
      } finally {
        closed = true;
      }
    })()), undefined);
    assert.equal(advanced, false);
    assert.equal(closed, true);
  }
  assert.equal(await input(new Headers(), (async function* () {
    for (const byte of Buffer.from(canonical)) yield Buffer.of(byte);
  })()), JSON.parse(canonical).id);
  assert.equal(await input(new Headers({ "content-length": "1" }), (async function* () {
    yield Buffer.from(canonical);
  })()), undefined);
  assert.equal(await input(new Headers(), (async function* () {
    await new Promise(resolve => setTimeout(resolve, 50));
    yield Buffer.from(canonical);
  })(), 5), undefined);
  assert.equal(reads, 0);
  assert.equal(checks, initial);
  const result = await post("/read", csrf);
  assert.equal(result.status, 200);
  await page.evaluate(body => Reflect.get(window, "renderText")(JSON.parse(body).text), result.body);
  assert.equal(await page.locator("pre").textContent(), payload);
  assert.equal(await page.locator("pre *").count(), 0);
  assert.equal(await page.title(), "fixture");
  assert.equal((await post("/read", csrf, canonical.replace("1234", "2234"))).status, 403);
  assert.equal((await post("/read", csrf, canonical.replace("1234", "3234"))).status, 403);
  const rotations = await Promise.all([post("/rotate", csrf), post("/rotate", csrf)]);
  assert.deepEqual(rotations.map(item => item.status).sort(), [200, 403]);
  assert.notEqual(await getCookie(sessionName), handle);
  await http(base);
  assert.equal((await post("/read", csrf)).status, 403);
  const renewed: unknown = JSON.parse((await post("/csrf")).body).csrf;
  assert.ok(typeof renewed === "string");
  async function observe() {
    const key=await getCookie(sessionName);
    const pending=Promise.withResolvers<string>();
    let closed=0,removed=0;
    const host=privateView(Date.now()+60000,()=>{closed++;},async()=>{removed++;});
    mounted.set(key,host);
    const late=host.run(()=>pending.promise);
    return async()=>{
      assert.ok(!mounted.has(key));
      pending.resolve("late");
      await assert.rejects(late,/VIEW_CLOSED/);
      await assert.rejects(host.run(async()=>"new"),/VIEW_CLOSED/);
      await host.invalidate();
      assert.deepEqual([closed,removed],[1,1]);
    };
  }
  const current = await getCookie(sessionName);
  const loggedOut=await observe();
  assert.equal((await post("/logout", renewed)).status, 200);
  await loggedOut();
  assert.ok(!(await context.cookies()).some(item => item.name === sessionName));
  await http({ ...base, Cookie: sessionName + "=" + current, "X-CSRF-Token": renewed });
  await login();
  const replaced=await observe();
  const idle = await login();
  await replaced();
  const expired=await observe();
  now += 900_000;
  assert.equal((await post("/read", idle)).status, 403);
  await expired();
  const active = await login();
  for (let i = 0; i < 36; i++) {
    now += 800_000;
    assert.equal((await post("/csrf")).status, i === 35 ? 403 : 200);
  }
  assert.equal((await post("/read", active)).status, 403);
  const uncertain = await login();
  unavailable = true;
  assert.equal((await post("/rotate", uncertain)).status, 403);
  unavailable = false;
  assert.equal((await post("/read", uncertain)).status, 403);
  const revoked = await login();
  const revokedView=await observe();
  admitted = false;
  assert.equal((await post("/read", revoked)).status, 403);
  await revokedView();
  const past=privateView(Date.now()-1,()=>{},async()=>{});
  await assert.rejects(past.run(async()=>"expired"),/VIEW_CLOSED/);
  assert.equal(reads, 3);
  await context.close();
  console.log("HTTP_BROWSER_SESSION_CSRF_INPUT_CACHE_XSS_OK");
}

import { catalog } from "./catalog-browser.ts";
import { syntheticEditor } from "./editor-browser.ts";
const browser = await chromium.launch({ channel: "chrome" });
const other = createServer((_, res) => res.end("sibling"));
try {
  await preview(browser);
  await catalog(browser, "http://127.0.0.1:3100");
  await readerSync(browser, "http://127.0.0.1:3100");
  await syntheticShelf(browser);
  await syntheticEditor(browser);
  await accessibility(browser, "http://127.0.0.1:3100");
  origin = await listen(fixture);
  await exercise(browser, await listen(other));
} finally {
  for (const server of [fixture, other]) {
    server.close();
    server.closeAllConnections();
  }
  await browser.close();
}
