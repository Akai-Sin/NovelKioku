import type { ChapterContentPort, ChapterHead, ChapterMetadataPort, RevisionRef } from "../../src/modules/storage/contracts";

/** Test-only, process-local adapter. No persistence, auth service or production use. */
export class MemoryMetadata implements ChapterMetadataPort {
  private head: ChapterHead = { chapterId: "chapter-1", ownerId: "owner-1", current: null };
  readonly history: RevisionRef[] = [];

  async getHead(ownerId: string, chapterId: string): Promise<ChapterHead | null> {
    if (ownerId !== this.head.ownerId || chapterId !== this.head.chapterId) return null;
    return structuredClone(this.head);
  }

  async publishIfCurrent(ownerId: string, chapterId: string, expected: string | null, next: RevisionRef): Promise<boolean> {
    // No await inside this test adapter's compare-and-swap critical section.
    if (ownerId !== this.head.ownerId || chapterId !== this.head.chapterId || (this.head.current?.id ?? null) !== expected) return false;
    this.history.push(structuredClone(next));
    this.head = { ...this.head, current: structuredClone(next) };
    return true;
  }
}

export class MemoryContent implements ChapterContentPort {
  readonly objects = new Map<string, Uint8Array>();
  reads = 0;
  writes = 0;
  failWrite = false;
  corruptWrite = false;

  async putImmutable(key: string, bytes: Uint8Array): Promise<void> {
    this.writes++;
    if (this.failWrite) throw new Error("UPLOAD_FAILED");
    if (this.objects.has(key)) throw new Error("OBJECT_EXISTS");
    this.objects.set(key, this.corruptWrite ? new Uint8Array([0]) : bytes.slice());
  }

  async get(key: string): Promise<Uint8Array | null> {
    this.reads++;
    return this.objects.get(key)?.slice() ?? null;
  }
}
