import test from "node:test";
import assert from "node:assert/strict";
import {
  reviewBatch,
  insertionRange,
  insertChapters,
} from "../src/lib/batch-import.ts";
import { conflicts, splitChapters } from "../src/lib/split-chapters.ts";
import { identify, resolveChapter } from "../src/lib/volumes.ts";

const volumes = [
  { id: "a", title: "Đầu" },
  { id: "b", title: "Giữa" },
  { id: "c", title: "Cuối" },
];
const current = identify([
  { volume: "a", title: "Mở", text: "Trời sáng." },
  { volume: "c", title: "Kết", text: "Trời tối." },
  { title: "Thêm", text: "Mưa về." },
]);
test("reject stale destinations and positions without changing the editor", () => {
  assert.throws(() => insertionRange(current, volumes, "missing"));
  for (const at of [-1, 0, 1.5, 3, NaN])
    assert.throws(() =>
      insertChapters(current, volumes, "c", at, [
        { title: "Mới", text: "Gió." },
      ]),
    );
  assert.equal(current.length, 3);
  assert.deepEqual(insertionRange(current, volumes, "b"), {
    start: 1,
    count: 0,
  });
  assert.deepEqual(insertionRange(current, volumes, ""), {
    start: 2,
    count: 1,
  });
  assert.deepEqual(insertionRange([], volumes, ""), { start: 0, count: 0 });
});
for (const count of [1000, 10000])
  test(
    "insert selected chapters from " +
      count +
      " in order and preserve existing anchors",
    () => {
      const incoming = splitChapters(
        Array.from(
          { length: count },
          (_, i) => "Chương " + (i + 1) + "\nNội dung " + i + ".",
        ).join("\n"),
        "Chương 1",
      );
      assert.equal(incoming.length, count);
      assert.ok(conflicts([...incoming, ...current], current).size);
      const chosen = incoming.filter((_, i) => i % 3 !== 0);
      assert.equal(conflicts(chosen, current).size, 0);
      const result = insertChapters(current, volumes, "b", 1, chosen);
      assert.deepEqual(
        result.slice(1, -2),
        chosen.map((c) => ({ ...c, volume: "b" })),
      );
      assert.equal(result[0], current[0]);
      assert.deepEqual(result.slice(-2), current.slice(1));
      assert.equal(
        resolveChapter(result, 2, current[1]?.id),
        chosen.length + 2,
      );
      assert.equal(current.length, 3);
    },
  );

test("only explicitly confirmed replacements preserve the target anchor and volume", () => {
  const items = [
    { title: "Mở", text: "Bản mới." },
    { title: "Thêm mới", text: "Gió về." },
  ];
  for (const approvals of [new Map<number, number>(), new Map([[0, 1]])]) {
    assert.throws(() =>
      reviewBatch(items, current, [true, true], approvals).prepare(
        volumes,
        "b",
        1,
      ),
    );
  }
  const approved = reviewBatch(items, current, [true, true], new Map([[0, 0]]));
  const result = approved.prepare(volumes, "b", 1);
  assert.deepEqual(result.chapters[0], { ...current[0], text: "Bản mới." });
  assert.equal(current[0]?.text, "Trời sáng.");
  assert.equal(result.chapters[1]?.volume, "b");
  assert.equal(result.at, 1);
  assert.equal(
    reviewBatch(items, current, [true, false], new Map([[0, 0]])).prepare(
      volumes,
      "c",
      2,
    ).at,
    0,
  );
  const split = [...items, { title: "Khác", text: "Trời sáng." }];
  assert.throws(() =>
    reviewBatch(
      split,
      current,
      [true, true, true],
      new Map([
        [0, 0],
        [2, 0],
      ]),
    ).prepare(volumes, "b", 1),
  );
});
