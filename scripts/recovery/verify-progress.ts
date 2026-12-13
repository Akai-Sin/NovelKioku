import { bookmarkStore } from "../../src/infrastructure/postgres/bookmarks.ts";
import { createBookmarkPool } from "../../src/infrastructure/postgres/pool.ts";
import assert from "node:assert/strict";
import { randomBytes,randomUUID } from "node:crypto";
import { createChapterReader } from "../../src/infrastructure/server.ts";
import { progressStore } from "../../src/infrastructure/postgres/progress.ts";
import { createProgressPool } from "../../src/infrastructure/postgres/pool.ts";
import type { ChapterSelection } from "../../src/modules/reader/contracts.ts";
import { synthetic } from "../../tests/support/r2-loopback.ts";
import { check } from "./catalog.ts";

const login=()=>({host:"127.0.0.1",port:54322,database:"postgres",password:randomBytes(32).toString("hex")});
type Settings=Pick<Parameters<typeof createChapterReader>[0],"auth"|"encryption"> & {
  sql:(s:string)=>string; owner:string; token:string;
};

export async function seedProgress({sql,auth,encryption,owner,token}:Settings,
  selection:ChapterSelection,advance:()=>Promise<unknown>) {
  const progress=login(),database=login(),bookmarks=login();
  sql(`BEGIN; CREATE ROLE nk_progress_login LOGIN NOINHERIT PASSWORD '${progress.password}';
    GRANT nk_progress_call TO nk_progress_login WITH INHERIT FALSE, SET TRUE;
    CREATE ROLE nk_book_login LOGIN NOINHERIT PASSWORD '${bookmarks.password}';
    GRANT nk_book_call TO nk_book_login WITH INHERIT FALSE, SET TRUE;
    CREATE ROLE nk_chapter_reader LOGIN NOINHERIT PASSWORD '${database.password}';
    GRANT nk_read_call TO nk_chapter_reader WITH INHERIT FALSE, SET TRUE; COMMIT;`);
  const config={auth,admittedOwner:owner,progress};
  const a=progressStore(config),b=progressStore(config),pool=createProgressPool(progress);
  const bp=createBookmarkPool(bookmarks);
  const x=bookmarkStore({...config,bookmarks}),y=bookmarkStore({...config,bookmarks});
  const reader=createChapterReader({...config,database,bucket:synthetic,encryption});
  try {
    const denied={code:"42501"};
    await assert.rejects(pool`set role nk_progress_owner`,denied);
    await assert.rejects(pool`set role nk_publisher`,denied);
    await assert.rejects(pool`set role nk_read_call`,denied);
    await assert.rejects(pool`select nk_progress.locate(null,null,null,null,null,null)`,denied);
    await assert.rejects(pool.begin(async tx=>{
      await tx`set local role nk_progress_call`;
      await tx`select set_config('novelkioku.verified_owner',${owner},true)`;
      await tx`select * from nk_progress.locations limit 0`;
    }),denied);
    const [reset]=await pool`select current_user as role,nullif(current_setting('novelkioku.verified_owner',true),'') as owner`;
    check(reset?.role==="nk_progress_login" && reset.owner===null);
    for(const bearer of [auth.apiKey,token]) {
      const res=await fetch(auth.origin+"/rest/v1/rpc/locate",{method:"POST",body:"{}",
        headers:{apikey:auth.apiKey,Authorization:"Bearer "+bearer,"Content-Profile":"nk_progress","Content-Type":"application/json"},
        redirect:"error",signal:AbortSignal.timeout(5000)});
      check(res.status===406);
    }
    await assert.rejects(bp`set role nk_book_owner`,denied);
    await assert.rejects(bp`set role nk_publisher`,denied);
    await assert.rejects(bp`set role nk_read_call`,denied);
    await assert.rejects(bp`select nk_book.manage(null,null,null,null,null,null,null)`,denied);
    await assert.rejects(bp.begin(async tx=>{
      await tx`set local role nk_book_call`;
      await tx`select set_config('novelkioku.verified_owner',${owner},true)`;
      await tx`select * from nk_book.locations limit 0`;
    }),denied);
    const [bookReset]=await bp`select current_user as role,nullif(current_setting('novelkioku.verified_owner',true),'') as owner`;
    check(bookReset?.role==="nk_book_login" && bookReset.owner===null);
    for(const bearer of [auth.apiKey,token]) {
      const res=await fetch(auth.origin+"/rest/v1/rpc/manage",{method:"POST",body:"{}",
        headers:{apikey:auth.apiKey,Authorization:"Bearer "+bearer,"Content-Profile":"nk_book","Content-Type":"application/json"},
        redirect:"error",signal:AbortSignal.timeout(5000)});
      check(res.status===406);
    }
    const first=await reader.read(token,selection);
    check(first.state==="published" && first.byteLength>3);
    await assert.rejects(a.run(token+"bad",first,null,null),/PROGRESS_UNAVAILABLE/);
    check(a.usage().attempts===0);
    const foreign=sql(`SELECT chapter_id FROM novelkioku_private.chapters WHERE owner_id<>'${owner}' LIMIT 1`);
    for(const change of [{chapterId:foreign},{chapterId:randomUUID()},{volumeId:randomUUID()},{novelId:randomUUID()}])
      check((await a.run(token,{...first,...change},null,null)).view.state==="unavailable");
    for(const change of [{chapterId:foreign},{chapterId:randomUUID()},{volumeId:randomUUID()},{novelId:randomUUID()}])
      check((await x.run(token,{...first,...change},{op:"list"})).state==="unavailable");
    const add={op:"create" as const,mark:0};
    const concurrent=await Promise.all([x.run(token,first,add),y.run(token,first,add)]);
    check(concurrent.map(r=>r.state).sort().join()==="created,duplicate");
    const listed=await x.run(token,first,{op:"list"});
    check(listed.state==="list" && listed.items.length===1 && listed.items[0]?.offset===0);
    const entry=listed.items[0].handle;
    check((await a.run(token,first,null,null)).view.state==="missing");
    const results=await Promise.all([a.run(token,first,0,0),b.run(token,first,0,first.byteLength)]);
    check(results.map(x=>x.view.state).sort().join()==="conflict,saved");
    const current=await a.run(token,first,null,null);
    check(current.view.state==="current" && current.version===1);
    const mark=current.view.byteOffset;
    const snapshot=()=>sql(`SELECT to_jsonb(l) FROM nk_progress.locations l WHERE owner_id='${owner}'`);
    const before=snapshot();
    check((await a.run(token,first,1,mark)).view.state==="unchanged" && snapshot()===before);
    // Lost acknowledgement: discard success and reconcile before any further update.
    await b.run(token,first,1,mark===0?first.byteLength:0);
    check((await a.run(token,first,1,mark)).view.state==="conflict");
    check((await a.run(token,first,null,null)).version===2);
    const [race,bookRace]=await Promise.all([a.run(token,first,2,mark),x.run(token,first,add),advance()]);
    check(["duplicate","outdated"].includes(bookRace.state));
    check((await x.run(token,first,add)).state==="outdated");
    check(["saved","outdated"].includes(race.view.state));
    check((await b.run(token,first,2,0)).view.state==="outdated");
    const latest=await reader.read(token,selection);
    check(latest.state==="published" && latest.revisionId!==first.revisionId);
    const oldList=await x.run(token,latest,{op:"list"});
    check(oldList.state==="list" && oldList.items[0]?.handle===entry && oldList.items[0].offset===null);
    check((await x.run(token,latest,{op:"resume",entry})).state==="older");
    check((await x.run(token,latest,{op:"remove",entry:randomUUID()})).state==="missing");
    const older=await a.run(token,latest,null,null);
    check(older.view.state==="older" && !("byteOffset" in older.view));
    for(const pos of [1,3,2147483647]) {
      const chapterId=sql(`SELECT chapter_id FROM novelkioku_private.chapters WHERE owner_id='${owner}'
        AND novel_id='${owner}' AND volume_id='${owner}' AND position=${pos}`);
      const row=await reader.read(token,{novelId:owner,volumeId:owner,chapterId});
      if(pos===3) {
        check(row.state==="unpublished");
        check((await x.run(token,{...first,novelId:owner,volumeId:owner,chapterId},add)).state==="unavailable");
        check((await a.run(token,{...first,novelId:owner,volumeId:owner,chapterId},0,0)).view.state==="unavailable");
        continue;
      }
      check(row.state==="published");
      if(pos===1) {
        check(row.text.startsWith("\ufeff"));
        await assert.rejects(a.run(token,row,0,1),/INVALID_READER_CONTRACT/);
      } else check(row.text==="");
      if(pos===1) {
        await assert.rejects(x.run(token,row,{...add,mark:1}),/INVALID_READER_CONTRACT/);
        // Derive actual scalar boundaries including the BOM.
        let offset=0;
        const valid=[0];
        for(const scalar of row.text) { offset+=Buffer.byteLength(scalar); valid.push(offset); }
        for(const mark of valid.slice(0,8)) check((await x.run(token,row,{...add,mark})).state==="created");
        check((await x.run(token,row,{...add,mark:row.byteLength})).state==="limit");
        const page=await x.run(token,row,{op:"list"});
        check(page.state==="list" && page.items.length===8);
        for(const item of page.items) if(item.offset!==3) {
          const remove={op:"remove" as const,entry:item.handle};
          await x.run(token,row,remove);
          check((await y.run(token,row,remove)).state==="missing");
        }
      } else check((await x.run(token,row,add)).state==="created");
      check((await x.run(token,row,{...add,mark:pos===1?3:0})).state==="duplicate");
      check((await a.run(token,row,0,pos===1?3:0)).view.state==="saved");
    }
    console.log("BOOKMARK_HISTORY_RACE_OK",JSON.stringify({x:x.usage(),y:y.usage(),race:bookRace.state}));
    console.log("PROGRESS_HISTORY_RACE_OK",JSON.stringify({a:a.usage(),b:b.usage(),race:race.view.state}));
  } finally {
    await Promise.all([bp.end(),x.close(),y.close(),pool.end(),reader.close(),a.close(),b.close()]);
    sql("DROP ROLE nk_book_login,nk_progress_login,nk_chapter_reader;");
  }
}
