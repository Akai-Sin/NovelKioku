import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { checkStories } from "../tests/support/member-stories.ts";
import { accounts } from "../src/infrastructure/postgres/accounts.ts";

const apiKey = process.env.NK_TEST_KEY;
const secret = process.env.NK_ACCOUNT_TEST;
assert.ok(apiKey && secret);
const origin = "http://127.0.0.1:54321";
const service = accounts({ origin, apiKey, secret });
const password = process.env.NK_TEST_OLD;
assert.ok(password);
const action = (name: string) =>
  service.enter("register", name, password, "test");
const a = await action("reader_one");
const b = await action("reader_two");
assert.ok(a && b && a !== b);
assert.deepEqual((await service.shelf(a, "add", 1001))?.books, [1001]);
assert.deepEqual((await service.shelf(b, "list"))?.books, []);
assert.deepEqual((await service.shelf(b, "remove", 1001))?.books, []);
assert.deepEqual((await service.shelf(a, "list"))?.books, [1001]);
await service.logout(a);
assert.ok(!(await service.shelf(a, "list")));
assert.ok(
  !(await service
    .enter("login", "reader_one", randomUUID(), "test")
    .catch(() => undefined)),
);
const fresh = await service.enter("login", "Reader_One", password, "test");
assert.ok(fresh && fresh !== a);
assert.deepEqual((await service.shelf(fresh, "list"))?.books, [1001]);
assert.deepEqual((await service.shelf(fresh, "remove", 1001))?.books, []);
assert.ok(!(await action("reader_one").catch(() => undefined)));
const forged = accounts({
  origin,
  apiKey,
  secret: createHash("sha256").update(randomUUID()).digest("hex"),
});
await assert.rejects(forged.shelf(fresh, "list"));
const unapproved = await fetch(origin + "/auth/v1/signup", {
  method: "POST",
  headers: { apikey: apiKey, "Content-Type": "application/json" },
  body: JSON.stringify({
    email: randomUUID() + "@accounts.invalid",
    password: randomUUID(),
  }),
  signal: AbortSignal.timeout(6000),
});
assert.ok(!unapproved.ok);
await unapproved.body?.cancel();
for (let i = 0; i < 8; i++)
  await service
    .enter("login", "attempt", randomUUID(), "limited")
    .catch(() => undefined);
assert.ok(!(await service.enter("login", "reader_one", password, "limited")));
await checkStories({ origin, apiKey, secret }, fresh, b);
// Keep one retired session for the migration revocation test.
await service.logout(fresh);
console.log("ACCOUNT_ISOLATION_OK");
