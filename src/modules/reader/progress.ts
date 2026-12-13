import { isRevisionId, MAX_CHAPTER_BYTES } from "../../shared/revision-values.ts";
import { byteOffsetToUtf16, type ReaderResult } from "./contracts.ts";

export type Published=Extract<ReaderResult,{state:"published"}>;
export type SavedProgress={
  owner_id:string;chapter_id:string;revision:string;locator_version:number;
  byte_offset:number;row_version:number;saved_at:string;
};
export type ProgressView =
  | {state:"current";byteOffset:number;index:number}
  | {state:"missing"|"saved"|"unchanged"|"outdated"|"older"|"conflict"|"limit"|"invalid"|"unavailable"};
export type ProgressAction=(handle:string,mark:number|null)=>Promise<ProgressView>;
export const maxVersion=2147483647;
export function validVersion(v:unknown):v is number {
  return typeof v==="number" && Number.isInteger(v) && !Object.is(v,-0) && v>=0 && v<=maxVersion;
}
export function validMark(v:unknown):v is number {
  return validVersion(v) && v<=MAX_CHAPTER_BYTES;
}
export function validSaved(row:SavedProgress) {
  if (!isRevisionId(row.owner_id) || !isRevisionId(row.chapter_id) || !isRevisionId(row.revision) ||
    row.locator_version!==1 || !validMark(row.byte_offset) || !validVersion(row.row_version) || row.row_version===0 ||
    typeof row.saved_at!=="string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?\+00:00$/.test(row.saved_at))
    return false;
  const date=new Date(row.saved_at);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,19)===row.saved_at.slice(0,19);
}

// SQL returns only bounded states and counters. Only a matching head can carry an offset.
export function decodeProgress(raw:unknown,text:string,expected:number|null):{view:ProgressView;version?:number} {
  if (typeof raw!=="string" || raw.length>48) throw new Error("INVALID_PROGRESS");
  if (raw==="unavailable" || raw==="outdated" || raw==="invalid") return {view:{state:raw}};
  if (expected===null) {
    if (raw==="missing") return {view:{state:raw},version:0};
    const parts=/^(older|current):([1-9]\d{0,9})(?::(0|[1-9]\d{0,6}))?$/.exec(raw);
    const version=Number(parts?.[2]);
    if (parts && validVersion(version)) {
      if (parts[1]==="older" && !parts[3]) return {view:{state:"older"},version};
      const byteOffset=Number(parts[3]);
      if (parts[1]==="current" && validMark(byteOffset))
        return {view:{state:"current",byteOffset,index:byteOffsetToUtf16(text,byteOffset)},version};
    }
  } else if (validVersion(expected)) {
    if (raw==="conflict" || raw==="limit") return {view:{state:raw}};
    if (raw==="saved" && expected<maxVersion) return {view:{state:raw},version:expected+1};
    if (raw==="unchanged" && expected>0) return {view:{state:raw},version:expected};
  }
  throw new Error("INVALID_PROGRESS");
}
