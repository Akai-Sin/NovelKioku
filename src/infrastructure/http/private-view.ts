import "server-only";

// One trusted host per mounted view. An expiry bound can only shorten admission.
// Never take the deadline, invalidation event or cleanup functions from page data.
export function privateView(deadline:number,close:()=>void|Promise<void>,unmount:()=>Promise<void>) {
  let ended=false;
  let timer:ReturnType<typeof setTimeout>|undefined;
  let cleanup:Promise<void>|undefined;
  function invalidate() {
    if (ended) return cleanup;
    ended=true;
    clearTimeout(timer);
    // Each close must revoke its handles synchronously, before draining providers.
    async function release(task:()=>void|Promise<void>) { await task(); }
    let limit:ReturnType<typeof setTimeout>|undefined;
    const timeout=new Promise<never>((_,reject)=>{
      limit=setTimeout(()=>reject(new Error("VIEW_CLOSE_TIMEOUT")),5000).unref();
    });
    const drained=Promise.allSettled([release(close),release(unmount)]).then(results=>{
      if (results.some(result=>result.status==="rejected")) throw new Error("VIEW_CLOSE_FAILED");
    });
    cleanup=Promise.race([timeout,drained]).finally(()=>clearTimeout(limit));
    // The timer may fire outside a request. Keep the failure observable to the host.
    void cleanup.catch(()=>undefined);
    return cleanup;
  }
  const remaining=deadline-Date.now();
  if (!Number.isSafeInteger(deadline) || remaining<=0 || remaining>28_800_000) invalidate();
  else timer=setTimeout(invalidate,remaining).unref();
  function check() {
    if (ended || Date.now()>=deadline) {
      invalidate();
      throw new Error("VIEW_CLOSED");
    }
  }
  return {
    invalidate,
    async run<T>(task:()=>Promise<T>) {
      check();
      const value=await task();
      check();
      return value;
    },
  };
}
