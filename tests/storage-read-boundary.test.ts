import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { ChapterContentPort, RevisionRef } from "../src/modules/storage/contracts.ts";
import { ChapterService } from "../src/modules/storage/chapter-service.ts";
import { verifyRecoveryManifest } from "../src/modules/storage/recovery-manifest.ts";
import { MemoryContent, MemoryMetadata } from "./support/storage-prototype.ts";

test("publication verification and chapter reads forward the exact validated byte limit", async () => {
  const metadata = new MemoryMetadata();
  const storage = new MemoryContent();
  const reads: { key: string; maxBytes: number }[] = [];
  const content: ChapterContentPort = {
    putImmutable: storage.putImmutable.bind(storage),
    async get(key, maxBytes) {
      reads.push({ key, maxBytes });
      return storage.get(key, maxBytes);
    },
  };
  const service = new ChapterService(metadata, content);
  const text = "Bản dịch thử: tiếng Việt.";
  const revision = await service.publish("owner-1", "chapter-1", null, text, "req-1");
  assert.equal(await service.read("owner-1", "chapter-1"), text);
  const limit = { key: revision.objectKey, maxBytes: Buffer.byteLength(text, "utf8") };
  assert.deepEqual(reads, [limit, limit]);
});

test("memory adapter refuses oversized reads before copying and accepts empty objects", async () => {
  const content = new MemoryContent();
  await content.putImmutable("empty", new Uint8Array());
  await content.putImmutable("full", new Uint8Array([1, 2]));
  assert.deepEqual(await content.get("empty", 0), new Uint8Array());
  assert.equal(await content.get("missing", 0), null);
  await assert.rejects(content.get("full", 1), /CONTENT_READ_LIMIT/);
  for (const limit of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(content.get("full", limit), /INVALID_CONTENT_READ_LIMIT/);
  }
  const exact = await content.get("full", 2);
  assert.ok(exact);
  exact[0] = 0;
  assert.deepEqual(await content.get("full", 2), new Uint8Array([1, 2]));
});

test("oversized publication readback cannot commit a revision", async () => {
  const metadata = new MemoryMetadata();
  const storage = new MemoryContent();
  const content: ChapterContentPort = {
    async putImmutable(key, bytes) {
      const oversized = new Uint8Array(bytes.length + 1);
      oversized.set(bytes);
      await storage.putImmutable(key, oversized);
    },
    get: storage.get.bind(storage),
  };
  const service = new ChapterService(metadata, content);
  await assert.rejects(service.publish("owner-1", "chapter-1", null, "Bản thử", "req-1"), /CONTENT_READ_LIMIT/);
  assert.equal(metadata.history.length, 0);
  const head = await metadata.getHead("owner-1", "chapter-1");
  assert.ok(head);
  assert.equal(head.current, null);
});

test("recovery forwards individual byte limits and stops at the first oversized object", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const nextId = "00000000-0000-4000-8000-000000000002";
  const body = new TextEncoder().encode("Bản thử");
  const first: RevisionRef = { id, objectKey: "revisions/" + id, byteLength: body.length,
    sha256: createHash("sha256").update(body).digest("hex"), format: "text/plain; charset=utf-8" };
  const second: RevisionRef = { ...first, id: nextId, objectKey: "revisions/" + nextId };
  const manifest = { version: 1, chapters: [{ chapterId: "chapter-1", currentRevisionId: nextId, revisions: [first, second] }] };
  const storage = new MemoryContent();
  await storage.putImmutable(first.objectKey, new Uint8Array(body.length + 1));
  await storage.putImmutable(second.objectKey, body);
  const calls: { key: string; maxBytes: number }[] = [];
  await assert.rejects(verifyRecoveryManifest(manifest, {
    async get(key, maxBytes) {
      calls.push({ key, maxBytes });
      return storage.get(key, maxBytes);
    },
  }), /CONTENT_READ_LIMIT/);
  assert.deepEqual(calls, [{ key: first.objectKey, maxBytes: first.byteLength }]);
});

test("service still rejects an adapter that violates the bounded read contract", async () => {
  const metadata = new MemoryMetadata();
  const storage = new MemoryContent();
  const normal = new ChapterService(metadata, storage);
  const revision = await normal.publish("owner-1", "chapter-1", null, "Bản thử", "req-1");
  const broken = new ChapterService(metadata, {
    putImmutable: storage.putImmutable.bind(storage),
    async get() { return new Uint8Array(revision.byteLength + 1); },
  });
  await assert.rejects(broken.read("owner-1", "chapter-1"), /CONTENT_INTEGRITY/);
});
