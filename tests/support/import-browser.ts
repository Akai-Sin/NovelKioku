import assert from "node:assert/strict";
import {
  ZipWriter,
  Uint8ArrayWriter,
  TextReader,
} from "@zip.js/zip.js/index-native.js";
import type { Browser } from "playwright-core";
import { story, record, type Story } from "../../src/lib/story.ts";

export async function importBrowser(browser: Browser, origin: string) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const version = "2f801765-8377-40cb-9e07-f59732168dc3";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.on("request", (r) => {
    if (new URL(r.url()).origin !== origin) errors.push("external request");
  });
  let saved: Story | undefined;
  let writes = 0;
  try {
    await page.route(origin + "/api/account", (route) => {
      const data: unknown = route.request().postDataJSON();
      if (!record(data)) return route.abort();
      if (data.action === "publish") {
        writes++;
        saved = story(data.content);
        assert.equal(saved?.visible, false);
        assert.equal(data.book, writes === 2 ? 10001 : null);
        assert.equal(data.base, writes === 2 ? version : null);
        return route.fulfill({ json: { id: 10001, version } });
      }
      if (data.action === "mine")
        return route.fulfill({
          json: [
            { id: 10002, title: "Truyện công khai", visible: true, count: 1 },
            ...(saved
              ? [
                  {
                    id: 10001,
                    title: saved.title,
                    visible: false,
                    count: saved.chapters.length,
                  },
                ]
              : []),
          ],
        });
      if (data.action === "edit")
        return route.fulfill({
          json: {
            ...saved,
            visible: data.book === 10002,
            id: data.book,
            version,
          },
        });
      return route.fulfill({ json: { name: "editor_test", books: [] } });
    });
    await page.goto(origin + "/import-novel");
    const file = page.getByLabel("Tệp truyện");
    const apply = page.getByRole("button", { name: "Thêm vào trình soạn" });
    const txt = {
      name: "Mùa hạ.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Chương 1: Mưa\r\nMưa về.\r\nChương 2\r\nNắng lên."),
    };
    await file.setInputFiles({
      name: "Lỗi.epub",
      mimeType: "application/epub+zip",
      buffer: Buffer.from("Lỗi"),
    });
    await page.locator(".book-import [role=alert]").waitFor();
    assert.equal(await page.locator(".body-copy").inputValue(), "");
    await file.setInputFiles(txt);
    await apply.click();
    assert.equal(await page.locator(".body-copy").inputValue(), "Mưa về.");
    await file.setInputFiles(txt);
    await page.locator(".book-import [role=alert]").waitFor();
    assert.ok(await apply.isDisabled());
    await page.keyboard.press("Escape");
    const archive = new ZipWriter(new Uint8ArrayWriter(), {
      useWebWorkers: false,
    });
    for (const [name, text] of Object.entries({
      "META-INF/container.xml":
        '<container><rootfile full-path="OPS/book.opf"/></container>',
      "OPS/book.opf":
        '<package xmlns="http://www.idpf.org/2007/opf"><manifest><item id="a" href="a.xhtml"/><item id="b" href="b.xhtml"/></manifest><spine><itemref idref="b"/><itemref idref="a"/></spine></package>',
      "OPS/a.xhtml":
        "<html><body><h1>Cuối ngày</h1><p>Đêm tới.</p></body></html>",
      "OPS/b.xhtml":
        '<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Chiều</h1><p>Gió <i>nhẹ</i>.</p><script>throw Error()</script><img src="https://example.invalid/test"/></body></html>',
    }))
      await archive.add(name, new TextReader(text));
    await file.setInputFiles({
      name: "Sách.epub",
      mimeType: "application/epub+zip",
      buffer: Buffer.from(await archive.close()),
    });
    await apply.click();
    assert.equal(await page.locator(".body-copy").inputValue(), "Gió nhẹ.");
    assert.equal(writes, 0);
    await page.getByLabel("Tác giả", { exact: true }).fill("Tác giả mẫu");
    await page.getByLabel("Trạng thái truyện").selectOption("Đang tiến hành");
    await page
      .getByLabel("Thể loại", { exact: true })
      .fill("Du hành, Truyện ngắn, du hành, Bỏ");
    await page.getByRole("button", { name: "Bỏ thể loại Bỏ" }).click();
    const boxes = await page
      .locator(".save-story button")
      .evaluateAll((nodes) =>
        nodes.map((n) => n.getBoundingClientRect().toJSON()),
      );
    assert.equal(boxes.length, 2);
    assert.equal(boxes[0]?.top, boxes[1]?.top);
    assert.equal(boxes[0]?.height, boxes[1]?.height);
    const save = async () => {
      await page.getByLabel(/Tôi có quyền/).check();
      await page.getByRole("button", { name: "Lưu nháp", exact: true }).click();
      await page.waitForURL(origin + "/import-novel/draft");
      await page.locator('main a[href="/novel/10001/studio"]').waitFor();
      assert.equal(
        await page.locator('main a[href="/novel/10002/studio"]').count(),
        0,
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    };
    await save();
    assert.deepEqual(
      saved?.chapters.map((c) => c.title),
      ["Chương 1: Mưa", "Chương 2", "Chiều", "Cuối ngày"],
    );
    await page.reload();
    const row = page.locator('main a[href="/novel/10001/studio"]');
    await row.waitFor();
    const before = await row.boundingBox();
    const other = await page.context().newPage();
    await other.bringToFront();
    await page.bringToFront();
    await other.close();
    assert.deepEqual(await row.boundingBox(), before);
    await page.locator('main a[href="/novel/10001/studio"]').click();
    assert.equal(
      await page.getByLabel("Tác giả", { exact: true }).inputValue(),
      "Tác giả mẫu",
    );
    assert.equal(
      await page.getByLabel("Trạng thái truyện").inputValue(),
      "Đang tiến hành",
    );
    assert.equal(await page.locator(".genre-options button").count(), 2);
    const key = saved?.chapters[0]?.id;
    await page.getByRole("button", { name: "Phân tập truyện" }).click();
    const panel = page.locator(".volume-editor");
    await panel.getByLabel("Tên tập mới").fill("Quyển đầu");
    await panel.getByRole("button", { name: "Áp dụng" }).click();
    await page.getByLabel(/^Tập của chương/).selectOption({ index: 1 });
    const filter = page.getByLabel("Lọc theo tập");
    const query = page.getByLabel("Tìm theo số hoặc tên chương");
    const choice = page.getByLabel("Chọn chương");
    await filter.selectOption({ label: "Chưa phân tập" });
    await query.fill("chieu");
    await query.press("Enter");
    assert.equal(writes, 1);
    assert.equal(await choice.inputValue(), "");
    await choice.selectOption("2");
    assert.equal(await choice.inputValue(), "2");
    await filter.selectOption({ label: "Quyển đầu" });
    await page.getByText("Không tìm thấy chương.").waitFor();
    await query.fill("1");
    await choice.selectOption("0");
    await page.locator(".body-copy").fill("Nắng sớm.");
    await save();
    assert.equal(saved?.chapters[0]?.text, "Nắng sớm.");
    assert.equal(saved?.volumes?.[0]?.title, "Quyển đầu");
    assert.equal(saved?.chapters[0]?.volume, saved?.volumes?.[0]?.id);
    assert.equal(saved?.chapters[0]?.id, key);
    await page.goto(origin + "/novel/10002/studio");
    await save();
    assert.equal(writes, 3);
    assert.deepEqual(errors, []);
    console.log("TXT_EPUB_PRIVATE_DRAFT_OK");
  } finally {
    await context.close();
  }
}
