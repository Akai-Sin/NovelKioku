import "server-only";
import { parseReaderResult, byteOffsetToUtf16 } from "../../modules/reader/contracts.ts";
import { decodeProgress, validMark, validVersion, type ProgressView, type Published } from "../../modules/reader/progress.ts";
import { createProgressPool, type DatabaseConfig } from "./pool.ts";
import { createAdmission, type AuthConfig } from "./session.ts";

export type ProgressArguments={novel:string;volume:string;chapter:string;edition:string;expected:number;mark:number};

// Internal only. The composition binds the verified publication, never a browser-supplied result.
export function progressStore(config:{auth:AuthConfig;admittedOwner:string;progress:DatabaseConfig}) {
  const admit=createAdmission(config.auth,config.admittedOwner);
  const host=config.auth.origin==="http://127.0.0.1:54321" ? "127.0.0.1" : "db."+new URL(config.auth.origin).hostname;
  if(config.progress.host!==host) throw new Error("DATABASE_CONFIG");
  const sql=createProgressPool(config.progress);
  let attempts=0,calls=0,writes=0,busy=false,closed=false;
  return {
    async run(token:string,source:Published,expected:number|null,mark:number|null,live=()=>true) {
      if (closed || busy) throw new Error("PROGRESS_UNAVAILABLE");
      const row=parseReaderResult(source,{...source,ownerId:config.admittedOwner});
      if(row.state!=="published" || (mark===null ? expected!==null : !validVersion(expected)||!validMark(mark)))
        throw new Error("INVALID_PROGRESS");
      if(mark!==null) byteOffsetToUtf16(row.text,mark);
      busy=true;
      let running=false;
      try {
        const owner=await admit(token);
        if(closed || !live()) throw new Error();
        attempts++;
        const signal=AbortSignal.timeout(10000);
        const task=sql.begin("isolation level read committed",async tx=>{
          signal.throwIfAborted();
          const [before]=await tx`select session_user as login,current_user as role,
            nullif(current_setting('novelkioku.verified_owner',true),'') as prior`.signal(signal);
          if(before?.login!=="nk_progress_login" || before.role!==before.login || before.prior!==null) throw new Error();
          await tx`set local role nk_progress_call`.signal(signal);
          const [scope]=await tx`select current_user as role,set_config('novelkioku.verified_owner',${owner},true) as owner`.signal(signal);
          if(scope?.role!=="nk_progress_call" || scope.owner!==owner || closed || !live()) throw new Error();
          calls++;
          if(mark!==null) writes++;
          const rows=await tx`select nk_progress.locate(${row.novelId}::uuid,${row.volumeId}::uuid,
            ${row.chapterId}::uuid,${row.revisionId}::uuid,${expected}::integer,${mark}::integer) as result`.signal(signal);
          if(rows.length!==1 || !live() || closed) throw new Error();
          return decodeProgress(rows[0]?.result,row.text,expected);
        });
        running=true;
        const settled=task.finally(()=>{busy=false;});
        const deadline=new Promise<never>((_,reject)=>signal.addEventListener("abort",()=>reject(new Error()),{once:true}));
        const result=await Promise.race([settled,deadline]);
        signal.throwIfAborted();
        return result;
      } catch { throw new Error("PROGRESS_UNAVAILABLE"); }
      finally { if(!running) busy=false; }
    },
    usage:()=>({attempts,calls,writes}),
    async close() { closed=true; await sql.end({timeout:5}); },
  };
}

// Keep exactly one verified chapter in this mount. No caller chooses owner, version or revision.
export function progressSession(run:(row:Published,expected:number|null,mark:number|null,live:()=>boolean)
  =>ReturnType<ReturnType<typeof progressStore>["run"]>) {
  let current:{handle:string;source:Published}|undefined;
  let version:number|undefined,busy=false,remaining=128;
  function bind(choice?:typeof current) { current=choice; version=undefined; }
  async function act(handle:string,mark:number|null):Promise<ProgressView> {
    const selected=current;
    if(!selected || handle!==selected.handle || busy) return {state:"unavailable"};
    if(remaining===0) return {state:"limit"};
    if(mark!==null) {
      if(version===undefined) return {state:"conflict"};
      if(!validMark(mark)) return {state:"invalid"};
      try { byteOffsetToUtf16(selected.source.text,mark); } catch { return {state:"invalid"}; }
    }
    const expected=mark===null ? null : version??null;
    version=undefined;
    busy=true;
    remaining--;
    const live=()=>selected===current;
    try {
      const result=await run(selected.source,expected,mark,live);
      if(!live()) return {state:"unavailable"};
      version=result.version;
      return result.view;
    } catch { return {state:"unavailable"}; }
    finally { busy=false; }
  }
  return {bind,act};
}
