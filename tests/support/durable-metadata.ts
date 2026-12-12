import { DatabaseSync } from "node:sqlite";
import type { ChapterHead, ChapterMetadataPort, PublishRequest, RevisionRef } from "../../src/modules/storage/contracts.ts";
import { isRevisionId, isRevisionRef } from "../../src/modules/storage/revision-validation.ts";
import { parseRecoveryManifest } from "../../src/modules/storage/recovery-manifest.ts";
import type { RecoveryManifest } from "../../src/modules/storage/recovery-manifest.ts";

function decodeRevision(value: unknown): RevisionRef {
  if (typeof value !== "string") throw new Error("INVALID_STORAGE_METADATA");
  const parsed: unknown = JSON.parse(value);
  if (!isRevisionRef(parsed)) throw new Error("INVALID_STORAGE_METADATA");
  return parsed;
}

function decodeRequest(row: Record<string, unknown>): PublishRequest {
  const requestId = row.request_id;
  const expected = row.expected_revision_id;
  const state = row.state;
  if (typeof requestId !== "string" ||
      (expected !== null && !isRevisionId(expected)) ||
      (state !== "pending" && state !== "committed" && state !== "conflict")) {
    throw new Error("INVALID_STORAGE_METADATA");
  }
  const revision = decodeRevision(row.revision_json);
  if (row.revision_id !== revision.id) throw new Error("INVALID_STORAGE_METADATA");
  return { requestId, expected, state, revision };
}

/**
 * Test-only, on-disk relational adapter. Exercises transaction and reopen
 * semantics with Node's built-in SQLite; not a Supabase implementation.
 * The committed requests form the fixture's immutable revision history.
 */
