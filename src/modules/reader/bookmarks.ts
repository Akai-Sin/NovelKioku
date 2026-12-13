import { isRevisionId } from "../../shared/revision-values.ts";
import { byteOffsetToUtf16 } from "./contracts.ts";
import { validMark,type SavedProgress } from "./progress.ts";

export type SavedBookmark=Omit<SavedProgress,"row_version">&{bookmark_id:string};
export type BookmarkArguments={novel:string;volume:string;chapter:string;edition:string;op:string;entry:string;mark:number};
export type Command={op:"list"}|{op:"create";mark:number}|{op:"resume"|"remove";entry:string};
export type BookmarkView=
  | {state:"list";items:{handle:string;offset:number|null}[]}
  | {state:"current";index:number}
  | {state:"created"|"duplicate"|"removed"|"missing"|"older"|"invalid"|"limit"|"unavailable"|"outdated"};
export type BookmarkAction=(handle:string,command:Command)=>Promise<BookmarkView>;

export function validCommand(c:unknown):c is Command {
  if(!c || typeof c!=="object" || !("op" in c) || !Object.hasOwn(c,"op")) return false;
  const keys=Object.keys(c).sort().join();
  return (c.op==="list" && keys==="op") ||
    (c.op==="create" && keys==="mark,op" && "mark" in c && validMark(c.mark)) ||
    ((c.op==="resume"||c.op==="remove") && keys==="entry,op" && "entry" in c &&
      typeof c.entry==="string" && /^[\w-]{32}$/.test(c.entry));
}

export function decodeBookmarks(raw:unknown,text:string,op:Command["op"]):BookmarkView {
  const bad=():never=>{throw new Error("INVALID_BOOKMARK");};
  if(typeof raw!=="string" || raw.length>384) return bad();
  if(raw==="outdated" || raw==="invalid" || raw==="unavailable") return {state:raw};
  if(op==="create" && (raw==="created" || raw==="duplicate" || raw==="limit")) return {state:raw};
  if((op==="remove" || op==="resume") && raw==="missing") return {state:raw};
  if(op==="remove" && raw==="removed") return {state:raw};
  if(op==="resume" && raw==="older") return {state:raw};
  function position(value:string) {
    const offset=Number(value);
    if(!validMark(offset) || String(offset)!==value) return bad();
    return {offset,index:byteOffsetToUtf16(text,offset)};
  }
  if(op==="resume" && raw.startsWith("current:")) return {state:"current",index:position(raw.slice(8)).index};
  if(op!=="list" || !raw.startsWith("list:")) return bad();
  const rows=raw==="list:"?[]:raw.slice(5).split(",");
  if(rows.length>8) return bad();
  const seen=new Set<string>();
  return {state:"list",items:rows.map(row=>{
    const handle=row.slice(0,36),value=row.slice(37);
    if(row[36]!==":" || !isRevisionId(handle) || seen.has(handle)) return bad();
    seen.add(handle);
    return {handle,offset:value==="old"?null:position(value).offset};
  })};
}
