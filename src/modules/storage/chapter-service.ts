import { createHash, randomUUID } from "node:crypto";
import type { ChapterContentPort, ChapterMetadataPort, RevisionRef } from "./contracts";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
/** Prototype resource limit, not the final product limit. */
export const MAX_CHAPTER_BYTES = 2 * 1024 * 1024;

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
 * Idempotent retry records and orphan cleanup are deliberately deferred.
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
    return decoder.decode(verify(await this.content.get(head.current.objectKey), head.current));
  }

  async publish(ownerId: string, chapterId: string, expected: string | null, vietnameseText: string): Promise<RevisionRef> {
    const head = await this.metadata.getHead(ownerId, chapterId);
    if (!head || head.ownerId !== ownerId || head.chapterId !== chapterId) throw new Error("CHAPTER_NOT_FOUND");
    if ((head.current?.id ?? null) !== expected) throw new Error("REVISION_CONFLICT");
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
    await this.content.putImmutable(revision.objectKey, bytes);
    verify(await this.content.get(revision.objectKey), revision);
    if (!(await this.metadata.publishIfCurrent(ownerId, chapterId, expected, revision))) {
      // An unreferenced immutable object is safer than deleting a potentially published object.
      // Production must reconcile orphan objects and ambiguous commits separately.
      throw new Error("REVISION_CONFLICT");
    }
    return revision;
  }
}
