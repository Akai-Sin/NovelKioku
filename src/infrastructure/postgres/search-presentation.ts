import "server-only";
import { randomUUID } from "node:crypto";
import type { CatalogListQuery } from "../../modules/library/catalog-contracts.ts";
import type { FindAction,TitleAction } from "../../modules/library/view.ts";
import { parseSearchPage,parseSearchQuery,type SearchPage,type SearchQuery } from "../../modules/search/contracts.ts";
import { findInVerifiedChapter,parseChapterTerm } from "../../modules/search/chapter.ts";
import { scalarBytes,type ChapterSelection,type ReaderResult } from "../../shared/reader-values.ts";

export type SearchRead=(q:SearchQuery)=>Promise<SearchPage>;
type Published=Extract<ReaderResult,{state:"published"}>;

export function searchPresentation(owner:string,pageSize:number,read?:SearchRead,canOpen=false) {
  const targets=new Map<string,CatalogListQuery|ChapterSelection>();
  let listing:CatalogListQuery|undefined;
  let continuation:{handle:string;query:SearchQuery}|undefined;
  let edition:{handle:string;source:Published}|undefined;
  let generation=0,pending=0;
  function clear() {
    generation++;
    targets.clear();
    continuation=undefined;
  }
  function reset() {
    clear();
    listing=edition=undefined;
  }
  const titles:TitleAction=async(kind,term,local,after)=>{
    const scope=listing;
    if (!read || !scope || typeof local!=="boolean" || (local && (scope.operation==="listNovels" ||
      (scope.operation==="listChapters" && kind!=="chapter")))) return {state:"invalid"};
    const saved=continuation;
    clear();
    const request=generation;
    if (pending>=2) return {state:"error"};
    if (after!==null && (!saved || after!==saved.handle)) return {state:"invalid"};
    let q:SearchQuery;
    try {
      q=parseSearchQuery({kind,query:term,pageSize:Math.min(pageSize,20),
        scopeNovelId:local && "novelId" in scope?scope.novelId:null,
        scopeVolumeId:local && "volumeId" in scope?scope.volumeId:null,
        cursor:after===null?null:saved?.query.cursor});
    } catch { return {state:"invalid"}; }
    pending++;
    try {
      const raw=await read(q);
      if (generation!==request) return {state:"unavailable"};
      const page=parseSearchPage(raw,q,owner);
      if (page.state==="unavailable") return {state:"unavailable"};
      const items=page.rows.map(({title,novelId,volumeId,chapterId})=>{
        if (chapterId && !canOpen) return {title,open:null};
        const open=randomUUID();
        if (chapterId && volumeId) targets.set(open,{novelId,volumeId,chapterId});
        else if (volumeId) targets.set(open,{operation:"listChapters",novelId,volumeId,pageSize,cursor:null});
        else targets.set(open,{operation:"listVolumes",novelId,pageSize,cursor:null});
        return {title,open};
      });
      const next=page.next?randomUUID():null;
      if (next) continuation={handle:next,query:{...q,cursor:page.next}};
      return {state:"ready",items,next};
    } catch { return {state:"error"}; }
    finally { pending--; }
  };
  const find:FindAction=async(revision,term)=>{
    if (!edition || edition.handle!==revision) return {state:"stale"};
    try { parseChapterTerm(term); } catch { return {state:"invalid"}; }
    const {source}=edition;
    const result=findInVerifiedChapter(source,source,term);
    if (result.state==="unsupported" || result.state==="limit") return {state:result.state};
    if (result.state!=="searched" || source.revisionId!==result.revisionId) return {state:"stale"};
    // Convert at most forty endpoints in one pass, including overlapping spans.
    const offsets=new Map<number,number>();
    const ends=[...new Set(result.matches.flatMap(m=>[m.start,m.end]))].sort((a,b)=>a-b);
    let bytes=0,index=0;
    for (const scalar of source.text) {
      if (bytes===ends[offsets.size]) offsets.set(bytes,index);
      if (offsets.size===ends.length) break;
      bytes+=scalarBytes(scalar);
      index+=scalar.length;
    }
    if (bytes===ends[offsets.size]) offsets.set(bytes,index);
    const position=(n:number)=>{
      const value=offsets.get(n);
      if (value===undefined) throw new Error("INVALID_SPAN");
      return value;
    };
    return {state:"ready",revision,truncated:result.truncated,
      spans:result.matches.map(m=>({start:position(m.start),end:position(m.end)}))};
  };
  return {reset,titles,find,target:(key:string)=>targets.get(key),
    listed(q:CatalogListQuery){listing=q;},
    opened(handle:string,source:Published){edition={handle,source};}};
}
