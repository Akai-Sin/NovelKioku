import "server-only";
import type { createPool } from "./pool.ts";
import { isRevisionId, MAX_CHAPTER_BYTES } from "../../modules/storage/revision-validation.ts";
import { version, overhead } from "./envelope.ts";

export type Arguments = {
  op: string; target: string; ticket: string; base: string; size_bytes: number;
  wrapping: number; signing: number; proof: string; checksum: string;
};
export type Reservation = {
  owner_id: string; chapter_id: string; revision: string; object_id: string;
  parent: string | null; request_id: string; kek: number; mac: number;
  format: number; bytes: number; fingerprint: string; conflict: boolean;
};
export type Commit = { owner_id: string; chapter_id: string; revision: string; seq: number; digest: string };
type RecordState = Reservation & { digest: string | null };
type Input = Pick<Reservation, "request_id" | "parent" | "bytes" | "kek" | "mac" | "fingerprint">;

export function validCipherRecord(row: unknown, owner: string, chapter: string): row is RecordState {
  if (!row || typeof row !== "object" || Array.isArray(row)) return false;
  const r: Record<string, unknown> = Object.fromEntries(Object.entries(row));
  const hex = (v: unknown) => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
  return Object.keys(r).length === 13 && r.owner_id === owner && r.chapter_id === chapter &&
    isRevisionId(r.revision) && isRevisionId(r.object_id) && r.object_id !== r.revision &&
    r.parent !== r.revision && (r.parent === null || isRevisionId(r.parent)) &&
    typeof r.request_id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(r.request_id) &&
    version(r.kek) && version(r.mac) && r.format === 1 && hex(r.fingerprint) &&
    typeof r.bytes === "number" && Number.isInteger(r.bytes) && r.bytes >= overhead &&
    r.bytes <= MAX_CHAPTER_BYTES + overhead && typeof r.conflict === "boolean" &&
    (r.digest === null || (!r.conflict && hex(r.digest)));
}

export function cipherStore(sql: ReturnType<typeof createPool>, owner: string, chapter: string, count?:()=>void) {
  if (!isRevisionId(owner) || !isRevisionId(chapter)) throw new Error("ACCESS_DENIED");
  async function execute(op: "head" | "reserve" | "finish", item?: Input, checksum?: string) {
    try {
      const result = await sql.begin("isolation level read committed", async tx => {
        await tx`set local statement_timeout = '4s'`;
        await tx`set local idle_in_transaction_session_timeout = '5s'`;
        await tx`set local role nk_publisher`;
        const [login] = await tx`select session_user as login, current_user as role,
          set_config('novelkioku.verified_owner', ${owner}, true) as owner`;
        if (login?.login !== "nk_server" || login.role !== "nk_publisher" || login.owner !== owner)
          throw new Error("ACCESS_DENIED");
        count?.();
        const rows = await tx`select nk_cipher.publish(${op}::text,${chapter}::uuid,${item?.request_id ?? null}::text,
          ${item?.parent ?? null}::uuid,${item?.bytes ?? null}::integer,${item?.kek ?? null}::bigint,
          ${item?.mac ?? null}::bigint,${item?.fingerprint ?? null}::text,${checksum ?? null}::text) as value`;
        const row: unknown = rows[0]?.value;
        if (op === "head" && row === null) return { row: null };
        if (rows.length !== 1 || !validCipherRecord(row, owner, chapter) || (op === "head" && !row.digest) ||
            (item && (row.request_id !== item.request_id || row.parent !== item.parent || row.bytes !== item.bytes)))
          throw new Error("INVALID_STORAGE_METADATA");
        return { row };
      });
      return result.row;
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "P0001" &&
        ["CAPACITY", "CHAPTER_NOT_FOUND", "REVISION_CONFLICT", "IDEMPOTENCY_MISMATCH"].includes(error.message))
        throw new Error(error.message);
      throw new Error("METADATA_UNAVAILABLE");
    }
  }
  return {
    head: () => execute("head"),
    async reserve(input: Input) {
      const row = await execute("reserve", input);
      if (!row) throw new Error("INVALID_STORAGE_METADATA");
      return row;
    },
    async finish(input: RecordState, checksum: string) {
      const row = await execute("finish", input, checksum);
      if (!row || row.revision !== input.revision || row.object_id !== input.object_id ||
          row.kek !== input.kek || row.mac !== input.mac || row.fingerprint !== input.fingerprint ||
          (!row.conflict && row.digest !== checksum)) throw new Error("INVALID_STORAGE_METADATA");
      return row;
    },
  };
}
