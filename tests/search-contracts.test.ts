import test from "node:test";
import assert from "node:assert/strict";
import { MAX_SEARCH_PAGE, parseSearchQuery, parseSearchPage, vietnameseTitleRank } from "../src/modules/search/contracts.ts";

const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const owner = id(1);
const q = { kind: "chapter", query: "đêm", scopeNovelId: id(2), scopeVolumeId: null, pageSize: 2, cursor: null };
const hit = (chapter: number, title: string, rank: number) => ({
  novelId: id(2), volumeId: id(3), chapterId: id(chapter), ownerId: owner, title, rank,
});
const first = hit(4, "ĐÊM", 0);
const second = hit(5, "Đêm yên", 1);
const third = hit(6, "dem", 3);
const cursor = { kind: q.kind, query: q.query, scopeNovelId: q.scopeNovelId,
  scopeVolumeId: q.scopeVolumeId, novelId: second.novelId, volumeId: second.volumeId,
  chapterId: second.chapterId, rank: second.rank };
const page = { state: "available", rows: [first, second], next: cursor };
const invalid = /INVALID_SEARCH_CONTRACT/;

test("Vietnamese search ranks case and canonical equivalence before broader folded matches", () => {
  assert.equal(vietnameseTitleRank("ĐÊM", "đêm"), 0);
  assert.equal(vietnameseTitleRank("Đêm".normalize("NFD"), "đêm"), 0);
  assert.equal(vietnameseTitleRank("Đêm yên", "đêm"), 1);
  assert.equal(vietnameseTitleRank("Một đêm", "đêm"), 2);
  assert.equal(vietnameseTitleRank("dem", "đêm"), 3);
  assert.equal(vietnameseTitleRank("Đêm yên", "dem"), 4);
  assert.equal(vietnameseTitleRank("Một đêm", "dem"), 5);
  assert.equal(vietnameseTitleRank("Ngày", "đêm"), null);
  assert.equal(vietnameseTitleRank("Tưởng niệm", "tuong niem"), 3);
});

test("search is literal, not wildcard, regex, whitespace normalization or compatibility folding", () => {
  assert.equal(vietnameseTitleRank("Tên [%_.$*]", "[%_.$*]"), 2);
  assert.equal(vietnameseTitleRank("Tên", "%"), null);
  assert.equal(vietnameseTitleRank("Tên", "_"), null);
  assert.equal(vietnameseTitleRank("a  b", "a b"), null);
  assert.equal(vietnameseTitleRank("a b", " b"), 2);
  assert.equal(vietnameseTitleRank("①", "1"), null);
  assert.equal(vietnameseTitleRank("Chương 😀", "😀"), 2);
});

test("search queries validate exact shape, scalar and page bounds before provider access", () => {
  assert.deepEqual(parseSearchQuery(q), q);
  assert.equal(parseSearchQuery({ ...q, query: "😀".repeat(128) }).query.length, 256);
  for (const v of [null, [], Object.create(q), { ...q, ownerId: owner },
    { ...q, query: " " }, { ...q, query: "\u0301" }, { ...q, query: "\uD800" },
    { ...q, query: "a\nb" }, { ...q, query: "a\u0000b" }, { ...q, query: "a".repeat(129) },
    { ...q, query: "😀".repeat(129) }, { ...q, pageSize: MAX_SEARCH_PAGE + 1 },
    { ...q, pageSize: 0 }, { ...q, pageSize: 1.5 }, { ...q, [Symbol("extra")]: true },
    { ...q, get query() { throw new Error("getter executed"); } }]) {
    assert.throws(() => parseSearchQuery(v), invalid);
  }
});

test("search filters bind scope and cursor to literal query and kind", () => {
  assert.deepEqual(parseSearchQuery({ ...q, cursor }).cursor, cursor);
  for (const v of [{ ...q, kind: "novel" }, { ...q, kind: "volume", scopeVolumeId: id(3) },
    { ...q, scopeNovelId: null, scopeVolumeId: id(3) },
    { ...q, cursor: { ...cursor, query: "dem" } },
    { ...q, cursor: { ...cursor, kind: "volume" } },
    { ...q, cursor: { ...cursor, scopeNovelId: id(9) } },
    { ...q, cursor: { ...cursor, novelId: id(9) } },
    { ...q, cursor: { ...cursor, rank: -0 } },
    { ...q, cursor: { ...cursor, chapterId: null } }]) assert.throws(() => parseSearchQuery(v), invalid);
});

test("search page preserves exact title, validates scope, rank and continuation", () => {
  assert.deepEqual(parseSearchPage(page, q, owner), page);
  const end = { state: "available", rows: [third], next: null };
  assert.deepEqual(parseSearchPage(end, { ...q, cursor }, owner), end);
  const raw = hit(7, "Đêm".normalize("NFD"), 0);
  assert.deepEqual(parseSearchPage({ state: "available", rows: [raw], next: null }, q, owner),
    { state: "available", rows: [raw], next: null });
  assert.deepEqual(parseSearchPage({ state: "unavailable" }, q, owner), { state: "unavailable" });
  assert.deepEqual(parseSearchPage({ state: "available", rows: [], next: null }, q, owner),
    { state: "available", rows: [], next: null });
  for (const v of [{ ...page, rows: [first, { ...second, ownerId: id(9) }] },
    { ...page, rows: [{ ...first, novelId: id(9) }, second] },
    { ...page, rows: [first, { ...second, rank: 4 }] },
    { ...page, rows: [first, { ...second, title: "Không khớp" }] },
    { ...page, rows: [second, first] }, { ...page, rows: [first, first] },
    { ...page, rows: [first, second, third] }, { ...page, rows: [first] },
    { ...page, next: { ...cursor, chapterId: id(9) } },
    { ...page, rows: [{ ...first, sourceRef: "private" }, second] },
    { ...page, rows: [{ ...first, text: "private" }, second] },
    { ...page, rows: [, second] }, { ...page, rows: Object.assign([first, second], { extra: true }) }]) {
    assert.throws(() => parseSearchPage(v, q, owner), invalid);
  }
  assert.throws(() => parseSearchPage(page, { ...q, cursor }, owner), invalid);
});

test("search uses deterministic rank then canonical ID order, not locale title sorting", () => {
  const a = hit(4, "Đêm B", 1), b = hit(5, "Đêm A", 1);
  const ordered = { state: "available", rows: [a, b], next: null };
  assert.deepEqual(parseSearchPage(ordered, q, owner), ordered);
  assert.throws(() => parseSearchPage({ ...ordered, rows: [b, a] }, q, owner), invalid);
  const scoped = { ...q, scopeVolumeId: id(8) };
  assert.throws(() => parseSearchPage(ordered, scoped, owner), invalid);
});

test("novel and volume searches cannot return another entity shape", () => {
  const novel = { ...first, volumeId: null, chapterId: null };
  const novels = { ...q, kind: "novel", scopeNovelId: null };
  const volume = { ...first, chapterId: null };
  const volumes = { ...q, kind: "volume" };
  assert.deepEqual(parseSearchPage({ state: "available", rows: [novel], next: null }, novels, owner).state, "available");
  assert.deepEqual(parseSearchPage({ state: "available", rows: [volume], next: null }, volumes, owner).state, "available");
  assert.throws(() => parseSearchPage({ state: "available", rows: [first], next: null }, novels, owner), invalid);
  assert.throws(() => parseSearchPage({ state: "available", rows: [novel], next: null }, volumes, owner), invalid);
});
