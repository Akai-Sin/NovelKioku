import assert from "node:assert/strict";
import test from "node:test";
import { review } from "../scripts/recovery/review.ts";

const now = new Date("2026-12-31T17:04:00Z");
const report = {
  day: "2027-01-01", scheduled: true, responses: 1, status: 200,
  verified: true, clean: true, bytes: 27001, r2: true, drive: true,
  maxRows: 3, editionBytes: 1200, metadataBytes: 4096,
};

test("scheduled evidence needs a unique clean response and both registrations on the ICT day", () => {
  assert.equal(review(report, now), "reported");
  assert.equal(review({ ...report, maxRows: 65, editionBytes: 9 * 1024 ** 2 }, now), "reported");
  for (const patch of [
    { day: "2026-12-31" }, { scheduled: false }, { responses: 0 },
    { responses: 2 }, { status: 503 }, { clean: false }, { verified: "true" },
    { r2: false }, { drive: false }, { bytes: 0 }, { bytes: 29 * 1024 ** 2 },
  ]) assert.equal(review({ ...report, ...patch }, now), "investigate");
  for (const value of [null, [], {}, { ...report, maxRows: -1 }, { ...report, editionBytes: 0.1 }])
    assert.equal(review(value, now), "investigate");
});

test("signal exhausted or nearly full snapshot limits even when today's job succeeded", () => {
  for (const patch of [
    { maxRows: 1024 }, { metadataBytes: 3 * 1024 ** 2 }, { editionBytes: 16 * 1024 ** 2 },
    { bytes: 28 * 1024 ** 2 }, { maxRows: 615 },
  ]) assert.equal(review({ ...report, ...patch }, now), "capacity");
});
