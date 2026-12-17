import assert from "node:assert/strict";
import type { Browser, Page } from "playwright-core";
import {
  isReading,
  validChange,
  type Reading,
} from "../../src/lib/reader-sync.ts";

export async function readerSync(browser: Browser, origin: string) {
  await syncDevices(browser, origin, false);
  await syncDevices(browser, origin, true);
}
async function syncDevices(browser: Browser, origin: string, reader: boolean) {
  const rows: Reading = {};
  let saves = 0;
  async function device(width: number) {
    const page = await browser.newPage({ viewport: { width, height: 420 } });
    page.setDefaultTimeout(7000);
    await page.route(origin + "/api/account", async (route) => {
      const body = route.request().postDataJSON();
      const { action, update } = body;
      if (action === "reading") {
        assert.equal(body.reader, reader ? "reader_test" : undefined);
        assert.ok(validChange(update));
        const { book, revision, value } = update;
        if ((rows[book]?.revision ?? 0) === revision) {
          rows[book] = { revision: revision + 1, value };
          saves++;
        }
        return route.fulfill({ json: { [book]: rows[book] } });
      }
      if (action === "list")
        return route.fulfill({
          json: reader
            ? {
                personal: {
                  reader: "reader_test",
                  scope: "a".repeat(32),
                  data: { revision: 0, favorites: [], collections: [] },
                  reading: rows,
                },
              }
            : { name: "editor_test", books: [], reading: rows },
        });
      if (action === "profile")
        return route.fulfill({
          json: { displayName: "Akai Sin", avatar: null, twoFactor: false },
        });
      return route.fulfill({ json: [] });
    });
    if (reader && rows[1001]) {
      await page.addInitScript((anchor) => {
        const old = JSON.stringify({
          ...anchor,
          chapter: 1,
          y: 10,
          readAt: 1234,
          end: 1,
        });
        const root = "nk:reading:1:";
        localStorage.setItem(root + "/novel/1003", old);
        localStorage.setItem(root + "b".repeat(32) + "/novel/1004", old);
        for (const id of [1001, 1002])
          localStorage.setItem(root + "a".repeat(32) + "/novel/" + id, old);
      }, rows[1001].value as object);
    }
    await page.goto(origin + "/novel/1001");
    await page
      .locator(reader ? ".reader-profile" : "header .user-menu summary")
      .waitFor();
    return page;
  }
  const size = (page: Page) => page.getByRole("combobox", { name: "Cỡ chữ" });
  const first = await device(360);
  try {
    await first.getByText("Đọc từ đầu").click();
    await first.locator(".chapter-top").getByText("Chương sau").click();
    await first
      .locator("article .chapter-heading")
      .getByText("Chương 2", { exact: true })
      .waitFor();
    await size(first).selectOption("40");
    await first.waitForFunction(
      () =>
        getComputedStyle(document.querySelector("article p") ?? document.body)
          .fontSize === "40px",
    );
    const saved = first.waitForResponse((response) => {
      if (response.url() !== origin + "/api/account") return false;
      return response.request().postDataJSON()?.update?.value?.y === 545;
    });
    await first.evaluate(() => window.scrollTo(0, 545));
    await saved;
    assert.ok(isReading(rows));
    assert.equal(rows[0]?.value, "40");
    const mark = rows[1001]?.value;
    assert.ok(
      mark && typeof mark === "object" && mark.chapter === 2 && mark.y === 545,
    );
    assert.equal(
      await first.evaluate(() =>
        localStorage.getItem("nk:reading:1:/novel/1001"),
      ),
      null,
    );
    const second = await device(412);
    try {
      assert.equal(
        await second
          .locator('.row .chapter-number[aria-current="location"]')
          .innerText(),
        "Chương 2",
      );
      if (reader) {
        await second.reload();
        await second.locator(".reader-profile").waitFor();
        await second.locator("header nav details summary").first().click();
        await second.locator('header a[href="/history"]').click();
      } else await second.locator(".brand").click();
      await second
        .locator('.recent-item[href="/novel/1001/chapter/2"]')
        .click();
      await second
        .locator("article .chapter-heading")
        .getByText("Chương 2", { exact: true })
        .waitFor();
      if (reader) {
        assert.deepEqual(Object.keys(rows), ["0", "1001", "1002"]);
        assert.equal(rows[1002]?.revision, 1);
        assert.ok(
          typeof rows[1002].value === "object" &&
            rows[1002].value.readAt === 1234,
        );
      }
      assert.equal(await size(second).inputValue(), "40");
      const top = await second.evaluate((m) => {
        const node =
          document.querySelectorAll("article p")[m.paragraph]?.firstChild;
        if (!node) throw new Error("missing text");
        const range = document.createRange();
        range.setStart(node, m.offset);
        range.setEnd(node, m.offset + 1);
        return range.getBoundingClientRect().top;
      }, mark);
      assert.ok(Math.abs(top - mark.top) <= 1);
      const changed = second.waitForResponse(
        (r) =>
          r.url() === origin + "/api/account" &&
          r.request().postDataJSON()?.update?.value === "31",
      );
      await size(second).selectOption("31");
      await changed;
      await first.evaluate(() =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
      await first.waitForFunction(
        () =>
          document.querySelector("article select") instanceof
            HTMLSelectElement &&
          document.querySelector<HTMLSelectElement>("article select")?.value ===
            "31",
      );
      assert.ok(saves >= 3);
      assert.equal(
        await second.evaluate(() =>
          document.cookie.includes("nk-reader-size="),
        ),
        false,
      );
      console.log(
        reader ? "TWO_DEVICE_READER_ACCOUNT_OK" : "TWO_DEVICE_READER_SYNC_OK",
      );
    } finally {
      await second.close();
    }
  } finally {
    await first.close();
  }
}
