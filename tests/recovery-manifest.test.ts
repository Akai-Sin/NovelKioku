import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { ChapterService } from "../src/modules/storage/chapter-service.ts";
import { parseRecoveryManifest, verifyRecoveryManifest } from "../src/modules/storage/recovery-manifest.ts";
import { MemoryMetadata, MemoryContent } from "./support/storage-prototype.ts";

async function fixture() {
  const metadata = new MemoryMetadata();
  const content = new MemoryContent();
  const service = new ChapterService(metadata, content);
  const first = await service.publish("owner-1", "chapter-1", null, "Bản dịch giả lập: ký ức.");
  const latest = await service.publish("owner-1", "chapter-1", first.id, "Phiên bản thử thứ hai.");
  const chapter = { chapterId: "chapter-1", currentRevisionId: latest.id, revisions: [first, latest] };
  const manifest = { version: 1, chapters: [chapter] };
  return { manifest, chapter, content, first, latest };
}

test("portable manifest round trip verifies every immutable committed revision", async () => {
  const { manifest, content, first, latest } = await fixture();
  const parsed: unknown = JSON.parse(JSON.stringify(manifest));
  assert.deepEqual(parseRecoveryManifest(parsed), manifest);
  const writes = content.writes;
  assert.deepEqual(await verifyRecoveryManifest(parsed, content), { chapters: 1, revisions: 2, bytes: first.byteLength + latest.byteLength });
  assert.equal(content.writes, writes);
});

test("unsupported version and unexpected content fields fail before object reads", async () => {
  const { manifest, content } = await fixture();
  const reads = content.reads;
  await assert.rejects(verifyRecoveryManifest({ ...manifest, version: 2 }, content), /INVALID_RECOVERY_MANIFEST/);
  await assert.rejects(verifyRecoveryManifest({ ...manifest, originalText: "Dữ liệu giả" }, content), /INVALID_RECOVERY_MANIFEST/);
  assert.equal(content.reads, reads);
});

test("duplicate chapters or revision IDs and dangling current pointers are rejected", async () => {
  const { chapter: c, first } = await fixture();
  assert.throws(() => parseRecoveryManifest({ version: 1, chapters: [c, c] }), /INVALID_RECOVERY_MANIFEST/);
  assert.throws(() => parseRecoveryManifest({ version: 1, chapters: [{ ...c, revisions: [first, ...c.revisions] }] }), /INVALID_RECOVERY_MANIFEST/);
  assert.throws(() => parseRecoveryManifest({ version: 1, chapters: [{ ...c, currentRevisionId: "00000000-0000-4000-8000-000000000000" }] }), /INVALID_RECOVERY_MANIFEST/);
});

test("unsafe object keys and invalid byte lengths are rejected before access", async () => {
  const { chapter: c, content, first: r, latest } = await fixture();
  const reads = content.reads;
  for (const bad of [{ ...r, objectKey: "../secret" }, { ...r, byteLength: -1 }, { ...r, byteLength: 2097153 }, { ...r, sha256: "bad" }]) {
    await assert.rejects(verifyRecoveryManifest({ version: 1, chapters: [{ ...c, revisions: [bad, latest] }] }, content), /INVALID_RECOVERY_MANIFEST/);
  }
  assert.equal(content.reads, reads);
});

test("missing historical object prevents recovery even when the current revision exists", async () => {
  const { manifest, content, first } = await fixture();
  content.objects.delete(first.objectKey);
  await assert.rejects(verifyRecoveryManifest(manifest, content), /RECOVERY_CONTENT_INTEGRITY/);
});

test("tampered object prevents recovery", async () => {
  const { manifest, content, latest } = await fixture();
  const body = content.objects.get(latest.objectKey);
  assert.ok(body);
  const firstByte = body[0];
  assert.notEqual(firstByte, undefined);
  if (firstByte === undefined) throw new Error("Fixture body is empty");
  body[0] = firstByte ^ 1;
  await assert.rejects(verifyRecoveryManifest(manifest, content), /RECOVERY_CONTENT_INTEGRITY/);
});

test("invalid UTF-8 fails even with matching digest and length", async () => {
  const { chapter: c, content, first, latest } = await fixture();
  const bytes = new Uint8Array([0xff]);
  content.objects.set(latest.objectKey, bytes);
  const bad = { ...latest, byteLength: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
  await assert.rejects(verifyRecoveryManifest({ version: 1, chapters: [{ ...c, revisions: [first, bad] }] }, content), /RECOVERY_INVALID_UTF8/);
});
