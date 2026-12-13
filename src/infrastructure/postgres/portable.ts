import "server-only";
import { createHash } from "node:crypto";
import { encodePortable, importPlan, portableLimits, type PortableVolume } from "../../modules/library/portable.ts";
import { isCatalogId } from "../../modules/library/catalog-writes.ts";
import type { CatalogPage, NovelMetadata } from "../../modules/library/catalog-contracts.ts";

type Access = {
  write(token:string, request:unknown): Promise<string>;
  catalog(token:string, request:unknown): Promise<NovelMetadata | CatalogPage | null>;
  read(token:string, chapter:string, limit:number): Promise<string|null>;
  publish(token:string, chapter:string, expected:null, text:string, request:string): Promise<unknown>;
};
type Outcome = "completed" | "replayed" | "pending" | "conflict" | "unattempted";

function batch() {
  const end = performance.now()+30000;
  let calls = 0;
  return async function run<T>(start:()=>Promise<T>) {
    const ms = end-performance.now();
    if (++calls>73 || ms<=0) throw new Error("BATCH_LIMIT");
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const deadline = new Promise<never>((_,reject) => {
        timer = setTimeout(()=>reject(new Error("BATCH_LIMIT")),ms);
      });
      return await Promise.race([start(),deadline]);
    } finally { clearTimeout(timer); }
  };
}

export async function importVietnamese(access: Access, token:string, raw:Uint8Array,
  review:{ vietnameseOnly:true; sha256:string }) {
  if (!(raw instanceof Uint8Array) || raw.byteLength>portableLimits.document) throw new Error("INVALID_PORTABLE_DOCUMENT");
  const bytes = Buffer.from(raw);
  const plan = importPlan(bytes);
  if (review?.vietnameseOnly !== true || review.sha256 !== createHash("sha256").update(bytes).digest("hex"))
    throw new Error("PORTABLE_REVIEW_REQUIRED");
  const outcomes: Outcome[] = plan.map(()=>"unattempted");
  const run = batch();
  for (const [i,step] of plan.entries()) {
    outcomes[i] = "pending";
    try {
      const status = await run(()=>access.write(token,step.create));
      if (status === "conflict" || status === "missing") { outcomes[i]="conflict"; break; }
      if (status !== "created" && status !== "replayed") break;
      let completed = status === "created";
      const pub = step.publication;
      if (pub) {
        const current = () => run(()=>access.read(token,pub.chapterId,portableLimits.text));
        let observed = await current();
        if (observed === null && pub.text !== null) {
          const text = pub.text;
          await run(()=>access.publish(token,pub.chapterId,null,text,pub.requestId));
          completed = true;
          observed = await current();
        }
        if (observed !== pub.text) { outcomes[i]="conflict"; break; }
      }
      outcomes[i] = completed ? "completed" : "replayed";
    } catch (error) {
      if (error instanceof Error && ["REVISION_CONFLICT","IDEMPOTENCY_MISMATCH","PORTABLE_CONTENT_LIMIT"].includes(error.message))
        outcomes[i]="conflict";
      break;
    }
  }
  return outcomes;
}

export async function exportVietnamese(access: Access, token:string, novelId:string, packageId:string) {
  if (!isCatalogId(novelId) || !isCatalogId(packageId)) throw new Error("INVALID_PORTABLE_REQUEST");
  const run = batch();
  try {
    const book = await run(()=>access.catalog(token,{ operation:"getNovel",novelId }));
    if (book === null) return null;
    if (!("title" in book) || book.novelId!==novelId) throw new Error();
    const volumes: PortableVolume[] = [];
    let pages = 0, count = 0, total = 0;
    async function page(query:object) {
      if (++pages>14) throw new Error();
      const value = await run(()=>access.catalog(token,query));
      if (!value || !("rows" in value) || value.rows.length>4) throw new Error();
      return value;
    }
    let parts: CatalogPage | undefined;
    do {
      parts = await page({ operation:"listVolumes",novelId,pageSize:4,cursor:parts?.next ?? null });
      for (const v of parts.rows) {
        if (volumes.length>=portableLimits.volumes || !("volumeId" in v) || "chapterId" in v ||
            v.ownerId!==book.ownerId || v.novelId!==novelId || !isCatalogId(v.volumeId)) throw new Error();
        const { volumeId, position, title } = v;
        const volume: PortableVolume = { volumeId, position, title, chapters:[] };
        volumes.push(volume);
        let children: CatalogPage | undefined;
        do {
          children = await page({ operation:"listChapters",novelId,volumeId,pageSize:4,cursor:children?.next ?? null });
          for (const c of children.rows) {
            if (++count>portableLimits.chapters || !("chapterId" in c) || c.ownerId!==book.ownerId ||
                c.novelId!==novelId || c.volumeId!==volumeId || !isCatalogId(c.chapterId)) throw new Error();
            const text = await run(()=>access.read(token,c.chapterId,Math.min(portableLimits.text,portableLimits.total-total)));
            total += text===null ? 0 : Buffer.byteLength(text);
            if (total>portableLimits.total) throw new Error();
            volume.chapters.push({ chapterId:c.chapterId, position:c.position, title:c.title, sourceRef:c.sourceRef, text });
          }
        } while (children.next);
      }
    } while (parts.next);
    return encodePortable({ version:1,language:"vi",packageId,novelId,title:book.title,sourceRef:book.sourceRef,volumes });
  } catch {
    throw new Error("PORTABLE_EXPORT_UNAVAILABLE");
  }
}
