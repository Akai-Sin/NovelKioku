import assert from "node:assert/strict";

export const warmup=3;
export const samples=30;

export function latencyMs(values:readonly number[]) {
  assert.equal(values.length,samples);
  assert.ok(values.every(v=>Number.isFinite(v) && v>=0));
  const ordered=[...values].sort((a,b)=>a-b);
  const rank=(p:number)=>{
    const value=ordered[Math.ceil(samples*p)-1];
    assert.ok(value!==undefined);
    return Number(value.toFixed(3));
  };
  return {p50:rank(0.5),p95:rank(0.95)};
}

export function environment() {
  return {node:process.version,os:process.platform,arch:process.arch,warmup,samples};
}
