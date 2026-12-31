import { accountReadiness } from "./account-readiness.ts";
import { personalBrowser } from "./personal-browser.ts";
import { importBrowser } from "./import-browser.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Browser } from "playwright-core";

async function checkReaderReturn(page: import("playwright-core").Page) {
  const stable = await page.locator("[data-reading-key]").evaluate(async (body) => {
    const offset = scrollY;
    const first = body.querySelector("p");
    const text = body.textContent;
    const size = first && getComputedStyle(first).fontSize;
    const title = document.title;
    const url = location.href;
    const previous = Object.getOwnPropertyDescriptor(document, "visibilityState");
    try {
      for (const state of ["hidden", "visible", "hidden", "visible"]) {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value: state,
        });
        document.dispatchEvent(new Event("visibilitychange"));
        for (let frame = 0; frame < 3; frame++) {
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          if (
            !first?.isConnected || !first.getClientRects().length ||
            !text || body.textContent !== text ||
            getComputedStyle(first).fontSize !== size ||
            document.title !== title || location.href !== url ||
            Math.abs(scrollY - offset) > 1 ||
            document.querySelector('input[type="password"]')
          ) return false;
        }
      }
      return true;
    } finally {
      if (previous) Object.defineProperty(document, "visibilityState", previous);
      else Reflect.deleteProperty(document, "visibilityState");
    }
  });
  assert.ok(stable, "Reader changed across foreground frames");
}

