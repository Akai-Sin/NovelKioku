import { createHash, randomUUID } from "node:crypto";
import type { ChapterContentPort, ChapterMetadataPort, PublishRequest, RevisionRef } from "./contracts";
import { isRevisionRef, MAX_CHAPTER_BYTES, validatePublishResult } from "./revision-validation.ts";
export { MAX_CHAPTER_BYTES } from "./revision-validation.ts";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function digest(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function verify(bytes: Uint8Array | null, revision: RevisionRef): Uint8Array {
  if (!bytes || bytes.byteLength !== revision.byteLength || digest(bytes) !== revision.sha256) {
    throw new Error("CONTENT_INTEGRITY");
  }
  return bytes;
}

/**
 * Server-oriented prototype only; not wired to routes.
 * ownerId is a trusted identity supplied by a future auth boundary.
 * Reuse a caller-generated request ID after transport errors; generated defaults are test convenience.
 * No automatic deletion or durable provider implementation is included.
 */
export class ChapterService {
  private readonly metadata: ChapterMetadataPort;
  private readonly content: ChapterContentPort;

  constructor(metadata: ChapterMetadataPort, content: ChapterContentPort) {
    this.metadata = metadata;
    this.content = content;
  }

  async read(ownerId: string, chapterId: string): Promise<string> {
    const head = await this.metadata.getHead(ownerId, chapterId);
    if (!head || head.ownerId !== ownerId || head.chapterId !== chapterId || !head.current) {
      throw new Error("CHAPTER_NOT_FOUND");
    }
    if (!isRevisionRef(head.current)) throw new Error("INVALID_STORAGE_METADATA");
    return decoder.decode(verify(await this.content.get(head.current.objectKey, head.current.byteLength), head.current));
  }

  async publish(ownerId: string, chapterId: string, expected: string | null, vietnameseText: string, requestId: string = randomUUID()): Promise<RevisionRef> {
    const head = await this.metadata.getHead(ownerId, chapterId);
    if (!head || head.ownerId !== ownerId || head.chapterId !== chapterId) throw new Error("CHAPTER_NOT_FOUND");
    if (head.current !== null && !isRevisionRef(head.current)) throw new Error("INVALID_STORAGE_METADATA");
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(requestId)) throw new Error("INVALID_REQUEST_ID");
    if (vietnameseText.length > MAX_CHAPTER_BYTES) throw new Error("CONTENT_TOO_LARGE");
    const bytes = encoder.encode(vietnameseText);
    if (bytes.byteLength > MAX_CHAPTER_BYTES) throw new Error("CONTENT_TOO_LARGE");
    if (decoder.decode(bytes) !== vietnameseText) throw new Error("INVALID_UNICODE");

    const id = randomUUID();
    const revision: RevisionRef = {
      id,
      objectKey: "revisions/" + id,
      byteLength: bytes.byteLength,
      sha256: digest(bytes),
      format: "text/plain; charset=utf-8",
    };
    const request: PublishRequest = { requestId, expected, revision, state: "pending" };
    const reserved = validatePublishResult(
      await this.metadata.reservePublish(ownerId, chapterId, request), request, false,
    );
    if (reserved.state === "conflict") throw new Error("REVISION_CONFLICT");
    if (reserved.state === "committed") return reserved.revision;

    // Replaying a pending request always uses the originally reserved key.
    // Conditional creation must never overwrite different bytes.
    await this.content.putImmutable(reserved.revision.objectKey, bytes);
    verify(await this.content.get(reserved.revision.objectKey, reserved.revision.byteLength), reserved.revision);
    const result = validatePublishResult(
      await this.metadata.finishPublish(ownerId, chapterId, requestId), reserved, true,
    );
    if (result.state === "conflict") throw new Error("REVISION_CONFLICT");
    if (result.state !== "committed") throw new Error("PUBLISH_INCOMPLETE");
    return result.revision;
  }
}
