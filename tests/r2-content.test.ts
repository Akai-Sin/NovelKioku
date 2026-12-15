import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { createR2Content } from "../src/infrastructure/r2/client.ts";
import { MAX_CHAPTER_BYTES } from "../src/modules/storage/revision-validation.ts";
import { loopback, synthetic } from "./support/r2-loopback.ts";

const key = "revisions/" + randomUUID();
const bytes = new TextEncoder().encode("Dữ liệu giả lập — ký ức a\u0301");
async function fixture(t: TestContext, attempt?: number, total?: number) {
  const env = await loopback(attempt, total);
  t.after(env.close);
  return env;
}

test("story erasure verifies absence, permits retries and rejects draft paths", async t => {
  const { content, calls } = await fixture(t);
  await assert.rejects(content.eraseRevision("drafts/" + randomUUID()), /INVALID_OBJECT_KEY/);
  await content.createEnvelope(key, new Uint8Array(90));
  await content.eraseRevision(key);
  await content.eraseRevision(key);
  assert.deepEqual(calls, ["PUT", "DELETE", "GET", "DELETE", "GET"]);
});

test("signed conditional writes preserve exact UTF-8, empty and maximum objects", async t => {
  const { content, calls } = await fixture(t);
  for (const data of [bytes, new Uint8Array(), new Uint8Array(MAX_CHAPTER_BYTES)]) {
    const id = "revisions/" + randomUUID();
    await content.putImmutable(id, data);
    assert.deepEqual(await content.get(id, data.length), data);
    await content.putImmutable(id, data);
  }
  assert.equal(content.usage().preconditions, 3);
  assert.equal(content.usage().receivedBytes, 2 * (bytes.length + MAX_CHAPTER_BYTES));
  assert.equal(calls.length, 12);
});

test("concurrent identical writes converge, different bytes cannot overwrite the winner", async t => {
  const { content, objects } = await fixture(t);
  await Promise.all([content.putImmutable(key, bytes), content.putImmutable(key, bytes)]);
  const id = "revisions/" + randomUUID();
  const variants = [bytes, new Uint8Array(bytes.length)];
  const results = await Promise.allSettled(variants.map(data => content.putImmutable(id, data)));
  assert.equal(results.filter(item => item.status === "fulfilled").length, 1);
  const winner = variants[results.findIndex(item => item.status === "fulfilled")];
  assert.ok(winner);
  assert.deepEqual(await content.get(id, winner.length), winner);
  await assert.rejects(content.putImmutable(key, new Uint8Array()), /OBJECT_EXISTS/);
  await assert.rejects(content.putImmutable(key, new Uint8Array(bytes.length + 1)), /OBJECT_EXISTS/);
  assert.deepEqual(objects.get(key), Buffer.from(bytes));
  assert.equal(content.usage().putAttempts, 6);
});

test("lost write response retries one immutable snapshot and verifies 412 by bytes", async t => {
  const { content, state, calls, objects } = await fixture(t);
  state.fault = "lost";
  const source = bytes.slice();
  const operation = content.putImmutable(key, source);
  source.fill(0);
  await operation;
  assert.deepEqual(calls, ["PUT", "PUT", "GET"]);
  assert.deepEqual(objects.get(key), Buffer.from(bytes));
  assert.deepEqual(content.usage(), {
    putAttempts: 2, getAttempts: 1, preconditions: 1, offeredBytes: bytes.length * 2, receivedBytes: bytes.length,
  });
  state.fault = "missing";
  await assert.rejects(content.putImmutable(key, bytes), /R2_UNVERIFIED/);
});

test("only modeled NoSuchKey is missing, provider failures are sanitized", async t => {
  const { content, state, calls } = await fixture(t);
  assert.equal(await content.get(key, 0), null);
  for (const [fault, message] of [["bucket", "R2_CONFIGURATION"], ["unknown", "R2_CONFIGURATION"],
    ["empty404", "R2_CONFIGURATION"], ["redirect", "R2_UNAVAILABLE"],
    ["denied", "R2_DENIED"], ["hugeError", "R2_INVALID_RESPONSE"]] as const) {
    state.fault = fault;
    const before = calls.length;
    await assert.rejects(content.get(key, 0), { message });
    assert.equal(calls.length, before + 1);
  }
  state.fault = "denied";
  await assert.rejects(content.putImmutable(key, bytes), { message: "R2_DENIED" });
  assert.equal(content.usage().putAttempts, 1);
  assert.doesNotMatch(JSON.stringify(content), /xxxx|zzzz/);
});

