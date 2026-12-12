import test from "node:test";
import assert from "node:assert/strict";
import { parseReadingLocation, isReadingByteBoundary } from "../src/modules/storage/reading-location.ts";
import { MAX_CHAPTER_BYTES } from "../src/modules/storage/revision-validation.ts";

const scope = {
  ownerId: "00000000-0000-4000-8000-000000000001",
  chapterId: "00000000-0000-4000-8000-000000000002",
  revisionId: "00000000-0000-4000-8000-000000000003",
};
const fixture = { ...scope, locatorVersion: 1, byteOffset: 0 };

test("reading location accepts bounded nonnegative byte offsets", () => {
  for (const byteOffset of [0, 1, MAX_CHAPTER_BYTES]) {
    const value = { ...fixture, byteOffset };
    assert.deepEqual(parseReadingLocation(value, scope), value);
  }
});

test("reading location rejects mismatched owner, chapter and revision", () => {
  const other = "00000000-0000-4000-8000-000000000004";
  for (const key of ["ownerId", "chapterId", "revisionId"]) {
    assert.throws(() => parseReadingLocation({ ...fixture, [key]: other }, scope), /INVALID_READING_LOCATION/);
    assert.throws(() => parseReadingLocation(fixture, { ...scope, [key]: other }), /INVALID_READING_LOCATION/);
  }
});

test("reading location rejects unsupported version, incomplete shape and excerpts", () => {
  for (const value of [{ ...fixture, locatorVersion: 2 }, scope, { ...fixture, excerpt: "Dữ liệu giả" }, null, []]) {
    assert.throws(() => parseReadingLocation(value, scope), /INVALID_READING_LOCATION/);
  }
});

test("reading location rejects invalid offsets", () => {
  for (const byteOffset of [-1, 0.5, NaN, Infinity, MAX_CHAPTER_BYTES + 1, "1"]) {
    assert.throws(() => parseReadingLocation({ ...fixture, byteOffset }, scope), /INVALID_READING_LOCATION/);
  }
});

test("UTF-8 byte boundaries preserve Vietnamese scalar positions", () => {
  const text = "Aệ😀a\u0301";
  const bytes = new TextEncoder().encode(text);
  let offset = 0;
  const valid = new Set([0]);
  for (const scalar of text) {
    offset += Buffer.byteLength(scalar, "utf8");
    valid.add(offset);
  }
  for (let i = 0; i <= bytes.length; i++) {
    assert.equal(isReadingByteBoundary(bytes, i), valid.has(i));
  }
});

test("actual content bounds reject invalid positions and oversized buffers", () => {
  const bytes = new TextEncoder().encode("ệ");
  for (const position of [bytes.length + 1, -1, NaN, 0.5]) {
    assert.equal(isReadingByteBoundary(bytes, position), false);
  }
  assert.equal(isReadingByteBoundary(new Uint8Array(), 0), true);
  assert.equal(isReadingByteBoundary(new Uint8Array(MAX_CHAPTER_BYTES + 1), 0), false);
});
