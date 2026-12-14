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
    { chapters: Array(31).fill(chapter) },
    { chapters: [{ ...chapter, text: "ơ".repeat(132000) }] },
    { chapters: [{ ...chapter, text: "\ud800" }] },
    { chapters: [{ ...chapter, original: "blocked" }] },
  ])
    assert.equal(story({ ...data, ...change }), undefined);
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
