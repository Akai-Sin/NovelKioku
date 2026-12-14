import {restoredStudioDrafts,stressPublication} from "./verify-publication.ts";
import {verifyEditor} from "./verify-editor.ts";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createDraftServer, createChapterServer } from "../../src/infrastructure/server.ts";
import { createDraftPool } from "../../src/infrastructure/postgres/pool.ts";
import { synthetic, type loopback } from "../../tests/support/r2-loopback.ts";
import { check, type Catalog } from "./catalog.ts";
import { target, interchange, snapshot } from "./operator.ts";

type Settings=Pick<Parameters<typeof createDraftServer>[0],"auth"|"admittedOwner"|"encryption">;
type Reader=ReturnType<typeof createDraftServer>;
const login=()=>({host:"127.0.0.1",port:54322,database:"postgres",password:randomBytes(32).toString("hex")});


async function withDraft(sql:(s:string)=>string,settings:Settings,token:string,
  label:string,exercise:(reader:Reader,database:ReturnType<typeof login>)=>Promise<void>) {
  const database=login();
  sql(`BEGIN; CREATE ROLE nk_draft_login LOGIN NOINHERIT PASSWORD '${database.password}';
    GRANT nk_draft_call TO nk_draft_login WITH INHERIT FALSE, SET TRUE; COMMIT;`);
  const pool=createDraftPool(database);
  const reader=createDraftServer({...settings,database,bucket:synthetic});
  try {
    const denied={code:"42501"};
    await assert.rejects(pool`set role nk_publisher`,denied);
    await assert.rejects(pool`set role nk_draft_owner`,denied);
    await assert.rejects(pool`set role nk_history_call`,denied);
    await assert.rejects(pool`set role nk_edit_call`,denied);
    await assert.rejects(pool`select nk_draft.manage(null,null,null,null,null,null,null,null,null,null,null,null,null)`,denied);
    await assert.rejects(pool.begin(async tx=>{
      await tx`set local role nk_draft_call`;
      await tx`select set_config('novelkioku.verified_owner',${settings.admittedOwner},true)`;
      await tx`select object_id from nk_draft.attempts limit 0`;
    }),denied);
    const [reset]=await pool`select current_user as role,
      nullif(current_setting('novelkioku.verified_owner',true),'') as owner`;
    check(reset?.role==="nk_draft_login" && reset.owner===null);
    for (const bearer of [settings.auth.apiKey,token]) {
      const reply=await fetch(settings.auth.origin+"/rest/v1/rpc/manage",{
        method:"POST",headers:{apikey:settings.auth.apiKey,Authorization:"Bearer "+bearer,
          "Content-Profile":"nk_draft","Content-Type":"application/json"},
        body:"{}",redirect:"error",signal:AbortSignal.timeout(5000),
      });
      check(reply.status===406);
    }
    const start=performance.now();
    await exercise(reader,database);
    const u=reader.usage();
    check(u.sql.calls===u.sql.attempts && !u.pending &&
      !u.sql.outstanding && u.sql.maxBytes<=1500);
    console.log("DRAFT_"+label+"_OK",
      JSON.stringify({...u,ms:Math.round(performance.now()-start),rssMaxKiB:process.resourceUsage().maxRSS}));
  } finally {
    await Promise.all([reader.close(),pool.end()]);
    sql("DROP ROLE nk_draft_login;");
  }
}

