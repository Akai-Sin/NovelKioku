import "server-only";
import type { ReaderScope } from "../../modules/reader/contracts.ts";
import { validCipherRecord } from "./cipher-store.ts";
import { createChapterPool, type DatabaseConfig } from "./pool.ts";

export type HeadArguments = { novel:string; volume:string; chapter:string };

export function decodeHead(bytes:unknown, scope:ReaderScope) {
  if (!Buffer.isBuffer(bytes) || bytes.length>2048) throw new Error("INVALID_HEAD");
  const row:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  if (row===null) return "unavailable";
  if (!row || typeof row!=="object" || Object.keys(row).length!==5 ||
      !("ownerId" in row) || row.ownerId!==scope.ownerId ||
      !("novelId" in row) || row.novelId!==scope.novelId ||
      !("volumeId" in row) || row.volumeId!==scope.volumeId ||
      !("chapterId" in row) || row.chapterId!==scope.chapterId || !("head" in row))
    throw new Error("INVALID_HEAD");
  const head=row.head;
  if (head===null) return "unpublished";
  if (!validCipherRecord(head,scope.ownerId,scope.chapterId) || !head.digest || head.conflict)
    throw new Error("INVALID_HEAD");
  return {...head,digest:head.digest};
}

export function chapterHeads(config:DatabaseConfig) {
  const sql=createChapterPool(config);
  let attempts=0, calls=0, completed=0, maxBytes=0, outstanding=0;
  return {
    async get(scope:ReaderScope) {
      if (outstanding>=2) throw new Error("BUSY");
      const signal=AbortSignal.timeout(10000);
      const args:HeadArguments={novel:scope.novelId,volume:scope.volumeId,chapter:scope.chapterId};
      attempts++;
      const transaction=sql.begin("read only",async tx=>{
        signal.throwIfAborted();
        const [before]=await tx`select session_user as login,current_user as role,
          nullif(current_setting('novelkioku.verified_owner',true),'') as prior`.signal(signal);
        if (before?.login!=="nk_chapter_reader" || before.role!==before.login || before.prior!==null)
          throw new Error();
        await tx`set local role nk_read_call`.signal(signal);
        const [active]=await tx`select current_user as role,
          set_config('novelkioku.verified_owner',${scope.ownerId},true) as owner`.signal(signal);
        if (active?.role!=="nk_read_call" || active.owner!==scope.ownerId) throw new Error();
        calls++;
        const rows=await tx`select nk_read.chapter_head(${args.novel}::uuid,${args.volume}::uuid,
          ${args.chapter}::uuid)`.raw().signal(signal);
        const bytes=rows[0]?.[0];
        if (rows.length!==1 || rows[0]?.length!==1 || !Buffer.isBuffer(bytes)) throw new Error();
        maxBytes=Math.max(maxBytes,bytes.length);
        return decodeHead(bytes,scope);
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
