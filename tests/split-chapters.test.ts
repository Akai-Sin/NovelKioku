import assert from "node:assert/strict";
import test from "node:test";
import { splitChapters, conflicts } from "../src/lib/split-chapters.ts";

test("Vietnamese headings preserve spacing and do not lose introductory text", () => {
  const chapters = splitChapters(
    "Tựa sách\r\n## Chương 1: Mưa\r\n  Mưa.\r\n\r\nNắng.\r\nHỒI II — Gió\r\nLá rơi.",
    "Chương 1",
  );
  assert.deepEqual(chapters, [
    { title: "Lời dẫn", text: "Tựa sách" },
    { title: "Chương 1: Mưa", text: "  Mưa.\n\nNắng." },
    { title: "HỒI II — Gió", text: "Lá rơi." },
  ]);
  assert.equal(conflicts(chapters, []).size, 0);
  assert.deepEqual(splitChapters("Đêm yên.", "Chương 1"), [
    { title: "Chương 1", text: "Đêm yên." },
  ]);
});
test("import stops on missing body, invalid text, repeated title or repeated content", () => {
  const chapters = splitChapters("Chương 1\nMưa.", "Chương 1");
  assert.ok(conflicts(splitChapters("Chương 2\n", "Chương 1"), []).size);
  assert.ok(conflicts([{ title: "chương 1", text: "Gió." }], chapters).size);
  assert.ok(conflicts([{ title: "Khác", text: " Mưa. " }], chapters).size);
  assert.throws(() => splitChapters("\u0000", "Chương 1"));
  assert.throws(() => splitChapters("\u3042", "Chương 1"));
});

test("all normalized collisions are grouped by original source index", () => {
  const existing = [
    { title: "Gió", text: "Mưa rơi." },
    { title: "Đêm", text: "Nắng." },
  ];
  const incoming = [
    { title: "  GIÓ ".normalize("NFD"), text: "Nắng." },
    { title: "Khác", text: "MƯA   RƠI." },
    { title: "Gió", text: "Mưa rơi." },
  ];
  const found = conflicts(incoming, existing);
  assert.deepEqual([...found.keys()], [0, 1, 2]);
  assert.deepEqual(found.get(0)?.title.existing, [0]);
  assert.deepEqual(found.get(0)?.body.existing, [1]);
  assert.deepEqual(found.get(0)?.title.incoming, [0, 2]);
  assert.deepEqual(found.get(2)?.body.incoming, [1, 2]);
  assert.equal(found.get(0)?.target, undefined);
  assert.equal(
    conflicts(incoming, existing, [false, false, true]).get(2)?.target,
    0,
  );
  assert.equal(conflicts(incoming, existing, [false, false, true]).size, 1);
});
test("large duplicate groups share one index rather than materializing all pairs", () => {
  const rows = Array.from({ length: 10000 }, () => ({
    title: "Trùng",
    text: "Mưa.",
  }));
  const found = conflicts(rows, []);
  assert.equal(found.size, 10000);
  assert.equal(found.get(0)?.title.incoming.length, 10000);
  assert.equal(found.get(0)?.title, found.get(9999)?.title);
});
