import { validCipherRecord } from "../../src/infrastructure/postgres/cipher-store.ts";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { keyring, digest, encode, version } from "../../src/infrastructure/postgres/envelope.ts";
import { loopback } from "./r2-loopback.ts";

const { subtle } = crypto;
const hex = (value: string) => Buffer.from(value, "hex");
const encoded = (value: ArrayBuffer) => Buffer.from(value).toString("hex");
// RFC 3394 section 4.6, NIST AES-256-GCM empty message, RFC 4231 case 1.
const kek = await subtle.importKey("raw", Buffer.from(Array.from({ length: 32 }, (_, i) => i)),
  "AES-KW", false, ["wrapKey"]);
const dek = await subtle.importKey("raw", hex("00112233445566778899aabbccddeeff000102030405060708090a0b0c0d0e0f"),
  "AES-GCM", true, ["encrypt"]);
assert.equal(encoded(await subtle.wrapKey("raw", dek, kek, "AES-KW")),
  "28c9f404c4b810f4cbccb35cfb87f8263f5786e2d80ed326cbc7f0e71a99f43bfb988b9b7a02dd21");
const zero = await subtle.importKey("raw", Buffer.alloc(32), "AES-GCM", false, ["encrypt"]);
assert.equal(encoded(await subtle.encrypt({ name: "AES-GCM", iv: Buffer.alloc(12) }, zero, Buffer.alloc(0))),
  "530f8afbc74536b9a963b4f1c4cb738b");
const hmac = await subtle.importKey("raw", Buffer.alloc(20, 11), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
assert.equal(encoded(await subtle.sign("HMAC", hmac, Buffer.from("Hi There"))),
  "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7");

const uuid = (i: number) => "00000000-0000-4000-8000-00000000000" + i;
const scope = { owner: uuid(1), chapter: uuid(2), revision: uuid(3), object: uuid(4) };
const ring = (raw: Buffer) => ({ active: 1, keys: [{ id: 1, raw }] });
const wrapping = ring(Buffer.alloc(32, 1)), fingerprints = ring(Buffer.alloc(32, 4));
const keys = keyring({ wrapping, fingerprints });
for (const id of [-1, 0, 1.5, 4294967296, "1"]) assert.ok(!version(id));
assert.ok(version(4294967295));
for (const bad of [ring(randomBytes(31)), ring(randomBytes(33)), fingerprints,
  { ...wrapping, active: 2 }, { ...wrapping, keys: [...wrapping.keys, ...wrapping.keys] }]) {
  assert.throws(() => keyring({ wrapping: bad, fingerprints }), /KEY_CONFIG/);
}
const sample = hex("4e4b434501010000000100000005030303030303030303030303741a841df6007be40f79af7b701059da53350fddf36e5f33d3493b0142c6d17d0d92783d7b234607016d38837a498e48d5a1be2d3231230d37fe06c93b");
const proof = await keys.fingerprint(1, scope.owner, scope.chapter, "x", null, "Đêm");
assert.equal(proof, "21d1797c95039522bb8352466824d0f3e7b587c7f3a1815bdc9b7454ce36d3d7");
assert.notEqual(proof, await keys.fingerprint(1, scope.owner, scope.chapter, "y", null, "Đêm"));
assert.notEqual(proof, await keys.fingerprint(1, scope.owner, scope.chapter, "x", uuid(5), "Đêm"));
const open = (body: Buffer, target = scope) => keys.open(1, target, body, body.length, digest(body));
assert.equal(await open(sample), "Đêm");
const record = { owner_id: scope.owner, chapter_id: scope.chapter, revision: scope.revision, object_id: scope.object,
  parent: null, request_id: "x", kek: 1, mac: 1, format: 1, bytes: sample.length, fingerprint: proof,
  conflict: false, digest: digest(sample) };
assert.ok(validCipherRecord(record, scope.owner, scope.chapter));
for (const change of [{ owner_id: uuid(5) }, { chapter_id: uuid(5) }, { object_id: record.revision },
  { parent: record.revision }, { revision: "invalid" }, { object_id: "../" }, { digest: "" }, { format: 2 },
  { kek: 0 }, { mac: 4294967296 }, { bytes: 81 }, { bytes: 2097235 }, { request_id: "" },
  { conflict: true }, { fingerprint: "bad" }, { extra: true }]) {
  assert.ok(!validCipherRecord({ ...record, ...change }, scope.owner, scope.chapter));
}
const candidate = await keys.seal(1,scope,"Đêm");
const retry = await keys.seal(1,scope,"Đêm");
assert.ok(!candidate.subarray(14,26).equals(retry.subarray(14,26)));
assert.ok(!candidate.subarray(26,66).equals(retry.subarray(26,66)));
// Valid tag over 0xff. The authenticated result is still invalid UTF-8.
await assert.rejects(open(hex("4e4b434501010000000100000001070707070707070707070707e97b9fa31c9b89cd2c5faeefac047a30304e2c29a8c02aba7e68a6c8eedda838a9a38406cdacdd6a5d6194d6eabeaa75f7b6f7f399537a39c5")));
for (const field of Object.keys(scope)) await assert.rejects(open(sample, { ...scope, [field]: randomUUID() }));
for (let i = 0; i < sample.length; i++) {
  const changed = Buffer.from(sample);
  changed[i] = changed.readUInt8(i) ^ 1;
  await assert.rejects(open(changed));
  await assert.rejects(open(sample.subarray(0, i)));
}
await assert.rejects(open(Buffer.concat([sample, Buffer.alloc(1)])));
await assert.rejects(open(Buffer.alloc(2097235)));
await assert.rejects(keys.open(1, scope, sample, 87, "0".repeat(64)));
await assert.rejects(keys.open(2, scope, sample, 87, digest(sample)));
await assert.rejects(keys.seal(2, scope, "Đêm"));
await assert.rejects(keyring({ wrapping: ring(randomBytes(32)), fingerprints }).open(1, scope, sample, 87, digest(sample)));
assert.throws(() => encode("\ud800"));
assert.throws(() => encode("ắ".repeat(700000)));
for (const text of ["", "\ufeffĐêm\r\na\u0306\u0301\0", "Đ".repeat(1048576)]) {
  const body = await keys.seal(1, scope, text);
  assert.equal(body.length, Buffer.byteLength(text) + 82);
  assert.ok(!body.equals(await keys.seal(1, scope, text)));
  assert.ok(await open(body) === text);
}

const bucket = await loopback();
try {
  const key = "revisions/" + scope.object;
  const body = await keys.seal(1, scope, "Đ".repeat(1048576));
  assert.equal(await bucket.content.createEnvelope(key, body), "created");
  assert.equal(await bucket.content.createEnvelope(key, sample), "exists");
  assert.ok(body.equals(await bucket.content.getEnvelope(key, body.length) ?? Buffer.alloc(0)));
  for (const [fault, error] of [["denied", /DENIED/], ["bucket", /CONFIGURATION/],
    ["unavailable", /UNAVAILABLE/], ["bad412", /UNAVAILABLE/]] as const) {
    bucket.state.fault = fault;
    await assert.rejects(bucket.content.createEnvelope(key, sample), error);
  }
  bucket.state.fault = "oversize";
  await assert.rejects(bucket.content.getEnvelope(key, body.length), /READ_LIMIT/);
  assert.equal(bucket.content.usage().putAttempts, 8);
} finally {
  bucket.close();
}
console.log("ENVELOPE_VECTORS_BOUNDS_R2_OK");