type Bucket=Awaited<ReturnType<typeof loopback>>;
const id=(n:number)=>"10000000-0000-4000-8000-"+String(n).padStart(12,"0");
const text="\ufeffDòng a\u0306\u0301 🌙\r\n";
const failure={message:"DRAFT_UNAVAILABLE"};
function sample(catalog:Catalog,position:number,owner:string) {
  const i=catalog.chapters.findIndex(c=>c.position===position && c.novel_id===owner);
  const c=catalog.chapters[i];
  check(c);
  const scope={novelId:c.novel_id,volumeId:c.volume_id,chapterId:c.chapter_id,draftId:id(1)};
  const baseRevision=catalog.heads[i]??null;
  return {scope,save:{...scope,requestId:id(2),baseRevision,expectedVersion:0,text}};
}
export async function seedDrafts(sql:(s:string)=>string,settings:Settings,token:string,bucket:Bucket) {
  const before=snapshot(sql,settings.admittedOwner);
  const {scope,save}=sample(before,1,settings.admittedOwner);
  const empty=sample(before,3,settings.admittedOwner);
  check(save.baseRevision && !empty.save.baseRevision);
  await withDraft(sql,settings,token,"SOURCE",async (service,database)=>{
    const submit=(changes:Partial<typeof save>)=>service.save(token,{...save,...changes});
    for (const invalid of [{ownerId:id(4)},{text:"\ud800"},{text:"a".repeat(2097153)},{expectedVersion:2147483648}])
      await assert.rejects(service.save(token,{...save,...invalid}),/INVALID_STUDIO_CONTRACT/);
    check(!service.usage().admissions);
    await assert.rejects(service.save(token+"bad",save),failure);
    check(!service.usage().sql.calls);
    for (const field of ["novelId","volumeId","chapterId"])
      check((await submit({[field]:randomUUID()})).state==="unavailable");
    check((await submit({baseRevision:randomUUID()})).state==="outdated" &&
      (await submit({baseRevision:null})).state==="outdated");
    check(!service.usage().objects.putAttempts && !service.usage().objects.getAttempts);
    const wrapping={...settings.encryption.wrapping,active:1}, fingerprints={...settings.encryption.fingerprints,active:1};
    const old=createDraftServer({...settings,database,encryption:{wrapping,fingerprints},bucket:synthetic});
    try {
      bucket.state.fault="lost";
      check((await old.save(token,save)).state==="saved");
      console.log("DRAFT_ROTATION_OK",JSON.stringify(old.usage()));
    } finally { bucket.state.fault=""; await old.close(); }
    const read=()=>service.read(token,{...scope,requestId:null});
    const initial=await read();
    check(initial.snapshot?.text===text && initial.snapshot.version===1);
    check((await submit({})).version===1 && (await submit({text:text+"!"})).state==="mismatch");
    check((await submit({expectedVersion:1,requestId:id(3)})).state==="unchanged");
    check((await read()).reservedAt===initial.reservedAt && !service.usage().objects.putAttempts);
    check((await submit({requestId:id(4)})).state==="conflict");
    // Two writers reserve the same version. Interrupt one at authenticated readback.
    const candidate={expectedVersion:1,requestId:id(5),text:"Bản khác"};
    const reached=Promise.withResolvers<void>(), release=Promise.withResolvers<void>();
    let gets=0;
    bucket.state.beforeGet=async()=>{
      if (++gets===2) {
        bucket.state.beforeGet=undefined;
        reached.resolve();
        await release.promise;
      }
    };
    const competing=submit(candidate);
    try {
      await Promise.race([reached.promise,competing.then(()=>{throw new Error("MISSED_DRAFT_RACE");})]);
      check((await submit({expectedVersion:1,requestId:id(6),text:"Bản mới"})).version===2);
    } finally { release.resolve(); bucket.state.beforeGet=undefined; }
    check((await competing).retained && (await submit(candidate)).retained);
    check((await read()).snapshot?.text==="Bản mới");
    const blank={...empty.save,text:""};
    const duplicate=await Promise.all([service.save(token,blank),service.save(token,blank)]);
    check(duplicate.every(x=>x.version===1));
    for (const [fault,n] of [["missing",7],["denied",8]] as const) {
      bucket.state.fault=fault;
      try { await assert.rejects(submit({draftId:id(n),requestId:id(n+10)}),failure); }
      finally { bucket.state.fault=""; }
    }
  });
  const after=snapshot(sql,settings.admittedOwner);
  check(after.drafts?.length===7 && after.drafts.filter(r=>r.state==="pending").length===2 &&
    JSON.stringify(before.commits)===JSON.stringify(after.commits));
}

