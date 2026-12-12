import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { parseCatalogWrite } from "../src/modules/library/catalog-writes.ts";

const novelId = randomUUID(), volumeId = randomUUID(), chapterId = randomUUID();
const metadata = { title: " 🌙 a\u0306\u0301 ", sourceRef: "https://example.invalid/opaque " };
const book = { operation: "createNovel", novelId, ...metadata };
const volume = { operation: "createVolume", novelId, volumeId, position: 2147483647, title: "Tập" };
const chapter = { operation: "createChapter", novelId, volumeId, chapterId, position: 1, ...metadata };
const edit = { operation: "editChapter", novelId, volumeId, chapterId, expected: metadata, title: "Đêm", sourceRef: null };
const reject = (v: unknown) => assert.throws(() => parseCatalogWrite(v), /INVALID_CATALOG_WRITE/);

test("six exact mutation variants preserve Unicode, opaque provenance and separate expected state", () => {
  for (const request of [book, volume, chapter, edit,
    { ...book, operation: "editNovel", expected: { title: "A", sourceRef: null } },
    { operation: "editVolume", novelId, volumeId, expected: { title: "A" }, title: "B" },
    { ...chapter, title: "🌙".repeat(512), sourceRef: "🌙".repeat(512) }]) {
    assert.deepEqual(parseCatalogWrite(request), request);
    for (const key of Object.keys(request)) reject(Object.fromEntries(Object.entries(request).filter(([k]) => k !== key)));
    for (const key of ["body","original","ownerId","objectKey","revision","cover","sql","sort"])
      reject({ ...request, [key]: null });
  }
});
test("reject unsupported identity, ancestry changes, slots and non-data keys", () => {
  for (const value of [null, "", "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA", "00000000-0000-0000-0000-000000000000", novelId+"\n"]) {
    reject({ ...book, novelId: value });
    reject({ ...edit, volumeId: value });
    reject({ ...chapter, chapterId: value });
  }
  for (const position of [0,-1,1.2,2147483648,NaN,"1"]) reject({ ...chapter, position });
  for (const q of [{ ...edit, position: 1 }, { ...edit, expected: { ...metadata, volumeId } },
    { ...volume, sourceRef: null }, { ...book, volumeId }, { ...book, operation: "deleteNovel" },
    { ...book, [Symbol()]: true }, Object.create(book),
    Object.defineProperty({ ...book }, "title", { get() { throw new Error("getter"); } })]) reject(q);
});
test("reject malformed and blank fields including expected values", () => {
  for (const value of ["", "\u00a0\ufeff\u3000\n", "\u0000x", "\ud800", 42, "😀".repeat(513)]) {
    reject({ ...book, title: value });
    reject({ ...chapter, sourceRef: value });
    reject({ ...edit, expected: { ...metadata, title: value } });
    reject({ ...edit, expected: { ...metadata, sourceRef: value } });
  }
});
