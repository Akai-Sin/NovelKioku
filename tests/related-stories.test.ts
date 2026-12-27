import assert from "node:assert/strict";
import test from "node:test";
import { relatedStories, type Listing } from "../src/lib/story.ts";

function story(id: number, genres: string[], firstPublished?: number): Listing {
  return {
    id,
    visible: true,
    count: 1,
    title: "Truyện thử",
    discovery: { genres, writer: "", status: "" },
    ...(firstPublished ? { firstPublished } : {}),
  };
}

test("related stories rank distinct normalized free-text genres ahead of recency", () => {
  const rows = [
    story(10001, ["Kỳ ảo", "Tình cảm"], 500),
    story(10002, ["Kỳ ảo", "KỲ ẢO"], 400),
    story(10003, ["  kỳ   ảo ", "Tình cảm".normalize("NFD")], 100),
    story(10004, ["tình cảm"], 300),
    story(10005, ["Tình cảm học đường"], 600),
    story(10006, ["Ky ao"], 700),
  ];
  const original = structuredClone(rows);
  assert.deepEqual(
    relatedStories(rows, 10001, ["KỲ ẢO", "Tình cảm"]).map((r) => r.id),
    [10003, 10002, 10004],
  );
  assert.deepEqual(rows, original);
});

test("private, erasing, unrelated and missing genres never create a shelf", () => {
  const rows = [
    { ...story(10002, ["Thơ"]), visible: false },
    { ...story(10003, ["Thơ"]), erasing: "in-progress" },
    story(10004, ["Đời thường"]),
    { id: 10005, visible: true, count: 1, title: "Chưa phân loại" },
  ];
  assert.deepEqual(relatedStories(rows, 10001, ["Thơ"]), []);
  assert.deepEqual(relatedStories(rows, 10001, []), []);
  assert.deepEqual(relatedStories([], 10001, ["Thơ"]), []);
});

test("six results across the whole catalog with stable ties and unknown dates last", () => {
  const rows = Array.from({ length: 120 }, (_, i) => story(10001 + i, ["Thơ"]));
  rows.push(
    story(10121, ["Thơ"], 10),
    story(10122, ["Thơ"], 10),
    story(10123, ["Thơ", "Tản văn"]),
  );
  const ids = (items: Listing[]) =>
    relatedStories(items, 10120, ["Thơ", "Tản văn"]).map((r) => r.id);
  assert.deepEqual(ids(rows), [10123, 10122, 10121, 10119, 10118, 10117]);
  assert.deepEqual(ids(rows), ids(rows.slice().reverse()));
});
