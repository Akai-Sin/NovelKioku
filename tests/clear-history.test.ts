import assert from "node:assert/strict";
import test from "node:test";
import {
  isReading,
  validChange,
  validRemoval,
} from "../src/lib/reader-sync.ts";

test("history removal never targets the font or accepts ambiguous selection", () => {
  for (const books of [
    [],
    [0],
    [1007],
    [-1],
    ["1001"],
    [1001, 1001],
    [1001, 0],
    [1.1],
    null,
  ])
    assert.equal(validRemoval({ books, all: false }), false);
  assert.ok(validRemoval({ books: [1001, 10001], all: false }));
  assert.ok(validRemoval({ books: [], all: true }));
  assert.ok(!validRemoval({ books: [], all: "true" }));
  assert.ok(!validRemoval({ books: [1001], all: true, subject: "foreign" }));
});
test("only server snapshots can carry a deleted position revision", () => {
  const row = { revision: 2, value: "removed" };
  assert.ok(isReading({ 1001: row }));
  assert.ok(!isReading({ 0: row }));
  assert.ok(!isReading({ 1007: row }));
  assert.ok(!isReading({ 1001: { ...row, revision: 0 } }));
  assert.ok(!validChange({ book: 1001, ...row }));
});
