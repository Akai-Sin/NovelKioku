import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Browser, Locator } from "playwright-core";
import { record } from "../../src/lib/story.ts";

export async function accountReadiness(browser: Browser, origin: string) {
  for (const width of [320, 390, 768, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 850 },
      hasTouch: width < 1000,
      serviceWorkers: "block",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const click = (el: Locator) => (width < 1000 ? el.tap() : el.click());
    const button = (name: string | RegExp) =>
      page.getByRole("button", { name, exact: typeof name === "string" });
    let role: "admin" | "reader" | "guest" = "admin";
    let checks = 0;
    let issued = false;
    let unlock = () => {};
    const delayCount = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    const id = randomUUID();
    try {
      await page.route(origin + "/api/account", async (route) => {
        const data: unknown = route.request().postDataJSON();
        if (!record(data)) return route.abort();
        const { action, op } = data;
        if (action === "login")
          return route.fulfill({ status: 409, json: { requiresCode: true } });
        if (role === "guest") return route.fulfill({ status: 401, json: {} });
        if (action === "list")
          return route.fulfill({
            json: {
              name: "author",
              books: [],
              personal: {
                reader: role === "reader" ? "reader_test" : null,
                data: { revision: 0, collections: [], favorites: [] },
              },
            },
          });
        if (action === "profile" && role === "admin")
          return route.fulfill({
            json: { displayName: "author", avatar: null, twoFactor: true },
          });
        if (action === "devices" && op === "list") {
          checks++;
          return route.fulfill({
            json: [
              { id, current: true, label: "Chrome · Android", seen: null },
            ],
          });
        }
        if (action === "google" && op === "status")
          return route.fulfill({
            json: { linked: true, email: "linked@example.org" },
          });
        if (action === "recovery" && op === "status")
          return route.fulfill({
            json: {
              verified: true,
              pending: false,
              email: "recovery@example.org",
            },
          });
        if (role === "admin" && action === "backupCodes") {
          if (op === "count") {
            await delayCount;
            return route.fulfill({ json: { count: issued ? 8 : 3 } });
          }
          if (op === "issue") {
            issued = true;
            return route.fulfill({
              json: {
                codes: Array.from({ length: 8 }, () =>
                  randomUUID().replaceAll("-", "").match(/.{8}/g)?.join("-"),
                ),
              },
            });
          }
        }
        return route.fulfill({ status: 403, json: {} });
      });
      async function resume(el: Locator) {
        const before = checks;
        const retained = await el.evaluate(async (node) => {
          const top = node.getBoundingClientRect().top;
          document.dispatchEvent(new Event("visibilitychange"));
          for (let i = 0; i < 6; i++) {
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            );
            if (!node.isConnected || node.getBoundingClientRect().top !== top)
              return false;
          }
          return true;
        });
        assert.ok(retained);
        if (before && (await page.locator(".device").count()))
          assert.ok(checks > before);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }
      for (const kind of ["admin", "reader"] as const) {
        role = kind;
        await page.goto(origin + (kind === "admin" ? "/account" : "/login"));
        const devices = button("Phiên đăng nhập và thiết bị");
        await devices.waitFor();
        await page.reload();
        await click(button("Tài khoản Google"));
        await page.getByText("linked@example.org", { exact: true }).waitFor();
        await click(button("Email khôi phục"));
        await page.getByText("recovery@example.org", { exact: true }).waitFor();
        await click(devices);
        await page.getByText("Phiên hiện tại", { exact: true }).waitFor();
        await resume(page.locator(".device"));
        if (kind === "reader") {
          assert.equal(await button(/2FA Authenticator/).count(), 0);
          continue;
        }
        await click(button(/2FA Authenticator/));
        const codes = button(/^Mã khôi phục 2FA/);
        const bounds = await codes.boundingBox();
        unlock();
        await button(/Còn 3/).waitFor();
        assert.deepEqual(await codes.boundingBox(), bounds);
        await click(codes);
        const dialog = page.getByRole("dialog");
        const input = dialog.locator("input");
        await input.fill("synthetic-password");
        await resume(input);
        assert.ok((await input.inputValue()) === "synthetic-password");
        await click(button("Tạo 8 mã mới"));
        await dialog.locator("code").nth(7).waitFor();
        await resume(dialog.locator(".backup-batch"));
        assert.ok(
          await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
        );
        await click(button("Đã lưu và đóng"));
        await page.locator(".backup-batch").waitFor({ state: "detached" });
      }
      role = "guest";
      await page.goto(origin + "/login");
      await page.locator("[name=username]").fill("author");
      await page.locator("[name=password]").fill("synthetic-password");
      await click(page.locator("form button[type=submit]").first());
      await click(button(/Mất Authenticator/));
      const code = page.locator("[name=code]");
      await code.fill(randomUUID().replaceAll("-", ""));
      await resume(code);
      await click(button("Dùng mã Authenticator"));
      assert.equal(await code.inputValue(), "");
      console.log("ACCOUNT_READINESS_OK", width);
    } finally {
      unlock();
      await context.close();
    }
  }
}
