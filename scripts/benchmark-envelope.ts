import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { keyring, digest } from "../src/infrastructure/postgres/envelope.ts";

const ring = () => ({ active: 1, keys: [{ id: 1, raw: randomBytes(32) }] });
const keys = keyring({ wrapping: ring(), fingerprints: ring() });
const scope = { owner: randomUUID(), chapter: randomUUID(), revision: randomUUID(), object: randomUUID() };
function stats(times: number[]) {
  times.sort((a,b) => a-b);
  return [0.5, 0.95].map(p => Number(times[Math.ceil(p * times.length) - 1]?.toFixed(3)));
}
for (const size of [16, 64, 256, 2048]) {
  const text = "Đ".repeat(size * 512);
  const seal: number[] = [], open: number[] = [];
  for (let i = -3; i < 30; i++) {
    const start = performance.now();
    const body = await keys.seal(1, scope, text);
    const end = performance.now();
    const hash = digest(body);
    const read = performance.now();
    const result = await keys.open(1, scope, body, body.length, hash);
    const done = performance.now();
    assert.ok(result === text && body.length === size * 1024 + 82);
    if (i >= 0) {
      seal.push(end-start);
      open.push(done-read);
    }
  }
  console.log("ENVELOPE_CPU_MS", JSON.stringify({ kib: size, bytes: size * 1024 + 82,
    seal: stats(seal), open: stats(open), samples: 30, networkCalls: 0 }));
}
