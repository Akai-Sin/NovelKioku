import test from "node:test";
import assert from "node:assert/strict";
import type { ChapterMetadataPort, PublishRequest, RevisionRef } from "../src/modules/storage/contracts.ts";
import { ChapterService, MAX_CHAPTER_BYTES } from "../src/modules/storage/chapter-service.ts";
import { isRevisionRef, validatePublishResult } from "../src/modules/storage/revision-validation.ts";
import { MemoryMetadata, MemoryContent } from "./support/storage-prototype.ts";

const id = "00000000-0000-4000-8000-000000000001";
const otherId = "00000000-0000-4000-8000-000000000002";
const valid: RevisionRef = { id, objectKey: "revisions/" + id, byteLength: 1,
  sha256: "a".repeat(64), format: "text/plain; charset=utf-8" };

function adapter(base: MemoryMetadata, overrides: Partial<ChapterMetadataPort>): ChapterMetadataPort {
  return {
    getHead: base.getHead.bind(base),
    reservePublish: base.reservePublish.bind(base),
    finishPublish: base.finishPublish.bind(base),
    ...overrides,
  };
}

test("canonical revision validation rejects invalid keys, UUIDs, bounds, digest and extra fields", () => {
  assert.equal(isRevisionRef(valid), true);
  assert.equal(isRevisionRef({ ...valid, byteLength: 0 }), true);
  assert.equal(isRevisionRef({ ...valid, byteLength: MAX_CHAPTER_BYTES }), true);
  for (const value of [null, [], {}, { ...valid, id: "invalid" },
    { ...valid, objectKey: "revisions/" + otherId }, { ...valid, objectKey: "../secret" },
    { ...valid, byteLength: -1 }, { ...valid, byteLength: 1.5 },
    { ...valid, byteLength: MAX_CHAPTER_BYTES + 1 }, { ...valid, sha256: "A".repeat(64) },
    { ...valid, format: "text/html" }, { ...valid, extra: "unexpected" }]) {
    assert.equal(isRevisionRef(value), false);
  }
});

test("malformed current metadata blocks read and publish before object access", async () => {
  const base = new MemoryMetadata();
  const content = new MemoryContent();
  const service = new ChapterService(adapter(base, {
    async getHead(ownerId, chapterId) {
      return { ownerId, chapterId, current: { ...valid, objectKey: "../secret" } };
    },
  }), content);
  await assert.rejects(service.read("owner-1", "chapter-1"), /INVALID_STORAGE_METADATA/);
  await assert.rejects(service.publish("owner-1", "chapter-1", null, "Bản thử"), /INVALID_STORAGE_METADATA/);
  assert.equal(content.reads, 0);
  assert.equal(content.writes, 0);
});

test("reservation mismatches fail before object reads and writes", async () => {
  const mutations: ((request: PublishRequest) => PublishRequest)[] = [
    (r) => ({ ...r, requestId: "different" }),
    (r) => ({ ...r, expected: otherId }),
    (r) => ({ ...r, revision: { ...r.revision, objectKey: "../secret" } }),
    (r) => ({ ...r, revision: { ...r.revision, byteLength: r.revision.byteLength + 1 } }),
    (r) => ({ ...r, state: "committed", revision: { ...r.revision, sha256: "0".repeat(64) } }),
  ];
  for (const mutate of mutations) {
    const base = new MemoryMetadata();
    const content = new MemoryContent();
    const service = new ChapterService(adapter(base, {
      async reservePublish(ownerId, chapterId, request) {
        return mutate(await base.reservePublish(ownerId, chapterId, request));
      },
    }), content);
    await assert.rejects(service.publish("owner-1", "chapter-1", null, "Bản thử", "req-1"), /INVALID_STORAGE_METADATA/);
    assert.equal(content.reads, 0);
    assert.equal(content.writes, 0);
    assert.equal(base.history.length, 0);
  }
});

test("reservation replay may retain its UUID but finalization must retain that exact UUID", () => {
  const request: PublishRequest = { requestId: "req-1", expected: null, revision: valid, state: "pending" };
  const replay = { ...request, revision: { ...valid, id: otherId, objectKey: "revisions/" + otherId } };
  assert.deepEqual(validatePublishResult(replay, request, false), replay);
  assert.throws(() => validatePublishResult(replay, request, true), /INVALID_STORAGE_METADATA/);
  for (const value of [null, {}, { ...request, state: "unknown" }, { ...request, revision: null }]) {
    assert.throws(() => validatePublishResult(value, request, false), /INVALID_STORAGE_METADATA/);
  }
});

test("inconsistent finalization response is not reported as successful and can be retried", async () => {
  const base = new MemoryMetadata();
  const content = new MemoryContent();
  const service = new ChapterService(adapter(base, {
    async finishPublish(ownerId, chapterId, requestId) {
      const result = await base.finishPublish(ownerId, chapterId, requestId);
      const wrongId = result.revision.id === otherId ? id : otherId;
      return { ...result, revision: { ...result.revision, id: wrongId, objectKey: "revisions/" + wrongId } };
    },
  }), content);
  await assert.rejects(service.publish("owner-1", "chapter-1", null, "Bản thử", "req-1"), /INVALID_STORAGE_METADATA/);
  const committed = base.history[0];
  assert.ok(committed);
  const writes = content.writes;
  const recovered = await new ChapterService(base, content).publish("owner-1", "chapter-1", null, "Bản thử", "req-1");
  assert.deepEqual(recovered, committed);
  assert.equal(base.history.length, 1);
  assert.equal(content.writes, writes);
});
