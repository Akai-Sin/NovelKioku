import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

// No private provider wiring or secret-bearing config in browser chunks.
const routes: unknown = JSON.parse(readFileSync(".next/server/app-paths-manifest.json","utf8"));
assert.ok(routes && typeof routes === "object");
assert.deepEqual(Object.keys(routes).sort(), [
  "/(catalog)/account/page", "/(catalog)/catalog/page", "/(catalog)/collection/[name]/page", "/(catalog)/collection/page", "/(catalog)/favorite/page", "/(catalog)/history/page", "/(catalog)/import-novel/draft/page", "/(catalog)/import-novel/page", "/(catalog)/library/page", "/(catalog)/login/page",
  "/(catalog)/novel/[id]/chapter/[number]/page", "/(catalog)/novel/[id]/page",
  "/(catalog)/novel/[id]/studio/page", "/(catalog)/page", "/(catalog)/privacy/page", "/(catalog)/reset/page", "/(catalog)/setting/page", "/_global-error/page",
  "/_not-found/page", "/api/account/route", "/api/health/route", "/google/page", "/preview/page",
]);
const assets = readdirSync(".next/static", { recursive: true, encoding: "utf8" }).filter(path => /\.(js|map|css|json)$/.test(path));
assert.ok(assets.length);
for (const asset of assets) {
  const js = readFileSync(".next/static/" + asset, "utf8");
  assert.ok(!/NK_GOOGLE_SECRET|NK_RECOVERY_ADMIN|NK_RESEND_KEY|SEARCH_LIFECYCLE_OK|ĐÊM%_|Sau Đêm%_|VIEW_CLOSE_TIMEOUT|studio-format|previewTransform|confirmPublication|studio-publish|private-studio|mountEditor|editorAction|nk_draft|NKDE|DRAFT_UNAVAILABLE|nk_history|inspect_revision|STUDIO_UNAVAILABLE|nk_book|Dấu trang|nk_progress|save-location|reader-options|Tùy chỉnh đọc|private-reading|Đang tải chương|nk_chapter_reader|nk_read_call|chapter_head|READER_UNAVAILABLE|nk_reader|mountShelfSearch|Tìm trong chương|searchCurrentChapter|findInVerifiedChapter|INVALID_CHAPTER_FIND|nk_search|SEARCH_UNAVAILABLE|find_titles|nk_catalog_call|nk_organizer|LIST_UNAVAILABLE|private-shelf|INDEPENDENT_CAPTURE_OK|NK_TARGET_ADMIN|SENSITIVE_MARKER|Đêm trên biển|NKCE\/v1|KEY_CONFIG|__Host-nk|synthetic-provider-secret|nk_cipher|NKFP\/v1|novelkioku_private|novelkioku\.verified_owner|nk_publisher|nk_server|nk_publication_executor|sb_secret_|ADMISSION_CONFIG|DATABASE_CONFIG|r2\.cloudflarestorage\.com|secretAccessKey/.test(js),
    "Server provider found in a browser chunk");
}

// Record reproducible raw build asset sizes; not network transfer or latency.
const uiAssets = assets.filter(path => /\.(js|css)$/.test(path));
const totals = { jsFiles: 0, jsBytes: 0, cssFiles: 0, cssBytes: 0 };
for (const path of uiAssets) {
  const bytes = readFileSync(".next/static/" + path).length;
  if (path.endsWith(".js")) { totals.jsFiles++; totals.jsBytes += bytes; }
  else { totals.cssFiles++; totals.cssBytes += bytes; }
}
assert.ok(totals.jsFiles > 0 && totals.jsBytes > 0 && totals.cssFiles > 0 && totals.cssBytes > 0);
console.log("DESIGN_SYSTEM_ASSET_BASELINE", JSON.stringify(totals));

const require = createRequire(import.meta.url);
const port = 3100;
const origin = `http://127.0.0.1:${port}`;
const sourceCommit = "a".repeat(40);
const server = spawn(process.execPath, [
  require.resolve("next/dist/bin/next"),
  "start", "--hostname", "127.0.0.1", "--port", String(port),
], {
  stdio: ["ignore", "inherit", "inherit"],
  env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", VERCEL_GIT_COMMIT_SHA: sourceCommit },
});

