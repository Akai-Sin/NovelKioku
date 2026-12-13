import test from "node:test";
import assert from "node:assert/strict";
import { MAX_CHAPTER_BYTES } from "../src/shared/revision-values.ts";
import { MAX_DRAFT_VERSION, MAX_HISTORY_PAGE, parseHistoryQuery, parseHistoryPage,
  parseRevisionQuery, parseRevisionResult, parseDraftSave, parseDraftSnapshot, decideDraftSave } from "../src/modules/studio/contracts.ts";

const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const selection = { novelId: id(1), volumeId: id(2), chapterId: id(3) };
const scope = { ...selection, ownerId: id(4) };
const first = { revisionId: id(5), parent: null, sequence: 1, byteLength: 0 };
const text = "\uFEFFViệt\r\na\u0306\u0301😀";
const second = { revisionId: id(6), parent: first.revisionId, sequence: 2, byteLength: Buffer.byteLength(text) };
const q = { ...selection, pageSize: 2, before: null };
const page = { ...scope, state: "available", rows: [second, first], nextBefore: null };
const read = { ...selection, revisionId: second.revisionId };
const result = { ...scope, state: "committed", revision: second, text };
const save = { ...selection, draftId: id(7), requestId: id(8), baseRevision: second.revisionId, expectedVersion: 1, text };
const saved = { ...scope, draftId: save.draftId, baseRevision: save.baseRevision, version: 1, text };
const invalid = /INVALID_STUDIO_CONTRACT/;

test("studio queries are exact scoped data records and bounded cursors", () => {
  assert.deepEqual(parseHistoryQuery(q), q);
  assert.deepEqual(parseRevisionQuery(read), read);
  for (const v of [null, [], Object.create(q), { ...q, ownerId: scope.ownerId },
    { ...q, pageSize: MAX_HISTORY_PAGE + 1 }, { ...q, before: 0 }, { ...q, before: Infinity },
    { ...q, chapterId: id(3) + "\n" }, { ...q, [Symbol("extra")]: true },
    { ...q, get pageSize() { throw new Error("getter ran"); } }]) {
    assert.throws(() => parseHistoryQuery(v), invalid);
  }
});

test("studio history is committed metadata only with exact descending lineage", () => {
  assert.deepEqual(parseHistoryPage(page, q, scope), page);
  const unavailable = { ...scope, state: "unavailable" };
  assert.deepEqual(parseHistoryPage(unavailable, q, scope), unavailable);
  assert.deepEqual(parseHistoryPage({ ...page, rows: [] }, q, scope), { ...page, rows: [] });
  const small = { ...q, pageSize: 1 };
  const one = { ...page, rows: [second], nextBefore: 2 };
  assert.deepEqual(parseHistoryPage(one, small, scope), one);
  const end = { ...page, rows: [first] };
  for (const rows of [[], [first]]) {
    assert.throws(() => parseHistoryPage({ ...end, rows }, { ...small, before: 3 }, scope), invalid);
  }
  assert.deepEqual(parseHistoryPage(end, { ...small, before: 2 }, scope), end);
  for (const v of [{ ...page, ownerId: id(9) }, { ...page, rows: [first, second] },
    { ...page, rows: [second, second] }, { ...page, rows: [{ ...second, parent: id(9) }, first] },
    { ...page, rows: [{ ...second, text }, first] }, { ...page, rows: [{ ...second, state: "pending" }, first] },
    { ...page, nextBefore: 1 }, { ...page, rows: [second] }, { ...page, rows: Array(3).fill(first) },
    { ...page, rows: [{ ...second, byteLength: MAX_CHAPTER_BYTES + 1 }, first] }]) {
    assert.throws(() => parseHistoryPage(v, q, scope), invalid);
  }
  assert.throws(() => parseHistoryPage(page, { ...q, before: 2 }, scope), invalid);
});

test("studio historical body binds requested committed revision and exact Unicode", () => {
  assert.deepEqual(parseRevisionResult(result, read, scope), result);
  const empty = { ...result, revision: first, text: "" };
  assert.deepEqual(parseRevisionResult(empty, { ...read, revisionId: first.revisionId }, scope), empty);
  for (const v of [{ ...result, chapterId: id(9) }, { ...result, revision: first },
    { ...result, text: text.normalize() }, { ...result, revision: { ...second, byteLength: 1 } },
    { ...result, state: "pending" }, { ...result, objectKey: "fixture" },
    { ...result, text: "\uD800" }]) assert.throws(() => parseRevisionResult(v, read, scope), invalid);
});

test("studio draft intents preserve exact content, initial null base and byte bounds", () => {
  assert.deepEqual(parseDraftSave(save), save);
  const initial = { ...save, expectedVersion: 0, baseRevision: null, text: "" };
  assert.deepEqual(parseDraftSave(initial), initial);
  assert.equal(parseDraftSave({ ...save, text: "a".repeat(MAX_CHAPTER_BYTES) }).text.length, MAX_CHAPTER_BYTES);
  for (const v of [{ ...save, ownerId: id(4) }, { ...save, originalText: "fixture" },
    { ...save, baseRevision: undefined }, { ...save, requestId: "bad" },
    { ...save, expectedVersion: -0 }, { ...save, expectedVersion: MAX_DRAFT_VERSION + 1 },
    { ...save, text: "\uDC00" }, { ...save, text: "a".repeat(MAX_CHAPTER_BYTES + 1) },
    { ...save, text: "ệ".repeat(Math.floor(MAX_CHAPTER_BYTES / 3) + 1) }]) {
    assert.throws(() => parseDraftSave(v), invalid);
  }
});

test("studio draft snapshots reject cross-owner, cross-draft and invalid versions", () => {
  assert.deepEqual(parseDraftSnapshot(saved, scope, save.draftId), saved);
  for (const v of [{ ...saved, ownerId: id(9) }, { ...saved, novelId: id(9) },
    { ...saved, draftId: id(9) }, { ...saved, version: 0 }, { ...saved, version: 1.5 },
    { ...saved, objectKey: "fixture" }]) assert.throws(() => parseDraftSnapshot(v, scope, save.draftId), invalid);
});

test("studio preflight checks base and optimistic version before unchanged or ready", () => {
  assert.equal(decideDraftSave(save, saved, second.revisionId, scope), "unchanged");
  assert.equal(decideDraftSave({ ...save, text: text + "!" }, saved, second.revisionId, scope), "ready");
  assert.equal(decideDraftSave(save, { ...saved, version: 2 }, second.revisionId, scope), "conflict");
  assert.equal(decideDraftSave(save, saved, first.revisionId, scope), "outdated");
  assert.equal(decideDraftSave(save, { ...saved, baseRevision: first.revisionId }, second.revisionId, scope), "outdated");
  assert.equal(decideDraftSave(save, null, second.revisionId, scope), "conflict");
  assert.equal(decideDraftSave({ ...save, expectedVersion: 0, baseRevision: null, text: "" }, null, null, scope), "ready");
  assert.equal(decideDraftSave({ ...save, expectedVersion: MAX_DRAFT_VERSION, text: text + "!" },
    { ...saved, version: MAX_DRAFT_VERSION }, second.revisionId, scope), "limit");
  assert.throws(() => decideDraftSave({ ...save, chapterId: id(9) }, saved, second.revisionId, scope), invalid);
});
