import "server-only";
import { createAdmission, type AuthConfig } from "./session.ts";
import { createSearchPool, type DatabaseConfig } from "./pool.ts";
import { parseSearchQuery } from "../../modules/search/contracts.ts";
import { decodeSearch } from "./search-frame.ts";

export interface SearchArguments {
  kind: string;
  needle: string;
  novel: string;
  volume: string;
  page_size: number;
  after_key: string;
}

export function createSearchServer(config: {
  auth: AuthConfig;
  admittedOwner: string;
  database: DatabaseConfig;
}) {
  const admit = createAdmission(config.auth, config.admittedOwner);
  const host = config.auth.origin === "http://127.0.0.1:54321"
    ? "127.0.0.1" : "db." + new URL(config.auth.origin).hostname;
  if (config.database.host !== host) throw new Error("DATABASE_CONFIG");
  const sql = createSearchPool(config.database);
  let attempts=0, calls=0, admissions=0, pending=0, maxBytes=0, totalBytes=0, closed=false;
  return {
    async search(token:string, request:unknown) {
      const q=parseSearchQuery(request);
      if (closed || pending>=4) throw new Error("SEARCH_UNAVAILABLE");
      pending++;
      try {
        admissions++;
        const owner=await admit(token);
        if (closed) throw new Error();
        const signal=AbortSignal.timeout(10000);
        const args:{[K in keyof SearchArguments]:SearchArguments[K]|null}={
          kind:q.kind, needle:q.query, novel:q.scopeNovelId, volume:q.scopeVolumeId,
          page_size:q.pageSize, after_key:q.cursor ? JSON.stringify(q.cursor) : null,
        };
        attempts++;
        const result = await sql.begin("read only", async tx => {
          const [before] = await tx`select session_user as login,current_user as role,
            nullif(current_setting('novelkioku.verified_owner',true),'') as prior`.signal(signal);
          if (before?.login !== "nk_search_login" || before.role !== "nk_search_login" || before.prior !== null)
            throw new Error();
          await tx`set local statement_timeout = '4s'`.signal(signal);
          await tx`set local idle_in_transaction_session_timeout = '5s'`.signal(signal);
          await tx`set local role nk_search_call`.signal(signal);
          const [scope] = await tx`select session_user as login,current_user as role,
            set_config('novelkioku.verified_owner',${owner},true) as owner`.signal(signal);
          if (scope?.login !== "nk_search_login" || scope.role !== "nk_search_call" || scope.owner !== owner)
            throw new Error();
          calls++;
          const rows=await tx`select nk_search.find_titles(${args.kind}::text,${args.needle}::text,
            ${args.novel}::uuid,${args.volume}::uuid,${args.page_size}::integer,${args.after_key}::text)`.raw().signal(signal);
          const [reset]=await tx`select current_user as role`.signal(signal);
          if (reset?.role!=="nk_search_call") throw new Error();
          return decodeSearch(rows,q,owner);
        });
        signal.throwIfAborted();
        if (closed) throw new Error();
        totalBytes+=result.bytes;
        maxBytes=Math.max(maxBytes,result.bytes);
        return result.value;
      } catch {
        throw new Error("SEARCH_UNAVAILABLE");
      } finally { pending--; }
    },
    usage:()=>({admissions,attempts,calls,pending,maxBytes,totalBytes}),
    close:()=>{ closed=true; return sql.end({timeout:5}); },
  };
}
