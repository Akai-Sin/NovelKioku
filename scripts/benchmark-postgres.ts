import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { environment,samples,warmup } from "../tests/support/baseline.ts";
import { summarize } from "../tests/support/pg-plans.ts";

const tables=["novelkioku_private.novels","novelkioku_private.volumes","novelkioku_private.chapters",
  "nk_cipher.requests","nk_cipher.commits","nk_progress.locations","nk_book.locations","nk_draft.attempts"];
const owner="10000000-0000-4000-8000-000000000001";
const peer="10000000-0000-4000-8000-000000000002";
const id=(n:number)=>"20000000-0000-4000-8000-"+String(n).padStart(12,"0");
const chapter="'"+id(1)+"'";
const path="'"+owner+"','"+owner+"',"+chapter;
const head="md5('"+owner+":1:5')::uuid";
const scales=[2,8,32];
const repeats=samples+warmup;
const counts=()=>tables.map(t=>"SELECT count(*) FROM "+t+";").join("\n");
const blank="SELECT count(*) FROM auth.users;"+counts();
const sizes=tables.map(t=>`SELECT json_build_array(count(*),coalesce(sum(pg_column_size(r)),0),
  pg_table_size('${t}'),pg_indexes_size('${t}'),pg_total_relation_size('${t}')) FROM ${t} r;`).join("\n");

function seed(previous:number,n:number) {
  const depth=Array.from({length:5},(_,i)=>{
    const seq=i+1;
    return `INSERT INTO nk_cipher.requests(owner_id,chapter_id,request_id,revision,parent,kek,mac,fingerprint,bytes)
      SELECT o,c,'save-'||${seq},md5(o::text||':'||p||':${seq}')::uuid,
        CASE WHEN ${seq}>1 THEN md5(o::text||':'||p||':${i}')::uuid END,
        1,1,repeat('a',64),82+4096*(1+p%8)
      FROM batch WHERE p<=${i===0?24:4};
      INSERT INTO nk_cipher.commits(owner_id,chapter_id,revision,seq,digest)
      SELECT o,c,md5(o::text||':'||p||':${seq}')::uuid,${seq},repeat('b',64)
      FROM batch WHERE p<=${i===0?24:4};`;
  }).join("\n");
  return `CREATE TEMP TABLE batch ON COMMIT DROP AS
    SELECT ('10000000-0000-4000-8000-'||lpad(a::text,12,'0'))::uuid o,
      ('20000000-0000-4000-8000-'||lpad(p::text,12,'0'))::uuid c,p
    FROM generate_series(${previous+1},${n}) a CROSS JOIN generate_series(1,32) p;
    INSERT INTO auth.users(id) SELECT o FROM batch WHERE p=1;
    INSERT INTO novelkioku_private.novels(owner_id,novel_id,title)
      SELECT o,o,'Những mùa mưa '||right(o::text,2) FROM batch WHERE p=1;
    INSERT INTO novelkioku_private.volumes(owner_id,novel_id,volume_id,position,title)
      SELECT o,o,o,1,'Tập đầu tiên' FROM batch WHERE p=1;
    INSERT INTO novelkioku_private.chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
      SELECT o,o,o,c,p,'Chương '||p||CASE WHEN p=17 THEN ' Đom đóm' WHEN p%2=0 THEN ' Mưa rơi' ELSE ' Gió về' END FROM batch;
    ${n>2?`INSERT INTO novelkioku_private.chapters(owner_id,novel_id,volume_id,chapter_id,position,title)
      SELECT '${owner}','${owner}','${owner}',('20000000-0000-4000-8000-'||lpad(p::text,12,'0'))::uuid,
        p,'Chương '||p||' Bình minh' FROM generate_series(${previous*16+1},${n*16}) p;`:""}
    ${depth}
    INSERT INTO nk_progress.locations(owner_id,chapter_id,revision,byte_offset,row_version)
      SELECT o,c,md5(o::text||':'||p||CASE WHEN p=1 THEN ':5' ELSE ':1' END)::uuid,p*12,1 FROM batch WHERE p<=16;
    INSERT INTO nk_book.locations(owner_id,chapter_id,revision,byte_offset)
      SELECT o,c,md5(o::text||':'||p||':1')::uuid,p*20 FROM batch WHERE p<=8;
    INSERT INTO nk_draft.attempts(owner_id,chapter_id,draft_id,request_id,base,expected,object_id,bytes,kek,mac,fingerprint,digest,state)
      SELECT o,c,gen_random_uuid(),gen_random_uuid(),md5(o::text||':'||p||':1')::uuid,0,gen_random_uuid(),
        4096,1,1,repeat('c',64),CASE WHEN p<=6 THEN repeat('d',64) END,
        CASE WHEN p<=6 THEN 'saved' ELSE 'pending' END FROM batch WHERE p<=8;
    DROP TABLE batch;
    ${tables.map(t=>"ANALYZE "+t+";").join("\n")}
    ${sizes}`;
}