let spawnError: Error | undefined;
server.on("error", (error) => { spawnError = error; });
const closed = once(server, "close").catch(() => []);
try {
  const deadline = Date.now() + 45000;
  let ready = false;
  while (Date.now() < deadline) {
    if (spawnError) throw spawnError;
    if (server.exitCode !== null || server.signalCode !== null) {
      throw new Error("Next.js exited before becoming ready");
    }
    try {
      const response = await fetch(origin + "/api/health", {
        signal: AbortSignal.timeout(2000),
        redirect: "manual",
      });
      ready = response.status === 200;
      await response.arrayBuffer();
      if (ready) break;
    } catch {
      // Startup can briefly refuse connections.
    }
    await delay(500);
  }
  assert.ok(ready, "Next.js health endpoint did not become ready");

  const home = await fetch(origin + "/", { signal: AbortSignal.timeout(5000), redirect: "manual" });
  assert.equal(home.status, 200);
  assert.match(home.headers.get("content-type") ?? "", /text\/html/);
  const landing = await home.text();
  assert.match(landing, /Truyện mẫu/);
  const robots = await fetch(origin + "/robots.txt");
  assert.equal(robots.status, 200);
  assert.equal((await robots.text()).replaceAll("\r", "").trim(), "User-agent: *\nDisallow: /api/");
  const catalog = await fetch(origin + "/catalog?q=synthetic-query");
  assert.equal(catalog.status, 200);
  const catalogHtml = await catalog.text();
  assert.ok(catalogHtml.includes('rel="canonical" href="https://novelkioku.com/catalog"'));
  assert.ok(catalogHtml.includes('<title>Truyện đã đăng · NovelKioku</title>'));
  assert.match(catalog.headers.get("x-robots-tag") ?? "", /noindex/);
  assert.match(landing, /<link rel="canonical" href="https:\/\/novelkioku\.com\/"/);
  assert.match(landing, /Chương mới cập nhật/);
  assert.doesNotMatch(landing, /DEVELOPMENT PREVIEW|studio-demo-state|development-progress/);
  const preview = await fetch(origin + "/preview", { signal: AbortSignal.timeout(5000), redirect: "manual" });
  assert.equal(preview.status, 200);
  const html = await preview.text();
  for (const document of [landing, html]) {
    assert.ok(document.includes('href="https://github.com/Akai-Sin/NovelKioku/tree/' + sourceCommit + '"'));
    assert.ok(document.includes('href="https://github.com/Akai-Sin/NovelKioku/blob/main/LICENSE"'));
  }
  assert.match(html, /NovelKioku/);
  assert.match(html, /DEVELOPMENT PREVIEW/);
  assert.match(html, /Foundation/);
  assert.match(html, /Đã nghiệm thu · 10\/10/);
  assert.match(html, /System Architecture/);
  assert.match(html, /Đã nghiệm thu · 6\/6/);
  assert.match(html, /Database (?:&amp;|&) Storage/);
  assert.match(html, /Security (?:&amp;|&) Encryption/);
  // App Router HTML also contains serialized RSC data. Count rendered rows in Chrome instead.
  assert.match(html, /Đã nghiệm thu · 8\/8/);
  assert.match(html, /UI\/UX (?:&amp;|&) Design System/);
  assert.match(html, /Novel Library/);
  assert.match(html, /Novel Reader/);
  assert.match(html, /Phase 08 · Translation Studio/);
  assert.match(html, /Phase 09 · Search, Sync &amp; Offline/);
  assert.match(html, /Đã nghiệm thu · 7\/7/);
  assert.match(html, /Phase 10 · Backup &amp; Disaster Recovery/);
  assert.match(html, /Đã nghiệm thu · 5\/5/);
  assert.match(html, /Phase 11 · Performance, Testing &amp; Audit/);
  assert.doesNotMatch(html, /Đang thực hiện ·/);
  assert.match(html, /Đã nghiệm thu 11\/12 giai đoạn · 98% theo trọng số lộ trình/);
  assert.match(html, /href="https:\/\/github\.com\/Akai-Sin\/NovelKioku\/blob\/main\/PROJECT_STATUS\.md"/);
  assert.match(html, /rel="icon"[^>]*href="\/icon\.png\?v=094bda0e"/);
  assert.match(html, /rel="apple-touch-icon"[^>]*href="\/icon\.png\?v=094bda0e"/);
  assert.match(html, /<img\b[^>]*src="\/_next\/static\/media\/logo\.[^"]+\.png"/);
  const icon = await fetch(origin + "/icon.png?v=094bda0e", { signal: AbortSignal.timeout(5000), redirect: "manual" });
  assert.equal(icon.status, 200);
  assert.match(icon.headers.get("content-type") ?? "", /image\/png/);
  const iconBytes = Buffer.from(await icon.arrayBuffer());
  assert.deepEqual(iconBytes.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.equal(iconBytes.readUInt32BE(16), 192);
  assert.equal(iconBytes.readUInt32BE(20), 192);
  assert.deepEqual(iconBytes, readFileSync(new URL("../public/icon.png", import.meta.url)));
  assert.deepEqual(iconBytes, readFileSync(new URL("../src/app/art/logo.png", import.meta.url)));
  assert.match(html, /rel="icon"[^>]*href="\/favicon\.ico\?v=094bda0e"/);
  const favicon = await fetch(origin + "/favicon.ico?v=094bda0e", { signal: AbortSignal.timeout(5000), redirect: "manual" });
  assert.equal(favicon.status, 200);
  assert.match(favicon.headers.get("content-type") ?? "", /image\/(?:x-icon|vnd\.microsoft\.icon)/i);
  const icoBytes = Buffer.from(await favicon.arrayBuffer());
  assert.deepEqual(icoBytes.subarray(0, 14), Buffer.from([0, 0, 1, 0, 1, 0, 192, 192, 0, 0, 1, 0, 32, 0]));
  assert.equal(icoBytes.readUInt32LE(14), iconBytes.length);
  assert.equal(icoBytes.readUInt32LE(18), 22);
  assert.deepEqual(icoBytes.subarray(22), iconBytes);
  assert.deepEqual(icoBytes, readFileSync(new URL("../public/favicon.ico", import.meta.url)));

  const health = await fetch(origin + "/api/health", { signal: AbortSignal.timeout(5000), redirect: "manual" });
  assert.equal(health.status, 200);
  assert.match(health.headers.get("content-type") ?? "", /application\/json/);
  assert.deepEqual(await health.json(), { status: "ok", stage: "development" });
  assert.match(health.headers.get("cache-control") ?? "", /no-store/i);

  for (const response of [home, preview, health]) {
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("x-frame-options"), "DENY");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    const policy = response.headers.get("content-security-policy") ?? "";
    for (const directive of ["frame-ancestors 'none'", "base-uri 'none'", "object-src 'none'", "form-action 'self'"]) {
      assert.ok(policy.includes(directive));
    }
    assert.match(policy, /script-src 'nonce-[a-zA-Z0-9+/]{32}' 'strict-dynamic'/);
    assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval/);
    assert.equal(response.headers.has("strict-transport-security"), false);
    assert.equal(response.headers.get("permissions-policy"), "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
    assert.match(response.headers.get("x-robots-tag") ?? "", /noindex/i);
    assert.equal(response.headers.has("x-powered-by"), false);
  }
  for (const path of ["/privacy", "/login", "/account", "/setting", "/import-novel", "/import-novel/draft", "/favorite", "/collection", "/collection/test1", "/history", "/library", "/novel/1001", "/novel/1001/chapter/1", "/novel/1001/studio"]) {
    const sample = await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(5000) });
    assert.equal(sample.status, 200);
    assert.match(sample.headers.get("cache-control") ?? "", /no-store/);
    assert.ok(!sample.headers.has("set-cookie"));
    const markup = await sample.text();
    assert.match(sample.headers.get("x-robots-tag") ?? "", /noindex/);
    if (path === "/novel/1001" || path === "/novel/1001/chapter/1" || path === "/privacy") {
      assert.ok(markup.includes('rel="canonical" href="https://novelkioku.com' + path + '"'));
      assert.ok(markup.includes('property="og:url" content="https://novelkioku.com' + path + '"'));
    } else {
      assert.doesNotMatch(markup, /rel="canonical"|property="og:/);
    }
    assert.doesNotMatch(markup, /type="(?:email|file)"|studio-demo-state|development-progress/);
    if (path === "/privacy") assert.ok(markup.includes("<h1>Chính sách quyền riêng tư</h1>") && markup.includes('href="/privacy"'));
    if (path === "/login") assert.match(markup, /<h1>Đăng nhập<\/h1>/);
    assert.doesNotMatch(markup, /Đang kiểm tra tài khoản|Đang mở truyện|Đang mở thư viện|Đăng nhập quản trị|type="password"/);
    assert.doesNotMatch(markup, /Đăng ký/);
  }
  for (const path of ["/novel/1000", "/novel/01001", "/novel/1001/chapter/3", "/novel/9999/studio", "/callback", "/api/session", "/api/chapters", "/api/recovery"]) {
    const missing = await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(5000) });
    assert.equal(missing.status, 404);
    assert.ok(!missing.headers.has("set-cookie"));
    await missing.arrayBuffer();
  }
  console.log("PUBLIC_ROUTE_AND_CHUNK_CHECK_OK");
  const browser = spawnSync(process.execPath,
    ["--conditions=react-server", "tests/support/browser-security.ts", origin],
    { stdio: "inherit", timeout: 90000 });
  assert.equal(browser.status, 0);
  console.log("Foundation HTTP smoke checks passed.");
} finally {
  if (server.exitCode === null && server.signalCode === null) {
    server.kill();
  }
  const exited = await Promise.race([
    closed.then(() => true),
    delay(5000, false, { ref: false }),
  ]);
  if (!exited) {
    server.kill("SIGKILL");
    await closed;
  }
}
