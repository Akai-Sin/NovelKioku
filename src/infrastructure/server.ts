import { bookmarkStore,bookmarkSession } from "./postgres/bookmarks.ts";
import { progressStore, progressSession } from "./postgres/progress.ts";
import "server-only";
import { keyring, digest, equal, encode, overhead, type Configuration } from "./postgres/envelope.ts";
import { createR2Content } from "./r2/client.ts";
import { createPool, type DatabaseConfig } from "./postgres/pool.ts";
import { cipherStore } from "./postgres/cipher-store.ts";
import { createAdmission, type AuthConfig } from "./postgres/session.ts";

import { draftStore, openDraft, type DraftRow } from "./postgres/drafts.ts";
import { decideDraftSave, parseDraftRead, parseDraftSave, parseDraftSnapshot } from "../modules/studio/contracts.ts";
import { historyStore } from "./postgres/history.ts";
import { parseHistoryQuery, parseRevisionQuery, parseRevisionResult,
  type StudioSelection, type StudioScope } from "../modules/studio/contracts.ts";
import { chapterHeads } from "./postgres/chapter-head.ts";
import { parseChapterSelection, parseReaderResult } from "../modules/reader/contracts.ts";

type Row = Awaited<ReturnType<ReturnType<typeof cipherStore>["reserve"]>>;
function envelopeReader(keys:ReturnType<typeof keyring>,content:Pick<ReturnType<typeof createR2Content>,"getEnvelope">) {
  const scope = (row: Row) => ({ owner: row.owner_id, chapter: row.chapter_id,
    revision: row.revision, object: row.object_id });
  const path = (row: Row) => "revisions/" + row.object_id;
  async function verify(row: Row, text: string) {
    const proof = await keys.fingerprint(row.mac, row.owner_id, row.chapter_id, row.request_id, row.parent, text);
    if (!equal(proof, row.fingerprint)) throw new Error("IDEMPOTENCY_MISMATCH");
  }
  async function load(row: Row, pending=false) {
    if (!pending && !row.digest) throw new Error("INVALID_STORAGE_METADATA");
    keys.requireKeys(row.kek,row.mac);
    const bytes = await content.getEnvelope(path(row), row.bytes);
    if (!bytes) throw new Error("CONTENT_MISSING");
    const hash = digest(bytes);
    const text = await keys.open(row.kek, scope(row), bytes, row.bytes, row.digest ?? hash);
    await verify(row, text);
    return { text, hash };
  }
  return { scope,path,verify,load };
}

export function createStudioHistory(config:Parameters<typeof createChapterServer>[0]) {
  const admit=createAdmission(config.auth,config.admittedOwner);
  const host=config.auth.origin==="http://127.0.0.1:54321" ? "127.0.0.1" : "db."+new URL(config.auth.origin).hostname;
  if (config.database.host!==host) throw new Error("DATABASE_CONFIG");
  const keys=keyring(config.encryption);
  const store=historyStore(config.database);
  const content=createR2Content(config.bucket);
  const {load}=envelopeReader(keys,content);
  let pending=0, admissions=0, plaintextBytes=0, closed=false;
  async function admitted<T>({novelId,volumeId,chapterId}:StudioSelection,token:string,
    run:(scope:StudioScope)=>Promise<T>) {
    if (closed || pending>=2) throw new Error("STUDIO_UNAVAILABLE");
    pending++;
    try {
      admissions++;
      const ownerId=await admit(token);
      if (closed) throw new Error();
      return await run({ownerId,novelId,volumeId,chapterId});
    } catch { throw new Error("STUDIO_UNAVAILABLE"); }
    finally { pending--; }
  }
  return {
    async page(token:string,input:unknown) {
      const query=parseHistoryQuery(input);
      return admitted(query,token,async scope=>{
        const result=await store.get(scope,query);
        if (result?.kind!=="page") throw new Error();
        return result.page;
      });
    },
    async read(token:string,input:unknown) {
      const query=parseRevisionQuery(input);
      return admitted(query,token,async scope=>{
        const result=await store.get(scope,query);
        if (!result) return parseRevisionResult({...scope,state:"unavailable"},query,scope);
        if (closed || result.kind!=="selected") throw new Error();
        const {text}=await load(result.head);
        const value=parseRevisionResult({...scope,state:"committed",revision:result.revision,text},query,scope);
        plaintextBytes+=result.revision.byteLength;
        return value;
      });
    },
    usage:()=>({admissions,pending,plaintextBytes,sql:store.usage(),objects:content.usage()}),
    async close() { closed=true; content.close(); await store.close(); },
  };
}

