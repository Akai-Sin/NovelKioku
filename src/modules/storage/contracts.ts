/** Phase 02 prototype contracts; production authorization and providers are not implemented. */
export interface RevisionRef {
  readonly id: string;
  readonly objectKey: string;
  readonly byteLength: number;
  readonly sha256: string;
  readonly format: "text/plain; charset=utf-8";
}

export interface ChapterHead {
  readonly chapterId: string;
  readonly ownerId: string;
  readonly current: RevisionRef | null;
}

export interface PublishRequest {
  readonly requestId: string;
  readonly expected: string | null;
  readonly revision: RevisionRef;
  readonly state: "pending" | "committed" | "conflict";
}

/** The owner ID must come from a verified server-side identity, never request input. */
export interface ChapterMetadataPort {
  getHead(ownerId: string, chapterId: string): Promise<ChapterHead | null>;
  /**
   * Atomic ownership and request lookup/reservation, scoped by owner/chapter/request ID.
   * Replay only if expected revision, digest, byte length and format match.
   * Check the current head for new requests only. Return the original reserved object key on replay.
   * A production adapter must persist this record before any object write.
   */
  reservePublish(ownerId: string, chapterId: string, request: PublishRequest): Promise<PublishRequest>;
  /**
   * Atomically check ownership, reservation and expected revision, append history once,
   * move pointer and mark committed; or mark conflict. Terminal outcomes are replayable.
   */
  finishPublish(ownerId: string, chapterId: string, requestId: string): Promise<PublishRequest>;
}

/** Immutable object keys. Create conditionally; existing identical bytes are a successful retry. */
export interface ChapterContentPort {
  putImmutable(key: string, bytes: Uint8Array): Promise<void>;
  /**
   * Return null for a missing object. maxBytes is the validated reference length,
   * never an untrusted response header. Reject oversized bodies with CONTENT_READ_LIMIT.
   * Production adapters must enforce the limit during streaming, abort/cancel the
   * response on overflow, and never buffer an unlimited provider response.
   * The caller still verifies the exact length and digest after a successful read.
   */
  get(key: string, maxBytes: number): Promise<Uint8Array | null>;
}

// Returned metadata must satisfy the canonical prototype reference shape. The service validates
// it defensively, but adapters remain responsible for durable owner scoping and atomicity.
