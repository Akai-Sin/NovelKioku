import { randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { ServerResponse } from "node:http";
import { once } from "node:events";
import { mock } from "node:test";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { createR2Content } from "../../src/infrastructure/r2/client.ts";

// Only this fixture rewrites the destination, after SDK signing and before socket creation.
export const synthetic = {
  accountId: "a".repeat(32), bucket: "nk-test-only",
  accessKeyId: "x".repeat(32), secretAccessKey: "z".repeat(64),
};

function failure(res: ServerResponse, code: number, name: string) {
  res.writeHead(code, { "Content-Type": "application/xml" });
  res.end(`<Error><Code>${name}</Code><Message>PRIVATE_TEST_MARKER</Message></Error>`);
}

export async function loopback(attemptMs = 2000, totalMs = 6000) {
  const objects = new Map<string, Buffer>();
  const calls: string[] = [];
  const permission=new AsyncLocalStorage<string>();
  let holder:string|undefined,active=0,quarantined=false;
  const busy=()=>active!==0;
  async function exclusive<T>(write:boolean,work:()=>Promise<T>) {
    if (holder || quarantined) throw new Error("STORE_FENCED");
    holder=randomUUID();
    try {
      if (busy()) throw new Error("STORE_BUSY");
      const result=write?await permission.run(holder,work):await work();
      if (busy()) throw new Error("STORE_BUSY");
      return result;
    } catch (error) {
      quarantined=true;
      throw error;
    } finally { holder=undefined; }
  }
  const state = { fault: "", closed: 0, beforeGet: undefined as (()=>Promise<void>)|undefined };
  const server = createServer(async (req, res) => {
    const path = req.url?.split("?")[0] ?? "";
    const key = path.slice(("/" + synthetic.bucket + "/").length);
    assert.equal(path, "/" + synthetic.bucket + "/" + key);
    assert.ok(req.headers.authorization?.startsWith("AWS4-HMAC-SHA256 "));
    assert.equal(req.headers.host, synthetic.accountId + ".r2.cloudflarestorage.com");
    assert.ok(req.method === "PUT" || req.method === "GET" || req.method === "DELETE");
    active++;
    let finished=false;
    function complete() { if (!finished) {finished=true;active--;} }
    res.once("finish",complete);
    res.once("close",complete);
    calls.push(req.method);
    if (req.method==="GET" && state.beforeGet) await state.beforeGet();
    res.on("close", () => { state.closed++; });
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    if (state.fault === "bad412") return failure(res, 412, "Unknown");
    if (state.fault === "denied") return failure(res, 403, "AccessDenied");
    if (state.fault === "bucket") return failure(res, 404, "NoSuchBucket");
    if (state.fault === "unknown") return failure(res, 404, "NotFound");
    if (state.fault === "empty404") { res.writeHead(404); res.end(); return; }
    if (state.fault === "redirect") {
      res.writeHead(307, { Location: "http://127.0.0.1:1/forbidden" });
      res.end();
      return;
    }
    if (state.fault === "throttle") return failure(res, 429, "TooManyRequests");
    if (state.fault === "unavailable") return failure(res, 503, "SlowDown");
    if (state.fault === "transport") return res.destroy();
    if (state.fault === "hugeError") { res.writeHead(403); res.write(Buffer.alloc(100000)); return; }
    if (state.fault === "headers") return;
    if (state.fault === "stall" || state.fault === "stallError") {
      res.writeHead(state.fault === "stall" ? 200 : 503);
      res.write("x");
      return;
    }
    if (req.method === "DELETE") {
      objects.delete(key);
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.method === "PUT") {
      // Also check at mutation time, after request bodies and prior retries have drained.
      if (quarantined || req.headers["x-nk-fixture-lease"]!==holder)
        return failure(res,403,"AccessDenied");
      assert.equal(req.headers["if-none-match"], "*");
      assert.equal(req.headers["cache-control"], "private, no-store");
      if (objects.has(key)) return failure(res, 412, "PreconditionFailed");
      objects.set(key, Buffer.concat(chunks));
      if (state.fault === "lost") return res.destroy();
      res.writeHead(200);
      res.end();
      return;
    }
    const data = objects.get(key);
    if (!data || state.fault === "missing") return failure(res, 404, "NoSuchKey");
    if (state.fault === "oversize") { res.write(data); res.write("x"); return; }
    if (state.fault === "truncated") { res.end(data.subarray(1)); return; }
    if (state.fault === "tamper") { res.end(Buffer.alloc(data.length, 1)); return; }
    res.end(data);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const original = NodeHttpHandler.prototype.handle;
  const route = mock.method(NodeHttpHandler.prototype, "handle", function (
    this: NodeHttpHandler, ...args: Parameters<typeof original>
  ) {
    const request = args[0];
    if (request.method==="PUT" && (quarantined || (holder && permission.getStore()!==holder)))
      throw new Error("STORE_FENCED");
    if (request.method==="PUT" && holder) request.headers["x-nk-fixture-lease"]=holder;
    assert.equal(request.protocol, "https:");
    assert.equal(request.hostname, synthetic.accountId + ".r2.cloudflarestorage.com");
    request.protocol = "http:";
    request.hostname = "127.0.0.1";
    request.port = address.port;
    return original.call(this, ...args);
  });
  const content = createR2Content(synthetic, attemptMs, totalMs);
  function close() {
    content.close();
    server.closeAllConnections();
    server.close();
    route.mock.restore();
  }
  return { content, objects, calls, state, close, exclusive };
}
