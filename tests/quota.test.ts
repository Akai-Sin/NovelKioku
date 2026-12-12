import assert from "node:assert/strict";
import test from "node:test";
import { assess, conservative, peakByteDays } from "../src/modules/storage/quota.ts";

const sample = { limit: 100, used: 50, reserved: 5, planned: 5, observedAt: 100, periodStart: 50, periodEnd: 5000000 };
test("account reservations and planned retries count before crossing each threshold", () => {
  assert.equal(assess("background", [sample], 100), "defer");
  assert.equal(assess("publish", [sample], 100), "allow");
  const busy = { ...sample, planned: 20 };
  assert.equal(assess("publish", [sample, busy], 100), "defer");
  assert.equal(assess("read", [busy], 100), "allow");
  assert.equal(assess("export", [{ ...busy, planned: 35 }], 100), "defer");
  assert.equal(assess("publish", [sample], 100, { ...conservative, publish: 60 }), "defer");
  assert.equal(assess("publish", [sample], 100, { ...conservative, publish: 100 }), "unknown");
});

test("missing, stale, invalid and previous-period telemetry never authorize work", () => {
  assert.equal(assess("publish", [], 100), "unknown");
  for (const m of [null, { ...sample, periodEnd: 100 }, { ...sample, periodStart: 101 },
    { ...sample, limit: 0 }, { ...sample, reserved: -1 }, { ...sample, planned: NaN },
    { ...sample, used: Infinity }, { ...sample, observedAt: 101 }]) {
    assert.equal(assess("publish", [sample, m], 100), "unknown");
  }
  assert.equal(assess("read", [sample], 3600100), "unknown");
  assert.equal(assess("publish", [{ ...sample, planned: Number.MAX_SAFE_INTEGER }], 100), "defer");
});

test("daily peaks survive deletion and missing dates cannot count as zero", () => {
  const days = Array<number>(30).fill(0);
  days[0] = 300;
  assert.equal(peakByteDays(days, 30), 300);
  assert.equal(peakByteDays(days, 31), null);
  assert.equal(peakByteDays([...days, -1], 31), null);
  assert.equal(peakByteDays(Array<number>(30).fill(Number.MAX_SAFE_INTEGER), 30), null);
});
