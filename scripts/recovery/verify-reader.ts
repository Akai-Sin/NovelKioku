import { measureFind } from "./verify-chapter-find.ts";
import { restoredHistory, withHistory } from "./verify-history.ts";
import { verifyReading } from "./verify-reading.ts";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { searchCurrentChapter, createChapterReader, createChapterServer } from "../../src/infrastructure/server.ts";
import { createChapterPool } from "../../src/infrastructure/postgres/pool.ts";
import { resolveReaderLocator, type ChapterSelection } from "../../src/modules/reader/contracts.ts";
import { synthetic, type loopback } from "../../tests/support/r2-loopback.ts";
import { check, type Catalog } from "./catalog.ts";
import { interchange, snapshot, target } from "./operator.ts";

type Settings=Pick<Parameters<typeof createChapterReader>[0],"auth"|"admittedOwner"|"encryption">;
type Reader=ReturnType<typeof createChapterReader>;
const login=()=>({host:"127.0.0.1",port:54322,database:"postgres",password:randomBytes(32).toString("hex")});
const failure={message:"READER_UNAVAILABLE"};

export async function withReader(sql:(s:string)=>string,settings:Settings,token:string,
  exercise:(reader:Reader,database:ReturnType<typeof login>)=>Promise<void>) {
  const database=login();
  sql(`BEGIN; CREATE ROLE nk_chapter_reader LOGIN NOINHERIT PASSWORD '${database.password}';
    GRANT nk_read_call TO nk_chapter_reader WITH INHERIT FALSE, SET TRUE; COMMIT;`);
  const pool=createChapterPool(database);
  const reader=createChapterReader({...settings,database,bucket:synthetic});
  try {
    const denied={code:"42501"};
    await assert.rejects(pool`set role nk_publisher`,denied);
    await assert.rejects(pool`set role nk_read_owner`,denied);
    await assert.rejects(pool`set role nk_edit_call`,denied);
    await assert.rejects(pool`select nk_read.chapter_head(null,null,null)`,denied);
    await assert.rejects(pool.begin(async tx=>{
      await tx`set local role nk_read_call`;
      await tx`select set_config('novelkioku.verified_owner',${settings.admittedOwner},true)`;
      await tx`select revision from nk_cipher.requests limit 0`;
    }),denied);
    const [reset]=await pool`select current_user as role,
      nullif(current_setting('novelkioku.verified_owner',true),'') as owner`;
    check(reset?.role==="nk_chapter_reader" && reset.owner===null);
    for (const bearer of [settings.auth.apiKey,token]) {
      const reply=await fetch(settings.auth.origin+"/rest/v1/rpc/chapter_head",{
        method:"POST",headers:{apikey:settings.auth.apiKey,Authorization:"Bearer "+bearer,
          "Content-Profile":"nk_read","Content-Type":"application/json"},
        body:"{}",redirect:"error",signal:AbortSignal.timeout(5000),
      });
      check(reply.status===406);
    }
    await exercise(reader,database);
    const u=reader.usage();
    check(u.sql.calls===u.sql.attempts && u.sql.completed===u.sql.calls && !u.pending &&
      !u.sql.outstanding && !u.objects.putAttempts && u.sql.maxBytes<=2048);
  } finally {
    await Promise.all([reader.close(),pool.end()]);
    sql("DROP ROLE nk_chapter_reader;");
  }
}

