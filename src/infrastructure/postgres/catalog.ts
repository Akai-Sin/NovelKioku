import "server-only";
import { createAdmission, type AuthConfig } from "./session.ts";
import { createCatalogPool, type DatabaseConfig } from "./pool.ts";
import { MAX_CATALOG_RESPONSE_BYTES, parseCatalogPage, parseCatalogQuery, parseNovelResult,
  type CatalogQuery } from "../../modules/library/catalog-contracts.ts";

// Supabase generates non-null argument types even for nullable SQL parameters.
export interface CatalogArguments {
  op: string;
  novel: string;
  volume: string;
  page_size: number;
  after_id: string;
  after_position: number;
}

export function decodeCatalog(rows: unknown, q: CatalogQuery, owner: string) {
  if (!Array.isArray(rows) || rows.length !== 1 || !Array.isArray(rows[0]) ||
      rows[0].length !== 1) throw new Error("CATALOG_FRAME");
  const bytes: unknown = rows[0][0];
  if (!Buffer.isBuffer(bytes) || bytes.length > MAX_CATALOG_RESPONSE_BYTES) throw new Error("CATALOG_FRAME");
  const data: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes));
  const value = q.operation === "getNovel" ? parseNovelResult(data, q, owner)
    : data === null && q.operation !== "listNovels" ? null : parseCatalogPage(data, q, owner);
  return { value, bytes: bytes.length };
}

export function createCatalogServer(config: {
  auth: AuthConfig;
  admittedOwner: string;
  reader: DatabaseConfig;
}) {
  const admit = createAdmission(config.auth, config.admittedOwner);
  const host = config.auth.origin === "http://127.0.0.1:54321"
    ? "127.0.0.1" : "db." + new URL(config.auth.origin).hostname;
  if (config.reader.host !== host) throw new Error("DATABASE_CONFIG");
  const sql = createCatalogPool(config.reader);
  let attempts = 0, calls = 0, maxBytes = 0, closed=false;
  return {
    async read(token: string, request: unknown) {
      if (closed) throw new Error("CATALOG_UNAVAILABLE");
      const q = parseCatalogQuery(request);
      const owner = await admit(token);
      if (closed) throw new Error("CATALOG_UNAVAILABLE");
      const signal = AbortSignal.timeout(10000);
      const args: { [K in keyof CatalogArguments]: CatalogArguments[K] | null } = {
        op: q.operation, novel: "novelId" in q ? q.novelId : null,
        volume: "volumeId" in q ? q.volumeId : null, page_size: "pageSize" in q ? q.pageSize : null,
        after_id: q.operation === "listNovels" ? q.cursor?.after ?? null : null,
        after_position: q.operation === "listChapters" || q.operation === "listVolumes" ? q.cursor?.after ?? null : null,
      };
      try {
        attempts++;
        const result = await sql.begin("read only", async tx => {
          const [before] = await tx`select session_user as login,current_user as role,
            nullif(current_setting('novelkioku.verified_owner',true),'') as prior`.signal(signal);
          if (before?.login !== "nk_reader" || before.role !== "nk_reader" || before.prior !== null)
            throw new Error();
          await tx`set local statement_timeout = '4s'`.signal(signal);
          await tx`set local idle_in_transaction_session_timeout = '5s'`.signal(signal);
          await tx`set local role nk_catalog_call`.signal(signal);
          const [scope] = await tx`select session_user as login,current_user as role,
            set_config('novelkioku.verified_owner',${owner},true) as owner`.signal(signal);
          if (scope?.login !== "nk_reader" || scope.role !== "nk_catalog_call" || scope.owner !== owner)
            throw new Error();
          calls++;
          const rows = await tx`select nk_catalog.read_page(${args.op}::text,${args.novel}::uuid,
            ${args.volume}::uuid,${args.page_size}::integer,${args.after_id}::uuid,
            ${args.after_position}::integer) as payload`.raw().signal(signal);
          return decodeCatalog(rows, q, owner);
        });
        signal.throwIfAborted();
        if (closed) throw new Error();
        maxBytes = Math.max(maxBytes, result.bytes);
        return result.value;
      } catch {
        throw new Error("CATALOG_UNAVAILABLE");
      }
    },
    usage: () => ({ attempts, calls, maxBytes }),
    close: () => { closed=true; return sql.end({timeout:5}); },
  };
}