export function createChapterReader(config:Parameters<typeof createChapterServer>[0]) {
  const admit=createAdmission(config.auth,config.admittedOwner);
  const host=config.auth.origin==="http://127.0.0.1:54321" ? "127.0.0.1" : "db."+new URL(config.auth.origin).hostname;
  if (config.database.host!==host) throw new Error("DATABASE_CONFIG");
  const keys=keyring(config.encryption);
  const heads=chapterHeads(config.database);
  const content=createR2Content(config.bucket);
  const {load}=envelopeReader(keys,content);
  let pending=0, admissions=0, published=0, plaintextBytes=0, closed=false;
  return {
    async read(token:string,input:unknown) {
      const selection=parseChapterSelection(input);
      if (closed || pending>=2) throw new Error("READER_UNAVAILABLE");
      pending++;
      try {
        admissions++;
        const ownerId=await admit(token);
        const scope={ownerId,...selection};
        try {
          if (closed) throw new Error();
          const head=await heads.get(scope);
          if (typeof head==="string") return parseReaderResult({...scope,state:head},scope);
          const {text}=await load(head);
          const byteLength=head.bytes-overhead;
          const result=parseReaderResult({...scope,state:"published",revisionId:head.revision,byteLength,text},scope);
          published++;
          plaintextBytes+=byteLength;
          return result;
        } catch { throw new Error("READER_UNAVAILABLE"); }
      } finally { pending--; }
    },
    usage:()=>({ admissions,pending,published,plaintextBytes,sql:heads.usage(),objects:content.usage() }),
    async close() { closed=true; content.close(); await heads.close(); },
  };
}

// Server startup configuration only. No request selects a provider or supplies an owner.
export function createChapterServer(config: {
  encryption: Configuration;
  auth: AuthConfig;
  admittedOwner: string;
  database: DatabaseConfig;
  bucket: Parameters<typeof createR2Content>[0];
}) {
  const admit = createAdmission(config.auth, config.admittedOwner);
  const expectedHost = config.auth.origin === "http://127.0.0.1:54321"
    ? "127.0.0.1" : "db." + new URL(config.auth.origin).hostname;
  if (config.database.host !== expectedHost) throw new Error("DATABASE_CONFIG");
  const keys = keyring(config.encryption);
  const content = createR2Content(config.bucket);
  const sql = createPool(config.database);
  const { scope,path,verify,load }=envelopeReader(keys,content);
  function reference(row: Row) {
    if (row.conflict) throw new Error("REVISION_CONFLICT");
    if (!row.digest) throw new Error("INVALID_STORAGE_METADATA");
    return { id: row.revision, objectKey: path(row), byteLength: row.bytes, sha256: row.digest, format: "NKCE1" };
  }
  return {
    async read(token: string, chapter: string, limit?: number) {
      const owner = await admit(token);
      const row = await cipherStore(sql, owner, chapter).head();
      if (row && limit !== undefined && row.bytes > limit + overhead) throw new Error("PORTABLE_CONTENT_LIMIT");
      return row ? (await load(row)).text : null;
    },
    async publish(token: string, chapter: string, expected: string | null, text: string, requestId: string) {
      const owner = await admit(token);
      const store = cipherStore(sql, owner, chapter);
      const fingerprint = await keys.fingerprint(keys.mac, owner, chapter, requestId, expected, text);
      const row = await store.reserve({ request_id: requestId, parent: expected, bytes: encode(text).length + overhead,
        kek: keys.kek, mac: keys.mac, fingerprint });
      // A concurrent writer may have pinned either key before the active switch.
      await verify(row, text);
      if (row.conflict || row.digest) return reference(row);
      const candidate = await keys.seal(row.kek, scope(row), text);
      await content.createEnvelope(path(row), candidate);
      const winner = await load(row,true);
      if (winner.text !== text) throw new Error("CONTENT_MISMATCH");
      return reference(await store.finish(row, winner.hash));
    },
    usage: () => content.usage(),
    async close() {
      content.close();
      await sql.end({ timeout: 5 });
    },
  };
}

import { createCatalogServer } from "./postgres/catalog.ts";
import { createCatalogWriter } from "./postgres/catalog-writer.ts";
export { createCatalogOrganizer } from "./postgres/catalog-order.ts";

import { importVietnamese, exportVietnamese } from "./postgres/portable.ts";
export { createCatalogServer, createCatalogWriter };