export async function restoredRead(settings:Settings,token:string,catalog:Catalog,text:string) {
  const owner=settings.admittedOwner;
  const selected=(position:number)=>{
    const c=catalog.chapters.find(c=>c.novel_id===owner && c.position===position);
    check(c);
    return {novelId:c.novel_id,volumeId:c.volume_id,chapterId:c.chapter_id};
  };
  await restoredHistory(settings,token,catalog);
  await withReader(target,settings,token,async (reader,database)=>{
    const start=performance.now();
    const q=selected(1);
    const foreign=randomUUID();

    for (const bad of [{...q,volumeId:foreign},{...q,novelId:foreign},{...q,chapterId:foreign}])
      check((await reader.read(token,bad)).state==="unavailable");
    const pending=catalog.chapters.find(c=>c.position===13 && c.novel_id!==owner);
    check(pending);
    for (const item of [selected(3),{novelId:pending.novel_id,volumeId:pending.volume_id,chapterId:pending.chapter_id}])
      check((await reader.read(token,item)).state==="unpublished");
    check(reader.usage().objects.getAttempts===0);
    for (const [choice,expected] of [[q,text],[selected(2147483647),""]] as const) {
      const result=await reader.read(token,choice);
      const head=catalog.heads[catalog.chapters.findIndex(c=>c.chapter_id===choice.chapterId)];
      check(result.state==="published" && result.revisionId===head && result.text===expected);
    }
    check(reader.usage().objects.getAttempts===2);
    const restored=catalog.heads[catalog.chapters.findIndex(c=>c.chapter_id===q.chapterId)];
    check(restored);
    await measureFind(reader,token,q,owner,restored,text,"RESTORED");
    const absent=await searchCurrentChapter(reader,token,{novelId:pending.novel_id,volumeId:pending.volume_id,
      chapterId:pending.chapter_id},"dem");
    check(absent.state==="unpublished");
    const blank=selected(2147483647);
    const empty=await searchCurrentChapter(reader,token,blank,"dem");
    check(empty.state==="empty" && empty.revisionId===catalog.heads[catalog.chapters.findIndex(c=>c.chapter_id===blank.chapterId)]);
    for (const row of catalog.requests.filter(r=>r.conflict)) {
      const index=catalog.chapters.findIndex(c=>c.chapter_id===row.chapter_id);
      const c=catalog.chapters[index];
      check(c);
      const actual=await searchCurrentChapter(reader,token,{novelId:c.novel_id,volumeId:c.volume_id,
        chapterId:c.chapter_id},"dem");
      check("revisionId" in actual && actual.revisionId===catalog.heads[index] && actual.revisionId!==row.revision);
    }
    await verifyReading(target,settings,database,token,catalog,q,text);
    console.log("READER_RESTORED_OK",JSON.stringify({...reader.usage(),ms:Math.round(performance.now()-start)}));
  });
}

