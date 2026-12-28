import assert from "node:assert/strict";
import test from "node:test";
import { batchEdit } from "../src/lib/batch-edit.ts";
import { keyOf, resolveChapter } from "../src/lib/volumes.ts";

const volumes = [
  { id: "a", title: "Mưa" },
  { id: "b", title: "Nắng" },
];
const chapters = ["Chương 1: Sáng", "Trưa", "Chiều", "Tối"].map((title, i) => ({
  title,
  text: "Mẫu " + i,
  volume: i < 2 ? "a" : "b",
}));

test("Batch rejects invalid selection, target, numbering and invalid titles atomically", () => {
  for (const edit of [
    { kind: "move", value: "x" },
    { kind: "number", value: "-1" },
    { kind: "number", value: "1.5" },
    { kind: "number", value: String(Number.MAX_SAFE_INTEGER) },
    { kind: "prefix", value: "x".repeat(120) },
    { kind: "suffix", value: "\0" },
    { kind: "replace", value: "", find: "" },
    { kind: "replace", value: "", find: "Trưa" },
  ] as const)
    assert.equal(
      typeof batchEdit(chapters, volumes, new Set([0, 1]), edit),
      "string",
    );
  for (const indexes of [[], [-1], [4], [1.2]])
    assert.equal(
      typeof batchEdit(chapters, volumes, new Set(indexes), {
        kind: "suffix",
        value: "!",
      }),
      "string",
    );
});

test("Batch renames literal titles, keeps legacy reading keys and reports indirect moves", () => {
  const initial = chapters[0];
  assert.ok(initial);
  const original = structuredClone(chapters);
  const first = batchEdit(chapters, volumes, new Set([2, 0]), {
    kind: "number",
    value: "7",
  });
  if (typeof first === "string") assert.fail(first);
  assert.deepEqual(
    first.chapters.map((c) => c.title),
    ["Chương 7: Sáng", "Trưa", "Chương 8: Chiều", "Tối"],
  );
  const second = batchEdit(first.chapters, volumes, new Set([0]), {
    kind: "move",
    value: "b",
  });
  if (typeof second === "string") assert.fail(second);
  assert.deepEqual(
    second.changes.map((c) => [c.from, c.to]),
    [
      [1, 2],
      [2, 1],
    ],
  );
  assert.equal(resolveChapter(second.chapters, 1, keyOf(initial)), 2);
  assert.deepEqual(
    second.chapters.map((c) => c.text),
    ["Mẫu 1", "Mẫu 0", "Mẫu 2", "Mẫu 3"],
  );
  const last = batchEdit(second.chapters, volumes, new Set([0]), {
    kind: "replace",
    find: "Trưa",
    value: "$&",
  });
  if (typeof last === "string") assert.fail(last);
  assert.equal(last.chapters[0]?.title, "$&");
  assert.deepEqual(chapters, original);
});

test("Large batch moves and affixes retain order and exact selection", () => {
  for (const n of [1000, 10000]) {
    const list = Array.from({ length: n }, (_, id) => ({
      id,
      title: "Mưa " + id,
      text: "Gió",
      volume: "a",
    }));
    const selected = new Set(list.flatMap((_, i) => (i % 2 ? [] : [i])));
    for (const kind of ["prefix", "suffix", "move"] as const) {
      const result = batchEdit(list, volumes, selected, {
        kind,
        value: kind === "move" ? "" : "!",
      });
      if (typeof result === "string") assert.fail(result);
      assert.equal(result.changes.length, kind === "move" ? n : n / 2);
      assert.equal(
        result.chapters[0]?.title,
        kind === "prefix" ? "!Mưa 0" : kind === "suffix" ? "Mưa 0!" : "Mưa 1",
      );
      assert.equal(result.chapters.at(-1)?.id, kind === "move" ? n - 2 : n - 1);
    }
  }
});

test("Replace or remove only a matching title affix", () => {
  for (const kind of ["prefix", "suffix"] as const) {
    const result = batchEdit(chapters, volumes, new Set([0, 1]), {
      kind,
      find: kind === "prefix" ? "Chương 1: " : " Sáng",
      value: "",
    });
    if (typeof result === "string") assert.fail(result);
    assert.equal(result.changes.length, 1);
    assert.equal(
      result.chapters[0]?.title,
      kind === "prefix" ? "Sáng" : "Chương 1:",
    );
  }
});