export function createPortableServer(config: Parameters<typeof createChapterServer>[0] & {
  reader: DatabaseConfig; writer: DatabaseConfig;
}) {
  const { auth, admittedOwner, reader, writer } = config;
  const catalog = createCatalogServer({ auth, admittedOwner, reader });
  const edits = createCatalogWriter({ auth, admittedOwner, writer });
  const chapters = createChapterServer(config);
  const access = { catalog:catalog.read, write:edits.write, read:chapters.read, publish:chapters.publish };
  return {
    importVietnamese: (token:string, bytes:Uint8Array, review:{ vietnameseOnly:true; sha256:string }) =>
      importVietnamese(access,token,bytes,review),
    exportVietnamese: (token:string, novelId:string, packageId:string) =>
      exportVietnamese(access,token,novelId,packageId),
    usage: () => ({ reader:catalog.usage(), writer:edits.usage(), objects:chapters.usage() }),
    close: () => Promise.all([catalog.close(),edits.close(),chapters.close()]),
  };
}

import { presentation } from "./postgres/presentation.ts";

// Private, per-session composition. No public route consumes this entry.
export function createLibrarySession(config: Parameters<typeof createCatalogServer>[0], token: string, pageSize = 6,
  reading?:Pick<Parameters<typeof createChapterReader>[0],"database"|"encryption"|"bucket"> & {progress?:DatabaseConfig;bookmarks?:DatabaseConfig}) {
  const books=reading?.bookmarks && bookmarkStore({...config,bookmarks:reading.bookmarks});
  const marks=books && bookmarkSession((row,command,live)=>books.run(token,row,command,live));
  const store=reading?.progress && progressStore({...config,progress:reading.progress});
  const saved=store && progressSession((row,version,mark,live)=>store.run(token,row,version,mark,live));
  const chapters=reading && createChapterReader({...reading,auth:config.auth,admittedOwner:config.admittedOwner});
  const reader = createCatalogServer(config);
  const view = presentation(async q => {
    const result = await reader.read(token,q);
    if (result && !("rows" in result)) throw new Error();
    return result;
  },config.admittedOwner,pageSize,chapters ? selection=>chapters.read(token,selection) : undefined,marks ? choice=>{ saved?.bind(choice); marks.bind(choice); } : saved?.bind);
  let closed = false;
  return {
    load(handle:string|null) {
      if (closed) throw new Error("LIST_UNAVAILABLE");
      return view.load(handle);
    },
    async open(handle:string) {
      if (closed) throw new Error("READ_FAILED");
      return view.open(handle);
    },
    bookmarks:marks?.act,
    progress:saved?.act,
    usage: () => ({ ...view.usage(),bookmarks:books?.usage(),progress:store?.usage(),reader:reader.usage(),chapters:chapters?.usage() }),
    async close() { closed=true; view.reset(); await Promise.all([reader.close(),chapters?.close(),store?.close(),books?.close()]); },
  };
}

