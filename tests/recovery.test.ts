import { createHmac } from "node:crypto";
import {
  sealAddress,
  readAddress,
} from "../src/infrastructure/postgres/address-box.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { recoveryEmail, resetToken } from "../src/lib/recovery.ts";

test("email recovery accepts a single mailbox and rejects ambiguous recipients", () => {
  assert.equal(
    recoveryEmail(" Lan+Books@Example.COM "),
    "Lan+Books@example.com",
  );
  for (const value of [
    null,
    42,
    "a@b",
    "a@-example.org",
    "a@x..org",
    "a..b@example.org",
    "a@b.org,c@d.org",
    "a@b.org\r\nbcc:x@y.org",
    "a".repeat(65) + "@b.org",
    "x@accounts.invalid",
  ])
    assert.equal(recoveryEmail(value), undefined);
});
test("only full opaque reset capabilities are accepted", () => {
  const token = "af".repeat(32);
  assert.equal(resetToken(token), true);
  for (const value of [
    null,
    {},
    token.slice(1),
    token + "a",
    token + "\n",
    "g".repeat(64),
  ])
    assert.equal(resetToken(value), false);
});

test("display mailboxes are confidential and bound to one identity and purpose", () => {
  const mac = (domain: string, value: string) =>
    createHmac("sha256", "fixture")
      .update(domain + value)
      .digest("hex");
  const email = "Test@example.org";
  const box = sealAddress(mac, "google:a", email);
  assert.ok(!box.includes(email));
  assert.notEqual(box, sealAddress(mac, "google:a", email));
  assert.equal(readAddress(mac, "google:a", box), email);
  for (const other of ["google:b", "recovery:a"])
    assert.equal(readAddress(mac, other, box), undefined);
  for (const invalid of [
    null,
    "bad",
    (box.startsWith("a") ? "b" : "a") + box.slice(1),
  ])
    assert.equal(readAddress(mac, "google:a", invalid), undefined);
});
