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
  assert.equal(conflicts(chapters, []), "");
  assert.deepEqual(splitChapters("Đêm yên.", "Chương 1"), [
    { title: "Chương 1", text: "Đêm yên." },
  ]);
});
test("import stops on missing body, invalid text, repeated title or repeated content", () => {
  const chapters = splitChapters("Chương 1\nMưa.", "Chương 1");
  assert.ok(conflicts(splitChapters("Chương 2\n", "Chương 1"), []));
  assert.ok(conflicts([{ title: "chương 1", text: "Gió." }], chapters));
  assert.ok(conflicts([{ title: "Khác", text: " Mưa. " }], chapters));
  assert.throws(() => splitChapters("\u0000", "Chương 1"));
  assert.throws(() => splitChapters("\u3042", "Chương 1"));
});