export class DurableMetadata implements ChapterMetadataPort {
  private readonly db: DatabaseSync;
  private closed = false;
  failBeforeCommit = false;
  failAfterCommit = false;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS chapter_heads (
        owner_id TEXT NOT NULL,
        chapter_id TEXT NOT NULL,
        current_revision_id TEXT,
        PRIMARY KEY (owner_id, chapter_id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS publish_requests (
        owner_id TEXT NOT NULL,
        chapter_id TEXT NOT NULL,
        request_id TEXT NOT NULL,
        expected_revision_id TEXT,
        revision_id TEXT NOT NULL UNIQUE,
        revision_json TEXT NOT NULL,
        state TEXT NOT NULL CHECK (state IN ('pending', 'committed', 'conflict')),
        PRIMARY KEY (owner_id, chapter_id, request_id),
        FOREIGN KEY (owner_id, chapter_id) REFERENCES chapter_heads(owner_id, chapter_id)
      ) STRICT;
    `);
  }

  close(): void {
    if (!this.closed) {
      this.db.close();
      this.closed = true;
    }
  }

  seedChapter(ownerId: string, chapterId: string): void {
    this.db.prepare("INSERT OR IGNORE INTO chapter_heads(owner_id, chapter_id) VALUES (?, ?)")
      .run(ownerId, chapterId);
  }

  private transaction<T>(work: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  private headId(ownerId: string, chapterId: string): string | null | undefined {
    const row = this.db.prepare("SELECT current_revision_id FROM chapter_heads WHERE owner_id = ? AND chapter_id = ?")
      .get(ownerId, chapterId);
    if (!row) return undefined;
    const id = row.current_revision_id;
    if (id !== null && !isRevisionId(id)) throw new Error("INVALID_STORAGE_METADATA");
    return id;
  }

  private findRequest(ownerId: string, chapterId: string, requestId: string): PublishRequest | undefined {
    const row = this.db.prepare("SELECT * FROM publish_requests WHERE owner_id = ? AND chapter_id = ? AND request_id = ?")
      .get(ownerId, chapterId, requestId);
    return row ? decodeRequest(row) : undefined;
  }

  async getHead(ownerId: string, chapterId: string): Promise<ChapterHead | null> {
    return this.transaction(() => {
      const id = this.headId(ownerId, chapterId);
      if (id === undefined) return null;
      if (id === null) return { ownerId, chapterId, current: null };
      const row = this.db.prepare(
        "SELECT revision_json FROM publish_requests WHERE owner_id = ? AND chapter_id = ? AND revision_id = ? AND state = 'committed'",
      ).get(ownerId, chapterId, id);
      if (!row) throw new Error("INVALID_STORAGE_METADATA");
      const current = decodeRevision(row.revision_json);
      if (current.id !== id) throw new Error("INVALID_STORAGE_METADATA");
      return { ownerId, chapterId, current };
    });
  }

  async reservePublish(ownerId: string, chapterId: string, request: PublishRequest): Promise<PublishRequest> {
    return this.transaction(() => {
      const head = this.headId(ownerId, chapterId);
      if (head === undefined) throw new Error("CHAPTER_NOT_FOUND");
      const previous = this.findRequest(ownerId, chapterId, request.requestId);
      if (previous) {
        if (previous.expected !== request.expected ||
            previous.revision.sha256 !== request.revision.sha256 ||
            previous.revision.byteLength !== request.revision.byteLength ||
            previous.revision.format !== request.revision.format) {
          throw new Error("IDEMPOTENCY_MISMATCH");
        }
        return previous;
      }
      if (head !== request.expected) throw new Error("REVISION_CONFLICT");
      if (request.state !== "pending" || !isRevisionRef(request.revision)) throw new Error("INVALID_STORAGE_METADATA");
      this.db.prepare(`
        INSERT INTO publish_requests
          (owner_id, chapter_id, request_id, expected_revision_id, revision_id, revision_json, state)
        VALUES (?, ?, ?, ?, ?, ?, 'pending')
      `).run(ownerId, chapterId, request.requestId, request.expected, request.revision.id, JSON.stringify(request.revision));
      return request;
    });
  }

  async finishPublish(ownerId: string, chapterId: string, requestId: string): Promise<PublishRequest> {
    let committedNow = false;
    const result = this.transaction((): PublishRequest => {
      const head = this.headId(ownerId, chapterId);
      if (head === undefined) throw new Error("CHAPTER_NOT_FOUND");
      const request = this.findRequest(ownerId, chapterId, requestId);
      if (!request) throw new Error("REQUEST_NOT_FOUND");
      if (request.state !== "pending") return request;
      const state = head === request.expected ? "committed" : "conflict";
      if (state === "committed") {
        this.db.prepare("UPDATE chapter_heads SET current_revision_id = ? WHERE owner_id = ? AND chapter_id = ?")
          .run(request.revision.id, ownerId, chapterId);
      }
      this.db.prepare("UPDATE publish_requests SET state = ? WHERE owner_id = ? AND chapter_id = ? AND request_id = ?")
        .run(state, ownerId, chapterId, requestId);
      // Fault after both SQL updates, before COMMIT: neither update may survive.
      if (this.failBeforeCommit) throw new Error("METADATA_UNAVAILABLE");
      committedNow = state === "committed";
      return { ...request, state };
    });
    // Fault after successful COMMIT models a lost response, not a crash.
    if (committedNow && this.failAfterCommit) throw new Error("RESPONSE_LOST");
    return result;
  }

  /**
   * Capture a consistent committed-only metadata snapshot for one fixture owner.
   * Both queries run in the same transaction; this is not a production export API.
   */
  snapshot(ownerId: string): RecoveryManifest {
    return this.transaction(() => {
      const heads = this.db.prepare(
        "SELECT chapter_id, current_revision_id FROM chapter_heads WHERE owner_id = ? ORDER BY chapter_id",
      ).all(ownerId);
      const requests = this.db.prepare(
        "SELECT chapter_id, revision_id, revision_json FROM publish_requests WHERE owner_id = ? AND state = 'committed' ORDER BY chapter_id, revision_id",
      ).all(ownerId);
      const byChapter = new Map<string, RevisionRef[]>();
      for (const row of requests) {
        if (typeof row.chapter_id !== "string") throw new Error("INVALID_STORAGE_METADATA");
        const revision = decodeRevision(row.revision_json);
        if (row.revision_id !== revision.id) throw new Error("INVALID_STORAGE_METADATA");
        const refs = byChapter.get(row.chapter_id) ?? [];
        refs.push(revision);
        byChapter.set(row.chapter_id, refs);
      }
      const chapters = heads.map((head) => {
        if (typeof head.chapter_id !== "string") throw new Error("INVALID_STORAGE_METADATA");
        const revisions = byChapter.get(head.chapter_id) ?? [];
        byChapter.delete(head.chapter_id);
        return { chapterId: head.chapter_id, currentRevisionId: head.current_revision_id, revisions };
      });
      if (byChapter.size !== 0) throw new Error("INVALID_STORAGE_METADATA");
      return parseRecoveryManifest({ version: 1, chapters });
    });
  }

  committedCount(ownerId: string, chapterId: string): number {
    const row = this.db.prepare("SELECT COUNT(*) AS total FROM publish_requests WHERE owner_id = ? AND chapter_id = ? AND state = 'committed'")
      .get(ownerId, chapterId);
    const total = row?.total;
    if (typeof total !== "number" || !Number.isSafeInteger(total)) throw new Error("INVALID_STORAGE_METADATA");
    return total;
  }
}