export async function stressRead(settings:Settings,token:string,catalog:Catalog,
  bucket:Awaited<ReturnType<typeof loopback>>,peerToken:string) {
  const c=catalog.chapters.find(c=>c.position===13);
  check(c);
  const q:ChapterSelection={novelId:c.novel_id,volumeId:c.volume_id,chapterId:c.chapter_id};
  const database=login();
  let finalRevision="",boundary=0;
  interchange(`BEGIN; CREATE ROLE nk_server LOGIN NOINHERIT PASSWORD '${database.password}';
    GRANT nk_publisher TO nk_server; COMMIT;`);
  const writer=createChapterServer({...settings,database,bucket:synthetic});
  try {
    await withHistory(interchange,settings,token,history=>withReader(interchange,settings,token,async (reader,database)=>{
      const read=()=>reader.read(token,q);
      const publish=(base:string|null,value:string,id:string)=>writer.publish(peerToken,q.chapterId,base,value,id);
      const short="\ufeffĐêm a\u0306\u0301 🌙\r\n";
      const prefix=short+"<img src=x onerror=alert(1)>\n";
      const remaining=2097152-Buffer.byteLength(prefix);
      const large=prefix+("a".repeat(79)+"\n").repeat(Math.floor(remaining/80))+"a".repeat(remaining%80);
      const peer=randomUUID();
      interchange(`BEGIN; INSERT INTO auth.users(id) VALUES ('${peer}');
        INSERT INTO novelkioku_private.novels(owner_id,novel_id,title) VALUES ('${peer}','${peer}','Khác');
        INSERT INTO novelkioku_private.volumes(owner_id,novel_id,volume_id,position,title)
          VALUES ('${peer}','${peer}','${peer}',1,'Khác');
        INSERT INTO novelkioku_private.chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
          VALUES ('${peer}','${peer}','${peer}','${peer}',1,'Khác'); COMMIT;`);
      check((await reader.read(token,{novelId:peer,volumeId:peer,chapterId:peer})).state==="unavailable");
      check((await read()).state==="unpublished" && !reader.usage().objects.getAttempts);
      const search=()=>searchCurrentChapter(reader,token,q,"dem");
      const priorUsage=reader.usage();
      for (const bad of [{...q,ownerId:peer},{...q,revisionId:peer},{...q,objectId:peer}])
        await assert.rejects(searchCurrentChapter(reader,token,bad,"dem"),/INVALID_READER_CONTRACT/);
      for (const term of ["",null,"\n","\u0301a","\u{1fae0}"])
        await assert.rejects(searchCurrentChapter(reader,token,q,term),/INVALID_/);
      check(reader.usage().admissions===priorUsage.admissions);
      await assert.rejects(searchCurrentChapter(reader,token+"bad",q,"dem"),/SESSION_REQUIRED/);
      check(reader.usage().sql.calls===priorUsage.sql.calls);
      for (const other of [{...q,volumeId:peer},{...q,novelId:peer},{...q,chapterId:randomUUID()},
        {novelId:peer,volumeId:peer,chapterId:peer}])
        check((await searchCurrentChapter(reader,token,other,"dem")).state==="unavailable");
      check((await search()).state==="unpublished" && !reader.usage().objects.getAttempts);
      const page=(before:number|null=null)=>history.page(token,{...q,pageSize:1,before});
      const selected=(revisionId:string)=>history.read(token,{...q,revisionId});
      const denied={message:"STUDIO_UNAVAILABLE"};
      for (const bound of [-1,0,1.5,Number.MAX_SAFE_INTEGER+1])
        await assert.rejects(page(bound),/INVALID_STUDIO_CONTRACT/);
      await assert.rejects(history.read(token,{...q,revisionId:peer,ownerId:peer}),/INVALID_STUDIO_CONTRACT/);
      check(!history.usage().admissions);
      await assert.rejects(history.read(token+"bad",{...q,revisionId:peer}),denied);
      await assert.rejects(history.page(token+"bad",{...q,pageSize:1,before:null}),denied);
      check(!history.usage().sql.attempts);
      const empty=await page();
      check(empty.state==="available" && !empty.rows.length && !empty.nextBefore);
      const first=await publish(null,short,"short");
      for (const other of [{...q,volumeId:peer},{...q,novelId:peer},{...q,chapterId:randomUUID()},
        {novelId:peer,volumeId:peer,chapterId:peer}]) {
        check((await history.page(token,{...other,pageSize:1,before:null})).state==="unavailable");
        check((await history.read(token,{...other,revisionId:first.id})).state==="unavailable");
      }
      check((await selected(peer)).state==="unavailable" && (await page(2)).state==="unavailable");
      const seq=(n:string)=>interchange("UPDATE nk_cipher.commits SET seq="+n+" WHERE revision='"+first.id+"'");
      seq("9007199254740993");
      try {
        await assert.rejects(page(),denied);
        check((await selected(first.id)).state==="unavailable");
      } finally { seq("1"); }
      check(!history.usage().objects.getAttempts);
      async function sample(expected:string,revision:string) {
        const before=reader.usage();
        const durations:number[]=[];
        const n=40;
        for(let i=0;i<n;i++) {
          const start=performance.now();
          const value=await read();
          durations.push(Math.round(performance.now()-start));
          check(value.state==="published" && value.text===expected && value.revisionId===revision);
        }
        durations.sort((a,b)=>a-b);
        const after=reader.usage();
        const bytes=Buffer.byteLength(expected);
        check(after.admissions-before.admissions===n && after.sql.calls-before.sql.calls===n &&
          after.objects.getAttempts-before.objects.getAttempts===n &&
          after.objects.receivedBytes-before.objects.receivedBytes===n*(bytes+82));
        console.log("READER_SAMPLE_OK",JSON.stringify({bytes,n,p50:durations[Math.ceil(n*0.50)-1],p95:durations[Math.ceil(n*0.95)-1],
          admissions:n,sqlCalls:n,gets:n,receivedBytes:after.objects.receivedBytes-before.objects.receivedBytes,
          rssMaxKiB:process.resourceUsage().maxRSS}));
      }
      await sample(short,first.id);
      await measureFind(reader,token,q,settings.admittedOwner,first.id,short,"FRESH");
      for (const fault of ["missing","tamper","unavailable","headers"]) {
        bucket.state.fault=fault;
        const before=reader.usage().objects.getAttempts;
        const prior=history.usage().objects.getAttempts;
        try {
          await Promise.all([assert.rejects(read(),failure),assert.rejects(selected(first.id),denied)]);
          const boundary=reader.usage().objects.getAttempts;
          const attempts=boundary-before;
          check(attempts>=1 && attempts<=3 && (fault!=="unavailable" || attempts===3));
          await assert.rejects(search(),failure);
          const retries=reader.usage().objects.getAttempts-boundary;
          check(retries>=1 && retries<=3 && (fault!=="unavailable" || retries===3));
          const gets=history.usage().objects.getAttempts-prior;
          check(gets>=1 && gets<=3 && (fault!=="unavailable" || gets===3));
        } finally { bucket.state.fault=""; }
        check(!reader.usage().objects.putAttempts);
      }
      // Inject valid-shaped, incorrect evidence only in the third throwaway stack.
      for (const [table,column] of [["commits","digest"],["requests","fingerprint"]] as const) {
        const where=`WHERE revision='${first.id}'`;
        const prior=interchange(`SELECT ${column} FROM nk_cipher.${table} ${where}`);
        check(/^[0-9a-f]{64}$/.test(prior));
        const set=(hex:string)=>interchange(`UPDATE nk_cipher.${table} SET ${column}='${hex}' ${where}`);
        set("0".repeat(64));
        try { await assert.rejects(read(),failure); await assert.rejects(search(),failure); await assert.rejects(selected(first.id),denied); } finally { set(prior); }
      }
      const changeKey=(id:number)=>interchange(`UPDATE nk_cipher.requests SET kek=${id} WHERE revision='${first.id}'`);
      const calls=bucket.calls.length;
      changeKey(2);
      try { await assert.rejects(read(),failure); await assert.rejects(search(),failure); await assert.rejects(selected(first.id),denied); } finally { changeKey(1); }
      check(bucket.calls.length===calls);
      // Hold the original GET until the next revision is fully committed.
      const reached=Promise.withResolvers<void>(),release=Promise.withResolvers<void>();
      let waiting=0;
      bucket.state.beforeGet=async()=>{
        if (++waiting===3) {
          bucket.state.beforeGet=undefined;
          reached.resolve();
        }
        await release.promise;
      };
      const old=Promise.all([read(),selected(first.id),search()]);
      const next=await (async()=>{
        try {
          await Promise.race([reached.promise,old.then(()=>{throw new Error("RACE_MISSED");})]);
          return await publish(first.id,large,"maximum");
        } finally { release.resolve(); }
      })();
      const [previous,historical,found]=await old;
      check(historical.state==="committed" && historical.text===short && historical.revision.sequence===1);
      const cursor=await page();
      check(cursor.state==="available" && cursor.nextBefore===2 && cursor.rows[0]?.parent===first.id);
      for (const [id,expected] of [[first.id,short],[next.id,large]] as const) {
        const start=performance.now(),before=history.usage();
        const result=await selected(id);
        const after=history.usage(),bytes=Buffer.byteLength(expected);
        check(result.state==="committed" && result.text===expected && result.revision.byteLength===bytes &&
          after.admissions===before.admissions+1 && after.sql.calls===before.sql.calls+1 &&
          after.objects.getAttempts===before.objects.getAttempts+1 &&
          after.objects.receivedBytes===before.objects.receivedBytes+bytes+82);
        console.log("STUDIO_SELECTED_OK",JSON.stringify({bytes,ms:Math.round(performance.now()-start),
          admissions:1,sqlCalls:1,gets:1,receivedBytes:bytes+82,rssMaxKiB:process.resourceUsage().maxRSS}));
      }
      check(previous.state==="published" && previous.text===short && previous.revisionId===first.id);
      const current=await read();
      const scope={...q,ownerId:settings.admittedOwner};
      check(current.state==="published" && current.revisionId===next.id && current.text===large &&
        resolveReaderLocator({...scope,revisionId:first.id,locatorVersion:1,byteOffset:0},current,scope).state==="outdated");
      check(found.state==="searched" && found.revisionId===first.id && found.matches[0] &&
        resolveReaderLocator({...scope,revisionId:found.revisionId,locatorVersion:1,byteOffset:found.matches[0].start},
          current,scope).state==="outdated");
      console.log("CHAPTER_FIND_DENIAL_INTEGRITY_RACE_OK");
      await sample(large,next.id);
      await measureFind(reader,token,q,settings.admittedOwner,next.id,large,"MAX");
      await verifyReading(interchange,settings,database,token,catalog,q,large,bucket,async()=>{
        const changed=short+"Ánh trăng.";
        const final=await publish(next.id,changed,"replacement");
        check(final.id!==next.id);
        finalRevision=final.id;
        boundary=Buffer.byteLength(short);
        return changed;
      });
      const before=history.usage().objects.getAttempts;
      const older=await page(cursor.nextBefore);
      check(older.state==="available" && older.rows[0]?.revisionId===first.id && older.nextBefore===null);
      const parent=(id:string)=>interchange("UPDATE nk_cipher.requests SET parent='"+id+"' WHERE revision='"+next.id+"'");
      parent(finalRevision);
      try { await assert.rejects(page(2),denied); } finally { parent(first.id); }
      seq("5");
      try { await assert.rejects(page(2),denied); } finally { seq("1"); }
      check(before===history.usage().objects.getAttempts);
      // Grow a different chapter after the portable and reader assertions.
      const other=catalog.chapters.findIndex(row=>row.position===1);
      const chapter=catalog.chapters[other], head=catalog.heads[other];
      check(chapter && head);
      const full={novelId:chapter.novel_id,volumeId:chapter.volume_id,chapterId:chapter.chapter_id,pageSize:20};
      check((await selected(head)).state==="unavailable");
      let base=head;
      for (let i=0;i<20;i++) {
        base=(await writer.publish(token,chapter.chapter_id,base,"Dòng "+i,"history-"+i)).id;
      }
      const start=performance.now();
      const top=await history.page(token,{...full,before:null});
      check(top.state==="available" && top.rows.length===20 && top.rows[0]?.revisionId===base &&
        top.nextBefore===2 && top.rows[19]?.parent===head);
      const end=await history.page(token,{...full,before:top.nextBefore});
      check(end.state==="available" && end.rows.length===1 && end.rows[0]?.revisionId===head &&
        end.nextBefore===null && before===history.usage().objects.getAttempts);
      console.log("STUDIO_PAGE_OK",JSON.stringify({rows:21,ms:Math.round(performance.now()-start),
        gets:history.usage().objects.getAttempts-before,maxBytes:history.usage().sql.maxBytes}));
      console.log("READER_RACE_LIMIT_OK",JSON.stringify(reader.usage()));
    }));
  } finally {
    await writer.close();
    interchange("DROP ROLE nk_server;");
  }
  // Only after every runtime login has closed, inspect the exact durable result.
  const closed=snapshot(interchange,settings.admittedOwner);
  const progress=closed.progress?.[0],bookmark=closed.bookmarks?.[0];
  check(closed.progress?.length===1 && closed.bookmarks?.length===1 &&
    progress?.row_version===2 && progress.chapter_id===q.chapterId && progress.revision===finalRevision &&
    progress.byte_offset===boundary && bookmark?.chapter_id===q.chapterId &&
    bookmark.revision===finalRevision && bookmark.byte_offset===boundary &&
    closed.heads[closed.chapters.findIndex(row=>row.chapter_id===q.chapterId)]===finalRevision);
  console.log("READER_DURABLE_SWITCH_OK");
}
