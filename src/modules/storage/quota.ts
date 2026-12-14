// Advisory admission only. The caller must supply every relevant account-wide meter.
// All quantities in a meter use the same integer unit (bytes, byte-days or operations).
export interface Meter {
  limit: number;
  used: number;
  reserved: number;
  planned: number;
  observedAt: number;
  periodStart: number;
  periodEnd: number;
}

export type Work = "background" | "publish" | "read" | "export";
export const conservative = {
  maxAgeMs: 3600000, background: 60, publish: 75, read: 90, export: 90,
};

export function assess(work: Work, meters: readonly (Meter | null)[], now: number, policy = conservative) {
  const levels = [policy.background, policy.publish, policy.read, policy.export];
  if (!meters.length || !Number.isSafeInteger(now) || now < 0 ||
      !Number.isSafeInteger(policy.maxAgeMs) || policy.maxAgeMs <= 0 ||
      levels.some(level => !Number.isInteger(level) || level <= 0 || level >= 100) ||
      policy.background > policy.publish || policy.publish > Math.min(policy.read, policy.export) ||
      !levels.includes(policy[work])) return "unknown";
  let missing = false;
  for (const m of meters) {
    if (!m || [m.limit, m.used, m.reserved, m.planned, m.observedAt, m.periodStart, m.periodEnd]
      .some(v => !Number.isSafeInteger(v) || v < 0) ||
      !m.limit || m.periodStart > m.observedAt || m.observedAt > now || now >= m.periodEnd ||
      now - m.observedAt >= policy.maxAgeMs) {
      missing = true;
      continue;
    }
    const total = BigInt(m.used) + BigInt(m.reserved) + BigInt(m.planned);
    if (total * BigInt(100) >= BigInt(m.limit) * BigInt(policy[work])) return "defer";
  }
  return missing ? "unknown" : "allow";
}

// Require one peak (observed or conservatively projected) per day, including today.
// Compare with a byte-day budget. Provider rounding must be reserved separately.
export function peakByteDays(peaks: readonly number[], days: number): number | null {
  if (!Number.isInteger(days) || days < 28 || days > 31 || peaks.length !== days) return null;
  let total = 0;
  for (const bytes of peaks) {
    if (!Number.isSafeInteger(bytes) || bytes < 0) return null;
    total += bytes;
    if (!Number.isSafeInteger(total)) return null;
  }
  return total;
}
