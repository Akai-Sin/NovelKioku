import assert from "node:assert/strict";
import { latencyMs,samples,warmup } from "./baseline.ts";

function field(value:unknown,key:string) {
  assert.ok(value && typeof value==="object" && Object.hasOwn(value,key));
  const result:unknown=Reflect.get(value,key);
  return result;
}
function number(value:unknown,key:string) {
  const n=field(value,key);
  assert.ok(typeof n==="number" && Number.isFinite(n) && n>=0);
  return n;
}

function operators(plan:unknown,depth=0):string[] {
  assert.ok(depth<12);
  const name=field(plan,"Node Type");
  assert.ok(typeof name==="string" && /^[A-Za-z ]{1,48}$/.test(name));
  if(!plan || typeof plan!=="object" || !("Plans" in plan)) return [name];
  assert.ok(Array.isArray(plan.Plans) && plan.Plans.length<=8);
  return [name,...plan.Plans.flatMap((child:unknown)=>operators(child,depth+1))];
}

export function summarize(plans:unknown[],rows:number) {
  assert.equal(plans.length,samples+warmup);
  const observations=plans.map(result=>{
    assert.ok(Array.isArray(result) && result.length===1);
    const root:unknown=result[0];
    const plan=field(root,"Plan");
    assert.equal(number(plan,"Actual Rows"),rows);
    assert.equal(number(plan,"Actual Loops"),1);
    const node=operators(plan).join("/");
    return {node,planning:number(root,"Planning Time"),execution:number(root,"Execution Time"),
      hits:number(plan,"Shared Hit Blocks"),reads:number(plan,"Shared Read Blocks"),
      temp:number(plan,"Temp Read Blocks")+number(plan,"Temp Written Blocks")};
  }).slice(warmup);
  return {rows,loops:1,nodes:[...new Set(observations.map(o=>o.node))],
    planning:latencyMs(observations.map(o=>o.planning)),execution:latencyMs(observations.map(o=>o.execution)),
    hits:observations.reduce((sum,o)=>sum+o.hits,0),reads:observations.reduce((sum,o)=>sum+o.reads,0),
    temp:observations.reduce((sum,o)=>sum+o.temp,0)};
}
