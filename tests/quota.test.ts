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

test("a missing reading cannot mask a known stop in either order", () => {
  const busy = { ...sample, planned: 20 };
  for (const missing of [null, { ...sample, periodEnd: 100 }]) {
    assert.equal(assess("publish", [missing, busy], 100), "defer");
    assert.equal(assess("publish", [busy, missing], 100), "defer");
    assert.equal(assess("read", [busy, missing], 100), "unknown");
  }
});

test("daily peaks survive deletion and missing dates cannot count as zero", () => {
  const days = Array<number>(30).fill(0);
  days[0] = 300;
  assert.equal(peakByteDays(days, 30), 300);
  assert.equal(peakByteDays(days, 31), null);
  assert.equal(peakByteDays([...days, -1], 31), null);
  assert.equal(peakByteDays(Array<number>(30).fill(Number.MAX_SAFE_INTEGER), 30), null);
});

test("synthetic revision and draft peaks reserve two archives and three transport attempts",()=>{
  const oneSet=[16,64,256,2048].reduce((sum,kib)=>sum+kib*1024+82,0);
  const revisions=2*oneSet,drafts=oneSet;
  const live=revisions+drafts;
  assert.equal(live,7324632);
  assert.ok(live<8*1024*1024 && live+2048*1024+82>8*1024*1024);
  const archiveCap=12*1024*1024+16*1024;
  const daily=live+2*archiveCap;
  assert.equal(peakByteDays(Array<number>(30).fill(daily),30),975696720);
  // Twelve creates, twelve readbacks and twelve more reads. Synthetic limits only.
  const planned=3*(12+12+12);
  const meter={...sample,used:30,reserved:12,planned,limit:200};
  assert.equal(assess("publish",[meter],100),"defer");
  assert.equal(assess("publish",[{...meter,used:29}],100),"allow");
});
