import test from "node:test";
import assert from "node:assert/strict";
import { validView, validSeen, isNewChapter } from "../src/lib/personal.ts";
const version = "6e831e7b-9c06-4acc-a055-88288d599539";
const notice = {
  book: 10001,
  version,
  count: 4,
  ranges: [
    [1, 1],
    [4, 5],
    [10000, 10000],
  ],
};
const data = { revision: 1, favorites: [10001], collections: [] };
test("Favorite notices validate exact ordered ranges and preserve gaps", () => {
  const view: unknown = { reader: null, data, notices: [notice] };
  assert.ok(validView(view));
  for (let i = 1; i <= 10000; i++)
    assert.equal(
      isNewChapter(view.notices?.[0], i),
      [1, 4, 5, 10000].includes(i),
    );
  assert.equal(isNewChapter(undefined, 1), false);
});
test("Invalid notice and seen payloads fail closed", () => {
  for (const change of [
    { book: 10002 },
    { version: "x" },
    { count: 3 },
    { ranges: [[0, 3]] },
    {
      ranges: [
        [1, 2],
        [2, 3],
      ],
    },
    { ranges: [[2, 1]] },
  ])
    assert.equal(
      validView({ reader: null, data, notices: [{ ...notice, ...change }] }),
      false,
    );
  assert.equal(
    validView({ reader: null, data, notices: [notice, notice] }),
    false,
  );
  const seen = { book: 10001, version, revision: 1 };
  assert.ok(validSeen(seen));
  for (const change of [
    { revision: -1 },
    { revision: 1.2 },
    { book: 1001 },
    { version: "" },
    { subject: "someone" },
  ])
    assert.equal(validSeen({ ...seen, ...change }), false);
});