export function createDraftServer(config:Parameters<typeof createChapterServer>[0]) {
  const admit=createAdmission(config.auth,config.admittedOwner);
  const host=config.auth.origin==="http://127.0.0.1:54321" ? "127.0.0.1" : "db."+new URL(config.auth.origin).hostname;
  if (config.database.host!==host) throw new Error("DATABASE_CONFIG");
  const keys=keyring(config.encryption);
  const store=draftStore(config.database);
  const content=createR2Content(config.bucket);
  let pending=0,admissions=0,closed=false;
  async function admitted<T>({novelId,volumeId,chapterId}:StudioSelection,token:string,
    run:(scope:StudioScope)=>Promise<T>) {
    if (closed || pending>=2) throw new Error("DRAFT_UNAVAILABLE");
    pending++;
    try {
      admissions++;
      const ownerId=await admit(token);
      if (closed) throw new Error();
      return await run({ownerId,novelId,volumeId,chapterId});
    } catch { throw new Error("DRAFT_UNAVAILABLE"); }
    finally { pending--; }
  }
  async function load(row:DraftRow) {
    if (!row.object_id || closed) throw new Error();
    keys.requireKeys(row.kek,row.mac);
    const bytes=await content.getEnvelope("drafts/"+row.object_id,row.bytes);
    if (!bytes) throw new Error();
    return openDraft(keys,row,bytes);
  }
  async function snapshot(scope:StudioScope,row:DraftRow) {
    const {text}=await load(row);
    return parseDraftSnapshot({...scope,draftId:row.draft_id,baseRevision:row.base,
      version:row.expected+1,text},scope,row.draft_id);
  }
  return {
    async read(token:string,input:unknown) {
      const q=parseDraftRead(input);
      return admitted(q,token,async scope=>{
        const row=await store.run("read",{...scope,draftId:q.draftId,requestId:q.requestId});
        if (typeof row==="string") return {state:row};
        if (row.state==="saved") return {state:"saved",snapshot:await snapshot(scope,row),reservedAt:row.reserved_at};
        if (row.state==="conflict" || row.state==="pending") {
          const {text}=await load(row);
          return {state:row.state,text,baseRevision:row.base,expectedVersion:row.expected};
        }
        return {state:"unchanged",version:row.expected};
      });
    },
    async save(token:string,input:unknown) {
      const q=parseDraftSave(input);
      return admitted(q,token,async scope=>{
        const query={...scope,draftId:q.draftId,requestId:q.requestId};
        const intent={owner_id:scope.ownerId,chapter_id:q.chapterId,draft_id:q.draftId,request_id:q.requestId,
          base:q.baseRevision,expected:q.expectedVersion,kek:keys.kek,mac:keys.mac};
        const evidence={...intent,bytes:encode(q.text).length+overhead,fingerprint:await keys.draftProof(intent,q.text)};
        let row=await store.run("probe",query,evidence);
        if (typeof row==="string" && row!=="absent") return {state:row};
        if (row==="absent" || row.request_id!==q.requestId) {
          const current=row==="absent"?null:await snapshot(scope,row);
          // The probe verified the head. Reserve repeats that check under the publication lock.
          const decision=decideDraftSave(q,current,q.baseRevision,scope);
          if (decision!=="ready" && decision!=="unchanged") return {state:decision};
          row=await store.run(decision==="ready"?"reserve":"same",query,evidence);
        }
        if (typeof row==="string") return {state:row};
        keys.requireKeys(row.kek,row.mac);
        if (row.base!==q.baseRevision || row.expected!==q.expectedVersion || row.bytes!==evidence.bytes ||
          !equal(row.fingerprint,await keys.draftProof(row,q.text))) return {state:"mismatch"};
        if (row.state==="unchanged") return {state:"unchanged",version:row.expected};
        if (!row.object_id) throw new Error();
        if (row.state==="pending") {
          const sealed=await keys.seal(row.kek,{...row,object_id:row.object_id},q.text);
          await content.createEnvelope("drafts/"+row.object_id,sealed);
        }
        const {text,hash}=await load(row);
        if (text!==q.text) throw new Error();
        if (row.state==="pending") {
          const final=await store.run("finish",query,row,hash);
          if (typeof final==="string" || final.digest!==hash || final.object_id!==row.object_id ||
            final.fingerprint!==row.fingerprint || final.expected!==row.expected ||
            (final.state!=="saved" && final.state!=="conflict")) throw new Error();
          row=final;
        }
        return row.state==="saved"?{state:"saved",version:row.expected+1}:{state:"conflict",retained:true};
      });
    },
    usage:()=>({admissions,pending,sql:store.usage(),objects:content.usage()}),
    async close() { closed=true; content.close(); await store.close(); },
  };
}

import { automaticBudget, intervalMs, type EditorAction, type EditorReply, type EditorView } from "../modules/studio/editor.ts";
import { boundedChapterByteLength } from "../shared/revision-values.ts";
import type { DraftSave } from "../modules/studio/contracts.ts";

