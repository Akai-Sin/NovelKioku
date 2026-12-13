import test from "node:test";
import assert from "node:assert/strict";
import { MAX_CHAPTER_BYTES, isRevisionId } from "../src/shared/revision-values.ts";
import { parseChapterSelection, parseReaderResult, parseReaderLocator, resolveReaderLocator,
  chapterByteLength, byteOffsetToUtf16, utf16ToByteOffset } from "../src/modules/reader/contracts.ts";

const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const selection = { novelId: id(1), volumeId: id(2), chapterId: id(3) };
const scope = { ...selection, ownerId: id(4) };
const revisionId = id(5);
const text = "\uFEFFViệt\r\na\u0306\u0301😀";
const published = { ...scope, state: "published", revisionId, text, byteLength: Buffer.byteLength(text) };
const locator = { ...scope, revisionId, locatorVersion: 1, byteOffset: 3 };
const invalid = /INVALID_READER_CONTRACT/;

test("reader selection is exact canonical scope with no client owner or storage fields", () => {
  assert.deepEqual(parseChapterSelection(selection), selection);
  assert.equal(isRevisionId(id(1) + "\n"), false);
  for (const value of [null, [], { ...selection, ownerId: id(4) }, { ...selection, path: "fixture" },
    { ...selection, chapterId: id(3) + "\n" }, { ...selection, novelId: "bad" },
    Object.create(selection), { ...selection, [Symbol("extra")]: true },
    { ...selection, get chapterId() { throw new Error("getter ran"); } }]) {
    assert.throws(() => parseChapterSelection(value), invalid);
  }
});

test("reader distinguishes unavailable, unpublished and committed empty text", () => {
  for (const state of ["unavailable", "unpublished"]) {
    const value = { ...scope, state };
    assert.deepEqual(parseReaderResult(value, scope), value);
    assert.throws(() => parseReaderResult({ ...value, text: "" }, scope), invalid);
  }
  assert.deepEqual(parseReaderResult(published, scope), published);
  const empty = { ...published, text: "", byteLength: 0 };
  assert.deepEqual(parseReaderResult(empty, scope), empty);
});

test("reader rejects scope substitution, malformed result, excess fields and false byte counts", () => {
  for (const key of ["ownerId", "novelId", "volumeId", "chapterId"]) {
    assert.throws(() => parseReaderResult({ ...published, [key]: id(9) }, scope), invalid);
  }
  for (const value of [null, { ...published, state: "loading" }, { ...published, revisionId: "bad" },
    { ...published, byteLength: published.byteLength - 1 }, { ...published, objectKey: "fixture" },
    { ...published, text: "\uD800", byteLength: 3 },
    { ...published, get state() { throw new Error("getter ran"); } }]) {
    assert.throws(() => parseReaderResult(value, scope), invalid);
  }
});

test("reader byte limits agree with publication and preserve exact Unicode", () => {
  assert.equal(chapterByteLength(text), Buffer.byteLength(text));
  assert.equal(chapterByteLength("a".repeat(MAX_CHAPTER_BYTES)), MAX_CHAPTER_BYTES);
  assert.equal(chapterByteLength("ệ".repeat(Math.floor(MAX_CHAPTER_BYTES / 3))), MAX_CHAPTER_BYTES - 2);
  for (const value of ["a".repeat(MAX_CHAPTER_BYTES + 1), "ệ".repeat(Math.floor(MAX_CHAPTER_BYTES / 3) + 1),
    "\uDC00", undefined]) assert.throws(() => chapterByteLength(value), invalid);
});

test("reader locators convert only exact scalar boundaries including BOM and EOF", () => {
  let bytes = 0, utf16 = 0;
  for (const scalar of text) {
    assert.equal(byteOffsetToUtf16(text, bytes), utf16);
    assert.equal(utf16ToByteOffset(text, utf16), bytes);
    const count = Buffer.byteLength(scalar);
    for (let i = 1; i < count; i++) assert.throws(() => byteOffsetToUtf16(text, bytes + i), invalid);
    if (scalar.length === 2) assert.throws(() => utf16ToByteOffset(text, utf16 + 1), invalid);
    bytes += count;
    utf16 += scalar.length;
  }
  assert.equal(byteOffsetToUtf16(text, bytes), text.length);
  assert.equal(utf16ToByteOffset(text, text.length), bytes);
  assert.equal(byteOffsetToUtf16("", 0), 0);
  for (const offset of [-1, -0, 0.5, NaN, Infinity, bytes + 1]) {
    assert.throws(() => byteOffsetToUtf16(text, offset), invalid);
  }
});

test("reader locator checks exact revision and never carries stale offset forward", () => {
  assert.deepEqual(parseReaderLocator(locator, scope), locator);
  assert.deepEqual(resolveReaderLocator(locator, published, scope), { state: "current", byteOffset: 3, utf16Index: 1 });
  assert.deepEqual(resolveReaderLocator({ ...locator, revisionId: id(8) }, published, scope), { state: "outdated" });
  assert.deepEqual(resolveReaderLocator(locator, { ...scope, state: "unpublished" }, scope), { state: "outdated" });
  for (const value of [{ ...locator, ownerId: id(9) }, { ...locator, byteOffset: 1 },
    { ...locator, byteOffset: published.byteLength + 1 }, { ...locator, locatorVersion: 2 },
    { ...locator, excerpt: text }]) {
    assert.throws(() => resolveReaderLocator(value, published, scope), invalid);
  }
});
