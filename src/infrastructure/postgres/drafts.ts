import "server-only";
import type { StudioScope } from "../../modules/studio/contracts.ts";
import { isRevisionId } from "../../shared/revision-values.ts";
import { createDraftPool, type DatabaseConfig } from "./pool.ts";
import { version, digest, equal, type DraftIntent, type keyring } from "./envelope.ts";

export type DraftArguments = {
  op:string; novel:string; volume:string; chapter:string; draft:string; ticket:string;
  anchor:string; prior:number; size_bytes:number; wrapping:number; signing:number; proof:string; checksum:string;
};
export type DraftRow=DraftIntent & {
  object_id:string|null; bytes:number; fingerprint:string; digest:string|null; state:string; reserved_at:string;
};
const hex=(v:unknown)=>typeof v==="string" && /^[0-9a-f]{64}$/.test(v);
export function validDraft(value:unknown):value is DraftRow {
  if (!value || typeof value!=="object" || Array.isArray(value) || Object.keys(value).length!==14) return false;
  const r:Record<string,unknown>=Object.fromEntries(Object.entries(value));
  if (!isRevisionId(r.owner_id) || !isRevisionId(r.chapter_id) || !isRevisionId(r.draft_id) ||
      !isRevisionId(r.request_id) || !(r.base===null || isRevisionId(r.base)) ||
      !version(r.kek) || !version(r.mac) || !hex(r.fingerprint) ||
      typeof r.bytes!=="number" || !Number.isInteger(r.bytes) || r.bytes<82 || r.bytes>2097234 ||
      typeof r.expected!=="number" || !Number.isInteger(r.expected) || r.expected<0 || r.expected>2147483647 ||
      typeof r.reserved_at!=="string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?\+00:00$/.test(r.reserved_at))
    return false;
  const time=new Date(r.reserved_at);
  if (!Number.isFinite(time.getTime()) || time.toISOString().slice(0,19)!==r.reserved_at.slice(0,19)) return false;
  if (r.state==="unchanged") return r.expected>0 && r.object_id===null && r.digest===null;
  return isRevisionId(r.object_id) && r.expected<2147483647 &&
    (r.state==="pending"?r.digest===null:(r.state==="saved" || r.state==="conflict") && hex(r.digest));
}

export async function openDraft(keys:ReturnType<typeof keyring>,row:DraftRow,bytes:Uint8Array) {
  if (!row.object_id) throw new Error("INVALID_DRAFT");
  const hash=digest(bytes);
  const text=await keys.open(row.kek,{...row,object_id:row.object_id},bytes,row.bytes,row.digest??hash);
  if (!equal(row.fingerprint,await keys.draftProof(row,text))) throw new Error("INVALID_DRAFT");
  return {text,hash};
}

type Query=StudioScope & {draftId:string; requestId:string|null};
type Evidence=Pick<DraftRow,"base"|"expected"|"bytes"|"kek"|"mac"|"fingerprint">;
function decode(bytes:Buffer,q:Query,op:string) {
  if (bytes.length>1500) throw new Error();
  const raw=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
  if (raw==="absent" || raw==="unavailable" || raw==="conflict" || raw==="outdated" || raw==="limit") return raw;
  const row:unknown=JSON.parse(raw);
  if (!validDraft(row) || row.owner_id!==q.ownerId || row.chapter_id!==q.chapterId || row.draft_id!==q.draftId ||
      (op!=="probe" && q.requestId!==null && row.request_id!==q.requestId) ||
      ((op==="probe" && row.request_id!==q.requestId || q.requestId===null) && row.state!=="saved")) throw new Error();
  return row;
}
export function draftStore(config:DatabaseConfig) {
  const sql=createDraftPool(config);
  let attempts=0, calls=0, completed=0, maxBytes=0, outstanding=0;
  return {
    async run(op:"read"|"probe"|"reserve"|"same"|"finish",q:Query,e?:Evidence,checksum?:string) {
      if (outstanding>=2) throw new Error("BUSY");
      const signal=AbortSignal.timeout(10000);
      attempts++;
      const transaction=sql.begin(async tx=>{
        signal.throwIfAborted();
        const [before]=await tx`select session_user as login,current_user as role,
          nullif(current_setting('novelkioku.verified_owner',true),'') as prior`.signal(signal);
        if (before?.login!=="nk_draft_login" || before.role!==before.login || before.prior!==null)
          throw new Error();
        await tx`set local role nk_draft_call`.signal(signal);
        const [active]=await tx`select current_user as role,
          set_config('novelkioku.verified_owner',${q.ownerId},true) as owner`.signal(signal);
        if (active?.role!=="nk_draft_call" || active.owner!==q.ownerId) throw new Error();
        calls++;
        const rows=await tx`select nk_draft.manage(${op}::text,${q.novelId}::uuid,${q.volumeId}::uuid,
          ${q.chapterId}::uuid,${q.draftId}::uuid,${q.requestId}::uuid,${e?.base??null}::uuid,
          ${e?.expected??null}::integer,${e?.bytes??null}::integer,${e?.kek??null}::bigint,
          ${e?.mac??null}::bigint,${e?.fingerprint??null}::text,${checksum??null}::text)`.raw().signal(signal);
        const bytes=rows[0]?.[0];
        if (rows.length!==1 || rows[0]?.length!==1 || !Buffer.isBuffer(bytes)) throw new Error();
        maxBytes=Math.max(maxBytes,bytes.length);
        return decode(bytes,q,op);
      });
      outstanding++;
      // Keep the slot until rollback/commit settles, even after caller timeout.
      const deadline=new Promise<never>((_,reject)=>
        signal.addEventListener("abort",()=>reject(new Error()),{once:true}));
      const value=await Promise.race([transaction.finally(()=>{outstanding--;}),deadline]);
      signal.throwIfAborted();
      completed++;
      return value;
    },
    usage:()=>({ attempts,calls,completed,maxBytes,outstanding }),
    close:()=>sql.end({timeout:5}),
  };
}