export async function catalog(browser: Browser, origin: string) {
  await accountReadiness(browser,origin);
  await personalBrowser(browser, origin);
  await importBrowser(browser, origin);
  // Use a separate page because Playwright request interception disables caching.
  const home = await browser.newPage();
  try {
    await home.goto(origin);
    const latest = home.getByRole("heading", { name: "Truyện mới đăng" });
    await latest.waitFor();
    await home.reload();
    await latest.waitFor();
    assert.ok(await home.getByText("Chưa có truyện mới đăng.").isVisible());
    const stable = await latest.evaluate(async (heading) => {
      const top = heading.getBoundingClientRect().top;
      document.dispatchEvent(new Event("visibilitychange"));
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      return heading.isConnected && top === heading.getBoundingClientRect().top;
    });
    assert.ok(stable);
    const covers = home.locator(".shelves .cover");
    assert.ok((await covers.count()) > 0);
    assert.ok(await covers.evaluateAll((items) => items.every((item) => {
      const style = getComputedStyle(item);
      return style.borderRadius === "12px" && style.overflow === "hidden" &&
        getComputedStyle(item, "::after").content === "none";
    })));
    console.log("PLAIN_ROUNDED_COVERS_OK");
    console.log("NEW_PUBLICATIONS_HOME_OK");
    const art = await home.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((entry): entry is PerformanceResourceTiming =>
          /\/(sky-\d+|night-lake|window)\./.test(entry.name),
        )
        .map((entry) => ({
          name: entry.name.split("/").pop()?.split(".")[0],
          bytes: entry.transferSize,
        })),
    );
    assert.deepEqual(art.map((item) => item.name).sort(), [
      "night-lake",
      "sky-1280",
      "window",
    ]);
    assert.ok(
      art.every((item) => item.bytes === 0),
      JSON.stringify(art),
    );
    console.log("CATALOG_ART_RELOAD_CACHE_OK");
    const logo = await home.locator(".brand img").evaluate(async (image) => {
      if (!(image instanceof HTMLImageElement)) throw new Error("Missing logo");
      await image.decode();
      const entries = performance.getEntriesByName(
        image.currentSrc,
        "resource",
      );
      return {
        loading: image.loading,
        decoding: image.decoding,
        bytes: entries.map(
          (entry) => (entry as PerformanceResourceTiming).transferSize,
        ),
      };
    });
    assert.deepEqual(logo, { loading: "eager", decoding: "sync", bytes: [0] });
    console.log("HEADER_LOGO_RELOAD_CACHE_OK");
  } finally {
    await home.close();
  }
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(7000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.name));
  page.on("request", (request) => {
    if (
      new URL(request.url()).origin !== origin ||
      (request.method() !== "GET" &&
        !(
          request.method() === "POST" &&
          request.url() === origin + "/api/account"
        ))
    )
      errors.push("unexpected request");
  });
  await page.addInitScript(() =>
    document.addEventListener("securitypolicyviolation", (event) => {
      document.documentElement.dataset.violation = event.effectiveDirective;
    }),
  );
  async function check(path: string) {
    await page.waitForURL(origin + path);
    assert.equal(
      await page.locator("html").getAttribute("data-violation"),
      null,
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      path,
    );
  }
  for (const path of ["/login", "/import-novel", "/novel/10001/studio"]) {
    const response = await page.goto(origin + path);
    assert.ok(response);
    const html = await response.text();
    assert.match(
      html,
      path === "/login" ? /type="password"/ : /Chỉ quản trị viên được đăng/,
    );
    assert.doesNotMatch(html, /class="body-copy"/);
  }
  console.log("GUEST_DOCUMENT_VIEWS_OK");
  await page.goto(origin + "/login");
  assert.equal(
    await page.getByRole("button", { name: "Tạo tài khoản" }).count(),
    1,
  );
  assert.equal(
    await page.locator("input[name=password]").getAttribute("autocomplete"),
    "current-password",
  );
  assert.equal(await page.locator("main h1").innerText(), "Đăng nhập");
  assert.equal(await page.locator(".account small, .account > p").count(), 0);
  assert.equal(await page.locator("main input").count(), 2);
  assert.ok(await page.locator("input[name=password]").isDisabled());
  // Home must open on confirmed login before private reads finish.
  let loggedIn = false;
  let profileAvatar: string | null = null;
  let sampleAvatar: string | null = null;
  let attempts = 0;
  let documents = 0;
  let routeRequests = 0;
  const pending = new Set<string>();
  let release = () => {};
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  page.on("request", (request) => {
    if (request.resourceType() === "document") documents++;
    if (
      new URL(request.url()).searchParams.has("_rsc") ||
      request.headers()["rsc"] === "1"
    )
      routeRequests++;
  });
  await page.route(origin + "/api/account", async (route) => {
    const { action } = JSON.parse(route.request().postData() ?? "{}") as {
      action: string;
    };
    if (action === "login" && ++attempts === 2) {
      loggedIn = true;
      return route.fulfill({ json: {} });
    }
    if (!loggedIn) return route.fulfill({ status: 401, json: {} });
    if (action === "saveProfile")
      return route.fulfill({
        json: {
          ...(route.request().postDataJSON() as Record<string, unknown>),
          twoFactor: false,
        },
      });
    if (action === "profile")
      return route.fulfill({
        json: {
          displayName: "Akai Sin",
          avatar: profileAvatar,
          twoFactor: false,
        },
      });
    pending.add(action);
    await blocked;
    return route.fulfill({
      json:
        action === "mine"
          ? []
          : { name: "editor_test", books: action === "remove" ? [] : [1001] },
    });
  });
  await page.reload();
  const login = async () => {
    await page.locator("input[name=username]").fill("editor_test");
    await page
      .locator("input[name=password]")
      .fill("a synthetic browser input");
    await page.locator("main button[type=submit]").click();
  };
  await login();
  await page
    .locator("main")
    .getByRole("alert")
    .filter({ hasText: "Không thể đăng nhập" })
    .waitFor();
  assert.equal(page.url(), origin + "/login");
  assert.equal(
    await page.locator('header a[href="/login"]').innerText(),
    "Đăng nhập",
  );
  const accountLink = page.locator("header .user-menu summary");
  const list = page.waitForRequest(
    (r) => r.postData() === JSON.stringify({ action: "list" }),
  );
  const mine = page.waitForRequest(
    (r) => r.postData() === JSON.stringify({ action: "mine" }),
  );
  try {
    await login();
    await check("/");
    await page.locator(".hero").waitFor();
    await accountLink.click();
    assert.deepEqual(await page.locator(".user-menu a").allInnerTexts(), [
      "Tài khoản",
      "Cài đặt",
    ]);
    await page.locator('.user-menu a[href="/setting"]').click();
    await check("/setting");
    await accountLink.click();
    await page.locator('.user-menu a[href="/account"]').click();
    await check("/account");
    assert.equal(
      await page.locator("input[readonly]").inputValue(),
      "editor_test",
    );
    assert.equal(
      await accountLink.getAttribute("aria-label"),
      "Menu tài khoản · Akai Sin",
    );
    assert.equal(
      await accountLink.locator(".display-name").innerText(),
      "Akai Sin",
    );
    const portrait = page.locator(".portrait");
    const picker = page.waitForEvent("filechooser");
    await portrait.click();
    const chooser = await picker;
    assert.equal(
      await portrait.evaluate((el) => getComputedStyle(el).outlineStyle),
      "none",
    );
    await chooser.setFiles("public/icon.png");
    const preview = page.getByAltText("Ảnh đại diện");
    await preview.waitFor();
    const avatar = await preview.getAttribute("src");
    sampleAvatar = avatar;
    // Keep the same form and unsaved portrait while the session read is blocked.
    const field = page.getByLabel("Tên hiển thị");
    await field.fill("Tên chưa lưu");
    const resumed = page.waitForRequest(
      (r) => r.postData() === JSON.stringify({ action: "list" }),
    );
    const retained = await field.evaluate(async (input) => {
      for (const value of ["hidden", "visible"]) {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value,
        });
        document.dispatchEvent(new Event("visibilitychange"));
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve()),
        );
      }
      Reflect.deleteProperty(document, "visibilityState");
      return input.isConnected;
    });
    await resumed;
    assert.ok(retained);
    assert.equal(await field.inputValue(), "Tên chưa lưu");
    assert.equal(await preview.getAttribute("src"), avatar);
    await field.fill("Akai Sin");
    console.log("ACCOUNT_TAB_RESUME_OK");
    assert.equal(await accountLink.locator(".menu-avatar").innerText(), "A");
    const save = page.getByText("Lưu thay đổi", { exact: true });
    await save.click();
    assert.equal(await accountLink.locator("img").getAttribute("src"), avatar);
    await page.getByText("Xóa ảnh", { exact: true }).click();
    await save.click();
    await accountLink.locator("img").waitFor({ state: "detached" });
    await page.getByRole("link", { name: "Thư viện của tôi" }).click();
    await check("/library");
    await page.locator("main a[href='/import-novel']").waitFor();
    await Promise.all([list, mine]);
    assert.equal(await accountLink.locator(".menu-avatar").innerText(), "A");
    assert.equal(documents, 1);
    assert.equal(await page.locator("input[name=password]").count(), 0);
  } finally {
    release();
  }
  await page.getByText("1 truyện đã lưu", { exact: true }).waitFor();
  assert.equal(await accountLink.locator(".menu-avatar").innerText(), "A");
  assert.deepEqual(pending, new Set(["list", "mine"]));
  const initialRequests = routeRequests;
  // No password form or loading message may appear, even for one render.
  await page.evaluate(() => {
    const main = document.querySelector("main");
    if (!main) throw new Error();
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (
            (node instanceof Element &&
              (node.matches('input[name="password"]') ||
                node.querySelector('input[name="password"]'))) ||
            /Đăng nhập quản trị|Đang kiểm tra tài khoản|Đang mở truyện|Đang mở thư viện|Đang tải truyện đã lưu|Đang tải…/.test(
              node.textContent ?? "",
            )
          )
            document.documentElement.dataset.flicker = "yes";
        }
    }).observe(main, { childList: true, subtree: true });
  });
  for (let i = 0; i < 2; i++) {
    await accountLink.click();
    await page.locator('.user-menu a[href="/account"]').click();
    await check("/account");
    await page.getByRole("button", { name: "Đăng xuất" }).waitFor();
    await page.getByRole("link", { name: "Thư viện của tôi" }).click();
    await check("/library");
    await page.getByText("1 truyện đã lưu", { exact: true }).waitFor();
  }
  await page.goBack();
  await page.getByRole("button", { name: "Đăng xuất" }).waitFor();
  const resume = async () => {
    const checks = ["list", "profile"].map((action) =>
      page.waitForResponse(
        (r) => r.request().postData() === JSON.stringify({ action }),
      ),
    );
    await page.evaluate(async () => {
      for (const value of ["hidden", "visible"]) {
        Object.defineProperty(document, "visibilityState", {
          value,
          configurable: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve()),
        );
      }
      Reflect.deleteProperty(document, "visibilityState");
    });
    for (const response of await Promise.all(checks)) await response.finished();
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  };
  assert.ok(sampleAvatar);
  profileAvatar = sampleAvatar;
  await resume();
  const portraits = page.locator(".user-menu img, .portrait img");
  await portraits.nth(1).waitFor();
  await portraits.evaluateAll(async (images) => {
    await Promise.all(
      images.map((image) => (image as HTMLImageElement).decode()),
    );
    const observer = new MutationObserver(() => {
      document.documentElement.dataset.accountMutation = "yes";
    });
    for (const selector of [".user-menu summary", ".profile"]) {
      const root = document.querySelector(selector);
      if (root)
        observer.observe(root, {
          childList: true,
          attributes: true,
          characterData: true,
          subtree: true,
        });
    }
    document.addEventListener(
      "stop-account-observer",
      () => observer.disconnect(),
      { once: true },
    );
  });
  for (let cycle = 0; cycle < 6; cycle++) await resume();
  await page.evaluate(() =>
    document.dispatchEvent(new Event("stop-account-observer")),
  );
  assert.equal(
    await page.locator("html").getAttribute("data-account-mutation"),
    null,
  );
  assert.deepEqual(
    await portraits.evaluateAll((images) =>
      images.map((image) => image.getAttribute("src")),
    ),
    [sampleAvatar, sampleAvatar],
  );
  profileAvatar = null;
  await resume();
  await portraits.first().waitFor({ state: "detached" });
  console.log("ACCOUNT_STABLE_FOREGROUND_OK");
  await page.goForward();
  await page.getByText("1 truyện đã lưu", { exact: true }).waitFor();
  assert.equal(await page.locator("html").getAttribute("data-flicker"), null);
  assert.equal(documents, 1);
  await page.locator(".cover").first().click();
  await check("/novel/1001");
  await page.getByRole("button", { name: "Bỏ khỏi thư viện" }).click();
  await page.getByRole("button", { name: "Thêm vào thư viện" }).click();
  await page.getByRole("button", { name: "Bỏ khỏi thư viện" }).waitFor();
  await page.getByText("Đọc từ đầu").click();
  await check("/novel/1001/chapter/1");
  await page.locator(".chapter-bottom").getByText("Chương sau").click();
  await check("/novel/1001/chapter/2");
  await page.getByRole("heading", { name: "Một tách trà", exact: true }).waitFor();
  await checkReaderReturn(page);
  assert.equal(await page.title(), "Một tách trà · Sau cơn mưa · NovelKioku");
  assert.equal(await page.locator('head link[rel="canonical"]').getAttribute("href"),
    "https://novelkioku.com/novel/1001/chapter/2");
  await page.locator(".brand").click();
  await check("/");
  await page.locator(".hero h1").waitFor();
  assert.equal(await page.title(), "NovelKioku");
  assert.equal(await page.locator('head meta[property="og:url"]').getAttribute("content"),
    "https://novelkioku.com/");
  await page.getByRole("searchbox").fill("anh den");
  await page.locator("#matches a").first().click();
  await check("/novel/1002");
  assert.equal(await page.locator("#matches").count(), 0);
  await accountLink.click();
  await page.locator('.user-menu a[href="/account"]').click();
  await page.getByRole("button", { name: "Đăng xuất" }).waitFor();
  assert.equal(await page.locator('link[rel="canonical"],meta[property^="og:"]').count(), 0);
  assert.equal(await page.title(), "NovelKioku");
  await page.getByRole("link", { name: "Thư viện của tôi" }).click();
  await check("/library");
  assert.equal(documents, 1);
  assert.equal(await page.locator("html").getAttribute("data-flicker"), null);
  assert.equal(await accountLink.locator(".menu-avatar").innerText(), "A");
  await page.unroute(origin + "/api/account");
  assert.equal(routeRequests, initialRequests);
  console.log("CATALOG_LOCAL_TRANSITIONS_OK");
  console.log("CATALOG_STABLE_NAVIGATION_OK");
  console.log("ACCOUNT_LIBRARY_NAVIGATION_OK");
  console.log("LOGIN_HOME_ACCOUNT_MENU_OK");

  const synthetic = "b".repeat(64);
  await page.context().addCookies([
    {
      name: "__Host-nk-account",
      value: synthetic,
      url: "https://" + new URL(origin).host + "/",
      httpOnly: true,
      secure: true,
      sameSite: "Strict",
    },
  ]);
  for (const expired of [false, true]) {
    let finish = () => {};
    const wait = new Promise<void>((resolve) => {
      finish = resolve;
    });
    await page.route(origin + "/api/account", async (route) => {
      await wait;
      return expired
        ? route.fulfill({ status: 401, json: {} })
        : route.fulfill({ json: { name: "editor_test", books: [] } });
    });
    const checking = page.waitForRequest(origin + "/api/account");
    try {
      const response = await page.reload();
      assert.ok(response);
      const html = await response.text();
      assert.ok(!html.includes(synthetic));
      assert.doesNotMatch(
        html,
        /Đang kiểm tra tài khoản|Đang mở truyện|Đang mở thư viện|Đang tải truyện đã lưu/,
      );
      assert.match(html, /<header[\s>][\s\S]*?Akai Sin[\s\S]*?<\/header>/);
      await checking;
      assert.equal(await accountLink.locator(".menu-avatar").innerText(), "A");
      assert.equal(await page.locator('a[href="/import-novel"]').count(), 0);
    } finally {
      finish();
    }
    if (expired) {
      await page
        .getByRole("link", { name: "Đăng nhập", exact: true })
        .waitFor();
      assert.equal(await page.locator('a[href="/import-novel"]').count(), 0);
    } else {
      await page.locator('main a[href="/import-novel"]').waitFor();
      assert.equal(await accountLink.locator(".menu-avatar").innerText(), "A");
    }
    await page.unroute(origin + "/api/account");
  }
  for (const path of [
    "/",
    "/catalog",
    "/account",
    "/setting",
    "/login",
    "/library",
    "/novel/1001",
    "/novel/1001/chapter/1",
    "/novel/1001/studio",
    "/import-novel",
    "/novel/10001/studio",
  ]) {
    let releaseCheck = () => {};
    const gate = new Promise<void>((resolve) => {
      releaseCheck = resolve;
    });
    await page.route(origin + "/api/account", async (route) => {
      await gate;
      const body: unknown = route.request().postDataJSON();
      if (
        body &&
        typeof body === "object" &&
        "action" in body &&
        body.action === "edit"
      )
        return route.fulfill({
          json: {
            id: 10001,
            version: "2f801765-8377-40cb-9e07-f59732168dc3",
            title: "Nắng",
            summary: "",
            chapters: [{ title: "Sân nhà", text: "Nắng trên sân." }],
            visible: false,
          },
        });
      return route.fulfill({ json: { name: "editor_test", books: [] } });
    });
    try {
      const opening = page.waitForRequest(origin + "/api/account");
      await page.goto(origin + path);
      await opening;
      const verify = page.waitForRequest(origin + "/api/account");
      const reloaded = await page.reload();
      await verify;
      assert.ok(reloaded);
      assert.doesNotMatch(
        await reloaded.text(),
        /Đang kiểm tra tài khoản|Đang mở truyện|Đang tải truyện đã lưu|Đăng nhập quản trị|type="password"/,
      );
      assert.equal(await accountLink.locator(".menu-avatar").innerText(), "A");
      assert.equal(await page.locator('input[type="password"]').count(), 0);
      assert.doesNotMatch(
        await page.locator("main").innerText(),
        /Đang kiểm tra|Đang mở|Đang tải|Đăng nhập quản trị/,
      );
    } finally {
      releaseCheck();
    }
    await page
      .locator('header a[href="/import-novel"]')
      .waitFor({ state: "attached" });
    if (path === "/login") {
      assert.deepEqual(
        await page
          .locator("header nav details")
          .first()
          .locator("a")
          .allTextContents(),
        ["Thư viện", "Đăng truyện", "Yêu thích", "Bộ sưu tập", "Lịch sử đọc"],
      );
      await page.getByRole("button", { name: "Đăng xuất" }).waitFor();
      assert.equal(await page.locator("main h1").innerText(), "Quản trị");
    } else if (path === "/import-novel" || path === "/novel/10001/studio")
      await page.locator(".author .body-copy").waitFor();
    if (path === "/novel/10001/studio") {
      const erase = page.getByRole("button", {
        name: "Xóa truyện",
        exact: true,
      });
      await erase.click();
      const dialog = page.getByRole("dialog");
      assert.ok((await dialog.innerText()).includes("Nắng"));
      const permanent = dialog.getByRole("button", {
        name: "Xóa vĩnh viễn",
        exact: true,
      });
      assert.ok(await permanent.isDisabled());
      await dialog.locator("input").fill("XÓA");
      assert.ok(await permanent.isEnabled());
      await dialog.getByText("Hủy", { exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
      await erase.click();
      assert.ok(await permanent.isDisabled());
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      console.log("STORY_ERASE_CANCEL_OK");
      const removeChapter = page.locator(".remove-chapter");
      const addChapter = page.getByText("+ Thêm chương", { exact: true });
      const undoChapter = page.getByRole("button", {
        name: "Hoàn tác xóa chương",
      });
      const chapters = page.getByLabel("Chọn chương");
      const body = page.locator(".body-copy");
      const sort = page.getByRole("button", { name: "Sắp xếp", exact: true });
      assert.ok(await sort.isDisabled());
      assert.ok(await removeChapter.isDisabled());
      for (const index of [2, 3]) {
        await addChapter.click();
        await page.getByLabel("Tiêu đề chương " + index).fill("Phần " + index);
        await body.fill("Nội dung " + index);
      }
      await chapters.selectOption("1");
      await removeChapter.click();
      assert.ok((await dialog.innerText()).includes("Phần 2"));
      await dialog.getByText("Hủy", { exact: true }).click();
      assert.equal(await body.inputValue(), "Nội dung 2");
      const drop = async () => {
        await removeChapter.click();
        await dialog.getByText("Xóa chương", { exact: true }).click();
      };
      await drop();
      assert.equal(await body.inputValue(), "Nội dung 3");
      assert.equal(await chapters.inputValue(), "1");
      await drop();
      assert.equal(await body.inputValue(), "Nắng trên sân.");
      assert.ok(await removeChapter.isDisabled());
      await undoChapter.click();
      await undoChapter.click();
      assert.equal(await body.inputValue(), "Nội dung 2");
      await chapters.selectOption("0");
      await drop();
      assert.equal(await body.inputValue(), "Nội dung 2");
      assert.equal(await chapters.inputValue(), "0");
      await undoChapter.click();
      console.log("CHAPTER_REMOVE_UNDO_OK");
      await chapters.selectOption("1");
      const edited = page.getByLabel("Tiêu đề chương 2");
      await edited.fill("Sân nhà");
      const apply = dialog.getByRole("button", { name: "Áp dụng" });
      const rows = dialog.locator("li");
      await sort.click();
      assert.ok(await apply.isDisabled());
      assert.ok(await rows.first().locator("button").first().isDisabled());
      assert.ok(await rows.last().locator("button").last().isDisabled());
      await rows.nth(1).locator("button").first().click();
      await dialog.getByText("Hủy", { exact: true }).click();
      assert.equal(await chapters.inputValue(), "1");
      await sort.click();
      await rows.nth(1).locator("select").selectOption("0");
      await apply.click();
      assert.equal(await chapters.inputValue(), "0");
      assert.equal(await body.inputValue(), "Nội dung 2");
      await sort.click();
      await rows.first().locator("button").last().click();
      await rows.nth(1).locator("button").last().click();
      await apply.click();
      assert.equal(await chapters.inputValue(), "2");
      assert.equal(await body.inputValue(), "Nội dung 2");
      await chapters.selectOption("0");
      assert.equal(await body.inputValue(), "Nắng trên sân.");
      console.log("CHAPTER_ORDER_OK");
      for (let i = 3; i < 32; i++) await addChapter.click();
      assert.equal(await chapters.locator("option").count(), 32);
      assert.equal(await body.getAttribute("maxlength"), null);
      assert.ok(await addChapter.isEnabled());
      console.log("LONG_STORY_EDITOR_OK");
      const picker = page.locator(".cover-picker input");
      const data = readFileSync("public/icon.png");
      const choose = (size: number) =>
        picker.setInputFiles({
          name: "cover.png",
          mimeType: "image/png",
          buffer: Buffer.concat([data, Buffer.alloc(size - data.length)]),
        });
      await choose(200000);
      const image = page.locator(".cover-picker img");
      await image.waitFor();
      const saved = await image.getAttribute("src");
      await page.locator(".preview-open").click();
      const preview = page.locator(".story-preview");
      assert.equal(
        await preview.locator(".story-art img").getAttribute("src"),
        saved,
      );
      await preview.getByRole("button", { name: "Đóng", exact: true }).click();
      await preview.waitFor({ state: "detached" });
      await choose(200001);
      await page.locator(".cover-picker [role=alert]").waitFor();
      assert.equal(await image.getAttribute("src"), saved);
      await page.getByRole("button", { name: "Dùng bìa mặc định" }).click();
      await image.waitFor({ state: "detached" });
      await page
        .locator(".cover-picker")
        .getByText("Hoàn tác", { exact: true })
        .click();
      await page.reload();
      console.log("STORY_COVER_PREVIEW_OK");
    }
    assert.doesNotMatch(
      await page.locator("main").innerText(),
      /Đang kiểm tra tài khoản|Đang mở truyện|Đang tải truyện đã lưu|Đăng nhập quản trị/,
    );
    await page.unroute(origin + "/api/account");
  }
  await page.context().clearCookies({ name: "__Host-nk-account" });
  console.log("ACCOUNT_RELOAD_LABEL_OK");
  await page.goto(origin);
  for (const [width, count] of [
    [1440, 6],
    [768, 3],
    [390, 2],
    [320, 2],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await check("/");
    assert.equal(
      await page
        .locator(".shelves")
        .evaluate(
          (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
        ),
      count,
    );
  }
  assert.equal(await page.getByText("Đọc tiếp").count(), 0);
  await page.locator("summary").press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  assert.ok(
    await page
      .locator("summary")
      .evaluate((el) => document.activeElement === el),
  );
  await page.locator("summary").click();
  await page.locator("details a").first().click();
  await check("/library");
  await page.locator(".cover").first().click();
  await check("/novel/1001");
  await page.reload();
  await check("/novel/1001");
  await page.goBack();
  await check("/library");
  await page.goForward();
  await check("/novel/1001");
  await page.getByText("Đọc từ đầu").click();
  await check("/novel/1001/chapter/1");
  const size = page.getByRole("combobox", { name: "Cỡ chữ" });
  async function verifySize(px: number) {
    assert.equal(await size.inputValue(), String(px));
    assert.equal(
      await page
        .locator("article .story-text")
        .first()
        .evaluate((el) => getComputedStyle(el).fontSize),
      px + "px",
    );
    assert.equal(await page.getByText("Giãn dòng").count(), 0);
  }
  const heading = page.locator(".chapter-heading");
  assert.equal(await heading.locator("small").innerText(), "Chương 1");
  assert.ok(
    await heading.evaluate((el) => {
      const number = el.querySelector("small")?.getBoundingClientRect();
      const title = el.querySelector("h1")?.getBoundingClientRect();
      return (
        number &&
        title &&
        number.bottom <= title.top &&
        Math.abs(
          number.left + number.width / 2 - title.left - title.width / 2,
        ) < 1 &&
        Array.from(el.children).every(
          (child) => getComputedStyle(child).textAlign === "center",
        )
      );
    }),
  );
  assert.ok(
    await size.evaluate(
      (el) =>
        el.clientHeight >= 30 && el.clientHeight < 40 && el.clientWidth < 86,
    ),
  );
  assert.equal(await heading.locator(".previous").count(), 0);
  assert.equal(await heading.locator(".next").innerText(), "Chương sau");
  const trigger = heading.getByRole("button", { name: "Chương 1" });
  assert.ok(
    await trigger.evaluate((button) => {
      const title = button.closest(".chapter-heading")?.querySelector("h1");
      if (!title) return false;
      const label = getComputedStyle(button);
      const heading = getComputedStyle(title);
      const mobile = innerWidth <= 580;
      return (
        heading.fontSize === (mobile ? "28px" : "32px") &&
        label.fontSize === (mobile ? "20px" : "24px") &&
        label.fontFamily === heading.fontFamily &&
        label.fontWeight === heading.fontWeight
      );
    }),
  );
  await trigger.click();
  const contents = page.getByRole("dialog", { name: "Danh sách chương" });
  await contents.waitFor();
  assert.equal(await contents.locator("li").count(), 2);
  const findChapter = contents.getByLabel("Tìm theo số hoặc tên chương");
  await findChapter.fill("HIEN nha");
  assert.equal(await contents.locator("li").count(), 1);
  await findChapter.fill("99");
  await contents.getByText("Không tìm thấy chương.").waitFor();
  await findChapter.fill("Chương 01");
  assert.equal(await contents.locator("li").count(), 1);
  await findChapter.fill("");
  assert.match(
    await contents.locator('[aria-current="page"]').innerText(),
    /Hiên nhà/,
  );
  await page.keyboard.press("Escape");
  await contents.waitFor({ state: "hidden" });
  assert.ok(await trigger.evaluate((el) => document.activeElement === el));
  await verifySize(21);
  for (const px of [14, 40, 23]) {
    await size.selectOption(String(px));
    await check("/novel/1001/chapter/1?size=" + px);
    await verifySize(px);
  }
  await page.reload();
  await verifySize(23);
  await trigger.click();
  await contents.getByRole("link", { name: /Một tách trà/ }).click();
  await contents.waitFor({ state: "hidden" });
  await check("/novel/1001/chapter/2?size=23");
  console.log("QUICK_CHAPTER_NAVIGATION_OK");
  await page
    .locator("article .chapter-heading")
    .getByText("Chương 2", { exact: true })
    .waitFor();
  await verifySize(23);
  const bottom = page.getByRole("button", {
    name: "Danh sách chương",
    exact: true,
  });
  await bottom.scrollIntoViewIfNeeded();
  const atBottom = await page.evaluate(() => window.scrollY);
  await bottom.click();
  await contents.waitFor();
  assert.match(
    await contents.locator('[aria-current="page"]').innerText(),
    /Một tách trà/,
  );
  await page.keyboard.press("Escape");
  await contents.waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => window.scrollY), atBottom);
  assert.ok(await bottom.evaluate((el) => document.activeElement === el));
  await bottom.click();
  await findChapter.fill("1");
  assert.equal(await contents.locator("li").count(), 1);
  await contents.getByRole("link", { name: /Hiên nhà/ }).click();
  await contents.waitFor({ state: "detached" });
  await check("/novel/1001/chapter/1?size=23");
  await bottom.click();
  await contents.getByRole("link", { name: /Một tách trà/ }).click();
  await check("/novel/1001/chapter/2?size=23");
  await heading.getByRole("button", { name: "Chương 2" }).waitFor();
  assert.equal(await heading.locator(".next").count(), 0);
  await heading.getByText("Chương trước").click();
  console.log("BOTTOM_CHAPTER_PICKER_OK");
  console.log("CHAPTER_SEARCH_OK");
  await check("/novel/1001/chapter/1?size=23");
  await page
    .locator("article .chapter-heading")
    .getByText("Chương 1", { exact: true })
    .waitFor();
  await verifySize(23);
  const cookie = (await page.context().cookies()).find(
    (c) => c.name === "nk-reader-size",
  );
  assert.equal(cookie?.value, "23");
  assert.ok(cookie.expires > Date.now() / 1000);
  const other = await browser.newPage({
    storageState: await page.context().storageState(),
  });
  try {
    const response = await other.goto(origin + "/novel/1002/chapter/1");
    assert.ok(response);
    assert.match(await response.text(), /class="reader-size-23"/);
    assert.equal(
      await other.getByRole("combobox", { name: "Cỡ chữ" }).inputValue(),
      "23",
    );
  } finally {
    await other.close();
  }
  await size.selectOption("21");
  await check("/novel/1001/chapter/1");
  await verifySize(21);
  await page.locator(".brand").click();
  await page.locator(".shelves strong").first().click();
  await check("/novel/1001");
  await page.getByRole("link", { name: "Đọc tiếp · Chương 1" }).click();
  await check("/novel/1001/chapter/1");
  await heading.getByText("Chương sau").click();
  await check("/novel/1001/chapter/2");
  await page
    .locator("article .chapter-heading")
    .getByText("Chương 2", { exact: true })
    .waitFor();
  const marker = '.row .chapter-number[aria-current="location"]';
  await page.goto(origin + "/novel/1002");
  assert.equal(await page.getByRole("link", { name: /Đọc tiếp/ }).count(), 0);
  assert.equal(await page.locator(marker).count(), 0);
  await page.goto(origin + "/novel/1001");
  await page.getByRole("link", { name: "Đọc tiếp · Chương 2" }).click();
  await check("/novel/1001/chapter/2");
  await page.locator("article .back").click();
  await check("/novel/1001");
  const mobile = await browser.newPage({
    viewport: { width: 360, height: 420 },
  });
  try {
    await mobile.goto(origin + "/novel/1001/chapter/2");
    await mobile.waitForFunction(
      () => localStorage.getItem("nk:reading:1:/novel/1001") !== null,
    );
    await mobile.getByRole("combobox", { name: "Cỡ chữ" }).selectOption("40");
    await mobile.waitForFunction(() => location.search === "?size=40");
    await mobile.evaluate(() => window.scrollTo(0, 545));
    await mobile.waitForFunction(
      () =>
        JSON.parse(localStorage.getItem("nk:reading:1:/novel/1001") ?? "null")
          ?.y === 545,
    );
    await mobile.reload();
    await mobile.waitForFunction(() => Math.abs(window.scrollY - 545) <= 1);
    await checkReaderReturn(mobile);
    console.log("READER_FOREGROUND_FRAMES_OK");
    await mobile.goto(origin + "/novel/1001");
    await mobile.locator(marker).waitFor();
    await mobile.reload();
    const dot = mobile.locator(marker);
    assert.equal(await dot.innerText(), "Chương 2");
    assert.equal(
      await dot.evaluate((el) => getComputedStyle(el, "::after").width),
      "7px",
    );
    assert.equal(await mobile.locator("#related-stories").count(), 0);
    assert.equal(await mobile.locator("main .chapter-search").count(), 0);
    const toc = mobile.getByRole("button", { name: "Mục lục", exact: true });
    await toc.click();
    const popup = mobile.getByRole("dialog", { name: "Mục lục" });
    const chapterQuery = popup.getByLabel("Tìm theo số hoặc tên chương");
    await chapterQuery.fill("mot tach tra");
    assert.equal(await popup.locator("li a").count(), 1);
    assert.equal(await popup.locator("[aria-current]").innerText(), "Chương 2");
    await chapterQuery.fill("1");
    assert.equal(await popup.locator("[aria-current]").count(), 0);
    assert.equal(
      await popup.locator("li a").getAttribute("href"),
      "/novel/1001/chapter/1",
    );
    await chapterQuery.fill("");
    await chapterQuery.press("Escape");
    await popup.waitFor({ state: "detached" });
    assert.ok(await toc.evaluate((el) => document.activeElement === el));
    assert.equal(await dot.innerText(), "Chương 2");
    console.log("CURRENT_CHAPTER_DOT_OK");
    await mobile.getByRole("link", { name: "Đọc tiếp · Chương 2" }).click();
    await mobile.waitForURL(origin + "/novel/1001/chapter/2");
    await mobile.waitForFunction(() => Math.abs(window.scrollY - 545) <= 1);
    await mobile.goto(origin + "/novel/1002/chapter/1");
    await mobile.waitForFunction(
      () => localStorage.getItem("nk:reading:1:/novel/1002") !== null,
    );
    await mobile.goto(origin);
    const recent = mobile.locator(".recent-item");
    await recent.nth(1).waitFor();
    assert.deepEqual(
      await recent.evaluateAll((links) =>
        links.map((a) => a.getAttribute("href")),
      ),
      ["/novel/1002/chapter/1", "/novel/1001/chapter/2"],
    );
    await mobile
      .getByRole("button", { name: "Xem truyện đang đọc tiếp theo" })
      .click();
    await recent.nth(1).click();
    await mobile.waitForFunction(() => Math.abs(window.scrollY - 545) <= 1);
    await mobile.goto(origin);
    await recent.first().waitFor();
    await mobile.reload();
    await recent.first().waitFor();
    assert.equal(
      await recent.first().getAttribute("href"),
      "/novel/1001/chapter/2",
    );
    await recent.first().click();
    await mobile.waitForFunction(() => Math.abs(window.scrollY - 545) <= 1);
    await mobile.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await mobile.waitForFunction(
      () =>
        JSON.parse(localStorage.getItem("nk:reading:1:/novel/1001") ?? "null")
          ?.end === 1,
    );
    await mobile.goto(origin);
    await recent.first().waitFor();
    assert.equal(await recent.count(), 1);
    assert.equal(
      await recent.first().getAttribute("href"),
      "/novel/1002/chapter/1",
    );
    console.log("RECENT_READING_HOME_OK");
  } finally {
    await mobile.close();
  }
  console.log("PER_STORY_RESUME_OK");
  const input = page.locator("header").getByRole("searchbox");
  await page.getByRole("button", { name: "Tìm kiếm nâng cao" }).click();
  await input.fill("mua ha");
  await page.getByLabel("Lọc trạng thái").selectOption("Hoàn thành");
  assert.equal(await page.locator("#matches a").count(), 1);
  assert.match(await page.locator("#matches a").innerText(), /Mùa hạ năm ấy/);
  await page.getByLabel("Lọc trạng thái").selectOption("Tạm ngưng");
  assert.equal(await page.locator("#matches a").count(), 0);
  await page.getByRole("button", { name: "Đặt lại", exact: true }).click();
  await page.getByLabel("Sắp xếp kết quả").selectOption("name");
  assert.equal(await page.locator("#matches a").count(), 6);
  await page.getByRole("button", { name: "Tìm kiếm nâng cao" }).click();
  console.log("ADVANCED_DISCOVERY_OK");
  await input.fill("zzz");
  await page.getByText("Không tìm thấy truyện phù hợp.").waitFor();
  await input.fill("anh den");
  assert.equal(
    await page.locator("#matches a").innerText(),
    "Ánh đèn bên cửa sổ",
  );
  await input.press("Enter");
  await check("/novel/1002");
  assert.equal(await page.getByText("Studio mẫu").count(), 0);
  await page.getByRole("button", { name: "Mục lục", exact: true }).click();
  await page.locator(".chapter-list li a").last().click();
  await check("/novel/1002/chapter/2");
  console.log("STORY_CONTENTS_OK");
  await page.goto(origin + "/novel/1002/studio");
  await check("/novel/1002/studio");
  const draft = page.locator("textarea");
  await draft.click();
  const value = "  Mẫu a\u0306\u0301  \n\n";
  await draft.fill(value);
  await page.locator("#studio-demo-revision").selectOption("r1");
  assert.equal(await draft.inputValue(), value);
  const dialog = page.waitForEvent("dialog");
  const leaving = page.locator(".brand").click({ noWaitAfter: true });
  const warning = await dialog;
  assert.equal(warning.type(), "beforeunload");
  await warning.dismiss();
  await leaving;
  assert.equal(await draft.inputValue(), value);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("CATALOG_NAVIGATION_READER_DRAFT_OK");
}
