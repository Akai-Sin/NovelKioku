import "server-only";
import { parseReaderResult, byteOffsetToUtf16 } from "../../modules/reader/contracts.ts";
import { randomBytes } from "node:crypto";
import { isRevisionId } from "../../shared/revision-values.ts";
import { validMark,type Published } from "../../modules/reader/progress.ts";
import { decodeBookmarks, validCommand, type Command, type BookmarkView } from "../../modules/reader/bookmarks.ts";
import { createBookmarkPool, type DatabaseConfig } from "./pool.ts";
import { createAdmission, type AuthConfig } from "./session.ts";

// Internal only. The composition binds the verified publication, never a browser-supplied result.
export function bookmarkStore(config:{auth:AuthConfig;admittedOwner:string;bookmarks:DatabaseConfig}) {
  const admit=createAdmission(config.auth,config.admittedOwner);
  const host=config.auth.origin==="http://127.0.0.1:54321" ? "127.0.0.1" : "db."+new URL(config.auth.origin).hostname;
  if(config.bookmarks.host!==host) throw new Error("DATABASE_CONFIG");
  const sql=createBookmarkPool(config.bookmarks);
  let admissions=0,bytes=0,attempts=0,calls=0,writes=0,busy=false,closed=false;
  return {
    async run(token:string,source:Published,command:Command,live=()=>true) {
      if (closed || busy) throw new Error("BOOKMARK_UNAVAILABLE");
      const row=parseReaderResult(source,{...source,ownerId:config.admittedOwner});
      const {op}=command;
      const mark=op==="create"?command.mark:null;
      const entry="entry" in command?command.entry:null;
      if(row.state!=="published" || (op==="create" && !validMark(mark)) ||
        ((op==="resume" || op==="remove") && !isRevisionId(entry))) throw new Error("INVALID_BOOKMARK");
      if(mark!==null) byteOffsetToUtf16(row.text,mark);
      busy=true;
      let running=false;
      try {
        admissions++;
        const owner=await admit(token);
        if(closed || !live()) throw new Error();
        attempts++;
        const signal=AbortSignal.timeout(10000);
        const task=sql.begin("isolation level read committed",async tx=>{
          signal.throwIfAborted();
          const [before]=await tx`select session_user as login,current_user as role,
            nullif(current_setting('novelkioku.verified_owner',true),'') as prior`.signal(signal);
          if(before?.login!=="nk_book_login" || before.role!==before.login || before.prior!==null) throw new Error();
          await tx`set local role nk_book_call`.signal(signal);
          const [scope]=await tx`select current_user as role,set_config('novelkioku.verified_owner',${owner},true) as owner`.signal(signal);
          if(scope?.role!=="nk_book_call" || scope.owner!==owner || closed || !live()) throw new Error();
          calls++;
          if(op==="create" || op==="remove") writes++;
          const rows=await tx`select nk_book.manage(${row.novelId}::uuid,${row.volumeId}::uuid,
            ${row.chapterId}::uuid,${row.revisionId}::uuid,${op}::text,${entry}::uuid,${mark}::integer) as result`.signal(signal);
          if(rows.length!==1 || !live() || closed) throw new Error();
          const raw=rows[0]?.result;
          const decoded=decodeBookmarks(raw,row.text,op);
          bytes+=Buffer.byteLength(raw);
          return decoded;
        });
        running=true;
        const settled=task.finally(()=>{busy=false;});
        const deadline=new Promise<never>((_,reject)=>signal.addEventListener("abort",()=>reject(new Error()),{once:true}));
        const result=await Promise.race([settled,deadline]);
        signal.throwIfAborted();
        return result;
      } catch { throw new Error("BOOKMARK_UNAVAILABLE"); }
      finally { if(!running) busy=false; }
    },
    usage:()=>({admissions,attempts,calls,writes,bytes}),
    async close() { closed=true; await sql.end({timeout:5}); },
  };
}


export function bookmarkSession(run:(row:Published,command:Command,live:()=>boolean)=>Promise<BookmarkView>) {
  let current:{handle:string;source:Published}|undefined;
  let busy=false,remaining=128,uncertain=false;
  const entries=new Map<string,string>();
  function bind(choice?:typeof current) {
    entries.clear();
    current=choice;
    uncertain=false;
  }
  async function act(handle:string,input:Command):Promise<BookmarkView> {
    const chapter=current;
    if(!chapter || chapter.handle!==handle || busy) return {state:"unavailable"};
    if(!remaining) return {state:"limit"};
    if(!validCommand(input)) return {state:"invalid"};
    if(uncertain && input.op!=="list") return {state:"unavailable"};
    const command={...input};
    if("entry" in command) {
      const id=entries.get(command.entry);
      if(!id) return {state:"unavailable"};
      command.entry=id;
    }
    if(command.op==="create") {
      try { byteOffsetToUtf16(chapter.source.text,command.mark); }
      catch { return {state:"invalid"}; }
    }
    const live=()=>current===chapter;
    busy=true;
    remaining--;
    if(command.op!=="resume") entries.clear();
    try {
      const result=await run(chapter.source,command,live);
      if(!live()) return {state:"unavailable"};
      if(result.state==="list") {
        uncertain=false;
        return {state:"list",items:result.items.map(item=>{
          const handle=randomBytes(24).toString("base64url");
          entries.set(handle,item.handle);
          return {handle,offset:item.offset};
        })};
      }
      if(result.state!=="current") entries.clear();
      if(result.state==="unavailable") uncertain=true;
      return result;
    } catch {
      if(live()) { entries.clear(); uncertain=true; }
      return {state:"unavailable"};
    } finally { busy=false; }
  }
  return {act,bind};
}
