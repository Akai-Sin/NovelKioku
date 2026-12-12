import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { RevisionRef } from "../src/modules/storage/contracts.ts";
import {
  decodeRecoveryManifest, MAX_MANIFEST_BYTES, planRecoveryVerification, verifyRecoveryManifest,
} from "../src/modules/storage/recovery-manifest.ts";

const encoder = new TextEncoder();
const body = encoder.encode("Bản dịch thử.");
const id = "00000000-0000-4000-8000-000000000001";
const nextId = "00000000-0000-4000-8000-000000000002";
const first: RevisionRef = {
  id, objectKey: "revisions/" + id, byteLength: body.byteLength,
  sha256: createHash("sha256").update(body).digest("hex"), format: "text/plain; charset=utf-8",
};
const second: RevisionRef = { ...first, id: nextId, objectKey: "revisions/" + nextId };
const manifest = {
  version: 1, chapters: [{ chapterId: "chapter-1", currentRevisionId: nextId, revisions: [first, second] }],
};
const exact = { maxObjectReads: 2, maxContentBytes: 2 * body.byteLength };

test("bounded UTF-8 JSON manifest round trip preserves portable references", () => {
  const bytes = encoder.encode(JSON.stringify(manifest));
  assert.deepEqual(decodeRecoveryManifest(bytes), manifest);
  for (const malformed of [new Uint8Array([0xff]), encoder.encode("{"), encoder.encode('{"version":2,"chapters":[]}')]) {
    assert.throws(() => decodeRecoveryManifest(malformed), /INVALID_RECOVERY_MANIFEST/);
  }
});

test("oversized serialized manifests are rejected before decoding", () => {
  assert.throws(() => decodeRecoveryManifest(new Uint8Array(MAX_MANIFEST_BYTES + 1)), /RECOVERY_MANIFEST_TOO_LARGE/);
});

test("recovery plan counts both historical and current revision bytes and reads", () => {
  assert.deepEqual(planRecoveryVerification(manifest, exact), {
    chapters: 1, revisions: 2, bytes: 2 * body.byteLength,
  });
  assert.deepEqual(planRecoveryVerification({ version: 1, chapters: [] }, {
    maxObjectReads: 0, maxContentBytes: 0,
  }), { chapters: 0, revisions: 0, bytes: 0 });
});

test("read or byte budget exhaustion rejects the entire job before the first object access", async () => {
  let reads = 0;
  const content = { async get() { reads++; return body; } };
  for (const budget of [
    { ...exact, maxObjectReads: 1 },
    { ...exact, maxContentBytes: exact.maxContentBytes - 1 },
    { maxObjectReads: 0, maxContentBytes: 0 },
  ]) {
    await assert.rejects(verifyRecoveryManifest(manifest, content, budget), /RECOVERY_BUDGET_EXCEEDED/);
  }
  assert.equal(reads, 0);
});

test("invalid budget values are rejected rather than treated as unlimited", async () => {
  let reads = 0;
  const content = { async get() { reads++; return body; } };
  for (const value of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(verifyRecoveryManifest(manifest, content, { ...exact, maxObjectReads: value }), /INVALID_RECOVERY_BUDGET/);
    await assert.rejects(verifyRecoveryManifest(manifest, content, { ...exact, maxContentBytes: value }), /INVALID_RECOVERY_BUDGET/);
  }
  assert.equal(reads, 0);
});

test("verification at exact budget reads each revision once and checks actual integrity", async () => {
  const keys: string[] = [];
  const content = { async get(key: string) { keys.push(key); return body.slice(); } };
  assert.deepEqual(await verifyRecoveryManifest(manifest, content, exact), {
    chapters: 1, revisions: 2, bytes: 2 * body.byteLength,
  });
  assert.deepEqual(keys, [first.objectKey, second.objectKey]);
  await assert.rejects(verifyRecoveryManifest(manifest, {
    async get() { return new Uint8Array(body.byteLength + 1); },
  }, exact), /RECOVERY_CONTENT_INTEGRITY/);
});
