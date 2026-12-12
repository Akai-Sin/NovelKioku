import test from "node:test";
import assert from "node:assert/strict";
import { ChapterService, MAX_CHAPTER_BYTES } from "../src/modules/storage/chapter-service.ts";
import { MemoryMetadata, MemoryContent } from "./support/storage-prototype.ts";

function fixture() {
  const metadata = new MemoryMetadata();
  const content = new MemoryContent();
  return { metadata, content, service: new ChapterService(metadata, content) };
}

test("Vietnamese UTF-8 round trip preserves exact text and separates metadata", async () => {
  const { metadata, content, service } = fixture();
  const body = "\uFEFFBuổi sáng yên bình.\r\n  Tiếng Việt: ă â ê ô ơ ư đ.\nDấu tổ hợp: a\u0301.\n";
  const revision = await service.publish("owner-1", "chapter-1", null, body);
  assert.equal(await service.read("owner-1", "chapter-1"), body);
  assert.equal(revision.byteLength, Buffer.byteLength(body, "utf8"));
  assert.equal(revision.sha256.length, 64);
  assert.deepEqual(Object.keys(revision).sort(), ["byteLength", "format", "id", "objectKey", "sha256"]);
  assert.equal(JSON.stringify(await metadata.getHead("owner-1", "chapter-1")).includes(body), false);
  assert.equal(content.objects.size, 1);
});

test("unauthorized access does not touch content adapter", async () => {
  const { content, service } = fixture();
  await assert.rejects(service.read("stranger", "chapter-1"), /CHAPTER_NOT_FOUND/);
  await assert.rejects(service.publish("stranger", "chapter-1", null, "Dữ liệu giả lập"), /CHAPTER_NOT_FOUND/);
  assert.equal(content.reads, 0);
  assert.equal(content.writes, 0);
});

test("failed upload and corrupted upload cannot publish metadata", async () => {
  const { metadata, content, service } = fixture();
  content.failWrite = true;
  await assert.rejects(service.publish("owner-1", "chapter-1", null, "Bản thử"), /UPLOAD_FAILED/);
  content.failWrite = false;
  content.corruptWrite = true;
  await assert.rejects(service.publish("owner-1", "chapter-1", null, "Bản thử"), /CONTENT_INTEGRITY/);
  assert.equal((await metadata.getHead("owner-1", "chapter-1")).current, null);
  assert.equal(metadata.history.length, 0);
});

test("missing or tampered stored content fails closed", async () => {
  const { content, service } = fixture();
  const revision = await service.publish("owner-1", "chapter-1", null, "Ký ức");
  const bytes = content.objects.get(revision.objectKey);
  bytes[0] ^= 1;
  await assert.rejects(service.read("owner-1", "chapter-1"), /CONTENT_INTEGRITY/);
  content.objects.delete(revision.objectKey);
  await assert.rejects(service.read("owner-1", "chapter-1"), /CONTENT_INTEGRITY/);
});

test("stale expected revision is rejected before writing; earlier body remains immutable", async () => {
  const { content, metadata, service } = fixture();
  const first = await service.publish("owner-1", "chapter-1", null, "Chương đầu");
  const next = await service.publish("owner-1", "chapter-1", first.id, "Chương sửa");
  assert.equal(metadata.history.length, 2);
  assert.equal(await service.read("owner-1", "chapter-1"), "Chương sửa");
  assert.equal(new TextDecoder().decode(content.objects.get(first.objectKey)), "Chương đầu");
  assert.notEqual(first.objectKey, next.objectKey);
  const writes = content.writes;
  await assert.rejects(service.publish("owner-1", "chapter-1", first.id, "Bản cũ"), /REVISION_CONFLICT/);
  assert.equal(content.writes, writes);
});

test("concurrent writers publish at most one revision from the same base", async () => {
  const { metadata, service } = fixture();
  const results = await Promise.allSettled([
    service.publish("owner-1", "chapter-1", null, "Bản A"),
    service.publish("owner-1", "chapter-1", null, "Bản B"),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const rejected = results.find((r) => r.status === "rejected");
  assert.match(rejected.reason.message, /REVISION_CONFLICT/);
  assert.equal(metadata.history.length, 1);
});

test("prototype rejects oversized UTF-8 and invalid surrogate input", async () => {
  const { content, service } = fixture();
  await assert.rejects(service.publish("owner-1", "chapter-1", null, "ệ".repeat(MAX_CHAPTER_BYTES)), /CONTENT_TOO_LARGE/);
  await assert.rejects(service.publish("owner-1", "chapter-1", null, "\uD800"), /INVALID_UNICODE/);
  assert.equal(content.writes, 0);
});
