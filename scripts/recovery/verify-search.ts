import { privateView } from "../../src/infrastructure/http/private-view.ts";
import assert from "node:assert/strict";
import { randomBytes,randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { shelfPage } from "../../tests/support/shelf-browser.ts";
import { createLibrarySession,createSearchServer } from "../../src/infrastructure/server.ts";
import { createSearchPool } from "../../src/infrastructure/postgres/pool.ts";
import type { AuthConfig } from "../../src/infrastructure/postgres/session.ts";
import { vietnameseTitleRank,type SearchHit,type SearchQuery } from "../../src/modules/search/contracts.ts";
import { check,type Catalog } from "./catalog.ts";

export async function verifySearch(sql:(statement:string)=>string,auth:AuthConfig,token:string,owner:string,
  data:Catalog,objects:()=>number,stage:"SOURCE"|"RESTORED"|"FRESH",peerToken?:string) {
  const database={host:"127.0.0.1",port:54322,database:"postgres",password:randomBytes(32).toString("hex")};
  const server=createSearchServer({database,auth,admittedOwner:owner});
  const pool=createSearchPool(database);
  const count=objects(),start=performance.now();
  sql(`BEGIN; CREATE ROLE nk_search_login LOGIN NOINHERIT PASSWORD '${database.password}';
    GRANT nk_search_call TO nk_search_login WITH INHERIT FALSE, SET TRUE; COMMIT;`);
  const base:SearchQuery={kind:"novel",query:"thử",pageSize:2,scopeNovelId:null,scopeVolumeId:null,cursor:null};
  const run=(changes:Partial<SearchQuery>)=>server.search(token,{...base,...changes});
  try {
    const denied={code:"42501"};
    await assert.rejects(pool`set role nk_search_owner`,denied);
    await assert.rejects(pool`set role nk_read_call`,denied);
    await assert.rejects(pool`set role nk_publisher`,denied);
    await assert.rejects(pool`set role nk_draft_call`,denied);
    await assert.rejects(pool`select nk_search.find_titles('novel','x',null,null,1,null)`,denied);
    await assert.rejects(pool.begin(async tx=>{
      await tx`set local role nk_search_call`;
      await tx`select title from novelkioku_private.novels limit 0`;
    }),denied);
    await assert.rejects(pool.begin(async tx=>{
      await tx`set local role nk_search_call`;
      await tx`select set_config('novelkioku.verified_owner',${owner},true)`;
      await tx`set local statement_timeout='25ms'`;
      await tx`select pg_sleep(1)`;
    }),{code:"57014"});
    const [reset]=await pool`select current_user as role,nullif(current_setting('novelkioku.verified_owner',true),'') as prior`;
    check(reset?.role==="nk_search_login" && reset.prior===null);
    for (const bearer of [auth.apiKey,token]) {
      const reply=await fetch(auth.origin+"/rest/v1/rpc/find_titles",{method:"POST",body:"{}",redirect:"error",
        headers:{apikey:auth.apiKey,Authorization:"Bearer "+bearer,"Content-Profile":"nk_search",
          "Content-Type":"application/json"},signal:AbortSignal.timeout(5000)});
      check(reply.status===406);
    }
    await assert.rejects(server.search(token,{...base,ownerId:owner}),/INVALID_SEARCH_CONTRACT/);
    await assert.rejects(run({cursor:{...base,query:"x",rank:0,novelId:owner,volumeId:null,chapterId:null}}),/INVALID_SEARCH_CONTRACT/);
    await assert.rejects(run({query:"\u{1fae0}"}),/INVALID_SEARCH_CONTRACT/);
    check(!server.usage().admissions);
    await assert.rejects(server.search(token+"bad",base),/SEARCH_UNAVAILABLE/);
    check(!server.usage().attempts);
    const volume=data.volumes.find(v=>data.chapters.some(c=>c.novel_id===v.novel_id && c.volume_id===v.volume_id));
    check(volume);
    const scope={scopeNovelId:volume.novel_id,scopeVolumeId:volume.volume_id};
    for (const query of [{...scope,scopeVolumeId:randomUUID()},{scopeNovelId:randomUUID()}])
      check((await run({kind:"chapter",...query})).state==="unavailable");
    const key=(r:SearchHit)=>[r.rank,r.novelId,r.volumeId,r.chapterId].join("/");
    let pages=0,hits=0;
    for (const kind of ["novel","volume","chapter"] as const) {
      const rows=kind==="novel"?data.novels:kind==="volume"?data.volumes:data.chapters;
      const queries=new Set(["%_\\",kind==="novel"?"thu":kind==="volume"?"tap":"chuong",...rows.map(r=>r.title)]);
      for (const query of queries) {
        const filter=kind==="chapter" && query==="chuong" ? scope : {};
        const expected:SearchHit[]=[];
        for (const r of rows) {
          const volumeId="volume_id" in r && typeof r.volume_id==="string"?r.volume_id:null;
          const chapterId="chapter_id" in r && typeof r.chapter_id==="string"?r.chapter_id:null;
          if ("scopeNovelId" in filter && (scope.scopeNovelId!==r.novel_id || scope.scopeVolumeId!==volumeId)) continue;
          const rank=vietnameseTitleRank(r.title,query);
          if (rank!==null) expected.push({ownerId:owner,novelId:r.novel_id,volumeId,chapterId,rank,title:r.title});
        }
        expected.sort((a,b)=>key(a)<key(b)?-1:1);
        const actual:SearchHit[]=[];
        let cursor:SearchQuery["cursor"]=null;
        do {
          const page=await run({kind,query,...filter,cursor});
          check(page.state==="available");
          actual.push(...page.rows);
          check(actual.length<=expected.length);
          cursor=page.next;
          pages++;
        } while(cursor);
        check(actual.length===expected.length && expected.every((r,i)=>{
          const found=actual[i];
          return found && key(r)===key(found) && found.title===r.title && found.ownerId===owner;
        }));
        hits+=actual.length;
      }
    }
    const parallel=Array.from({length:4},()=>run({}));
    await assert.rejects(run({}),/SEARCH_UNAVAILABLE/);
    check((await Promise.all(parallel)).every(p=>p.state==="available"));
    if (stage==="FRESH") {
      // This separate synthetic generation is discarded. No application delete authority.
      const n=randomUUID(),v=randomUUID(),w=randomUUID(),c=randomUUID();
      sql(`BEGIN;
        INSERT INTO novelkioku_private.novels(owner_id,novel_id,title) VALUES ('${owner}','${n}','Mẫu');
        INSERT INTO novelkioku_private.volumes(owner_id,novel_id,volume_id,position,title)
          VALUES ('${owner}','${n}','${v}',1,'Tập'),('${owner}','${n}','${w}',2,'Tập');
        INSERT INTO novelkioku_private.chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
          VALUES ('${owner}','${n}','${v}','${c}',1,'Một đêm'),('${owner}','${n}','${v}',gen_random_uuid(),2,'đêm hai');
        COMMIT;`);
      const q={...base,kind:"chapter",scopeNovelId:n,query:"đêm",pageSize:1} as const;
      const first=await run(q);
      check(first.state==="available" && first.next && first.rows[0]?.rank===1);
      sql(`UPDATE novelkioku_private.chapters SET title='Đêm',volume_id='${w}'
        WHERE owner_id='${owner}' AND chapter_id='${c}'`);
      const stale=await run({...q,cursor:first.next});
      const refreshed=await run({...q,scopeVolumeId:w});
      check(stale.state==="available" && !stale.rows.length && refreshed.state==="available" &&
        refreshed.rows[0]?.chapterId===c && refreshed.rows[0].rank===0);
      sql(`DELETE FROM novelkioku_private.chapters WHERE owner_id='${owner}' AND chapter_id='${c}'`);
      const removed=await run({...q,scopeVolumeId:w});
      check(removed.state==="available" && !removed.rows.length);
      sql(`BEGIN;
        DELETE FROM novelkioku_private.chapters WHERE owner_id='${owner}' AND novel_id='${n}';
        DELETE FROM novelkioku_private.volumes WHERE owner_id='${owner}' AND novel_id='${n}';
        DELETE FROM novelkioku_private.novels WHERE owner_id='${owner}' AND novel_id='${n}';
        COMMIT;`);
    }
    if (stage!=="SOURCE") {
      const reader={...database,password:randomBytes(32).toString("hex")};
      const browser=await chromium.launch({channel:"chrome"});
      const session=createLibrarySession({auth,reader,admittedOwner:owner,searchDatabase:database},token,1);
      sql(`BEGIN; CREATE ROLE nk_reader LOGIN NOINHERIT PASSWORD '${reader.password}';
        GRANT nk_catalog_call TO nk_reader WITH INHERIT FALSE, SET TRUE; COMMIT;`);
      try {
        check(peerToken && peerToken!==token);
        const config={auth,reader,admittedOwner:owner,searchDatabase:database};
        const a=createLibrarySession(config,token,2),b=createLibrarySession(config,peerToken,2);
        const x=randomUUID(),y=randomUUID(),started=performance.now();
        // Operator changes two disposable rows. Neither application login can mutate titles.
        sql(`INSERT INTO novelkioku_private.novels(owner_id,novel_id,title)
          VALUES ('${owner}','${x}','Zzsync'),('${owner}','${y}','Zzsync hai')`);
        try {
          async function results(s:typeof a) {
            const page=await s.tools.titles?.("novel","zzsync",false,null);
            check(page?.state==="ready" && page.items.length===2 && !page.next);
            return page.items;
          }
          check(await a.load(null) && await b.load(null));
          const old=await results(a),other=await results(b);
          const key=old[0]?.open;
          check(key && old[0]?.title==="Zzsync" && other[0]?.open!==key);
          await assert.rejects(b.load(key),/LIST_UNAVAILABLE/);
          sql(`UPDATE novelkioku_private.novels SET title=CASE WHEN novel_id='${x}' THEN 'Sau Zzsync' ELSE 'Zzsync mới' END
            WHERE owner_id='${owner}' AND novel_id IN ('${x}','${y}')`);
          check(await b.load(null));
          const updated=await results(b);
          check(updated[0]?.title==="Zzsync mới" && updated[1]?.title==="Sau Zzsync");
          check(old[1]?.title==="Zzsync hai" && a.usage().search?.calls===1);
          check(await a.load(null));
          const current=await results(a);
          check(current.every((row,i)=>row.title===updated[i]?.title));
          await assert.rejects(a.load(key),/LIST_UNAVAILABLE/);
          check(objects()===count);
          console.log("SYNC_"+stage+"_OK",JSON.stringify({sessions:[a,b].map(s=>s.usage()),
            objectCalls:objects()-count,ms:Math.round(performance.now()-started),rssMaxKiB:process.resourceUsage().maxRSS}));
        } finally {
          await Promise.all([a.close(),b.close()]);
          sql(`DELETE FROM novelkioku_private.novels WHERE owner_id='${owner}' AND novel_id IN ('${x}','${y}')`);
        }
        assert.throws(()=>a.load(null),/LIST_UNAVAILABLE/);
        check((await a.tools.titles?.("novel","zzsync",false,null))?.state==="invalid");
        const latency:number[]=[];
        const cpu=process.cpuUsage();
        let dom=0;
        await shelfPage(browser,session.load,async page=>{
          const panel=page.locator(".shelf-search");
          const input=panel.locator("input[type=search]");
          const button=(name:string)=>panel.getByRole("button",{name,exact:true});
          const summary=panel.locator("summary");
          const submit=async (expected:string,action:()=>Promise<void>)=>{
            const start=performance.now();
            await action();
            await button(expected).waitFor();
            latency.push(Math.round(performance.now()-start));
            check(session.usage().search?.calls===latency.length && objects()===count);
          };
          await summary.press("Enter");
          await input.fill("thu nghiem");
          check(!session.usage().search?.calls);
          await submit("Thử nghiệm 🌙",()=>input.press("Enter"));
          await button("Thử nghiệm 🌙").press("Enter");
          await page.getByText("Chỉ trong truyện này").waitFor({state:"attached"});
          await summary.press("Enter");
          check(await panel.getByRole("checkbox").isChecked());
          await input.fill("tap");
          await submit("Tập một",()=>input.press("Enter"));
          await submit("Tập trống",()=>button("Kết quả tiếp theo").press("Enter"));
          await panel.getByText(/Trang cuối/).waitFor();
          await submit("Tập một",()=>button("Làm mới kết quả").press("Enter"));
          dom=await panel.locator("*").count();
          await button("Tập một").click();
          await page.getByText("Chỉ trong tập này").waitFor({state:"attached"});
          await summary.press("Enter");
          await input.fill("chuong");
          await input.press("Enter");
          await panel.getByText("Chương 1",{exact:true}).waitFor();
          check(await panel.getByRole("checkbox").isChecked());
          await page.getByRole("button",{name:"Làm mới thư viện"}).click();
          await page.getByText("Loại tiêu đề",{exact:false}).waitFor({state:"attached"});
          check(await input.inputValue()==="");
          const host=privateView(Date.now()+60000,session.close,async()=>{
            await page.evaluate(()=>Reflect.get(window,"closeShelf")());
          });
          const late=host.run(()=>session.load(null));
          const refused=assert.rejects(late);
          await host.invalidate();
          await refused;
          await assert.rejects(host.run(()=>session.load(null)),/VIEW_CLOSED/);
          check(await page.locator("main *").count()===0);
        },12000,undefined,false,undefined,undefined,session.tools);
        const usage=session.usage().search,used=process.cpuUsage(cpu);
        check(usage && usage.calls===5 && usage.admissions===5 && usage.pending===0 && objects()===count);
        console.log("TITLE_UI_"+stage+"_OK",JSON.stringify({...usage,objectCalls:0,latency,dom,
          cpuUs:used.user+used.system,rssMaxKiB:process.resourceUsage().maxRSS}));
      } finally {
        await Promise.all([session.close(),browser.close()]);
        sql("DROP ROLE nk_reader");
      }
    }
    const u=server.usage();
    check(!u.pending && u.attempts===u.calls && u.admissions===u.calls+1 && objects()===count);
    console.log("SEARCH_"+stage+"_OK",JSON.stringify({...u,pages,hits,objectCalls:0,
      ms:Math.round(performance.now()-start),rssMaxKiB:process.resourceUsage().maxRSS}));
  } finally {
    await Promise.all([server.close(),pool.end()]);
    sql("DROP ROLE nk_search_login");
  }
  await assert.rejects(run({}),/SEARCH_UNAVAILABLE/);
}