test("reject invalid configuration, keys and budgets before any I/O", async t => {
  const { content, calls } = await fixture(t);
  for (const bad of [{ accountId: "http://127.0.0.1" }, { bucket: "bucket/path" },
    { bucket: "../other" }, { accessKeyId: "" }, { secretAccessKey: " " }]) {
    assert.throws(() => createR2Content({ ...synthetic, ...bad }), /R2_CONFIGURATION/);
  }
  for (const bad of [key.toUpperCase(), "https://elsewhere", key + "/x", "revisions/../x", key + "?"]) {
    await assert.rejects(content.get(bad, 0), /INVALID_OBJECT_KEY/);
    await assert.rejects(content.putImmutable(bad, bytes), /INVALID_OBJECT_KEY/);
  }
  for (const limit of [-1, NaN, Infinity, 0.5, MAX_CHAPTER_BYTES + 1]) {
    await assert.rejects(content.get(key, limit), /INVALID_CONTENT_READ_LIMIT/);
  }
  await assert.rejects(content.putImmutable(key, new Uint8Array(MAX_CHAPTER_BYTES + 1)), /CONTENT_TOO_LARGE/);
  await assert.rejects(content.get(key, 0, AbortSignal.abort()), /R2_CANCELLED/);
  assert.equal(calls.length, 0);
});

test("streamed excess closes the connection and short bodies fail closed", async t => {
  const { content, objects, state } = await fixture(t);
  objects.set(key, Buffer.from(bytes));
  state.fault = "oversize";
  await assert.rejects(content.get(key, bytes.length), /CONTENT_READ_LIMIT/);
  await t.waitFor(() => assert.equal(state.closed, 1));
  state.fault = "truncated";
  await assert.rejects(content.get(key, bytes.length), /CONTENT_READ_TRUNCATED/);
  assert.equal(content.usage().getAttempts, 2);
});

test("transient retries are capped without SDK multiplication", async t => {
  const { content, state, calls } = await fixture(t);
  state.fault = "unavailable";
  await assert.rejects(content.get(key, 0), /R2_UNAVAILABLE/);
  state.fault = "transport";
  await assert.rejects(content.putImmutable(key, bytes), /R2_UNAVAILABLE/);
  assert.deepEqual(calls, ["GET", "GET", "GET", "PUT", "PUT", "PUT"]);
});

test("abort during retry backoff prevents another write and close cancels stalled bodies", async t => {
  const { content, state, calls } = await fixture(t);
  state.fault = "unavailable";
  const abort = new AbortController();
  const pending = assert.rejects(content.putImmutable(key, bytes, abort.signal), /R2_CANCELLED/);
  await t.waitFor(() => assert.equal(state.closed, 1), { interval: 2 });
  abort.abort();
  await pending;
  state.fault = "stall";
  const active = assert.rejects(content.get(key, 2), /R2_CANCELLED/);
  await t.waitFor(() => assert.equal(calls.length, 2));
  content.close();
  await active;
  await t.waitFor(() => assert.equal(state.closed, 2));
  await assert.rejects(content.get(key, 0), /R2_CANCELLED/);
  assert.deepEqual(calls, ["PUT", "GET"]);
});

test("total deadline covers missing headers, stalled success and error streams", async t => {
  const { content, state, calls } = await fixture(t, 200, 340);
  for (const fault of ["headers", "stall", "stallError"]) {
    state.fault = fault;
    const before = calls.length;
    await assert.rejects(content.get(key, 2), /R2_TIMEOUT/);
    assert.ok(calls.length > before && calls.length <= before + 2);
    await t.waitFor(() => assert.equal(state.closed, calls.length));
  }
});

test("cancel in-flight reads, enforce admission bound and release all slots", async t => {
  const { content, state, calls } = await fixture(t);
  const abort = new AbortController();
  state.fault = "stall";
  const pending = Promise.all(Array.from({ length: 4 }, () =>
    assert.rejects(content.get(key, 2, abort.signal), /R2_CANCELLED/)));
  await t.waitFor(() => assert.equal(calls.length, 4));
  await assert.rejects(content.get(key, 0), /R2_BUSY/);
  abort.abort();
  await pending;
  await t.waitFor(() => assert.equal(state.closed, 4));
  state.fault = "";
  assert.equal(await content.get(key, 2), null);
  await delay(60);
  assert.equal(calls.length, 5);
});

test("encrypted reads reject a fifth call, drain four slots and retry one throttle", async t => {
  const {content,state,calls,objects}=await fixture(t);
  const body=Buffer.alloc(128,7);
  objects.set(key,body);
  const gate=Promise.withResolvers<void>();
  state.beforeGet=()=>gate.promise;
  const reads=Promise.all(Array.from({length:4},()=>content.getEnvelope(key,body.length)));
  try {
    await t.waitFor(()=>assert.equal(calls.length,4));
    await assert.rejects(content.getEnvelope(key,body.length),/R2_BUSY/);
    assert.equal(content.usage().getAttempts,4);
  } finally {gate.resolve();}
  assert.ok((await reads).every(value=>value && body.equals(value)));
  let attempt=0;
  state.beforeGet=async()=>{state.fault=++attempt===1?"throttle":"";};
  const value=await content.getEnvelope(key,body.length);
  assert.ok(value && body.equals(value));
  assert.equal(content.usage().getAttempts,6);
  await t.waitFor(()=>assert.equal(state.closed,6));
});