export async function restoreDrafts(settings:Settings,token:string,catalog:Catalog) {
  const {scope,save}=sample(catalog,1,settings.admittedOwner);
  const empty=sample(catalog,3,settings.admittedOwner);
  await verifyEditor(settings,token,catalog);
  await withDraft(target,settings,token,"RESTORED",async service=>{
    await restoredStudioDrafts(service,token,catalog,settings.admittedOwner);
    const read=(requestId:string|null)=>service.read(token,{...scope,requestId});
    check((await read(null)).snapshot?.text==="Bản mới" && (await read(id(2))).snapshot?.text===text);
    check((await read(id(5))).text==="Bản khác" && (await read(id(3))).state==="unchanged");
    check((await service.read(token,{...empty.scope,requestId:null})).snapshot?.text==="");
    check((await service.save(token,save)).version===1 && !service.usage().objects.putAttempts);
    for (const n of [7,8]) {
      const q={...save,draftId:id(n),requestId:id(n+10)};
      check((await service.save(token,q)).version===1);
      check((await service.read(token,{...scope,draftId:q.draftId,requestId:null})).snapshot?.text===text);
    }
    check(service.usage().objects.preconditions===1);
  });
}


export async function stressDrafts(settings:Settings,token:string,bucket:Bucket,peerToken:string) {
  const catalog=snapshot(interchange,settings.admittedOwner);
  const c=catalog.chapters.find(row=>row.position===1);
  check(c);
  const {scope,save}=sample(catalog,1,c.novel_id);
  const database=login();
  interchange(`BEGIN; CREATE ROLE nk_server LOGIN NOINHERIT PASSWORD '${database.password}';
    GRANT nk_publisher TO nk_server; COMMIT;`);
  const writer=createChapterServer({...settings,database,bucket:synthetic});
  try {
    await withDraft(interchange,settings,token,"STRESS",async service=>{
      const peer=interchange("SELECT id FROM auth.users WHERE id<>'"+settings.admittedOwner+"' LIMIT 1");
      check((await service.save(token,{...save,novelId:peer,volumeId:peer,chapterId:peer})).state==="unavailable");
      const reached=Promise.withResolvers<void>(),release=Promise.withResolvers<void>();
      bucket.state.beforeGet=async()=>{
        bucket.state.beforeGet=undefined;
        reached.resolve();
        await release.promise;
      };
      const pending=service.save(token,save);
      const next=await (async()=>{
        try {
          await Promise.race([reached.promise,pending.then(()=>{throw new Error("MISSED_HEAD_RACE");})]);
          return await writer.publish(token,c.chapter_id,save.baseRevision,"Chương mới","draft-race");
        } finally { release.resolve(); bucket.state.beforeGet=undefined; }
      })();
      check((await pending).retained && (await service.read(token,{...scope,requestId:save.requestId})).text===text);
      const large=text+"a".repeat(2097152-Buffer.byteLength(text));
      const submit=(n:number)=>service.save(token,{...save,baseRevision:next.id,draftId:id(n),text:large});
      const read=()=>service.read(token,{...scope,draftId:id(20),requestId:null});
      const start=performance.now(),before=service.usage();
      check((await submit(20)).version===1 && (await read()).snapshot?.text===large);
      const after=service.usage();
      check(after.objects.putAttempts-before.objects.putAttempts===1 &&
        after.objects.getAttempts-before.objects.getAttempts===2 &&
        after.objects.receivedBytes-before.objects.receivedBytes===2*2097234);
      console.log("DRAFT_MAX_OK",JSON.stringify({ms:Math.round(performance.now()-start),
        admissions:after.admissions-before.admissions,sql:after.sql.calls-before.sql.calls,
        bytes:2097152,received:2*2097234,puts:1,gets:2,rssMaxKiB:process.resourceUsage().maxRSS}));
      for (const fault of ["missing","tamper","headers"]) {
        const attempts=service.usage().objects.getAttempts;
        bucket.state.fault=fault;
        try { await assert.rejects(read(),failure); } finally { bucket.state.fault=""; }
        const used=service.usage().objects.getAttempts-attempts;
        check(used>=1 && used<=3);
      }
      await stressPublication(settings,token,service,writer,bucket,{...scope,draftId:id(20)},large,peerToken);
    });
    await verifyEditor(settings,token,catalog,{writer,bucket},peerToken);
  } finally { await writer.close(); interchange("DROP ROLE nk_server;"); }
}
