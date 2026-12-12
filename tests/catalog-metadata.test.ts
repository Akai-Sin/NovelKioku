import test from "node:test";
import assert from "node:assert/strict";
import { parseChapterCatalogMetadata } from "../src/modules/storage/catalog-metadata.ts";

const ownerId = "00000000-0000-4000-8000-000000000001";
const metadataWithoutSourceRef = {
  ownerId,
  novelId: "00000000-0000-4000-8000-000000000002",
  volumeId: "00000000-0000-4000-8000-000000000003",
  chapterId: "00000000-0000-4000-8000-000000000004",
  position: 1,
  title: "Ký ức — dấu tổ hợp: a\u0301",
};
const fixture = { ...metadataWithoutSourceRef, sourceRef: null };

test("catalog metadata preserves exact Vietnamese titles and opaque optional provenance", () => {
  assert.deepEqual(parseChapterCatalogMetadata(fixture, ownerId), fixture);
  const input = { ...fixture, sourceRef: "synthetic-episode-1" };
  assert.deepEqual(parseChapterCatalogMetadata(input, ownerId), input);
});

test("catalog metadata rejects foreign owner and noncanonical IDs", () => {
  const other = "00000000-0000-4000-8000-000000000005";
  assert.throws(() => parseChapterCatalogMetadata(fixture, other), /INVALID_CATALOG_METADATA/);
  for (const key of ["ownerId", "novelId", "volumeId", "chapterId"]) {
    assert.throws(() => parseChapterCatalogMetadata({ ...fixture, [key]: "invalid" }, ownerId), /INVALID_CATALOG_METADATA/);
  }
});

test("catalog ordering must fit a positive PostgreSQL integer", () => {
  for (const position of [0, -1, 0.5, NaN, Infinity, 2147483648]) {
    assert.throws(() => parseChapterCatalogMetadata({ ...fixture, position }, ownerId), /INVALID_CATALOG_METADATA/);
  }
  assert.equal(parseChapterCatalogMetadata({ ...fixture, position: 2147483647 }, ownerId).position, 2147483647);
});

test("metadata text respects Unicode scalar limits and rejects invalid input", () => {
  const title = "😀".repeat(512);
  assert.equal(parseChapterCatalogMetadata({ ...fixture, title }, ownerId).title, title);
  for (const value of ["", " ", "a".repeat(513), "\uD800", "a\u0000b"]) {
    assert.throws(() => parseChapterCatalogMetadata({ ...fixture, title: value }, ownerId), /INVALID_CATALOG_METADATA/);
  }
  for (const sourceRef of ["", " ", "a".repeat(2049), "\uD800", "a\u0000b", 42]) {
    assert.throws(() => parseChapterCatalogMetadata({ ...fixture, sourceRef }, ownerId), /INVALID_CATALOG_METADATA/);
  }
});

test("catalog metadata rejects content fields and incomplete projections", () => {
  assert.throws(() => parseChapterCatalogMetadata({ ...fixture, body: "Bản dịch giả lập" }, ownerId), /INVALID_CATALOG_METADATA/);
  assert.throws(() => parseChapterCatalogMetadata({ ...fixture, originalText: "Dữ liệu giả lập" }, ownerId), /INVALID_CATALOG_METADATA/);
  assert.throws(() => parseChapterCatalogMetadata(metadataWithoutSourceRef, ownerId), /INVALID_CATALOG_METADATA/);
});


test("indexed provenance uses UTF-8 bytes, not Unicode character count", () => {
  for (const sourceRef of ["a".repeat(2048), "ệ".repeat(682) + "ab", "😀".repeat(512)]) {
    assert.equal(Buffer.byteLength(sourceRef, "utf8"), 2048);
    assert.equal(parseChapterCatalogMetadata({ ...fixture, sourceRef }, ownerId).sourceRef, sourceRef);
  }
  for (const sourceRef of ["ệ".repeat(683), "😀".repeat(512) + "a", "a".repeat(2049)]) {
    assert.throws(() => parseChapterCatalogMetadata({ ...fixture, sourceRef }, ownerId), /INVALID_CATALOG_METADATA/);
  }
});
