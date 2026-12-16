import { validChange, type Reading } from "../../src/lib/reader-sync.ts";
import assert from "node:assert/strict";
import type { Browser } from "playwright-core";
import { record } from "../../src/lib/story.ts";
import { emptyPersonal, validPersonal } from "../../src/lib/personal.ts";

export async function personalBrowser(browser: Browser, origin: string) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
  });
  const p = await context.newPage();
  p.setDefaultTimeout(8500);
  const reading: Reading = {};
  let signed = false;
  let data = emptyPersonal;
  const reader = "reader_test";
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.name));
  try {
    await p.route(origin + "/api/account", (route) => {
      const body: unknown = route.request().postDataJSON();
      if (!record(body)) return route.abort();
      if (body.action === "joinReader" || body.action === "login") {
        signed = true;
        return route.fulfill({ json: { reader: true } });
      }
      if (body.action === "logout") signed = false;
      if (!signed) return route.fulfill({ status: 401, json: {} });
      if (body.action === "personal") {
        assert.equal(body.reader, reader);
        assert.ok(validPersonal(body.update));
        data = { ...body.update, revision: data.revision + 1 };
        return route.fulfill({ json: { reader, data } });
      }
      if (body.action === "reading") {
        assert.ok(validChange(body.update));
        const { book, value, revision } = body.update;
        reading[book] = { value, revision: revision + 1 };
        return route.fulfill({ json: reading });
      }
      return route.fulfill({
        json: { personal: { reader, data, reading, scope: "a".repeat(32) } },
      });
    });
    await p.goto(origin + "/login");
    await p.getByRole("button", { name: "Tạo tài khoản" }).click();
    await p.locator("input[name=username]").fill(reader);
    await p.locator("input[name=password]").fill("only-test-fixture");
    await p.getByRole("button", { name: "Tạo tài khoản" }).click();
    await p.waitForURL(origin + "/");
    await p.locator(".reader-profile").waitFor();
    assert.equal(await p.locator('a[href="/import-novel"]').count(), 0);
    const menu = p.locator("header nav details").first();
    await menu.locator("summary").click();
    assert.deepEqual(await menu.locator("a").allTextContents(), [
      "Thư viện",
      "Yêu thích",
      "Bộ sưu tập",
      "Lịch sử đọc",
    ]);
    await menu.locator("summary").click();
    await p.goto(origin + "/novel/1001");
    await p.locator(".favorite-action").click();
    await p.locator(".favorite-action[aria-pressed=true]").waitFor();
    await p.getByRole("button", { name: "Bộ sưu tập", exact: true }).click();
    await p.getByLabel("Tên bộ sưu tập").fill("Mùa hè");
    await p.getByRole("button", { name: "Tạo mới" }).click();
    await p.getByLabel("Mùa hè").waitFor();
    await p.keyboard.press("Escape");
    await menu.locator("summary").click();
    await menu.locator('a[href="/collection"]').click();
    await p.locator('.book-set a[href="/novel/1001"]').waitFor();
    await p.getByRole("button", { name: "Quản lý", exact: true }).click();
    await p.getByLabel("Đổi tên bộ sưu tập").fill("Yêu mến");
    await p.getByRole("button", { name: "Đổi tên", exact: true }).click();
    await p.getByRole("heading", { name: /Yêu mến/ }).waitFor();
    await p.reload();
    await p.getByRole("heading", { name: /Yêu mến/ }).waitFor();
    await p.goto(origin + "/favorite");
    await p.locator('.personal a[href="/novel/1001"]').click();
    await p.locator('a[href="/novel/1001/chapter/1"]').first().click();
    await p.locator(".story-text").first().waitFor();
    await p.waitForResponse(
      (r) =>
        r.url() === origin + "/api/account" &&
        r.request().postDataJSON()?.action === "reading",
    );
    await p.goto(origin + "/history");
    await p.locator('.reading-log a[href="/novel/1001/chapter/1"]').waitFor();
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.goto(origin + "/favorite");
    await p.getByRole("button", { name: /Bỏ yêu thích/ }).click();
    await p.getByText(/Nhấn Yêu thích/).waitFor();
    assert.equal(data.collections[0]?.books[0], 1001);
    assert.deepEqual(errors, []);
    console.log("PERSONAL_MENU_READER_OK");
  } finally {
    await context.close();
  }
}
