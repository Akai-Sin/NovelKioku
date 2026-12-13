import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createStudioHistory } from "../../src/infrastructure/server.ts";
import { createHistoryPool } from "../../src/infrastructure/postgres/pool.ts";
import { synthetic } from "../../tests/support/r2-loopback.ts";
import { check, type Catalog } from "./catalog.ts";
import { target } from "./operator.ts";

type Settings=Pick<Parameters<typeof createStudioHistory>[0],"auth"|"admittedOwner"|"encryption">;
type Reader=ReturnType<typeof createStudioHistory>;
const login=()=>({host:"127.0.0.1",port:54322,database:"postgres",password:randomBytes(32).toString("hex")});


export async function withHistory(sql:(s:string)=>string,settings:Settings,token:string,
  exercise:(reader:Reader)=>Promise<void>) {
  const database=login();
  sql(`BEGIN; CREATE ROLE nk_history_login LOGIN NOINHERIT PASSWORD '${database.password}';
    GRANT nk_history_call TO nk_history_login WITH INHERIT FALSE, SET TRUE; COMMIT;`);
  const pool=createHistoryPool(database);
  const reader=createStudioHistory({...settings,database,bucket:synthetic});
  try {
    const denied={code:"42501"};
    await assert.rejects(pool`set role nk_publisher`,denied);
    await assert.rejects(pool`set role nk_history_owner`,denied);
    await assert.rejects(pool`set role nk_edit_call`,denied);
    await assert.rejects(pool`select nk_history.inspect_revision(null,null,null,null,null,null)`,denied);
    await assert.rejects(pool.begin(async tx=>{
      await tx`set local role nk_history_call`;
      await tx`select set_config('novelkioku.verified_owner',${settings.admittedOwner},true)`;
      await tx`select revision from nk_cipher.requests limit 0`;
    }),denied);
    const [reset]=await pool`select current_user as role,
      nullif(current_setting('novelkioku.verified_owner',true),'') as owner`;
    check(reset?.role==="nk_history_login" && reset.owner===null);
    for (const bearer of [settings.auth.apiKey,token]) {
      const reply=await fetch(settings.auth.origin+"/rest/v1/rpc/inspect_revision",{
        method:"POST",headers:{apikey:settings.auth.apiKey,Authorization:"Bearer "+bearer,
          "Content-Profile":"nk_history","Content-Type":"application/json"},
        body:"{}",redirect:"error",signal:AbortSignal.timeout(5000),
      });
      check(reply.status===406);
    }
    const start=performance.now();
    await exercise(reader);
    const u=reader.usage();
    check(u.sql.calls===u.sql.attempts && !u.pending &&
      !u.sql.outstanding && !u.objects.putAttempts && u.sql.maxBytes<=4096);
    console.log(sql===target?"STUDIO_RESTORED_OK":"STUDIO_FAULT_RACE_OK",
      JSON.stringify({...u,ms:Math.round(performance.now()-start),rssMaxKiB:process.resourceUsage().maxRSS}));
  } finally {
    await Promise.all([reader.close(),pool.end()]);
    sql("DROP ROLE nk_history_login;");
  }
}

export async function restoredHistory(settings:Settings,token:string,catalog:Catalog) {
  await withHistory(target,settings,token,async history=>{
    let pending=0,conflict=0;
    for (const c of catalog.chapters) {
      const q={novelId:c.novel_id,volumeId:c.volume_id,chapterId:c.chapter_id};
      const committed=catalog.commits.filter(row=>row.chapter_id===c.chapter_id).sort((a,b)=>b.seq-a.seq);
      const requests=catalog.requests.filter(row=>row.chapter_id===c.chapter_id);
      const expected=committed.map(row=>{
        const r=requests.find(x=>x.revision===row.revision);
        check(r);
        return {revisionId:r.revision,parent:r.parent,sequence:row.seq,byteLength:r.bytes-82};
      });
      check(expected.length<=20);
      const page=await history.page(token,{...q,pageSize:20,before:null});
      check(page.state==="available" && page.nextBefore===null &&
        JSON.stringify(page.rows)===JSON.stringify(expected));
      for (const r of requests.filter(x=>!committed.some(row=>row.revision===x.revision))) {
        if (r.conflict) conflict++; else pending++;
        check((await history.read(token,{...q,revisionId:r.revision})).state==="unavailable");
      }
    }
    check(pending && conflict && !history.usage().objects.getAttempts);
    const sample=catalog.chapters.find(c=>c.novel_id!==settings.admittedOwner && c.position===1 &&
      catalog.commits.some(row=>row.chapter_id===c.chapter_id && row.seq===2));
    check(sample);
    const q={novelId:sample.novel_id,volumeId:sample.volume_id,chapterId:sample.chapter_id,pageSize:1};
    const newest=await history.page(token,{...q,before:null});
    check(newest.state==="available" && newest.nextBefore===2 && newest.rows[0]);
    const older=await history.page(token,{...q,before:newest.nextBefore});
    check(older.state==="available" && older.nextBefore===null && older.rows[0] &&
      older.rows[0].revisionId===newest.rows[0].parent && !history.usage().objects.getAttempts);
    for (const [revision,text] of [[older.rows[0],"Đầu tiên."],[newest.rows[0],"Phiên bản mới."]] as const) {
      const result=await history.read(token,{novelId:q.novelId,volumeId:q.volumeId,chapterId:q.chapterId,
        revisionId:revision.revisionId});
      check(result.state==="committed" && result.text===text &&
        JSON.stringify(result.revision)===JSON.stringify(revision));
    }
    const empty=catalog.chapters.find(c=>c.novel_id===settings.admittedOwner && c.position===2147483647);
    check(empty);
    const revisionId=catalog.heads[catalog.chapters.indexOf(empty)];
    const value=await history.read(token,{novelId:empty.novel_id,volumeId:empty.volume_id,
      chapterId:empty.chapter_id,revisionId});
    check(value.state==="committed" && value.text==="" && !value.revision.byteLength &&
      history.usage().objects.getAttempts===3);
  });
}
