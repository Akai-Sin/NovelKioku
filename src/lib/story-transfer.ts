import { record, story, type Story } from "./story.ts";

// Wire sizes only. Each Base64 string fits one existing NKCE plaintext slot.
export const slotBytes = 262144;
export const partBytes = (slotBytes * 3) / 4;
export type Manifest = { size: number; sha256: string };
export function manifest(value: unknown): Manifest | undefined {
  if (
    !record(value) ||
    typeof value.size !== "number" ||
    !Number.isSafeInteger(value.size) ||
    value.size <= slotBytes ||
    typeof value.sha256 !== "string" ||
    !/^[0-9a-f]{64}$/.test(value.sha256)
  )
    return;
  return { size: value.size, sha256: value.sha256 };
}

async function sha(bytes: Uint8Array<ArrayBuffer>) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function* transfer(content: Story, cover?: string | null) {
  // Browser and server retries must produce identical bytes regardless of insertion order.
  const normalized = story(content);
  if (!normalized) throw new Error("INVALID_STORY");
  const bytes = new TextEncoder().encode(JSON.stringify(normalized));
  if (bytes.length <= slotBytes) {
    yield normalized;
    return;
  }
  const info = { size: bytes.length, sha256: await sha(bytes) };
  const intent =
    cover === undefined
      ? "keep"
      : cover === null
        ? "remove"
        : await sha(
            Uint8Array.from(atob(cover.split(",")[1] ?? ""), (c) =>
              c.charCodeAt(0),
            ),
          );
  for (let start = 0; start < bytes.length; start += partBytes) {
    const chunk = bytes.subarray(start, start + partBytes);
    let raw = "";
    for (let i = 0; i < chunk.length; i += 8192)
      raw += String.fromCharCode(...chunk.subarray(i, i + 8192));
    yield { ...info, index: start / partBytes, part: btoa(raw), intent };
  }
  yield info;
}
