import { validChange, type Reading } from "../../src/lib/reader-sync.ts";
import assert from "node:assert/strict";
import type { Browser } from "playwright-core";
import { record } from "../../src/lib/story.ts";
import {
  emptyPersonal,
  validPersonal,
  validSeen,
  type Notice,
} from "../../src/lib/personal.ts";

export async function personalBrowser(browser: Browser, origin: string) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
  });
  const p = await context.newPage();
  p.setDefaultTimeout(8500);
  const reading: Reading = {};
  let signed = false;
  let rejectSave = false;
  let data = emptyPersonal;
  let notices: Notice[] = [];
  const version = "6e831e7b-9c06-4acc-a055-88288d599539";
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
        if (rejectSave) return route.fulfill({ status: 409, json: {} });
        assert.equal(body.reader, reader);
        if (validSeen(body.update)) {
          assert.deepEqual(body.update, {
            book: 10001,
            version,
            revision: data.revision,
          });
          notices = [];
          data = { ...data, revision: data.revision + 1 };
          return route.fulfill({ json: { reader, data, notices } });
        }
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
        json: {
          personal: { reader, data, reading, notices, scope: "a".repeat(32) },
        },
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
    const summer = "/collection/" + encodeURIComponent("Mùa hè");
    await p.waitForURL(origin + summer);
    await p.locator('.book-set a[href="/novel/1001"]').waitFor();
    await p.goBack();
    await p.waitForURL(origin + "/novel/1001");
    await p.goForward();
    await p.waitForURL(origin + summer);
    await p.getByRole("button", { name: "Quản lý", exact: true }).click();
    const renamed = "Yêu mến / 100% #1";
    await p.getByLabel("Đổi tên bộ sưu tập").fill(renamed);
    await p.getByRole("button", { name: "Đổi tên", exact: true }).click();
    const detail = "/collection/" + encodeURIComponent(renamed);
    await p.waitForURL(origin + detail);
    await p.reload();
    await p.getByRole("heading", { name: renamed }).waitFor();
    await p.locator('.book-set a[href="/novel/1001"]').waitFor();
    await menu.locator("summary").click();
    await menu.locator('a[href="/collection"]').click();
    await p.getByLabel("Tên bộ sưu tập").fill(renamed.toUpperCase());
    await p.getByText("Tên bộ sưu tập đã có.").waitFor();
    assert.ok(await p.getByRole("button", { name: "Tạo mới" }).isDisabled());
    await p.getByLabel("Tên bộ sưu tập").fill("test1");
    rejectSave = true;
    await p.getByRole("button", { name: "Tạo mới" }).click();
    await p.locator(".create-set [role=alert]").waitFor();
    assert.equal(p.url(), origin + "/collection");
    rejectSave = false;
    await p.getByRole("button", { name: "Tạo mới" }).click();
    await p.waitForURL(origin + "/collection/test1");
    await p.getByText("Chưa có truyện trong bộ sưu tập.").waitFor();
    assert.equal(await p.locator(".personal-row").count(), 0);
    for (const id of [1002, 1003]) {
      await p.goto(origin + "/novel/" + id);
      await p.getByRole("button", { name: "Bộ sưu tập", exact: true }).click();
      await p.getByLabel("test1").click();
      await p.getByRole("checkbox", { name: "test1", checked: true }).waitFor();
      await p.keyboard.press("Escape");
    }
    await p.goto(origin + "/collection");
    await p.locator('a[href="/collection/test1"]').click();
    await p.waitForURL(origin + "/collection/test1");
    await p.reload();
    await p.locator(".book-set .personal-row").first().waitFor();
    assert.deepEqual(
      await p
        .locator(".book-set a")
        .evaluateAll((links) => links.map((a) => a.getAttribute("href"))),
      ["/novel/1003", "/novel/1002"],
    );
    await p
      .getByRole("button", { name: /Bỏ khỏi bộ sưu tập/ })
      .first()
      .click();
    await p
      .locator('.book-set a[href="/novel/1003"]')
      .waitFor({ state: "detached" });
    await p.getByRole("button", { name: "Quản lý", exact: true }).click();
    p.once("dialog", (dialog) => void dialog.accept());
    await p.getByRole("button", { name: "Xóa bộ sưu tập" }).click();
    await p.waitForURL(origin + "/collection");
    await p.getByRole("link", { name: /Yêu mến/ }).click();
    await p.waitForURL(origin + detail);
    await p.goto(origin + "/collection/test1");
    await p.getByText("Không tìm thấy bộ sưu tập này.").waitFor();
    assert.equal(await p.locator(".personal-row").count(), 0);
    console.log("COLLECTION_DETAIL_OK");
    await p.goto(origin + "/favorite");
    await p.locator('.personal a[href="/novel/1001"]').click();
    const cover = await p.locator(".detail .cover").boundingBox();
    const actions = await p.locator(".detail .tools").boundingBox();
    const summary = await p.locator(".synopsis").boundingBox();
    assert.ok(cover && Math.abs(cover.x + cover.width / 2 - 180) < 1);
    assert.ok(actions && summary && summary.y >= actions.y + actions.height);
    assert.equal(summary.width, actions.width);
    assert.equal(await p.locator(".synopsis button").count(), 0);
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
    data = { ...data, revision: data.revision + 1, favorites: [10001] };
    notices = [
      {
        book: 10001,
        version,
        count: 3,
        ranges: [
          [1, 1],
          [3, 4],
        ],
      },
    ];
    await p.reload();
    const mark = p.getByRole("button", { name: /Đánh dấu đã xem/ });
    await mark.waitFor();
    assert.equal(await menu.locator(".notice-badge").textContent(), "3");
    const bounds = await mark.boundingBox();
    const tab = await context.newPage();
    await tab.bringToFront();
    await p.bringToFront();
    await tab.close();
    assert.deepEqual(await mark.boundingBox(), bounds);
    const beforeSeen = structuredClone(reading);
    await mark.click();
    await mark.waitFor({ state: "detached" });
    assert.deepEqual(reading, beforeSeen);
    assert.equal(await menu.locator(".notice-badge").count(), 0);
    await p.reload();
    await p.locator(".personal-row .remove-item").waitFor();
    assert.equal(await mark.count(), 0);
    assert.equal(await menu.locator(".notice-badge").count(), 0);
    assert.deepEqual(reading, beforeSeen);
    console.log("FAVORITE_NOTICES_OK");
    signed = false;
    await p.goto(origin + detail);
    await p.locator('.personal a[href="/login"]').waitFor();
    assert.equal(await p.locator(".personal-row").count(), 0);
    assert.equal(await p.getByRole("heading", { name: renamed }).count(), 0);
    assert.deepEqual(errors, []);
    console.log("PERSONAL_MENU_READER_OK");
  } finally {
    await context.close();
  }
}
