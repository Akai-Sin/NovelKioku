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
import { findInVerifiedChapter, parseChapterTerm } from "../modules/search/chapter.ts";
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

// Server composition supplies the reader. The request selects only ancestry and a literal term.
export async function searchCurrentChapter(reader:ReturnType<typeof createChapterReader>,
  token:string,selection:unknown,input:unknown) {
  const q=parseChapterSelection(selection);
  const term=parseChapterTerm(input);
  const opened=await reader.read(token,q);
  return findInVerifiedChapter(opened,{...q,ownerId:opened.ownerId},term);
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
  let admissions=0, calls=0;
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
    async publish(token: string, chapter: string, expected: string | null, text: string, requestId: string, boundOwner?:string) {
      admissions++;
      const owner = await admit(token);
      if (boundOwner!==undefined && owner!==boundOwner) throw new Error("ACCESS_DENIED");
      const store = cipherStore(sql, owner, chapter,()=>{calls++;});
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
    publicationUsage:()=>({admissions,calls,objects:content.usage()}),
    usage: () => content.usage(),
    async close() {
      content.close();
      await sql.end({ timeout: 5 });
    },
  };
}

import { createCatalogServer } from "./postgres/catalog.ts";
import { createCatalogWriter } from "./postgres/catalog-writer.ts";
import { createSearchServer } from "./postgres/search.ts";
export { createSearchServer };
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
export function createLibrarySession(config: Parameters<typeof createCatalogServer>[0] & {searchDatabase?:DatabaseConfig}, token: string, pageSize = 6,
  reading?:Pick<Parameters<typeof createChapterReader>[0],"database"|"encryption"|"bucket"> & {progress?:DatabaseConfig;bookmarks?:DatabaseConfig}) {
  const books=reading?.bookmarks && bookmarkStore({...config,bookmarks:reading.bookmarks});
  const marks=books && bookmarkSession((row,command,live)=>books.run(token,row,command,live));
  const store=reading?.progress && progressStore({...config,progress:reading.progress});
  const saved=store && progressSession((row,version,mark,live)=>store.run(token,row,version,mark,live));
  const chapters=reading && createChapterReader({...reading,auth:config.auth,admittedOwner:config.admittedOwner});
  const reader = createCatalogServer(config);
  const search=config.searchDatabase && createSearchServer({...config,database:config.searchDatabase});
  const view = presentation(async q => {
    const result = await reader.read(token,q);
    if (result && !("rows" in result)) throw new Error();
    return result;
  },config.admittedOwner,pageSize,chapters ? selection=>chapters.read(token,selection) : undefined,marks ? choice=>{ saved?.bind(choice); marks.bind(choice); } : saved?.bind ?? (()=>{}),search?q=>search.search(token,q):undefined);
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
    tools:{titles:search?view.titles:undefined,find:chapters?view.find:undefined},
    bookmarks:marks?.act,
    progress:saved?.act,
    usage: () => ({ ...view.usage(),search:search?.usage(),bookmarks:books?.usage(),progress:store?.usage(),reader:reader.usage(),chapters:chapters?.usage() }),
    async close() { if (closed) return; closed=true; view.reset(); await Promise.all([search?.close(),reader.close(),chapters?.close(),store?.close(),books?.close()]); },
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
        if (row.state==="saved") return {state:"saved",savedRequestId:row.request_id,snapshot:await snapshot(scope,row),reservedAt:row.reserved_at};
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
type StudioServices={
  publisher?:Pick<ReturnType<typeof createChapterServer>,"publish">;
  catalog:Pick<ReturnType<typeof createCatalogServer>,"read">;
  history:Pick<ReturnType<typeof createStudioHistory>,"page"|"read">;
  drafts:Pick<ReturnType<typeof createDraftServer>,"read"|"save">;
};
export async function openEditorSession(services:StudioServices,token:string,selection:unknown) {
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
  const list:EditorView["choices"]=page.rows.map(row=>{
    const handle=opaque();
    choices.set(handle,row.revisionId);
    return {handle,label:"Bản xuất bản "+row.sequence,historical:row.revisionId!==baseRevision};
  });
  if (requestId) {
    const handle=opaque();
    choices.set(handle,null);
    list.push({handle,label:"Lần lưu cần đối chiếu"});
  }
  let handle=opaque(),closed=false,busy=false,blocked=outdated,remaining=automaticBudget,last=-Infinity;
  let lastRequest=requestId,savedRequest=current.savedRequestId;
  let head=page.rows[0]?.sequence??0;
  let review:{plan:PublicationPlan;challenge:string}|null=null;
  let recovery:PublicationTicket|null=null;
  let delivered:{challenge:string;sequence:number}|null=null;
  let frozen:DraftSave|null=null;
  let acknowledged:{handle:string;text:string;reply:EditorReply}|null=null;
  const view:EditorView={title:book.title,text:baseline,version,published:!!baseRevision,outdated,handle,choices:list,publication:!!services.publisher};
  const unavailable:EditorReply={state:"unavailable"};
  const close=()=>{closed=true; review=null; delivered=null; choices.clear(); frozen=null; acknowledged=null; baseline=null;};
  const action:EditorAction=async (key,op,text)=>{
    if (closed) return unavailable;
    if (op==="close" && text===null && (key===handle || key===acknowledged?.handle)) {
      close(); return unavailable;
    }
    if (delivered) return op==="confirm" && key===delivered.challenge && text===null?
      {state:"published",sequence:delivered.sequence}:unavailable;
    if (busy) return unavailable;
    busy=true;
    try {
      if (review) {
        if (text!==null || key!==review.challenge) return unavailable;
        if (op==="cancel" && !recovery) {review=null;return {state:"cancelled"};}
        if (op!=="confirm") return unavailable;
        const {plan}=review;
        let reply:EditorReply;
        if (recovery) reply=await reconcilePublication(services,token,recovery);
        else {
          try {
            const body=await verifiedSource(services,token,plan,true);
            if (closed) return unavailable;
            recovery=issuePublication(plan);
            reply=await commitPublication(services,token,recovery,body);
          } catch (error) {
            reply={state:error instanceof Error && error.message==="STALE_DRAFT"?"staleDraft":"sourceError"};
          }
        }
        if (closed) return unavailable;
        if (reply.state==="published") {
          delivered={challenge:key,sequence:reply.sequence};
          choices.clear(); baseline=null; acknowledged=null;
        }
        if (reply.state!=="publicationUnknown") {review=null;recovery=null;}
        return reply;
      }
      if (op==="prepare" || op==="restore") {
        if (!services.publisher || text!==null || frozen || blocked) return unavailable;
        let source:PublicationSource,label:string;
        if (op==="prepare") {
          if (key!==handle || !savedRequest || !version) return unavailable;
          source={kind:"draft",draftId:active,requestId:savedRequest,version};
          label="Bản nháp "+version;
        } else {
          const id=choices.get(key);
          const chosen=page.rows.find(r=>r.revisionId===id);
          if (!chosen || chosen.sequence>=head || chosen.revisionId===baseRevision) return unavailable;
          source={kind:"history",revisionId:chosen.revisionId,sequence:chosen.sequence};
          label="Bản lịch sử "+chosen.sequence;
        }
        const challenge=opaque();
        review={challenge,plan:{scope,ownerId:page.ownerId,expected:baseRevision,source,head}};
        return {state:"review",challenge,head,source:label};
      }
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
        head=latest.rows[0]?.sequence??0; savedRequest=undefined;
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
        if (result.state==="saved") savedRequest=frozen.requestId;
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
  return {view,action,close,recovery:()=>recovery,identity:()=>closed?null:{...scope,draftId:active,requestId:lastRequest}};
}


type PublicationSource=
  | {kind:"draft";draftId:string;requestId:string;version:number}
  | {kind:"history";revisionId:string;sequence:number};
type PublicationPlan={
  scope:StudioSelection; ownerId:string; source:PublicationSource; expected:string|null; head:number;
};
type PublicationTicket=Readonly<PublicationPlan & {ticket:string}>;
const issued=new WeakSet<PublicationTicket>();
const running=new WeakSet<PublicationTicket>();

// Kept by the trusted host only. No body, bearer or provider key is part of the ticket.
function issuePublication(plan:PublicationPlan) {
  const scope=Object.freeze({...plan.scope}),source=Object.freeze({...plan.source});
  const ticket="studio-"+digest(Buffer.from(JSON.stringify([crypto.randomUUID(),plan.ownerId,scope,source,plan.expected])));
  const ref=Object.freeze({...plan,scope,source,ticket});
  issued.add(ref);
  return ref;
}

async function verifiedSource(services:StudioServices,token:string,plan:PublicationPlan,latest:boolean) {
  const {scope,ownerId,source,expected}=plan;
  if (source.kind==="history") {
    const row=await services.history.read(token,{...scope,revisionId:source.revisionId});
    if (row.state!=="committed" || row.ownerId!==ownerId || row.revision.sequence!==source.sequence ||
      source.sequence>=plan.head || source.revisionId===expected) throw new Error("SOURCE");
    return row.text;
  }
  const row=await services.drafts.read(token,{...scope,draftId:source.draftId,requestId:latest?null:source.requestId});
  if (row.state!=="saved" || !row.snapshot || row.snapshot.ownerId!==ownerId ||
    row.snapshot.baseRevision!==expected) throw new Error("SOURCE");
  if (row.savedRequestId!==source.requestId || row.snapshot.version!==source.version) throw new Error("STALE_DRAFT");
  return row.snapshot.text;
}

async function commitPublication(services:StudioServices,token:string,ref:PublicationTicket,text:string):Promise<EditorReply> {
  if (!services.publisher || running.has(ref)) return {state:"publicationUnknown"};
  running.add(ref);
  try {
    const result=await services.publisher.publish(token,ref.scope.chapterId,ref.expected,text,ref.ticket,ref.ownerId);
    const row=await services.history.read(token,{...ref.scope,revisionId:result.id});
    if (row.state!=="committed" || row.ownerId!==ref.ownerId || row.revision.parent!==ref.expected ||
      row.revision.sequence!==ref.head+1 || row.text!==text || row.revision.byteLength+overhead!==result.byteLength ||
      (ref.source.kind==="history" && row.revision.revisionId===ref.source.revisionId))
      return {state:"publicationUnknown"};
    return {state:"published",sequence:row.revision.sequence};
  } catch (error) {
    if (error instanceof Error) {
      if (error.message==="CAPACITY") return {state:"limit"};
      if (error.message==="REVISION_CONFLICT") return {state:"outdated"};
      if (error.message==="IDEMPOTENCY_MISMATCH") return {state:"mismatch"};
    }
    return {state:"publicationUnknown"};
  } finally { running.delete(ref); }
}

// A retry intentionally skips current-head/current-draft preflight. The immutable
// request may already be committed, with newer publications above it.
export async function reconcilePublication(services:StudioServices,token:string,ref:PublicationTicket):Promise<EditorReply> {
  if (!issued.has(ref) || !services.publisher) return {state:"unavailable"};
  try {
    const text=await verifiedSource(services,token,ref,false);
    return await commitPublication(services,token,ref,text);
  } catch { return {state:"publicationUnknown"}; }
}
