import test from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChapterService } from "../src/modules/storage/chapter-service.ts";
import { DurableMetadata } from "./support/durable-metadata.ts";
import { MemoryContent } from "./support/storage-prototype.ts";

function fixture(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), "novelkioku-durability-"));
  const path = join(directory, "metadata.sqlite");
  const opened: DurableMetadata[] = [];
  function open() {
    const metadata = new DurableMetadata(path);
    opened.push(metadata);
    return metadata;
  }
  t.after(() => {
    for (const metadata of opened) metadata.close();
    rmSync(directory, { recursive: true, force: true });
  });
  const metadata = open();
  metadata.seedChapter("owner-1", "chapter-1");
  const content = new MemoryContent();
  return { metadata, content, open };
}

test("a pending reservation survives closing and reopening metadata after a lost upload response", async (t) => {
  const { metadata, content, open } = fixture(t);
  content.failAfterWrite = true;
  await assert.rejects(new ChapterService(metadata, content).publish("owner-1", "chapter-1", null, "Bản thử", "req-1"), /UPLOAD_RESPONSE_LOST/);
  const key = [...content.objects.keys()][0];
  assert.ok(key);
  metadata.close();
  const reopened = open();
  content.failAfterWrite = false;
  const revision = await new ChapterService(reopened, content).publish("owner-1", "chapter-1", null, "Bản thử", "req-1");
  assert.equal(revision.objectKey, key);
  assert.equal(content.objects.size, 1);
  assert.equal(reopened.committedCount("owner-1", "chapter-1"), 1);
});

test("rollback after pointer and request updates preserves the pending reservation across reopen", async (t) => {
  const { metadata, content, open } = fixture(t);
  metadata.failBeforeCommit = true;
  await assert.rejects(new ChapterService(metadata, content).publish("owner-1", "chapter-1", null, "Bản thử", "req-1"), /METADATA_UNAVAILABLE/);
  const key = [...content.objects.keys()][0];
  assert.ok(key);
  metadata.close();
  const reopened = open();
  assert.equal((await reopened.getHead("owner-1", "chapter-1"))?.current, null);
  assert.equal(reopened.committedCount("owner-1", "chapter-1"), 0);
  const result = await new ChapterService(reopened, content).publish("owner-1", "chapter-1", null, "Bản thử", "req-1");
  assert.equal(result.objectKey, key);
  assert.equal(reopened.committedCount("owner-1", "chapter-1"), 1);
  assert.equal((await reopened.getHead("owner-1", "chapter-1"))?.current?.id, result.id);
});

test("a committed request replays after reopen and a later publication without another object operation", async (t) => {
  const { metadata, content, open } = fixture(t);
  metadata.failAfterCommit = true;
  await assert.rejects(new ChapterService(metadata, content).publish("owner-1", "chapter-1", null, "Bản một", "req-1"), /RESPONSE_LOST/);
  metadata.close();
  const reopened = open();
  const first = (await reopened.getHead("owner-1", "chapter-1"))?.current;
  assert.ok(first);
  const service = new ChapterService(reopened, content);
  const second = await service.publish("owner-1", "chapter-1", first.id, "Bản hai", "req-2");
  const operations = { reads: content.reads, writes: content.writes };
  assert.deepEqual(await service.publish("owner-1", "chapter-1", null, "Bản một", "req-1"), first);
  assert.deepEqual({ reads: content.reads, writes: content.writes }, operations);
  assert.equal((await reopened.getHead("owner-1", "chapter-1"))?.current?.id, second.id);
  assert.equal(reopened.committedCount("owner-1", "chapter-1"), 2);
  await assert.rejects(service.publish("owner-1", "chapter-1", null, "Bản khác", "req-1"), /IDEMPOTENCY_MISMATCH/);
  assert.equal(content.writes, operations.writes);
});

test("two metadata connections share one committed revision for the same request", async (t) => {
  const { metadata, content, open } = fixture(t);
  const other = open();
  const [a, b] = await Promise.all([
    new ChapterService(metadata, content).publish("owner-1", "chapter-1", null, "Bản thử", "req-1"),
    new ChapterService(other, content).publish("owner-1", "chapter-1", null, "Bản thử", "req-1"),
  ]);
  assert.deepEqual(a, b);
  assert.equal(other.committedCount("owner-1", "chapter-1"), 1);
  assert.equal(content.objects.size, 1);
});

test("a conflicting pending request stays terminal across connections and reopen", async (t) => {
  const { metadata, content, open } = fixture(t);
  content.failAfterWrite = true;
  await assert.rejects(new ChapterService(metadata, content).publish("owner-1", "chapter-1", null, "Bản cũ", "req-1"), /UPLOAD_RESPONSE_LOST/);
  content.failAfterWrite = false;
  const other = open();
  const latest = await new ChapterService(other, content).publish("owner-1", "chapter-1", null, "Bản mới", "req-2");
  await assert.rejects(new ChapterService(metadata, content).publish("owner-1", "chapter-1", null, "Bản cũ", "req-1"), /REVISION_CONFLICT/);
  metadata.close();
  other.close();
  const reopened = open();
  const writes = content.writes;
  await assert.rejects(new ChapterService(reopened, content).publish("owner-1", "chapter-1", null, "Bản cũ", "req-1"), /REVISION_CONFLICT/);
  assert.equal(content.writes, writes);
  assert.equal(content.objects.size, 2);
  assert.equal(reopened.committedCount("owner-1", "chapter-1"), 1);
  assert.equal((await reopened.getHead("owner-1", "chapter-1"))?.current?.id, latest.id);
});

test("request identity is scoped by owner and chapter on disk", async (t) => {
  const { metadata, content, open } = fixture(t);
  metadata.seedChapter("owner-1", "chapter-2");
  metadata.seedChapter("owner-2", "chapter-1");
  const service = new ChapterService(metadata, content);
  const a = await service.publish("owner-1", "chapter-1", null, "Bản một", "same-id");
  const b = await service.publish("owner-1", "chapter-2", null, "Bản hai", "same-id");
  const c = await service.publish("owner-2", "chapter-1", null, "Bản ba", "same-id");
  assert.equal(new Set([a.id, b.id, c.id]).size, 3);
  metadata.close();
  const reopened = new ChapterService(open(), content);
  assert.equal(await reopened.read("owner-1", "chapter-1"), "Bản một");
  assert.equal(await reopened.read("owner-1", "chapter-2"), "Bản hai");
  assert.equal(await reopened.read("owner-2", "chapter-1"), "Bản ba");
  const counts = { reads: content.reads, writes: content.writes };
  await assert.rejects(reopened.read("stranger", "chapter-1"), /CHAPTER_NOT_FOUND/);
  await assert.rejects(reopened.publish("stranger", "chapter-1", null, "Bản một", "same-id"), /CHAPTER_NOT_FOUND/);
  assert.deepEqual({ reads: content.reads, writes: content.writes }, counts);
});
