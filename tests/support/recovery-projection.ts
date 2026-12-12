import { decodeRecoveryManifest, encodeRecoveryManifest, parseRecoveryManifest,
  verifyRecoveryManifest } from "../../src/modules/storage/recovery-manifest.ts";
import type { RecoveryManifest, RecoveryVerificationBudget } from "../../src/modules/storage/recovery-manifest.ts";
import type { ChapterContentPort, RevisionRef } from "../../src/modules/storage/contracts.ts";
import { isRevisionId, isRevisionRef } from "../../src/modules/storage/revision-validation.ts";

// Fixture-only limit, with one extra SQL sentinel row to reject partial exports.
export const rowCap = 64;

function invalid(): never {
  throw new Error("INVALID_SNAPSHOT");
}

export function project(owner: string, rows: readonly unknown[]): RecoveryManifest {
  if (!isRevisionId(owner) || rows.length > rowCap) return invalid();
  const chapters: { chapterId: string; currentRevisionId: string | null; revisions: RevisionRef[] }[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object" || !("owner" in row && "chapter" in row && "head" in row &&
        "sequence" in row && "parent" in row && "ref" in row) || row.owner !== owner ||
        !isRevisionId(row.chapter) || !(row.head === null || isRevisionId(row.head))) return invalid();
    let chapter = chapters.at(-1);
    if (chapter?.chapterId !== row.chapter) {
      if (chapter && chapter.chapterId >= row.chapter) return invalid();
      chapter = { chapterId: row.chapter, currentRevisionId: row.head, revisions: [] };
      chapters.push(chapter);
    } else if (chapter.currentRevisionId !== row.head || row.head === null) return invalid();
    if (row.head === null) {
      if (row.sequence !== null || row.parent !== null || row.ref !== null) return invalid();
    } else {
      if (row.sequence !== chapter.revisions.length + 1 ||
          row.parent !== (chapter.revisions.at(-1)?.id ?? null) || !isRevisionRef(row.ref)) return invalid();
      chapter.revisions.push(row.ref);
    }
  }
  for (const chapter of chapters) {
    if ((chapter.revisions.at(-1)?.id ?? null) !== chapter.currentRevisionId) return invalid();
  }
  return parseRecoveryManifest({ version: 1, chapters });
}

// V1 has no owner authentication. Compare with an independently held, trusted
// owner snapshot before resolving even one key. Never trust an imported owner field.
export async function verifyBound(bytes: Uint8Array, trusted: RecoveryManifest,
  content: Pick<ChapterContentPort, "get">, budget: RecoveryVerificationBudget) {
  const decoded = decodeRecoveryManifest(bytes);
  if (!Buffer.from(encodeRecoveryManifest(decoded)).equals(encodeRecoveryManifest(trusted))) {
    throw new Error("SNAPSHOT_MISMATCH");
  }
  return verifyRecoveryManifest(decoded, content, budget);
}
