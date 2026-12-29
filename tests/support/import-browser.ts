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
  let retry: unknown;
  let permitted = false;
  let checks = 0;
  try {
    await page.route(origin + "/api/account", (route) => {
      const data: unknown = route.request().postDataJSON();
      if (!record(data)) return route.abort();
      if (data.action === "exportCheck") {
        assert.deepEqual(data, { action: "exportCheck", book: 10002, version });
        checks++;
        return route.fulfill({
          status: permitted ? 200 : 403,
          json: { allowed: permitted },
        });
      }
      if (data.action === "reading") errors.push("Unexpected progress write");
      if (data.action === "publish") {
        if (writes === 1) {
          assert.equal(typeof data.request, "string");
          if (!retry) {
            retry = data.request;
            return route.abort();
          }
          assert.equal(data.request, retry);
        }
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
    const editor = page.getByRole("textbox", { name: "Nội dung", exact: true });
    const font = page.getByRole("combobox", { name: "Cỡ chữ soạn thảo" });
    await editor.waitFor();
    assert.equal(await font.inputValue(), "19");
    assert.ok(
      await font.evaluate((e) => {
        const label = e.closest("label");
        if (!label) return false;
        const line = parseFloat(getComputedStyle(label).lineHeight);
        return (
          Math.abs(e.getBoundingClientRect().height - line) < 1 &&
          label.getBoundingClientRect().height >= 44
        );
      }),
    );
    await font.selectOption("40");
    assert.equal(
      await editor.evaluate((e) => getComputedStyle(e).fontSize),
      "40px",
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.reload();
    await editor.waitFor();
    assert.equal(await font.inputValue(), "40");
    assert.equal(
      await editor.evaluate((e) => getComputedStyle(e).fontSize),
      "40px",
    );
    await font.selectOption("14");
    assert.equal(
      await editor.evaluate((e) => getComputedStyle(e).fontSize),
      "14px",
    );
    const file = page.getByLabel("Tệp truyện");
    const apply = page.getByRole("button", { name: "Thêm vào trình soạn" });
    const txt = {
      name: "Mùa hạ.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Chương 1: Mưa\r\nMưa về.\r\nChương 2\r\nNắng lên."),
    };
    await file.setInputFiles([
      txt,
      {
        name: "Lỗi.epub",
        mimeType: "application/epub+zip",
        buffer: Buffer.from("Lỗi"),
      },
    ]);
    await page.locator(".book-import [role=alert]").waitFor();
    assert.equal(await page.locator(".body-copy").inputValue(), "");
    await file.setInputFiles(txt);
    await apply.click();
    await editor.evaluate((e) => {
      if (e instanceof HTMLTextAreaElement) e.setSelectionRange(1, 4);
    });
    await font.selectOption("23");
    assert.deepEqual(
      await editor.evaluate((e) =>
        e instanceof HTMLTextAreaElement
          ? [
              e.value,
              e.selectionStart,
              e.selectionEnd,
              getComputedStyle(e).fontSize,
            ]
          : [],
      ),
      ["Mưa về.", 1, 4, "23px"],
    );
    assert.ok(
      !(await context.cookies()).some((c) => c.name === "nk-reader-size"),
    );
    assert.equal(writes, 0);
    console.log("EDITOR_FONT_SIZE_OK");
    await file.setInputFiles(txt);
    await page.locator(".book-import [role=alert]").waitFor();
    assert.ok(await apply.isDisabled());
    const compare = page.locator(".duplicate-review");
    const conflicts = page.getByLabel(/^Chương cần kiểm tra/);
    assert.equal(await conflicts.locator("option:enabled").count(), 2);
    await conflicts.selectOption("1");
    assert.equal(await compare.locator(".excerpt").innerText(), "Nắng lên.");
    await compare.getByRole("checkbox").check();
    assert.ok(await apply.isDisabled());
    await page.keyboard.press("Escape");
    await page.locator(".book-import dialog").waitFor({ state: "detached" });
    assert.equal(await page.locator(".body-copy").inputValue(), "Mưa về.");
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
    await file.setInputFiles([
      txt,
      {
        name: "Sách.epub",
        mimeType: "application/epub+zip",
        buffer: Buffer.from(await archive.close()),
      },
    ]);
    await page.locator(".book-import [role=alert]").waitFor();
    await page.getByLabel(/^Chọn chương 1 ·/).click();
    await page.getByLabel(/^Chọn chương 2 ·/).click();
    await page.getByText("Đã chọn 2 / 4").waitFor();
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
    const save = async (interrupted = false) => {
      await page.getByLabel(/Tôi có quyền/).check();
      await page.getByRole("button", { name: "Lưu nháp", exact: true }).click();
      if (interrupted) {
        await page.getByText(/Chưa xác nhận được kết quả/).waitFor();
        assert.equal(
          await page.locator(".body-copy").inputValue(),
          "Trưa bên hồ.",
        );
        await page
          .getByRole("button", { name: "Lưu nháp", exact: true })
          .click();
      }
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
    const choice = page.getByLabel("Chọn chương", { exact: true });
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
    const revised = {
      ...txt,
      buffer: Buffer.from("Chương 1: Mưa\nNắng sớm.\nChương 5\nGió nhẹ."),
    };
    await file.setInputFiles(revised);
    await compare.waitFor();
    assert.equal(await compare.locator(".excerpt").innerText(), "Mưa về.");
    await conflicts.selectOption("1");
    assert.equal(await compare.locator(".excerpt").innerText(), "Gió nhẹ.");
    await compare.getByRole("button", { name: "Bỏ qua mục này" }).click();
    const replace = compare.getByRole("checkbox", {
      name: /Xác nhận thay chương 1 /,
    });
    await replace.check();
    const oldBox = await replace.boundingBox();
    const switchTab = await context.newPage();
    await switchTab.bringToFront();
    await page.bringToFront();
    await switchTab.close();
    assert.ok(await replace.isChecked());
    assert.deepEqual(await replace.boundingBox(), oldBox);
    await apply.click();
    assert.equal(writes, 1);
    assert.equal(await page.locator(".body-copy").inputValue(), "Nắng sớm.");
    console.log("DUPLICATE_REVIEW_OK");
    const extra = ["Sáng", "Trưa"].map((name) => ({
      name: name + ".txt",
      mimeType: "text/plain",
      buffer: Buffer.from(name + " bên hồ."),
    }));
    await file.setInputFiles(extra);
    const review = page.locator(".book-import dialog");
    await review.getByRole("button", { name: "Bỏ chọn tất cả" }).click();
    assert.ok(await apply.isDisabled());
    await review.getByRole("button", { name: "Hủy" }).click();
    await review.waitFor({ state: "detached" });
    assert.equal(await page.locator(".body-copy").inputValue(), "Nắng sớm.");
    await file.setInputFiles(extra);
    await page.getByLabel("Tập đích").selectOption({ index: 0 });
    await page.getByLabel("Vị trí chèn").selectOption({ index: 2 });
    const first = page.getByLabel(/^Chọn chương 1 ·/);
    await first.click();
    await review.getByText("Đã chọn 1 / 2").waitFor();
    const pos = await first.boundingBox();
    const tab = await context.newPage();
    await tab.bringToFront();
    await page.bringToFront();
    await tab.close();
    assert.equal(await first.isChecked(), false);
    assert.deepEqual(await first.boundingBox(), pos);
    assert.ok(await review.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await apply.click();
    assert.equal(writes, 1);
    assert.equal(await page.locator(".body-copy").inputValue(), "Trưa bên hồ.");
    const summary = page.getByLabel("Giới thiệu");
    const originalSummary = await summary.inputValue();
    await summary.fill("Tóm tắt chưa lưu");
    const open = page.locator(".preview-open");
    await open.scrollIntoViewIfNeeded();
    const original = page.url();
    const snapshot = () =>
      page.evaluate(() =>
        JSON.stringify([localStorage, sessionStorage, document.cookie]),
      );
    const previewStorage = await snapshot();
    await open.click();
    const preview = page.locator(".story-preview");
    await preview.waitFor();
    assert.equal(await preview.locator("a").count(), 0);
    assert.equal(
      await preview.locator(".synopsis p").innerText(),
      "Tóm tắt chưa lưu",
    );
    const info = await preview.locator(".story-info").innerText();
    for (const label of ["Tác giả mẫu", "Đang tiến hành", "Du hành"])
      assert.ok(info.includes(label));
    const text = preview.locator(".story-text");
    assert.equal(await text.innerText(), "Trưa bên hồ.");
    await preview.locator(".chapter-top button[aria-haspopup]").click();
    const picker = preview.locator(".chapter-list");
    await picker
      .getByLabel("Lọc theo tập")
      .selectOption({ label: "Quyển đầu" });
    await picker.locator("li button").first().click();
    await picker.waitFor({ state: "detached" });
    assert.equal(await text.innerText(), "Nắng sớm.");
    await preview.getByLabel("Cỡ chữ").selectOption({ index: 1 });
    await preview.locator(".chapter-bottom .next").click();
    const node = await text.elementHandle();
    const box = await text.boundingBox();
    const previewTab = await context.newPage();
    await previewTab.bringToFront();
    await page.bringToFront();
    await previewTab.close();
    assert.ok(await node?.evaluate((el) => el.isConnected));
    assert.deepEqual(await text.boundingBox(), box);
    await page.keyboard.press("Escape");
    await preview.waitFor({ state: "detached" });
    assert.ok(await open.evaluate((el) => document.activeElement === el));
    assert.equal(page.url(), original);
    assert.equal(await snapshot(), previewStorage);
    assert.equal(writes, 1);
    assert.equal(await page.locator(".body-copy").inputValue(), "Trưa bên hồ.");
    await summary.fill(originalSummary);
    console.log("PRIVATE_PREVIEW_OK");
    const batch = page.locator(".batch-edit");
    const launch = page.getByRole("button", {
      name: "Sửa hàng loạt",
      exact: true,
    });
    const title = page.getByLabel("Tiêu đề chương 3", { exact: true });
    const oldTitle = await title.inputValue();
    await launch.click();
    await batch.getByLabel("Lọc theo tập").selectOption({ label: "Quyển đầu" });
    await batch.getByRole("button", { name: "Chọn tất cả kết quả" }).click();
    await batch.getByLabel("Thao tác").selectOption("move");
    await batch.getByRole("button", { name: "Xem thay đổi" }).click();
    await batch.locator(".batch-list strong").first().waitFor();
    await batch.getByRole("button", { name: "Hủy" }).click();
    await batch.waitFor({ state: "detached" });
    assert.equal(await title.inputValue(), oldTitle);
    await launch.click();
    await batch.locator(".batch-list input").nth(2).check();
    await batch.getByLabel("Số bắt đầu").fill("-1");
    await batch.getByRole("button", { name: "Xem thay đổi" }).click();
    await batch.getByRole("alert").waitFor();
    await batch.getByLabel("Số bắt đầu").fill("17");
    await batch.getByRole("button", { name: "Xem thay đổi" }).click();
    const change = batch.locator(".batch-list strong");
    assert.match(await change.innerText(), /Chương 17/);
    const bounds = await change.boundingBox();
    const comparisonTab = await context.newPage();
    await comparisonTab.bringToFront();
    await page.bringToFront();
    await comparisonTab.close();
    assert.deepEqual(await change.boundingBox(), bounds);
    assert.ok(await batch.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await batch.getByRole("button", { name: "Áp dụng vào trình soạn" }).click();
    await batch.waitFor({ state: "detached" });
    assert.match(await title.inputValue(), /^Chương 17/);
    await page.getByRole("button", { name: "Hoàn tác sửa hàng loạt" }).click();
    assert.equal(await title.inputValue(), oldTitle);
    assert.equal(await page.locator(".body-copy").inputValue(), "Trưa bên hồ.");
    assert.equal(writes, 1);
    console.log("BATCH_EDIT_OK");
    await save(true);
    assert.equal(saved?.chapters[0]?.text, "Nắng sớm.");
    assert.deepEqual(
      saved?.chapters.map((c) => c.title),
      ["Chương 1: Mưa", "Chương 2", "Trưa", "Chiều", "Cuối ngày"],
    );
    console.log("BATCH_IMPORT_OK");
    assert.equal(saved?.volumes?.[0]?.title, "Quyển đầu");
    assert.equal(saved?.chapters[0]?.volume, saved?.volumes?.[0]?.id);
    assert.equal(saved?.chapters[0]?.id, key);
    await page.goto(origin + "/novel/10002/studio");
    await editor.waitFor();
    assert.equal(await font.inputValue(), "23");
    const exporter = page.getByRole("button", { name: "Xuất truyện" });
    await exporter.click();
    const dialog = page.locator(".export-dialog");
    const download = dialog.getByRole("button", { name: /Tải / });
    await download.click();
    await dialog.getByRole("alert").waitFor();
    assert.equal(checks, 1);
    permitted = true;
    const files = [];
    for (const format of ["epub", "txt"]) {
      if (format === "txt") await exporter.click();
      await dialog.getByLabel("Định dạng").selectOption(format);
      await dialog.getByLabel("Phạm vi").selectOption({ index: 1 });
      assert.match(await download.innerText(), /1 chương/);
      await dialog.getByLabel("Phạm vi").selectOption("custom");
      assert.ok(await download.isDisabled());
      await dialog.locator(".batch-list input").nth(2).check();
      await dialog.locator(".batch-list input").first().check();
      const rect = await download.boundingBox();
      const extraTab = await context.newPage();
      await extraTab.bringToFront();
      await page.bringToFront();
      await extraTab.close();
      assert.deepEqual(await download.boundingBox(), rect);
      assert.ok(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
      if (format === "epub")
        await dialog.getByLabel("Phạm vi").selectOption("all");
      const [output] = await Promise.all([
        page.waitForEvent("download"),
        download.click(),
      ]);
      const stream = await output.createReadStream();
      const bytes: Buffer[] = [];
      for await (const part of stream) bytes.push(Buffer.from(part));
      files.push({
        name: output.suggestedFilename(),
        mimeType: format === "epub" ? "application/epub+zip" : "text/plain",
        buffer: Buffer.concat(bytes),
      });
      await output.delete();
      await dialog.waitFor({ state: "detached" });
      assert.ok(await exporter.evaluate((el) => document.activeElement === el));
    }
    assert.equal(checks, 5);
    assert.equal(writes, 2);
    for (const output of files) {
      await page.goto(origin + "/import-novel");
      await file.setInputFiles(output);
      await apply.click();
      await review.waitFor({ state: "detached" });
      const expected: Story["chapters"] | undefined = output.name.endsWith(
        ".txt",
      )
        ? saved?.chapters.filter((_, i) => i === 0 || i === 2)
        : saved?.chapters;
      assert.ok(expected);
      assert.equal(
        await page.getByLabel("Tên truyện", { exact: true }).inputValue(),
        saved?.title,
      );
      assert.equal(
        await choice.locator("option:enabled").count(),
        expected.length,
      );
      for (const [index, c] of expected.entries()) {
        await choice.selectOption(String(index));
        assert.equal(
          await page
            .getByLabel("Tiêu đề chương " + (index + 1), { exact: true })
            .inputValue(),
          c.title,
        );
        assert.equal(await page.locator(".body-copy").inputValue(), c.text);
      }
    }
    console.log("PRIVATE_EXPORT_ROUNDTRIP_OK");
    await page.goto(origin + "/novel/10002/studio");
    await save();
    assert.equal(writes, 3);
    assert.deepEqual(errors, []);
    console.log("TXT_EPUB_PRIVATE_DRAFT_OK");
  } finally {
    await context.close();
  }
}
