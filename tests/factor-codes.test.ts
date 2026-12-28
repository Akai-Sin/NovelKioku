import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { factorCode, validBatch } from "../src/lib/factor-codes.ts";

test("backup code batches reject duplicates, partial and malformed credentials", () => {
  const batch = Array.from({ length: 8 }, () =>
    randomBytes(16).toString("hex").match(/.{8}/g)?.join("-"),
  );
  assert.ok(validBatch(batch));
  assert.equal(
    factorCode(batch[0]?.toUpperCase()),
    batch[0]?.replaceAll("-", ""),
  );
  assert.ok(!validBatch(batch.slice(1)));
  assert.ok(!validBatch(batch.map(() => batch[0])));
  for (const invalid of [
    null,
    {},
    [""],
    "123456",
    batch[0] + "x",
    "f-".repeat(32),
  ])
    assert.equal(factorCode(invalid), undefined);
});
