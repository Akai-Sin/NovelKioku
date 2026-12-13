import { isMetadataText, isPosition, isSourceRef } from "../../shared/catalog-values.ts";
import { record } from "./catalog-contracts.ts";
import { isCatalogId, type CatalogWrite } from "./catalog-writes.ts";

export const portableLimits = {
  document: 1048576, text: 131072, total: 524288, volumes: 8, chapters: 16,
} as const;
export type PortableChapter = {
  chapterId: string; position: number; title: string; sourceRef: string | null; text: string | null;
};
export type PortableVolume = {
  volumeId: string; position: number; title: string; chapters: PortableChapter[];
};
export type PortableNovel = {
  version: 1; language: "vi"; packageId: string; novelId: string;
  title: string; sourceRef: string | null; volumes: PortableVolume[];
};

function invalid(): never { throw new Error("INVALID_PORTABLE_DOCUMENT"); }
function exact(value: unknown, keys: string) {
  return record(value,keys.split(" "),[],invalid);
}
// Conservative exclusion for this workflow, never a language certificate.
function excluded(s: string) {
  return /[\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}\p{Script=Han}]/u.test(s);
}
function title(s: unknown) {
  return isMetadataText(s,512) && !excluded(s) ? s : invalid();
}
function source(s: unknown) {
  return isSourceRef(s) ? s : invalid();
}
function unique(values: Set<string>, s: unknown) {
  if (!isCatalogId(s) || values.has(s)) return invalid();
  values.add(s);
  return s;
}
function position(n: unknown, last: number) {
  return isPosition(n) && n>last ? n : invalid();
}

// Rebuild in fixed field order. Only parsed JSON or internally projected rows enter here.
function validate(input: unknown): PortableNovel {
  const n = exact(input,"version language packageId novelId title sourceRef volumes");
  if (n.version !== 1 || n.language !== "vi" || !isCatalogId(n.packageId) || !isCatalogId(n.novelId) ||
      !Array.isArray(n.volumes) || n.volumes.length<1 || n.volumes.length>portableLimits.volumes) return invalid();
  const volumes: PortableVolume[] = [];
  const parts = new Set<string>(), ids = new Set<string>(), refs = new Set<string>();
  let bytes = 0, lastVolume = 0;
  for (const item of n.volumes) {
    const v = exact(item,"volumeId position title chapters");
    if (!Array.isArray(v.chapters) || ids.size+v.chapters.length>portableLimits.chapters) return invalid();
    lastVolume = position(v.position,lastVolume);
    const chapters: PortableChapter[] = [];
    let last = 0;
    for (const child of v.chapters) {
      const c = exact(child,"chapterId position title sourceRef text");
      last = position(c.position,last);
      const sourceRef = source(c.sourceRef);
      if (sourceRef !== null) {
        if (refs.has(sourceRef)) return invalid();
        refs.add(sourceRef);
      }
      const text = c.text;
      if (text !== null) {
        if (typeof text !== "string" || !text.isWellFormed() || excluded(text)) return invalid();
        const size = Buffer.byteLength(text);
        bytes += size;
        if (size>portableLimits.text || bytes>portableLimits.total) return invalid();
      }
      chapters.push({ chapterId: unique(ids,c.chapterId), position:last, title:title(c.title), sourceRef, text });
    }
    volumes.push({ volumeId:unique(parts,v.volumeId), position:lastVolume, title:title(v.title), chapters });
  }
  return { version:1, language:"vi", packageId:n.packageId, novelId:n.novelId,
    title:title(n.title), sourceRef:source(n.sourceRef), volumes };
}

export function encodePortable(novel: PortableNovel) {
  const serialized = JSON.stringify(validate(novel));
  if (Buffer.byteLength(serialized)>portableLimits.document) return invalid();
  return Buffer.from(serialized);
}

export function decodePortable(raw: Uint8Array): PortableNovel {
  if (!(raw instanceof Uint8Array) || !raw.byteLength || raw.byteLength>portableLimits.document) return invalid();
  try {
    const s = new TextDecoder("utf-8",{ fatal:true, ignoreBOM:true }).decode(raw);
    // Bound nesting and token fanout before allocating the parsed tree.
    let quoted = false, depth = 0, separators = 0;
    for (let i=0; i<s.length; i++) {
      const ch = s[i];
      if (quoted && ch === "\\") { i++; continue; }
      if (ch === '"') quoted = !quoted;
      if (quoted) continue;
      if (ch === "{" || ch === "[") { if (++depth>5) return invalid(); }
      if (ch === "}" || ch === "]") depth--;
      if ((ch === "," || ch === ":") && ++separators>300) return invalid();
    }
    const doc = validate(JSON.parse(s));
    // Also rejects duplicate keys, alternate escapes, whitespace and field order.
    if (JSON.stringify(doc)!==s) return invalid();
    return doc;
  } catch {
    return invalid();
  }
}

type Create = Extract<CatalogWrite,{ operation:"createNovel"|"createVolume"|"createChapter" }>;
export type ImportStep = { create: Create; publication?: { chapterId:string; text:string|null; requestId:string } };

export function importPlan(raw: Uint8Array): ImportStep[] {
  const { packageId, novelId, title, sourceRef, volumes } = decodePortable(raw);
  const steps: ImportStep[] = [{ create:{ operation:"createNovel",novelId,title,sourceRef } }];
  for (const { volumeId, position, title, chapters } of volumes) {
    steps.push({ create:{ operation:"createVolume",novelId,volumeId,position,title } });
    for (const { chapterId, position, title, sourceRef, text } of chapters) {
      steps.push({ create:{ operation:"createChapter",novelId,volumeId,chapterId,position,title,sourceRef },
        publication:{ chapterId, text, requestId:"vi1-"+packageId+"-"+chapterId } });
    }
  }
  return steps;
}
