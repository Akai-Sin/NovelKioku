import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { ChapterService } from "../src/modules/storage/chapter-service.ts";
import { MemoryMetadata, MemoryContent } from "../tests/support/storage-prototype.ts";

// Synthetic in-process workload. No network, credentials, or real content.
const sentence = "Buổi sáng yên bình, những ký ức trở về trong từng trang sách.\n";
const encoder = new TextEncoder();
const percentile = (samples: readonly number[], p: number): number => {
  const sorted = [...samples].sort((a, b) => a - b);
  const sample = sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
  if (sample === undefined) throw new Error("Percentile requires a nonempty sample");
  return Number(sample.toFixed(3));
};
const results = [];
for (const target of [16 * 1024, 64 * 1024, 256 * 1024]) {
  const metadata = new MemoryMetadata();
  const content = new MemoryContent();
  const service = new ChapterService(metadata, content);
  const body = sentence.repeat(Math.floor(target / encoder.encode(sentence).byteLength));
  const warmup = 5;
  const iterations = 30;
  const publishMs: number[] = [];
  const readMs: number[] = [];
  let expected: string | null = null;
  let measuredBytes = 0;
  let beforeReads = 0;
  let beforeWrites = 0;
  for (let i = 0; i < warmup + iterations; i++) {
    if (i === warmup) {
      beforeReads = content.reads;
      beforeWrites = content.writes;
    }
    const input = body + "Bản thử " + i;
    let started = performance.now();
    const revision = await service.publish("owner-1", "chapter-1", expected, input, "bench-" + i);
    const publishTime = performance.now() - started;
    expected = revision.id;
    started = performance.now();
    const output = await service.read("owner-1", "chapter-1");
    const readTime = performance.now() - started;
    assert.equal(output, input);
    if (i >= warmup) {
      publishMs.push(publishTime);
      readMs.push(readTime);
      measuredBytes += revision.byteLength;
    }
  }
  assert.equal(metadata.history.length, warmup + iterations);
  assert.equal(content.objects.size, warmup + iterations);
  assert.equal(content.writes - beforeWrites, iterations);
  assert.equal(content.reads - beforeReads, 2 * iterations);
  results.push({
    targetBytes: target,
    samples: iterations,
    meanActualBytes: Math.round(measuredBytes / iterations),
    publishP50Ms: percentile(publishMs, 0.5),
    publishP95Ms: percentile(publishMs, 0.95),
    readP50Ms: percentile(readMs, 0.5),
    readP95Ms: percentile(readMs, 0.95),
    objectWriteCalls: content.writes - beforeWrites,
    objectReadCalls: content.reads - beforeReads,
  });
}
console.log("STORAGE_BENCHMARK_BEGIN");
console.log(JSON.stringify({ runtime: process.version, platform: process.platform, scope: "synthetic in-memory only", results }, null, 2));
console.log("STORAGE_BENCHMARK_END");
