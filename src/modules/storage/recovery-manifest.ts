import { createHash } from "node:crypto";
import type { ChapterContentPort, RevisionRef } from "./contracts";
import { MAX_CHAPTER_BYTES } from "./chapter-service.ts";

/** Synthetic architecture prototype; not a complete backup format or restore API. */
export interface RecoveryChapter {
  readonly chapterId: string;
  readonly currentRevisionId: string | null;
  readonly revisions: readonly RevisionRef[];
}

export interface RecoveryManifest {
  readonly version: 1;
  readonly chapters: readonly RecoveryChapter[];
}

const chapterIdPattern = /^[A-Za-z0-9_-]{1,128}$/;
const revisionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const digestPattern = /^[0-9a-f]{64}$/;
const MAX_CHAPTERS = 10000;
const MAX_REVISIONS = 100000;

function invalid(): never {
  throw new Error("INVALID_RECOVERY_MANIFEST");
}

function record(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return invalid();
  const obj = value as Record<string, unknown>;
  if (Object.keys(obj).length !== keys.length || !keys.every((key) => Object.hasOwn(obj, key))) return invalid();
  return obj;
}

/** Validate metadata-only JSON before requesting any object. Never trust manifest owner IDs or paths. */
export function parseRecoveryManifest(value: unknown): RecoveryManifest {
  const root = record(value, ["version", "chapters"]);
  if (root.version !== 1 || !Array.isArray(root.chapters) || root.chapters.length > MAX_CHAPTERS) return invalid();
  const seenChapters = new Set<string>();
  const seenRevisions = new Set<string>();
  const chapters: RecoveryChapter[] = [];
  for (const entry of root.chapters) {
    const item = record(entry, ["chapterId", "currentRevisionId", "revisions"]);
    const { chapterId, currentRevisionId, revisions } = item;
    if (typeof chapterId !== "string" || !chapterIdPattern.test(chapterId) || seenChapters.has(chapterId)) return invalid();
    if (currentRevisionId !== null && (typeof currentRevisionId !== "string" || !revisionIdPattern.test(currentRevisionId))) return invalid();
    if (!Array.isArray(revisions) || revisions.length > MAX_REVISIONS - seenRevisions.size) return invalid();
    seenChapters.add(chapterId);
    const refs: RevisionRef[] = [];
    for (const raw of revisions) {
      const ref = record(raw, ["id", "objectKey", "byteLength", "sha256", "format"]);
      const { id, objectKey, byteLength, sha256, format } = ref;
      if (typeof id !== "string" || !revisionIdPattern.test(id) || seenRevisions.has(id)) return invalid();
      if (objectKey !== "revisions/" + id || typeof objectKey !== "string") return invalid();
      if (typeof byteLength !== "number" || !Number.isSafeInteger(byteLength) || byteLength < 0 || byteLength > MAX_CHAPTER_BYTES) return invalid();
      if (typeof sha256 !== "string" || !digestPattern.test(sha256) || format !== "text/plain; charset=utf-8") return invalid();
      seenRevisions.add(id);
      refs.push({ id, objectKey, byteLength, sha256, format });
    }
    if (currentRevisionId === null ? refs.length !== 0 : !refs.some((ref) => ref.id === currentRevisionId)) return invalid();
    chapters.push({ chapterId, currentRevisionId, revisions: refs });
  }
  return { version: 1, chapters };
}

/**
 * Read-only verification of committed plaintext fixtures, one object at a time.
 * A future restore must authenticate/decrypt the manifest and object envelopes, stage writes
 * separately, and verify every reference before publication. No writes or deletions occur here.
 */
export async function verifyRecoveryManifest(
  value: unknown,
  content: Pick<ChapterContentPort, "get">,
): Promise<{ chapters: number; revisions: number; bytes: number }> {
  const manifest = parseRecoveryManifest(value);
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let revisions = 0;
  let bytes = 0;
  for (const chapter of manifest.chapters) {
    for (const ref of chapter.revisions) {
      const body = await content.get(ref.objectKey);
      if (!body || body.byteLength !== ref.byteLength ||
          createHash("sha256").update(body).digest("hex") !== ref.sha256) {
        throw new Error("RECOVERY_CONTENT_INTEGRITY");
      }
      try {
        decoder.decode(body);
      } catch {
        throw new Error("RECOVERY_INVALID_UTF8");
      }
      revisions++;
      bytes += body.byteLength;
    }
  }
  return { chapters: manifest.chapters.length, revisions, bytes };
}
