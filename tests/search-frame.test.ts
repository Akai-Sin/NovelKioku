import { readFileSync } from "node:fs";
import { boundaries } from "../src/modules/search/repertoire.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { decodeSearch } from "../src/infrastructure/postgres/search-frame.ts";
import { parseSearchQuery,vietnameseTitleRank } from "../src/modules/search/contracts.ts";

test("search rejects malformed, untrusted and oversized raw responses before returning a page",()=>{
  const q=parseSearchQuery({kind:"novel",query:"đêm",scopeNovelId:null,scopeVolumeId:null,pageSize:1,cursor:null});
  const owner="00000000-0000-4000-8000-000000000001";
  const data={state:"available",rows:[],next:null};
  const frame=Buffer.from(JSON.stringify(data));
  assert.deepEqual(decodeSearch([[frame]],q,owner).value,data);
  for (const input of [[],[[frame],[frame]],[[null]],[[frame,frame]],[[Buffer.from([255])]],
    [[Buffer.from('{"query":"hidden"}')]],[[Buffer.concat([frame,Buffer.alloc(131073-frame.length,32)])]]])
    assert.throws(()=>decodeSearch(input,q,owner),{message:"SEARCH_FRAME"});
});

test("root case context, marks and supplementary scalars retain literal rank",()=>{
  for (const [title,query,rank] of [["ΟΣ","ος",0],["ΟΣ","οσ",null],["Đe\u0302m","dem",3],
    ["x\u05b0","x",1],["किताब","कतब",3],["𐐀","𐐨",0],["İ","i\u0307",0],["A%_\\","%_\\",2]] as const)
    assert.equal(vietnameseTitleRank(title,query),rank);
});

test("the restricted search repertoire matches the migration and excludes newer scalars",()=>{
  const sql=readFileSync("supabase/migrations/20261213215718_catalog_search.sql","utf8");
  const line=sql.split("\n").find(l=>l.includes("unsupported constant"));
  assert.ok(line);
  const ranges=Array.from(line.matchAll(/\\[uU]([0-9A-F]+)(?:-\\[uU]([0-9A-F]+))?/g));
  assert.deepEqual(boundaries,ranges.flatMap(([,a,b])=>[parseInt(a??"",16),parseInt(b??a??"",16)+1]));
  for (const query of ["\u{1fae0}","\u0378"]) {
    assert.throws(()=>parseSearchQuery({kind:"novel",query,scopeNovelId:null,scopeVolumeId:null,pageSize:1,cursor:null}));
    assert.throws(()=>vietnameseTitleRank("Đêm"+query,"dem"));
  }
});
