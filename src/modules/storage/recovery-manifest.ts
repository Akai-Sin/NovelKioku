import { createHash } from "node:crypto";
import type { ChapterContentPort, RevisionRef } from "./contracts";
import { isRevisionId, isRevisionRef } from "./revision-validation.ts";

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
const MAX_CHAPTERS = 10000;
const MAX_REVISIONS = 100000;
/** Serialized prototype limit; independent of the manifest entry-count limits. */
export const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;

export interface RecoveryVerificationBudget {
  readonly maxObjectReads: number;
  readonly maxContentBytes: number;
}

export interface RecoveryVerificationPlan {
  readonly chapters: number;
  readonly revisions: number;
  readonly bytes: number;
}

/** Conservative per-operation prototype limits, not provider quota or billing guarantees. */
export const DEFAULT_RECOVERY_BUDGET: Readonly<RecoveryVerificationBudget> = Object.freeze({
  maxObjectReads: 10000,
  maxContentBytes: 512 * 1024 * 1024,
});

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
    if (currentRevisionId !== null && !isRevisionId(currentRevisionId)) return invalid();
    if (!Array.isArray(revisions) || revisions.length > MAX_REVISIONS - seenRevisions.size) return invalid();
    seenChapters.add(chapterId);
    const refs: RevisionRef[] = [];
    for (const raw of revisions) {
      if (!isRevisionRef(raw) || seenRevisions.has(raw.id)) return invalid();
      const { id, objectKey, byteLength, sha256, format } = raw;
      seenRevisions.add(id);
      refs.push({ id, objectKey, byteLength, sha256, format });
    }
    if (currentRevisionId === null ? refs.length !== 0 : !refs.some((ref) => ref.id === currentRevisionId)) return invalid();
    chapters.push({ chapterId, currentRevisionId, revisions: refs });
  }
  return { version: 1, chapters };
}

/** Serialize a validated metadata-only snapshot to portable UTF-8 JSON. No I/O.
 * Entry-count bounds apply before serialization; the byte cap applies to the output.
 * This plaintext prototype is not an authenticated or encrypted backup.
 */
export function encodeRecoveryManifest(value: unknown): Uint8Array {
  const manifest = parseRecoveryManifest(value);
  const bytes = new TextEncoder().encode(JSON.stringify(manifest));
  if (bytes.byteLength > MAX_MANIFEST_BYTES) throw new Error("RECOVERY_MANIFEST_TOO_LARGE");
  return bytes;
}

/** Decode portable metadata JSON only after bounding the serialized input. No I/O. */
export function decodeRecoveryManifest(bytes: Uint8Array): RecoveryManifest {
  if (bytes.byteLength > MAX_MANIFEST_BYTES) throw new Error("RECOVERY_MANIFEST_TOO_LARGE");
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes));
  } catch {
    return invalid();
  }
  return parseRecoveryManifest(value);
}

function planValidatedManifest(
  manifest: RecoveryManifest,
  budget: RecoveryVerificationBudget,
): RecoveryVerificationPlan {
  const { maxObjectReads, maxContentBytes } = budget;
  if (!Number.isSafeInteger(maxObjectReads) || maxObjectReads < 0 ||
      !Number.isSafeInteger(maxContentBytes) || maxContentBytes < 0) {
    throw new Error("INVALID_RECOVERY_BUDGET");
  }
  let revisions = 0;
  let bytes = 0;
  for (const chapter of manifest.chapters) {
    for (const ref of chapter.revisions) {
      if (revisions >= maxObjectReads || ref.byteLength > maxContentBytes - bytes) {
        throw new Error("RECOVERY_BUDGET_EXCEEDED");
      }
      revisions++;
      bytes += ref.byteLength;
    }
  }
  return { chapters: manifest.chapters.length, revisions, bytes };
}

/** Validate every reference and count the complete workload before any object reads. */
export function planRecoveryVerification(
  value: unknown,
  budget: RecoveryVerificationBudget = DEFAULT_RECOVERY_BUDGET,
): RecoveryVerificationPlan {
  return planValidatedManifest(parseRecoveryManifest(value), budget);
}

/**
 * Read-only verification of committed plaintext fixtures, one object at a time.
 * A future restore must authenticate/decrypt the manifest and object envelopes, stage writes
 * separately, and verify every reference before publication. No writes or deletions occur here.
 */
export async function verifyRecoveryManifest(
  value: unknown,
  content: Pick<ChapterContentPort, "get">,
  budget: RecoveryVerificationBudget = DEFAULT_RECOVERY_BUDGET,
): Promise<RecoveryVerificationPlan> {
  const manifest = parseRecoveryManifest(value);
  const plan = planValidatedManifest(manifest, budget);
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  for (const chapter of manifest.chapters) {
    for (const ref of chapter.revisions) {
      const body = await content.get(ref.objectKey, ref.byteLength);
      if (!body || body.byteLength !== ref.byteLength ||
          createHash("sha256").update(body).digest("hex") !== ref.sha256) {
        throw new Error("RECOVERY_CONTENT_INTEGRITY");
      }
      try {
        decoder.decode(body);
      } catch {
        throw new Error("RECOVERY_INVALID_UTF8");
      }
    }
  }
  return plan;
}
