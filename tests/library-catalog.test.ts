import test from "node:test";
import assert from "node:assert/strict";
import { parseCatalogQuery, parseCatalogPage, parseNovelResult, MAX_CATALOG_RESPONSE_BYTES } from "../src/modules/library/catalog-contracts.ts";

const uuid = (n: number) => "00000000-0000-4000-8000-" + n.toString(16).padStart(12, "0");
const owner = uuid(1), foreign = uuid(2), novelId = uuid(3), volumeId = uuid(4);
const title = "Ký ức — a\u0306\u0301";
const novel = (n: number) => ({ ownerId: owner, novelId: uuid(n), title, sourceRef: null });
const volume = (n: number) => ({ ownerId: owner, novelId, volumeId: uuid(10+n), title, position: n });
const chapter = (n: number) => ({ ownerId: owner, novelId, volumeId, chapterId: uuid(100+n), title, position: n, sourceRef: "synthetic-" + n });
const novels = { operation: "listNovels" };
const volumes = { operation: "listVolumes", novelId };
const chapters = { operation: "listChapters", novelId, volumeId };
const get = { operation: "getNovel", novelId };
const requestError = /INVALID_CATALOG_REQUEST/;
const metadataError = /INVALID_CATALOG_METADATA/;

test("catalog defaults and strict request variants", () => {
  assert.deepEqual(parseCatalogQuery(novels), { ...novels, pageSize: 20, cursor: null });
  assert.deepEqual(parseCatalogQuery({ ...volumes, pageSize: 50 }), { ...volumes, pageSize: 50, cursor: null });
  assert.deepEqual(parseCatalogQuery({ ...chapters, pageSize: 1, cursor: null }), { ...chapters, pageSize: 1, cursor: null });
  assert.deepEqual(parseCatalogQuery(get), get);
  for (const bad of [null, [], {}, { operation: "delete" }, { ...novels, ownerId: owner }, { ...novels, sort: "title" },
    { ...get, pageSize: 1 }, { ...volumes, novelId: "invalid" }, { ...chapters, volumeId: null },
    { ...novels, cursor: undefined }, Object.create(novels), { ...novels, [Symbol("extra")]: 1 }]) {
    assert.throws(() => parseCatalogQuery(bad), requestError);
  }
  for (const pageSize of [0, 51, -1, 1.1, NaN, Infinity, "20", null, undefined])
    assert.throws(() => parseCatalogQuery({ ...novels, pageSize }), requestError);
  assert.throws(() => parseCatalogQuery({ get operation() { throw Error("getter invoked"); } }), requestError);
});

test("cursor is bound to operation and ancestry, cannot carry an owner", () => {
  const good = { ...chapters, cursor: { ...chapters, after: 1 } };
  assert.deepEqual(parseCatalogQuery(good), { ...good, pageSize: 20 });
  for (const cursor of [{ ...good.cursor, novelId: foreign }, { ...good.cursor, volumeId: foreign },
    { ...good.cursor, operation: "listVolumes" }, { ...good.cursor, ownerId: owner }, { ...good.cursor, after: 0 },
    { ...good.cursor, after: 2147483648 }, { ...good.cursor, after: "1" }])
    assert.throws(() => parseCatalogQuery({ ...chapters, cursor }), requestError);
  assert.throws(() => parseCatalogQuery({ ...novels, cursor: { ...novels, after: "bad" } }), requestError);
});

test("keyset pages verify lookahead and derive next from last returned row", () => {
  for (const [query, rows] of [
    [novels, [novel(3), novel(4), novel(5)]],
    [volumes, [volume(1), volume(2), volume(3)]],
    [chapters, [chapter(1), chapter(2), chapter(3)]],
  ] as const) {
    const first = parseCatalogPage(rows, { ...query, pageSize: 2 }, owner);
    assert.deepEqual(first.rows, rows.slice(0,2));
    assert.ok(first.next);
    assert.deepEqual(parseCatalogPage(rows.slice(2), { ...query, pageSize: 2, cursor: first.next }, owner),
      { rows: rows.slice(2), next: null });
    assert.deepEqual(parseCatalogPage([], query, owner), { rows: [], next: null });
    assert.deepEqual(parseCatalogPage(rows.slice(0,2), { ...query, pageSize: 2 }, owner).next, null);
  }
  const rows = Array.from({length: 51}, (_, i) => chapter(i+1));
  assert.deepEqual(parseCatalogPage(rows, { ...chapters, pageSize: 50 }, owner).next, { ...chapters, after: 50 });
  assert.throws(() => parseCatalogPage([...rows, chapter(52)], { ...chapters, pageSize: 50 }, owner), metadataError);
});