const catalog=`nk_catalog.read_page('listChapters','${owner}','${owner}',10,NULL,10)`;
const search=(term:string,cursor="NULL")=>`nk_search.find_titles('chapter','${term}','${owner}','${owner}',10,${cursor})`;
const history=(boundary:string)=>`nk_history.inspect_revision(${path},3,${boundary},NULL)`;
const probes=[
  ["catalog",catalog],["search",search("chương")],["search",search("đom đóm")],
  ["read",`nk_read.chapter_head(${path})`],["history",history("NULL")],
  ["progress",`nk_progress.locate(${path},${head},NULL,NULL)`],
] as const;
const explain=(query:string)=>(`EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT ${query};\n`).repeat(repeats);
const exercise=probes.map(([role,call])=>`SET LOCAL ROLE nk_${role}_call;
  SET LOCAL novelkioku.verified_owner='${peer}';
  SELECT ${call};
  SET LOCAL novelkioku.verified_owner='${owner}';
  SELECT ${call};
  ${explain(call)}
  RESET ROLE;`).join("\n");
const extra=`SET LOCAL ROLE nk_search_call;
  SELECT ${search("chương","("+search("chương")+"::jsonb->'next')::text")};
  DO $$ BEGIN
    BEGIN PERFORM 1 FROM novelkioku_private.chapters; RAISE EXCEPTION 'unexpected access';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN PERFORM nk_search.find_titles('chapter','x',NULL,NULL,21,NULL); RAISE EXCEPTION 'unexpected page';
    EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'SEARCH_QUERY' THEN RAISE; END IF; END;
  END $$;
  SET LOCAL ROLE nk_history_call;
  SELECT ${history("3")};
  RESET ROLE;`;
const direct=explain(`revision FROM nk_cipher.commits WHERE owner_id='${owner}' AND chapter_id=${chapter} ORDER BY seq DESC LIMIT 1`);

const container="supabase_db_nkportable";
function sql(input:string,timeoutTest=false) {
  const result=spawnSync("docker",["exec","-i",container,"psql","-XqAt0","-U","supabase_admin","-d","postgres",
    "-v","ON_ERROR_STOP=1","-v","VERBOSITY=verbose"],{input,encoding:"utf8",maxBuffer:8*1024*1024,timeout:90000});
  if(timeoutTest) {
    assert.ok(result.status===3 && /57014:.*statement timeout/.test(result.stderr));
    return [];
  }
  if(result.status!==0) {
    const code=result.stderr.match(/ERROR:\s+([A-Z0-9]{5}):/)?.[1]??"UNKNOWN";
    throw new Error("SCALE_SQL_"+code);
  }
  const records=result.stdout.split("\0");
  assert.equal(records.pop(),"");
  return records;
}
function resources() {
  const read=(file:string)=>spawnSync("docker",["exec",container,"cat","/sys/fs/cgroup/"+file],
    {encoding:"utf8",timeout:5000,maxBuffer:16384}).stdout;
  const cpu=Number(read("cpu.stat")?.match(/usage_usec (\d+)/)?.[1]);
  const memory=Number(read("memory.current"));
  assert.ok(cpu>0 && memory>0);
  return {cpu,memory};
}

