import { MAX_CHAPTER_BYTES } from "./revision-validation.ts";

/**
 * Plaintext prototype reader for a future provider adapter. Read at most the
 * validated reference size into one bounded buffer; never trust Content-Length.
 * The caller still verifies SHA-256 and UTF-8 after this function succeeds.
 * Future encrypted envelope limits must be specified separately.
 */
export async function readBoundedObject(
  stream: ReadableStream<Uint8Array>,
  expectedBytes: number,
): Promise<Uint8Array> {
  if (!Number.isSafeInteger(expectedBytes) || expectedBytes < 0 || expectedBytes > MAX_CHAPTER_BYTES) {
    // Do not consume invalid requests. Ask the underlying source to stop.
    void stream.cancel().catch(() => {});
    throw new Error("INVALID_CONTENT_READ_LIMIT");
  }

  const reader = stream.getReader();
  try {
    const result = new Uint8Array(expectedBytes);
    let offset = 0;
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      const chunk = next.value;
      if (!(chunk instanceof Uint8Array)) throw new Error("CONTENT_READ_INVALID_CHUNK");
      if (chunk.byteLength > expectedBytes - offset) throw new Error("CONTENT_READ_LIMIT");
      result.set(chunk, offset);
      offset += chunk.byteLength;
    }
    if (offset !== expectedBytes) throw new Error("CONTENT_READ_TRUNCATED");
    return result;
  } catch (error) {
    // Cancellation is best-effort: do not wait indefinitely for a broken
    // upstream source or replace the original error with cancellation failure.
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}
