import test from "node:test";
import assert from "node:assert/strict";
import { username, passwordAllowed } from "../src/lib/credentials.ts";
import { boundaryRule } from "./support/architecture-boundaries.ts";

test("account aliases normalize only allowed usernames and preserve password Unicode", () => {
  assert.equal(username("  Book_1  "), "book_1");
  for (const name of [
    "ab",
    "x".repeat(33),
    "a@b.test",
    "a/b",
    "abc def",
    "abc\0",
  ])
    assert.equal(username(name), undefined);
  for (const pass of [
    "a".repeat(13),
    " ".repeat(20),
    "x".repeat(129),
    "x".repeat(20) + "\n",
  ])
    assert.equal(passwordAllowed(pass), false);
  assert.ok(passwordAllowed("a".repeat(14)));
  assert.ok(passwordAllowed("📖".repeat(128)));
  assert.ok(passwordAllowed("mùa hè bên hồ nước"));
});
test("only account route imports the restricted server gateway", () => {
  const gateway = "@/infrastructure/postgres/accounts.ts";
  assert.ok(boundaryRule("src/app/(catalog)/login/page.tsx", gateway));
  assert.ok(
    boundaryRule(
      "src/app/api/account/route.ts",
      "@/infrastructure/postgres/pool.ts",
    ),
  );
  assert.equal(
    boundaryRule("src/app/api/account/route.ts", gateway),
    undefined,
  );
});
