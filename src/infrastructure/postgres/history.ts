import "server-only";
import { parseHistoryPage, parseRevisionSummary, type StudioScope,
  type HistoryQuery, type RevisionQuery } from "../../modules/studio/contracts.ts";
import { decodeHead } from "./chapter-head.ts";
import { overhead } from "./envelope.ts";
import { createHistoryPool, type DatabaseConfig } from "./pool.ts";

export type HistoryArguments = {
  novel:string; volume:string; chapter:string; page_size:number; boundary:number; edition:string;
};

export function decodeHistory(bytes:unknown, scope:StudioScope, query:HistoryQuery | RevisionQuery) {
  const selected="revisionId" in query;
  if (!Buffer.isBuffer(bytes) || bytes.length>(selected?2048:4096)) throw new Error("INVALID_HISTORY");
  const data:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  if (!selected) return {kind:"page" as const,
    page:parseHistoryPage(data===null ? {...scope,state:"unavailable"} : data,query,scope)};
  if (data===null) return null;
  if (!Array.isArray(data) || data.length!==2) throw new Error("INVALID_HISTORY");
  const head=decodeHead(Buffer.from(JSON.stringify(data[1])),scope);
  if (typeof head==="string" || head.revision!==query.revisionId) throw new Error("INVALID_HISTORY");
  const revision=parseRevisionSummary({revisionId:head.revision,parent:head.parent,
    sequence:data[0],byteLength:head.bytes-overhead});
  return {kind:"selected" as const,head,revision};
}

export function historyStore(config:DatabaseConfig) {
  const sql=createHistoryPool(config);
  let attempts=0, calls=0, completed=0, maxBytes=0, outstanding=0;
  return {
    async get(scope:StudioScope,query:HistoryQuery | RevisionQuery) {
      if (outstanding>=2) throw new Error("BUSY");
      const signal=AbortSignal.timeout(10000);
      const args:Pick<HistoryArguments,"novel"|"volume"|"chapter">={novel:scope.novelId,volume:scope.volumeId,chapter:scope.chapterId};
      attempts++;
      const transaction=sql.begin("read only",async tx=>{
        signal.throwIfAborted();
        const [before]=await tx`select session_user as login,current_user as role,
          nullif(current_setting('novelkioku.verified_owner',true),'') as prior`.signal(signal);
        if (before?.login!=="nk_history_login" || before.role!==before.login || before.prior!==null)
          throw new Error();
        await tx`set local role nk_history_call`.signal(signal);
        const [active]=await tx`select current_user as role,
          set_config('novelkioku.verified_owner',${scope.ownerId},true) as owner`.signal(signal);
        if (active?.role!=="nk_history_call" || active.owner!==scope.ownerId) throw new Error();
        calls++;
        const rows=await tx`select nk_history.inspect_revision(${args.novel}::uuid,${args.volume}::uuid,
          ${args.chapter}::uuid,${"pageSize" in query?query.pageSize:null}::integer,
          ${"before" in query?query.before:null}::bigint,${"revisionId" in query?query.revisionId:null}::uuid)`.raw().signal(signal);
        const bytes=rows[0]?.[0];
        if (rows.length!==1 || rows[0]?.length!==1 || !Buffer.isBuffer(bytes)) throw new Error();
        maxBytes=Math.max(maxBytes,bytes.length);
        return decodeHistory(bytes,scope,query);
      });
      outstanding++;
      // Keep the slot until rollback/commit settles, even after caller timeout.
      const deadline=new Promise<never>((_,reject)=>
        signal.addEventListener("abort",()=>reject(new Error()),{once:true}));
      const value=await Promise.race([transaction.finally(()=>{outstanding--;}),deadline]);
      signal.throwIfAborted();
      completed++;
      return value;
    },
    usage:()=>({ attempts,calls,completed,maxBytes,outstanding }),
    close:()=>sql.end({timeout:5}),
  };
}
