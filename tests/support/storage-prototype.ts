import type { ChapterContentPort, ChapterHead, ChapterMetadataPort, PublishRequest, RevisionRef } from "../../src/modules/storage/contracts";

/** Test-only, process-local adapter. No persistence, auth service or production use. */
export class MemoryMetadata implements ChapterMetadataPort {
  private head: ChapterHead = { chapterId: "chapter-1", ownerId: "owner-1", current: null };
  readonly history: RevisionRef[] = [];
  private readonly requests = new Map<string, PublishRequest>();
  failBeforeCommit = false;
  failAfterCommit = false;

  async getHead(ownerId: string, chapterId: string): Promise<ChapterHead | null> {
    if (ownerId !== this.head.ownerId || chapterId !== this.head.chapterId) return null;
    return structuredClone(this.head);
  }

  private checkOwner(ownerId: string, chapterId: string): void {
    if (ownerId !== this.head.ownerId || chapterId !== this.head.chapterId) throw new Error("CHAPTER_NOT_FOUND");
  }

  async reservePublish(ownerId: string, chapterId: string, request: PublishRequest): Promise<PublishRequest> {
    this.checkOwner(ownerId, chapterId);
    const previous = this.requests.get(request.requestId);
    if (previous) {
      if (previous.expected !== request.expected || previous.revision.sha256 !== request.revision.sha256 ||
          previous.revision.byteLength !== request.revision.byteLength || previous.revision.format !== request.revision.format) {
        throw new Error("IDEMPOTENCY_MISMATCH");
      }
      return structuredClone(previous);
    }
    if ((this.head.current?.id ?? null) !== request.expected) throw new Error("REVISION_CONFLICT");
    this.requests.set(request.requestId, structuredClone(request));
    return structuredClone(request);
  }

  async finishPublish(ownerId: string, chapterId: string, requestId: string): Promise<PublishRequest> {
    this.checkOwner(ownerId, chapterId);
    const request = this.requests.get(requestId);
    if (!request) throw new Error("REQUEST_NOT_FOUND");
    if (request.state !== "pending") return structuredClone(request);
    if (this.failBeforeCommit) throw new Error("METADATA_UNAVAILABLE");
    // No await inside this test adapter's compare-and-swap critical section.
    if ((this.head.current?.id ?? null) !== request.expected) {
      const conflict: PublishRequest = { ...request, state: "conflict" };
      this.requests.set(requestId, conflict);
      return structuredClone(conflict);
    }
    const committed: PublishRequest = { ...request, state: "committed" };
    this.history.push(structuredClone(request.revision));
    this.head = { ...this.head, current: structuredClone(request.revision) };
    this.requests.set(requestId, committed);
    if (this.failAfterCommit) throw new Error("RESPONSE_LOST");
    return structuredClone(committed);
  }
}

export class MemoryContent implements ChapterContentPort {
  readonly objects = new Map<string, Uint8Array>();
  reads = 0;
  writes = 0;
  failWrite = false;
  corruptWrite = false;
  failAfterWrite = false;

  async putImmutable(key: string, bytes: Uint8Array): Promise<void> {
    this.writes++;
    if (this.failWrite) throw new Error("UPLOAD_FAILED");
    const existing = this.objects.get(key);
    if (existing) {
      if (existing.length !== bytes.length || !existing.every((byte, index) => byte === bytes[index])) throw new Error("OBJECT_EXISTS");
      return;
    }
    this.objects.set(key, this.corruptWrite ? new Uint8Array([0]) : bytes.slice());
    if (this.failAfterWrite) throw new Error("UPLOAD_RESPONSE_LOST");
  }

  async get(key: string, maxBytes: number): Promise<Uint8Array | null> {
    if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new Error("INVALID_CONTENT_READ_LIMIT");
    this.reads++;
    const bytes = this.objects.get(key);
    if (!bytes) return null;
    if (bytes.byteLength > maxBytes) throw new Error("CONTENT_READ_LIMIT");
    return bytes.slice();
  }
}
