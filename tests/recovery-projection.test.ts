import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { project, rowCap, verifyBound } from "./support/recovery-projection.ts";
import { encodeRecoveryManifest } from "../src/modules/storage/recovery-manifest.ts";

const owner = randomUUID();
const chapter = randomUUID();
function revision() {
  const id = randomUUID();
  return { id, objectKey: "revisions/" + id, byteLength: 5, sha256: "a".repeat(64), format: "text/plain; charset=utf-8" };
}
const a = revision(), b = revision();
const first = { owner, chapter, head: b.id, parent: null, sequence: 1, ref: a };
const last = { ...first, parent: a.id, sequence: 2, ref: b };

test("PostgreSQL projection rejects incomplete, reordered and foreign lineage", () => {
  assert.equal(project(owner, [first, last]).chapters[0]?.revisions.length, 2);
  for (const rows of [[first], [last, first], [first, { ...last, owner: randomUUID() }],
    [first, { ...last, sequence: 3 }], [first, { ...last, parent: null }],
    [first, { ...last, head: a.id }], [first, { ...last, ref: null }],
    [{ ...first, head: null }], Array(rowCap + 1).fill(first)]) {
    assert.throws(() => project(owner, rows), /INVALID_SNAPSHOT/);
  }
});

test("well-formed V1 substitutions and omissions fail before any object lookup", async () => {
  const trusted = project(owner, [first, last]);
  const content = { async get(): Promise<never> { throw new Error("UNEXPECTED_IO"); } };
  for (const revisions of [[revision(), b], [b], [{ ...a, sha256: "b".repeat(64) }, b]]) {
    const bytes = encodeRecoveryManifest({ version: 1, chapters: [{ chapterId: chapter,
      currentRevisionId: b.id, revisions }] });
    await assert.rejects(verifyBound(bytes, trusted, content, { maxObjectReads: 2, maxContentBytes: 10 }),
      /SNAPSHOT_MISMATCH/);
  }
});
