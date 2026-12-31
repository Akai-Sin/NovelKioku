import { rowsPerRelation, metadataBytes, editionBytes } from "./limits.ts";
import { readFileSync } from "node:fs";
import { conservative } from "../../src/modules/storage/quota.ts";
import { maximum } from "./cloud-seal.ts";
import { backupDay } from "./daily.ts";

// A local signal only. Registry entries do not prove that files still exist.
export function review(value: unknown, now: Date) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "investigate";
  const row = value as Record<string, unknown>;
  if (
    row.day !== backupDay(now) || row.scheduled !== true ||
    row.responses !== 1 || row.status !== 200 || row.clean !== true ||
    row.verified !== true || row.r2 !== true || row.drive !== true ||
    typeof row.bytes !== "number" || row.bytes <= 452 || row.bytes > maximum
  ) return "investigate";

  let pressure = false;
  for (const [amount, limit] of [
    [row.bytes, maximum],
    [row.maxRows, rowsPerRelation],
    [row.metadataBytes, metadataBytes],
    [row.editionBytes, editionBytes],
  ] as const) {
    if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 0)
      return "investigate";
    if (amount === 0 && limit !== editionBytes) return "investigate";
    if (amount * 100 >= limit * conservative.background) pressure = true;
  }
  return pressure ? "capacity" : "reported";
}

if (process.argv[1]?.endsWith("review.ts") && process.argv[2] === "--sql") {
  const { summaryQuery } = await import("./review-query.ts");
  console.log(summaryQuery);
} else if (process.argv[1]?.endsWith("review.ts")) {
  let signal = "investigate";
  try {
    signal = review(JSON.parse(readFileSync(0, "utf8")), new Date());
  } catch {
    // Never log input or a parser error containing operator data.
  }
  console.log(signal);
  process.exitCode = signal === "reported" ? 0 : 1;
}