// Trusted caller owns the provider lifetimes and the bounded draft/attempt references.
// Only view and action cross the isolated presentation boundary.
export async function openEditorSession(services:{
  catalog:Pick<ReturnType<typeof createCatalogServer>,"read">;
  history:Pick<ReturnType<typeof createStudioHistory>,"page"|"read">;
  drafts:Pick<ReturnType<typeof createDraftServer>,"read"|"save">;
},token:string,selection:unknown) {
  const {novelId,volumeId,chapterId,draftId,requestId}=parseDraftRead(selection);
  const scope={novelId,volumeId,chapterId};
  const {catalog,history,drafts}=services;
  const book=await catalog.read(token,{operation:"getNovel",novelId});
  if (!book || !("title" in book)) throw new Error("EDITOR_UNAVAILABLE");
  const page=await history.page(token,{...scope,before:null,pageSize:5});
  if (page.state!=="available") throw new Error("EDITOR_UNAVAILABLE");
  let baseRevision=page.rows[0]?.revisionId??null;
  let active=draftId,version=0,baseline:string|null=null;
  const current=await drafts.read(token,{...scope,draftId,requestId:null});
  if (current.state==="saved" && current.snapshot) {
    baseline=current.snapshot.text;
    version=current.snapshot.version;
  } else if (current.state==="absent") {
    if (baseRevision) {
      const head=await history.read(token,{...scope,revisionId:baseRevision});
      if (head.state!=="committed") throw new Error("EDITOR_UNAVAILABLE");
      baseline=head.text;
    } else baseline="";
  } else throw new Error("EDITOR_UNAVAILABLE");
  const outdated=!!current.snapshot && current.snapshot.baseRevision!==baseRevision;
  const opaque=()=>String(crypto.randomUUID());
  const choices=new Map<string,string|null>();
  const list=page.rows.map(row=>{
    const handle=opaque();
    choices.set(handle,row.revisionId);
    return {handle,label:"Bản xuất bản "+row.sequence};
  });
  if (requestId) {
    const handle=opaque();
    choices.set(handle,null);
    list.push({handle,label:"Lần lưu cần đối chiếu"});
  }
  let handle=opaque(),closed=false,busy=false,blocked=outdated,remaining=automaticBudget,last=-Infinity;
  let lastRequest=requestId;
  let frozen:DraftSave|null=null;
  let acknowledged:{handle:string;text:string;reply:EditorReply}|null=null;
  const view:EditorView={title:book.title,text:baseline,version,published:!!baseRevision,outdated,handle,choices:list};
  const unavailable:EditorReply={state:"unavailable"};
  const close=()=>{closed=true; choices.clear(); frozen=null; acknowledged=null; baseline=null;};
  const action:EditorAction=async (key,op,text)=>{
    if (closed) return unavailable;
    if (op==="close" && text===null && (key===handle || key===acknowledged?.handle)) {
      close(); return unavailable;
    }
    if (busy) return unavailable;
    busy=true;
    try {
      if (op==="compare" && text===null) {
        const revisionId=choices.get(key);
        if (revisionId===undefined) return unavailable;
        if (revisionId===null) {
          const result=await drafts.read(token,{...scope,draftId,requestId});
          const body=result.state==="unchanged"?"Không đổi · Phiên bản "+result.version:result.snapshot?.text??result.text;
          return closed || body===undefined?unavailable:{state:"reference",text:body};
        }
        const result=await history.read(token,{...scope,revisionId});
        return closed || result.state!=="committed"?unavailable:{state:"reference",text:result.text};
      }
      if (op==="fork" && key===handle && text===null && blocked && !frozen) {
        const latest=await history.page(token,{...scope,before:null,pageSize:1});
        if (closed || latest.state!=="available") return unavailable;
        baseRevision=latest.rows[0]?.revisionId??null;
        active=opaque(); lastRequest=null; version=0; blocked=false; baseline=null; acknowledged=null; handle=opaque();
        return {state:"fork",handle};
      }
      if ((op!=="save" && op!=="auto") || typeof text!=="string" || boundedChapterByteLength(text)===null)
        return unavailable;
      if (key===acknowledged?.handle && text===acknowledged.text) return acknowledged.reply;
      if (key!==handle || blocked) return unavailable;
      if (frozen && frozen.text!==text) return {state:"mismatch"};
      if (!frozen) {
        if (text===baseline) return {state:"unchanged",version,handle};
        if (op==="auto") {
          const now=performance.now();
          if (remaining<=0 || now-last<intervalMs) return {state:"limit"};
          remaining--; last=now;
        }
        frozen=parseDraftSave({...scope,draftId:active,requestId:opaque(),expectedVersion:version,baseRevision,text});
      }
      lastRequest=frozen.requestId;
      const result=await drafts.save(token,frozen);
      if (closed) return unavailable;
      if (result.state==="saved" || result.state==="unchanged") {
        if (result.version!==version+(result.state==="saved"?1:0)) return {state:"uncertain"};
        version=result.version; baseline=text; frozen=null; handle=opaque();
        const reply:EditorReply={state:result.state,version,handle};
        acknowledged={handle:key,text,reply};
        return reply;
      }
      if (result.state==="conflict" || result.state==="outdated") {
        frozen=null; blocked=true;
        return {state:result.retained?"retained":result.state};
      }
      if (result.state==="limit" || result.state==="mismatch") {
        frozen=null;
        return {state:result.state};
      }
      return {state:"uncertain"};
    } catch { return frozen && !closed?{state:"uncertain"}:unavailable; }
    finally { busy=false; }
  };
  return {view,action,close,identity:()=>closed?null:{...scope,draftId:active,requestId:lastRequest}};
}
