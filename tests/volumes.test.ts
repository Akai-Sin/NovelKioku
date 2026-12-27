import assert from "node:assert/strict";
import test from "node:test";
import { story } from "../src/lib/story.ts";
import {
  chapterKey,
  identify,
  arrange,
  resolveChapter,
  groups,
} from "../src/lib/volumes.ts";
import { transfer } from "../src/lib/story-transfer.ts";
const a = { id: "b4456f2e-b2ba-4800-9e73-991cb9b70bc6", title: "Quyển một" };
const b = { id: "d161e04d-f4d2-4d4b-9261-a851ff42c372", title: "Ngoại truyện" };
const legacy = {
  title: "Nắng",
  summary: "",
  visible: true,
  chapters: [
    { title: "Mưa", text: "Mưa rơi." },
    { title: "Gió", text: "Sáng rồi." },
  ],
};
test("legacy stories round-trip unchanged and old marks follow renamed, moved chapters", async () => {
  assert.deepEqual(story(legacy), legacy);
  const key = chapterKey("Mưa", "Mưa rơi.");
  const chapters = identify(legacy.chapters);
  const moved = arrange(
    chapters.map((c, i) => ({
      ...c,
      volume: i ? b.id : a.id,
      title: "Tên mới",
    })),
    [b, a],
  );
  assert.equal(resolveChapter(moved, 1, key), 2);
  assert.equal(resolveChapter(moved.slice(0, 1), 1, key), 0);
  assert.equal(resolveChapter(moved, 1), 1);
  const grouped = { ...legacy, chapters: moved, volumes: [b, a] };
  assert.deepEqual(story(grouped), grouped);
  for await (const value of transfer(grouped)) assert.deepEqual(value, grouped);
  const inserted = identify([
    { title: "Dẫn nhập", text: "Trời sáng." },
    ...moved,
  ]);
  assert.equal(resolveChapter(inserted, 2, key), 3);
  const large = {
    ...grouped,
    chapters: moved.map((c) => ({ ...c, text: "Mưa. ".repeat(30000) })),
  };
  const chunks: Buffer[] = [];
  for await (const item of transfer(large)) {
    if ("part" in item) chunks.push(Buffer.from(item.part, "base64"));
  }
  assert.ok(chunks.length > 1);
  assert.deepEqual(story(JSON.parse(Buffer.concat(chunks).toString())), large);
  const detached = arrange(moved, [a]);
  assert.equal(detached.length, 2);
  assert.equal(detached[1]?.volume, undefined);
  assert.deepEqual(
    groups(detached, [a]).map((g) => g.start),
    [0, 1],
  );
  assert.equal(resolveChapter(detached, 2, key), 1);
  assert.equal(
    new Set(identify([...legacy.chapters, ...legacy.chapters]).map((c) => c.id))
      .size,
    4,
  );
});
test("reject malformed identities, orphan assignments and out-of-order volumes", () => {
  const chapters = identify(legacy.chapters).map((c, i) => ({
    ...c,
    volume: i ? b.id : a.id,
  }));
  for (const volumes of [
    [a, a],
    [a],
    [b, a],
    [{ ...a, title: " " }, b],
    [{ ...a, id: "bad" }, b],
    null,
  ])
    assert.equal(story({ ...legacy, chapters, volumes }), undefined);
  for (const id of [-1, 0.5, "1", 4294967296, chapters[1]?.id]) {
    assert.equal(
      story({
        ...legacy,
        volumes: [a, b],
        chapters: [{ ...chapters[0], id }, chapters[1]],
      }),
      undefined,
    );
  }
});