test("catalog pages deny foreign scope, wrong order, duplicates and invalid lookahead", () => {
  const q = { ...chapters, pageSize: 1 };
  for (const rows of [
    [chapter(1), { ...chapter(2), ownerId: foreign }],
    [{ ...chapter(1), novelId: foreign }], [{ ...chapter(1), volumeId: foreign }],
    [chapter(2), chapter(1)], [chapter(1), chapter(1)],
    [chapter(1), { ...chapter(2), chapterId: chapter(1).chapterId }],
    [chapter(1), { ...chapter(2), body: "mẫu" }],
    [chapter(1), { ...chapter(2), originalText: "mẫu" }],
    [chapter(1), { ...chapter(2), objectKey: "mẫu" }],
    [chapter(1), { ...chapter(2), position: 2147483648 }], new Array(1),
    Object.assign([chapter(1)], { extra: true }),
  ]) assert.throws(() => parseCatalogPage(rows, q, owner), metadataError);
  assert.throws(() => parseCatalogPage([chapter(1)], { ...q, cursor: { ...chapters, after: 1 } }, owner), metadataError);
  assert.throws(() => parseCatalogPage([novel(5), novel(4)], novels, owner), metadataError);
  assert.throws(() => parseCatalogPage([volume(2), volume(1)], volumes, owner), metadataError);
  assert.throws(() => parseCatalogPage([{ ...volume(1), novelId: foreign }], volumes, owner), metadataError);
  assert.throws(() => parseCatalogPage([], q, "bad"), metadataError);
  assert.throws(() => parseCatalogPage([], get, owner), requestError);
});

test("novel result is exact, scoped and preserves Unicode without normalization", () => {
  assert.deepEqual(parseNovelResult(novel(3), get, owner), novel(3));
  assert.equal(parseNovelResult(null, get, owner), null);
  for (const row of [novel(4), { ...novel(3), ownerId: foreign }, { ...novel(3), body: "mẫu" },
    { ...novel(3), sourceRef: undefined }, { ...novel(3), title: " " }, { ...novel(3), title: "\uD800" },
    { ...novel(3), title: "a\u0000b" }, { ...novel(3), title: "a".repeat(513) },
    { ...novel(3), sourceRef: "ệ".repeat(683) }, { ...novel(3), sourceRef: " " },
    { ...novel(3), get title() { throw Error("getter invoked"); } }])
    assert.throws(() => parseNovelResult(row, get, owner), metadataError);
  const maximal = { ...novel(3), title: "😀".repeat(512), sourceRef: "ệ".repeat(682)+"ab" };
  assert.deepEqual(parseNovelResult(maximal, get, owner), maximal);
  assert.throws(() => parseNovelResult(null, get, "bad"), metadataError);
});

test("serialized UTF-8 budget includes escaped metadata and lookahead", () => {
  const rows = Array.from({ length: 51 }, (_, i) => ({ ...chapter(i+1),
    title: "\u0001".repeat(512), sourceRef: "\u0001".repeat(2048) }));
  assert.ok(Buffer.byteLength(JSON.stringify(rows), "utf8") > MAX_CATALOG_RESPONSE_BYTES);
  assert.throws(() => parseCatalogPage(rows, { ...chapters, pageSize: 50 }, owner), metadataError);
  const normal = Array.from({ length: 51 }, (_, i) => ({ ...chapter(i+1), title: "😀".repeat(512), sourceRef: "ệ".repeat(682)+"ab" }));
  assert.equal(parseCatalogPage(normal, { ...chapters, pageSize: 50 }, owner).rows.length, 50);
});
