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

/** The owner ID must come from a verified server-side identity, never request input. */
export interface ChapterMetadataPort {
  getHead(ownerId: string, chapterId: string): Promise<ChapterHead | null>;
  /** Atomically check ownership and expected revision, append history, and move pointer. */
  publishIfCurrent(ownerId: string, chapterId: string, expected: string | null, next: RevisionRef): Promise<boolean>;
}

/** Immutable object keys. Never overwrite an existing different body. */
export interface ChapterContentPort {
  putImmutable(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
}
