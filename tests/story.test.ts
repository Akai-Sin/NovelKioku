import { transfer, slotBytes } from "../src/lib/story-transfer.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  publicationFields,
  story,
  storyId,
  listings,
} from "../src/lib/story.ts";
import { boundaryRule } from "./support/architecture-boundaries.ts";

test("publication validates the complete UTF-8 document without altering Vietnamese text", () => {
  const chapter = {
    title: "Gió",
    text: "\ufeffMưa a\u0306\u0301\r\n   cuối. ",
  };
  const data = {
    title: "Đêm",
    summary: "",
    chapters: [chapter],
    visible: true,
  };
  assert.deepEqual(story(data), data);
  for (const change of [
    { author: "another" },
    { title: " " },
    { visible: "true" },
    { chapters: [] },
    { chapters: [{ ...chapter, text: " " }] },
    { chapters: [{ ...chapter, text: "\ud800" }] },
    { chapters: [{ ...chapter, original: "blocked" }] },
  ])
    assert.equal(story({ ...data, ...change }), undefined);
  const large = {
    ...data,
    chapters: [
      ...Array.from({ length: 300 }, () => chapter),
      { ...chapter, text: "ơ".repeat(300000) },
    ],
  };
  assert.deepEqual(story(large), large);
  assert.equal(
    listings([{ id: 10001, title: "Dài", count: 301, visible: true }])[0]
      ?.count,
    301,
  );
  assert.ok(storyId(10001));
  assert.ok(!storyId(1001) && !storyId("10001"));
  assert.deepEqual(
    listings([
      { id: 10001, title: "Gió", count: 1, visible: true, owner: "discard" },
    ]),
    [{ id: 10001, title: "Gió", count: 1, visible: true }],
  );
});
test("member story UI cannot import storage or verification internals", () => {
  for (const spec of [
    "@/infrastructure/r2/client.ts",
    "@/infrastructure/postgres/stories.ts",
    "@/infrastructure/postgres/envelope.ts",
  ]) {
    assert.ok(boundaryRule("src/app/(catalog)/author.tsx", spec));
    assert.equal(
      boundaryRule("src/infrastructure/publication.ts", spec),
      undefined,
    );
  }
});

test("publication accepts the editor fields in any order and rejects extra owner fields", () => {
  const fields = {
    action: "publish",
    account: "reader_one",
    request: "example",
    base: null,
    book: null,
    content: {},
    rights: true,
  };
  assert.ok(publicationFields(fields));
  assert.ok(
    publicationFields(Object.fromEntries(Object.entries(fields).reverse())),
  );
  assert.ok(!publicationFields({ ...fields, owner: "other" }));
  assert.ok(!publicationFields({ ...fields, action: "edit" }));
  assert.ok(!publicationFields({ action: "publish" }));
});

test("story transfer preserves split Unicode, old documents and large catalogs", async () => {
  const entry = { title: "Mưa", text: "Gió" };
  const input = {
    title: "Truyện",
    summary: "",
    visible: true,
    chapters: [entry],
  };
  assert.deepEqual(await Array.fromAsync(transfer(input)), [input]);
  const exact = {
    ...input,
    chapters: [
      {
        ...entry,
        text: "a".repeat(
          slotBytes -
            Buffer.byteLength(JSON.stringify(input)) +
            Buffer.byteLength(entry.text),
        ),
      },
    ],
  };
  assert.equal((await Array.fromAsync(transfer(exact))).length, 1);
  const data = {
    ...input,
    chapters: [{ ...entry, text: "🌿 Nắng nhẹ\r\n".repeat(310000) }],
  };
  const blocks = await Array.fromAsync(transfer(data));
  const reordered = {
    chapters: data.chapters.map(({ title, text }) => ({ text, title })),
    visible: true,
    summary: data.summary,
    title: data.title,
  };
  const retry = await Array.fromAsync(transfer(reordered));
  assert.equal(retry.length, blocks.length);
  assert.ok(JSON.stringify(retry) === JSON.stringify(blocks));
  const parts = blocks.flatMap((item) =>
    "part" in item ? [Buffer.from(item.part, "base64")] : [],
  );
  assert.ok(parts.length > 20);
  assert.equal(Buffer.concat(parts).toString("utf8"), JSON.stringify(data));
  assert.equal(
    listings(
      Array.from({ length: 150 }, (_, i) => ({
        id: 10001 + i,
        title: "Mưa",
        count: 301,
        visible: true,
      })),
    ).length,
    150,
  );
});

test("story discovery fields are optional, bounded and stable on replay", () => {
  const data = {
    title: "Đêm",
    summary: "",
    visible: false,
    chapters: [{ title: "Gió", text: "Gió về." }],
  };
  const meta = {
    writer: "Người kể",
    genres: ["Học đường", "Đời thường"],
    status: "Đang tiến hành",
  };
  assert.equal(
    story({ ...data, discovery: { ...meta, status: "Đang ra" } })?.discovery
      ?.status,
    "Đang tiến hành",
  );
  assert.deepEqual(story({ ...data, discovery: meta })?.discovery?.genres, [
    "Học đường",
    "Đời thường",
  ]);
  for (const change of [
    { genres: ["Khác", "Khác"] },
    { genres: [""] },
    { genres: ["Mưa", " mưa "] },
    { status: "Lạ" },
    { writer: "a".repeat(121) },
    { owner: "x" },
  ])
    assert.equal(
      story({ ...data, discovery: { ...meta, ...change } }),
      undefined,
    );
  assert.deepEqual(
    listings([
      { id: 10001, title: "Gió", visible: true, count: 1, discovery: null },
    ]),
    [{ id: 10001, title: "Gió", visible: true, count: 1 }],
  );
});