function run() {
  assert.ok(process.env.GITHUB_ACTIONS==="true" && process.cwd().endsWith("/nkportable"));
  const script=["BEGIN ISOLATION LEVEL READ COMMITTED; SET LOCAL statement_timeout='5s'; SET LOCAL lock_timeout='2s';",blank];
  let previous=0;
  for(const n of scales) {
    script.push(seed(previous,n),exercise,extra,direct,counts());
    previous=n;
  }
  script.push("ROLLBACK;",blank);
  const before=resources();
  const records=sql(script.join("\n"));
  const after=resources();
  const next=()=>{
    const value=records.shift();
    assert.ok(value!==undefined);
    return value;
  };
  const json=():unknown=>JSON.parse(next());
  const empty=()=>{for(let i=0;i<=tables.length;i++) assert.equal(next(),"0");};
  empty();
  let priorBytes=0,priorChapters=0;
  for(const n of scales) {
    const chapters=32*n+n*16-32;
    const expected=[n,n,chapters,40*n,40*n,16*n,8*n,8*n];
    let table=0,index=0,logical=0;
    const relations=tables.map((_,i)=>{
      const row=json();
      assert.ok(Array.isArray(row) && row.length===5 && row.every(x=>Number.isSafeInteger(x) && x>0));
      const [count,bytes,heap,idx,total]=row.map(Number);
      assert.ok(count===expected[i] && bytes && heap && idx && total===heap+idx);
      table+=heap;index+=idx;logical+=bytes;
      return [count,bytes,heap,idx];
    });
    const total=table+index;
    const scale={owners:n,chapters,commits:n*40,logical,table,index,total,relations,
      perChapter:Math.round(total/chapters),perCommit:Math.round(total/(40*n)),
      perRow:Math.round(total/expected.reduce((a,b)=>a+b,0)),
      marginal:priorChapters?Math.round((total-priorBytes)/(chapters-priorChapters)):null};
    priorBytes=total;priorChapters=chapters;
    const plans:Record<string,ReturnType<typeof summarize>>={};
    const ordered=(rows:unknown,start:number,count:number)=>{
      assert.ok(Array.isArray(rows) && rows.length===count &&
        rows.every((row,i)=>row.ownerId===owner && row.chapterId===id(start+i)));
    };
    for(const [i,name] of ["catalog","common","selective","head","history","progress","direct"].entries()) {
      if(name==="progress") {
        assert.equal(next(),"unavailable");
        assert.equal(next(),"current:1:12");
      } else if(name!=="direct") {
        const peerResult=json();
        if(i===1 || i===2) assert.deepEqual(peerResult,{state:"unavailable"});
        else assert.equal(peerResult,null);
        const result=json();
        if(name==="catalog") ordered(result,11,11);
        else {
          assert.ok(result && typeof result==="object");
          if(name==="head") {
            assert.ok("head" in result && result.head && typeof result.head==="object" && "request_id" in result.head &&
              result.head.request_id==="save-5");
          } else {
            assert.ok("rows" in result && Array.isArray(result.rows));
            if(name==="history") {
              assert.ok("nextBefore" in result && result.nextBefore===3);
              assert.deepEqual(result.rows.map(r=>r.sequence),[5,4,3]);
            } else ordered(result.rows,name==="common"?1:17,name==="common"?10:1);
          }
        }
      }
      if(name==="direct") {
        const page=json(),older=json();
        assert.ok(page && typeof page==="object" && "rows" in page);
        ordered(page.rows,11,10);
        assert.ok(older && typeof older==="object" && "rows" in older && Array.isArray(older.rows));
        assert.deepEqual(older.rows.map(r=>r.sequence),[2,1]);
      }
      plans[name]=summarize(Array.from({length:repeats},json),1);
    }
    assert.deepEqual(tables.map(()=>Number(next())),expected);
    console.log("PG_SCALE_V1",JSON.stringify({...scale,plans}));
  }
  empty();
  assert.equal(records.length,0);
  sql("BEGIN; SET LOCAL statement_timeout='50ms'; SELECT pg_sleep(1);",true);
  assert.deepEqual(sql(blank),Array<string>(tables.length+1).fill("0"));
  console.log("PG_SCALE_ROLLBACK_OK",JSON.stringify({...environment(),explainCalls:scales.length*7*repeats,
    containerCpuUs:after.cpu-before.cpu,memoryBefore:before.memory,memoryAfter:after.memory,
    harnessPeakKiB:process.resourceUsage().maxRSS}));
}
try {run();} catch(error) {
  // Never serialize raw plans, statements, identifiers, or parameter values.
  const reason=error instanceof Error && /^SCALE_SQL_[A-Z0-9]+$/.test(error.message)?error.message:"SCALE_CHECK";
  const line=error instanceof Error?error.stack?.match(/benchmark-postgres.ts:(\d+)/)?.[1]:undefined;
  throw new Error(reason+"_"+(line??"unknown"));
}
