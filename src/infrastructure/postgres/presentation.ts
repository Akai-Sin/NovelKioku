import { searchPresentation,type SearchRead } from "./search-presentation.ts";
import type { Published } from "../../modules/reader/progress.ts";
import "server-only";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { parseCatalogPage, parseCatalogQuery, type CatalogListQuery, type CatalogPage }
  from "../../modules/library/catalog-contracts.ts";
import { parseReaderResult, type ChapterSelection, type ReaderResult } from "../../modules/reader/contracts.ts";
import { MAX_CHAPTER_BYTES } from "../../shared/revision-values.ts";
import type { Listing, LoadListing, ReadChapter, ChapterView } from "../../modules/library/view.ts";

type Read = (query: CatalogListQuery) => Promise<CatalogPage | null>;

// No browser-supplied owner, SQL, parent ID, page size or raw cursor. The bound
// reader verifies the live session on every request, including continuations.
export function presentation(read: Read, owner: string, pageSize = 6,
  chapter?:(selection:ChapterSelection)=>Promise<ReaderResult>,
  bind?:(choice?:{handle:string;source:Published})=>void, search?:SearchRead) {
  const tools=searchPresentation(owner,pageSize,search,!!chapter);
  let revisionKey=randomBytes(32);
  const choices=new Map<string,ChapterSelection>();
  let active=0, maxViewBytes=0, peakHandles=0;
  const handles = new Map<string,CatalogListQuery>();
  let generation = 0, calls = 0, maxBytes = 0, pending = 0;
  function reset() {
    tools.reset();
    bind?.();
    generation++;
    revisionKey=randomBytes(32);
    handles.clear();
    choices.clear();
  }
  function query(value:unknown) {
    const q = parseCatalogQuery(value);
    if (q.operation === "getNovel") throw new Error();
    return q;
  }
  const first = query({ operation:"listNovels",pageSize });
  const load: LoadListing = async handle => {
    if (handle === null) reset();
    bind?.();
    const target=handle===null?undefined:tools.target(handle);
    tools.reset();
    if (handle && target && "operation" in target && handles.size+pageSize+2<=256) handles.set(handle,target);
    const q = handle === null ? first : handles.get(handle);
    if (!q || pending>=2 || handles.size+pageSize+1>256) throw new Error("LIST_UNAVAILABLE");
    choices.clear();
    const request = ++generation;
    pending++;
    try {
      calls++;
      const page = await read(q);
      if (generation!==request) throw new Error();
      if (page===null) {
        if (q.operation==="listNovels") throw new Error();
        return null;
      }
      if (page.rows.length>pageSize) throw new Error();
      const { rows } = parseCatalogPage(page.rows,q,owner);
      const staged = new Map<string,CatalogListQuery>();
      function issue(value:unknown) {
        const id = randomUUID();
        staged.set(id,query(value));
        return id;
      }
      const selections=new Map<string,ChapterSelection>();
      function select({novelId,volumeId,chapterId}:ChapterSelection) {
        if (!chapter) return null;
        const id=randomUUID();
        selections.set(id,{novelId,volumeId,chapterId});
        return id;
      }
      let next = null;
      if (page.next!==null) {
        const last = rows.at(-1);
        if (!last || rows.length!==pageSize || page.next.after!==("position" in last ? last.position : last.novelId))
          throw new Error();
        next = issue({ ...q,cursor:page.next });
      }
      const result: Listing = {
        kind:q.operation==="listNovels" ? "novels" : q.operation==="listVolumes" ? "volumes" : "chapters",
        items:rows.map(row=>({
          title:row.title, position:"position" in row ? row.position : null,
          open:"chapterId" in row ? select(row) : "volumeId" in row
            ? issue({ operation:"listChapters",novelId:row.novelId,volumeId:row.volumeId,pageSize })
            : issue({ operation:"listVolumes",novelId:row.novelId,pageSize }),
        })),
        next,
      };
      const bytes = Buffer.byteLength(JSON.stringify(result));
      if (bytes>524288) throw new Error();
      maxBytes = Math.max(maxBytes,bytes);
      for (const [id,value] of staged) handles.set(id,value);
      for (const [id,value] of selections) choices.set(id,value);
      peakHandles=Math.max(peakHandles,handles.size+choices.size);
      tools.listed(q);
      return result;
    } catch {
      throw new Error("LIST_UNAVAILABLE");
    } finally { pending--; }
  };
  const open:ReadChapter=async handle=>{
    const target=tools.target(handle);
    if (target && "chapterId" in target) {
      choices.clear();
      choices.set(handle,target);
    }
    const selection=choices.get(handle);
    if (!chapter || !selection || active>=2) throw new Error("READ_FAILED");
    const request=++generation;
    tools.reset();
    bind?.();
    active++;
    try {
      const raw=await chapter({...selection});
      if (request!==generation) throw new Error();
      const result=parseReaderResult(raw,{...selection,ownerId:owner});
      // A session-bound, non-redeemable display token. Never send the immutable SQL ID.
      const view:ChapterView=result.state==="published"
        ? {state:result.state,text:result.text,revision:createHmac("sha256",bind?randomBytes(32):revisionKey)
          .update(result.chapterId).update(result.revisionId).digest("base64url")}
        : {state:result.state};
      const bytes=Buffer.byteLength(JSON.stringify(view));
      if (bytes>6*MAX_CHAPTER_BYTES+128) throw new Error();
      if(view.state==="published" && result.state==="published") {
        tools.opened(view.revision,result);
        bind?.({handle:view.revision,source:result});
      }
      maxViewBytes=Math.max(maxViewBytes,bytes);
      return view;
    } catch { throw new Error("READ_FAILED"); }
    finally { active--; }
  };
  return { load,open,reset,titles:tools.titles,find:tools.find,usage:()=>({ calls,maxBytes,maxViewBytes,peakHandles,active }) };
}
