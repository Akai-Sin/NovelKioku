import "server-only";
import { randomUUID } from "node:crypto";
import { parseCatalogPage, parseCatalogQuery, type CatalogListQuery, type CatalogPage }
  from "../../modules/library/catalog-contracts.ts";
import type { Listing, LoadListing } from "../../modules/library/view.ts";

type Read = (query: CatalogListQuery) => Promise<CatalogPage | null>;

// No browser-supplied owner, SQL, parent ID, page size or raw cursor. The bound
// reader verifies the live session on every request, including continuations.
export function presentation(read: Read, owner: string, pageSize = 6) {
  const handles = new Map<string,CatalogListQuery>();
  let generation = 0, calls = 0, maxBytes = 0, pending = 0;
  function reset() {
    generation++;
    handles.clear();
  }
  function query(value:unknown) {
    const q = parseCatalogQuery(value);
    if (q.operation === "getNovel") throw new Error();
    return q;
  }
  const first = query({ operation:"listNovels",pageSize });
  const load: LoadListing = async handle => {
    if (handle === null) reset();
    const q = handle === null ? first : handles.get(handle);
    if (!q || pending>=2 || handles.size+pageSize+1>256) throw new Error("LIST_UNAVAILABLE");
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
          open:"chapterId" in row ? null : "volumeId" in row
            ? issue({ operation:"listChapters",novelId:row.novelId,volumeId:row.volumeId,pageSize })
            : issue({ operation:"listVolumes",novelId:row.novelId,pageSize }),
        })),
        next,
      };
      const bytes = Buffer.byteLength(JSON.stringify(result));
      if (bytes>524288) throw new Error();
      maxBytes = Math.max(maxBytes,bytes);
      for (const [id,value] of staged) handles.set(id,value);
      return result;
    } catch {
      throw new Error("LIST_UNAVAILABLE");
    } finally { pending--; }
  };
  return { load, reset, usage:()=>({ calls,maxBytes }) };
}
