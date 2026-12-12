import test from "node:test";
import assert from "node:assert/strict";
import { readBoundedObject } from "../src/modules/storage/bounded-stream.ts";
import { MAX_CHAPTER_BYTES } from "../src/modules/storage/revision-validation.ts";

function source(chunks: readonly Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

test("bounded stream joins split Vietnamese UTF-8 bytes without changing content", async () => {
  const bytes = new TextEncoder().encode("Bản thử: ký ức.");
  const stream = source([bytes.subarray(0, 2), new Uint8Array(), bytes.subarray(2)]);
  assert.deepEqual(await readBoundedObject(stream, bytes.length), bytes);
  assert.equal(stream.locked, false);
});

test("bounded stream accepts a zero-length object but rejects unexpected bytes", async () => {
  assert.deepEqual(await readBoundedObject(source([]), 0), new Uint8Array());
  await assert.rejects(readBoundedObject(source([new Uint8Array([1])]), 0), /CONTENT_READ_LIMIT/);
});

test("overflow cancels the source before requesting another chunk", async () => {
  let cancelled = false;
  let pulls = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulls++;
      controller.enqueue(new Uint8Array([1, 2]));
    },
    cancel() { cancelled = true; },
  }, { highWaterMark: 0 });
  await assert.rejects(readBoundedObject(stream, 3), /CONTENT_READ_LIMIT/);
  assert.equal(pulls, 2);
  assert.equal(cancelled, true);
  assert.equal(stream.locked, false);
});

test("truncated and interrupted bodies never return a partial result", async () => {
  await assert.rejects(readBoundedObject(source([new Uint8Array([1])]), 2), /CONTENT_READ_TRUNCATED/);
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) { controller.error(new Error("TRANSPORT_FAILURE")); },
  });
  await assert.rejects(readBoundedObject(stream, 2), /TRANSPORT_FAILURE/);
  assert.equal(stream.locked, false);
});

test("invalid and excessive limits cancel before reading", async () => {
  for (const limit of [-1, 0.5, NaN, Infinity, MAX_CHAPTER_BYTES + 1]) {
    let cancelled = false;
    let pulls = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull() { pulls++; },
      cancel() { cancelled = true; },
    }, { highWaterMark: 0 });
    await assert.rejects(readBoundedObject(stream, limit), /INVALID_CONTENT_READ_LIMIT/);
    assert.equal(pulls, 0);
    assert.equal(cancelled, true);
  }
});

test("cancellation failure preserves the original overflow error", async () => {
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) { controller.enqueue(new Uint8Array([1, 2])); },
    cancel() { throw new Error("CANCEL_FAILED"); },
  }, { highWaterMark: 0 });
  await assert.rejects(readBoundedObject(stream, 1), /CONTENT_READ_LIMIT/);
  assert.equal(stream.locked, false);
});
