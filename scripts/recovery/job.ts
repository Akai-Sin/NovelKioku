import { createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";

export function validJob(
  secret: string,
  timestamp: string | null,
  proof: string | null,
  now = Math.floor(Date.now() / 1000),
) {
  if (
    !/^[a-f0-9]{64}$/.test(secret) ||
    !timestamp ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(now - Number(timestamp)) > 60 ||
    !proof ||
    !/^[a-f0-9]{64}$/.test(proof)
  )
    return false;
  const expected = createHmac("sha256", secret)
    .update("nk-daily-backup:" + timestamp)
    .digest();
  return timingSafeEqual(expected, Buffer.from(proof, "hex"));
}
