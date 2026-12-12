import test from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChapterService } from "../src/modules/storage/chapter-service.ts";
import { decodeRecoveryManifest, encodeRecoveryManifest, verifyRecoveryManifest } from "../src/modules/storage/recovery-manifest.ts";
import { DurableMetadata } from "./support/durable-metadata.ts";
import { MemoryContent } from "./support/storage-prototype.ts";

function fixture(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), "novelkioku-snapshot-"));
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
  return { metadata, content, open, service: new ChapterService(metadata, content) };
}

test("portable snapshot captures committed history and current pointer after reopening metadata", async (t) => {
  const { metadata, content, open, service } = fixture(t);
  const first = await service.publish("owner-1", "chapter-1", null, "Bản dịch thử một", "req-1");
  const second = await service.publish("owner-1", "chapter-1", first.id, "Bản dịch thử hai", "req-2");
  metadata.close();
  const reopened = open();
  const snapshot = reopened.snapshot("owner-1");
  const chapter = snapshot.chapters[0];
  assert.ok(chapter);
  assert.equal(chapter.currentRevisionId, second.id);
  assert.deepEqual(new Set(chapter.revisions.map((r) => r.id)), new Set([first.id, second.id]));
  const bytes = encodeRecoveryManifest(snapshot);
  assert.deepEqual(decodeRecoveryManifest(bytes), snapshot);
  assert.deepEqual(await verifyRecoveryManifest(decodeRecoveryManifest(bytes), content), {
    chapters: 1, revisions: 2, bytes: first.byteLength + second.byteLength,
  });
});

test("snapshot excludes pending and terminal conflict reservations", async (t) => {
  const { metadata, content, service } = fixture(t);
  content.failAfterWrite = true;
  await assert.rejects(service.publish("owner-1", "chapter-1", null, "Bản cũ", "req-1"), /UPLOAD_RESPONSE_LOST/);
  assert.deepEqual(metadata.snapshot("owner-1"), {
    version: 1, chapters: [{ chapterId: "chapter-1", currentRevisionId: null, revisions: [] }],
  });
  content.failAfterWrite = false;
  const committed = await service.publish("owner-1", "chapter-1", null, "Bản mới", "req-2");
  await assert.rejects(service.publish("owner-1", "chapter-1", null, "Bản cũ", "req-1"), /REVISION_CONFLICT/);
  content.failAfterWrite = true;
  await assert.rejects(service.publish("owner-1", "chapter-1", committed.id, "Bản đang chờ", "req-3"), /UPLOAD_RESPONSE_LOST/);
  assert.equal(content.objects.size, 3);
  const snapshot = metadata.snapshot("owner-1");
  assert.deepEqual(snapshot.chapters, [{ chapterId: "chapter-1", currentRevisionId: committed.id, revisions: [committed] }]);
  assert.equal((await verifyRecoveryManifest(snapshot, content)).revisions, 1);
});

test("snapshot is scoped to one owner and preserves empty chapters", async (t) => {
  const { metadata, service } = fixture(t);
  metadata.seedChapter("owner-1", "chapter-2");
  metadata.seedChapter("owner-2", "chapter-1");
  const ours = await service.publish("owner-1", "chapter-1", null, "Bản một", "req-1");
  const theirs = await service.publish("owner-2", "chapter-1", null, "Bản hai", "req-1");
  const snapshot = metadata.snapshot("owner-1");
  assert.deepEqual(snapshot.chapters, [
    { chapterId: "chapter-1", currentRevisionId: ours.id, revisions: [ours] },
    { chapterId: "chapter-2", currentRevisionId: null, revisions: [] },
  ]);
  assert.equal(JSON.stringify(snapshot).includes(theirs.id), false);
  assert.deepEqual(metadata.snapshot("stranger"), { version: 1, chapters: [] });
});

test("a captured snapshot is independent of subsequent publication and verifies retained objects", async (t) => {
  const { metadata, content, open, service } = fixture(t);
  const first = await service.publish("owner-1", "chapter-1", null, "Bản đầu", "req-1");
  const snapshot = metadata.snapshot("owner-1");
  const bytes = encodeRecoveryManifest(snapshot);
  const other = open();
  const second = await new ChapterService(other, content).publish("owner-1", "chapter-1", first.id, "Bản sau", "req-2");
  assert.deepEqual(decodeRecoveryManifest(bytes), snapshot);
  assert.equal(snapshot.chapters[0]?.currentRevisionId, first.id);
  assert.equal(other.snapshot("owner-1").chapters[0]?.currentRevisionId, second.id);
  assert.deepEqual(await verifyRecoveryManifest(snapshot, content), { chapters: 1, revisions: 1, bytes: first.byteLength });
  content.objects.delete(first.objectKey);
  await assert.rejects(verifyRecoveryManifest(snapshot, content), /RECOVERY_CONTENT_INTEGRITY/);
});

test("encoder rejects invalid or unexpected metadata rather than exporting it", () => {
  assert.throws(() => encodeRecoveryManifest({ version: 2, chapters: [] }), /INVALID_RECOVERY_MANIFEST/);
  assert.throws(() => encodeRecoveryManifest({ version: 1, chapters: [], content: "Dữ liệu giả" }), /INVALID_RECOVERY_MANIFEST/);
  assert.deepEqual(decodeRecoveryManifest(encodeRecoveryManifest({ version: 1, chapters: [] })), { version: 1, chapters: [] });
});
