import { check } from "./catalog.ts";

// Same Ubuntu runner and monotonic clock for the capture, shell and restore processes.
export const tick=()=>Number(process.hrtime.bigint()/BigInt(1000000));

export function timing(source:string|undefined,loss:string|undefined,events:readonly number[]) {
  check(source && /^[0-9]{1,16},[0-9]{1,16}$/.test(source) && loss && /^[0-9]{1,16}$/.test(loss));
  const [snapshot,newest]=source.split(",").map(Number);
  const [start,received,ready,retry,staged,verified]=events;
  const lost=Number(loss);
  check(snapshot && newest && start && received && ready && retry && staged && verified && events.length===6);
  const times=[snapshot,newest,lost,...events];
  check(times.every((v,i)=>Number.isSafeInteger(v) && v>0 && v>=(times[i-1]??0)) && newest>snapshot);
  return {samples:1,snapshotAgeMs:lost-snapshot,newestGapMs:newest-snapshot,
    newestAgeMs:lost-newest,setupMs:start-lost,receiveMs:received-start,identityMs:ready-received,
    failedAttemptsMs:retry-ready,cleanStageMs:staged-retry,validationMs:verified-staged,
    restoreMs:verified-start,endToEndMs:verified-lost};
}
