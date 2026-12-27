import assert from "node:assert/strict";
import test from "node:test";
import { listings, newestPublications } from "../src/lib/story.ts";

const book = { id: 10001, visible: true, title: "Nắng", count: 1 };
test("home uses first publication, keeps legacy order stable and excludes private rows", () => {
  const rows = listings([
    { ...book, id: 10006, firstPublished: 40, visible: false },
    {
      ...book,
      id: 10007,
      firstPublished: 50,
      erasing: "d104bc72-931d-4f22-99ee-943498075cf1",
    },
    { ...book, id: 10004 },
    { ...book, id: 10005, firstPublished: null },
    { ...book, id: 10003, firstPublished: 10 },
    { ...book, id: 10002, firstPublished: 20 },
    { ...book, firstPublished: 20 },
  ]);
  const before = structuredClone(rows);
  for (const input of [rows, rows.slice().reverse()]) {
    assert.deepEqual(
      newestPublications(input).map((row) => row.id),
      [10002, 10001, 10003, 10005, 10004],
    );
  }
  assert.deepEqual(rows, before);
  assert.deepEqual(newestPublications([]), []);
});
test("home takes six after ranking the entire catalog and rejects malformed publication times", () => {
  const rows = Array.from({ length: 121 }, (_, i) => ({
    ...book,
    id: 10001 + i,
    firstPublished: i + 1,
  }));
  assert.deepEqual(
    newestPublications(listings(rows)).map((r) => r.id),
    [10121, 10120, 10119, 10118, 10117, 10116],
  );
  for (const firstPublished of [
    false,
    0,
    -1,
    1.1,
    "123",
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    assert.throws(() => listings([{ ...book, firstPublished }]), /CATALOG/);
  }
});
