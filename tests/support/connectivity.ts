import type { CDPSession, Page } from "playwright-core";

const signals=new WeakMap<Page,CDPSession>();

// Windows can report a disconnected adapter even while requests work.
// Control both transport and the separate browser hint on these isolated pages.
export async function connectivity(page:Page,offline:boolean) {
  await page.context().setOffline(offline);
  const session=signals.get(page)??await page.context().newCDPSession(page);
  signals.set(page,session);
  await session.send("Network.overrideNetworkState",{
    offline,latency:1,downloadThroughput:-1,uploadThroughput:-1,
    connectionType:offline?"none":"wifi",
  });
  await page.waitForFunction(expected=>navigator.onLine===expected,!offline,{polling:50});
}
