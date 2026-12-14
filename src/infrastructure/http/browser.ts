import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const sessionName = "__Host-nk";
export const flowName = "__Host-nk-flow";
const idle = 900_000;
const absolute = 28_800_000;
const secret = () => randomBytes(32).toString("base64url");
const valid = /^[A-Za-z0-9_-]{43}$/;
const matches = (expected: string, actual: string | null) =>
  actual !== null && valid.test(actual) && timingSafeEqual(Buffer.from(expected), Buffer.from(actual));

export type Entry =
  | { kind: "flow"; state: string; verifier: string; expires: number }
  | { kind: "session"; tokens: string; csrf: string; expires: number; deadline: number };

// Implementations must serialize overlapping credentials across workers, commit
// deletions even on provider failure, and expire abandoned records independently.
export interface Custody {
  exclusive<T>(work: (records: Map<string, Entry>) => Promise<T>): Promise<T>;
}

export function cookie(headers: Headers, name: string) {
  const values = headers.get("cookie")?.split(";").map(v => v.trim())
    .filter(v => v.startsWith(name + "="));
  const value = values?.[0]?.slice(name.length + 1);
  return values?.length === 1 && value && valid.test(value) ? value : "";
}

function set(name: string, value: string, seconds: number) {
  return name + "=" + value + "; Path=/; Secure; HttpOnly; SameSite=" +
    (name === sessionName ? "Strict" : "Lax") + "; Max-Age=" + seconds;
}

export function privateHeaders() {
  return new Headers({
    "Cache-Control": "private, no-store, max-age=0",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    "Content-Type": "application/json",
  });
}

function direct(headers: Headers) {
  return !["rsc", "next-router-prefetch", "next-router-state-tree", "purpose", "sec-purpose",
      "x-http-method-override", "content-encoding"].some(key => headers.has(key));
}

// Synthetic callback only. A real provider requires its own reviewed code grammar.
export function callbackState(method: string | undefined, path: string | undefined, headers: Headers) {
  if (method !== "GET" || !direct(headers)) return;
  return path?.match(/^\/callback\?state=([\w-]{43})&code=fixture$/)?.[1];
}

export function allowed(method: string | undefined, headers: Headers, origin: string) {
  return method === "POST" && direct(headers) && origin !== "null" &&
    headers.get("origin") === origin && new URL(origin).origin === origin &&
    (!headers.has("sec-fetch-site") || headers.get("sec-fetch-site") === "same-origin") &&
    /^application\/json(?:;\s*charset=utf-8)?$/i.test(headers.get("content-type") ?? "");
}

export async function input(headers: Headers, source: AsyncIterable<Uint8Array>, timeout = 3000) {
  const length = headers.get("content-length");
  const limit = 1024;
  if (length !== null && (!/^(0|[1-9]\d{0,3})$/.test(length) || Number(length) > limit)) return;
  const bytes = Buffer.alloc(limit);
  let used = 0;
  const iterator = source[Symbol.asyncIterator]();
  const signal = AbortSignal.timeout(timeout);
  const expired = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("timeout")), { once: true });
  });
  let complete = false;
  try {
    while (true) {
      const chunk = await Promise.race([iterator.next(), expired]);
      if (chunk.done) {
        complete = true;
        break;
      }
      // A sequence of immediately resolved empty chunks can starve the timeout.
      if (!chunk.value.length || chunk.value.length > limit - used) return;
      bytes.set(chunk.value, used);
      used += chunk.value.length;
    }
    if (length !== null && Number(length) !== used) return;
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, used));
    const data: unknown = JSON.parse(raw);
    if (data && typeof data === "object" && "id" in data && typeof data.id === "string" &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(data.id) &&
        JSON.stringify({ id: data.id }) === raw) return data.id;
    return undefined;
  } catch {
    return;
  } finally {
    if (!complete) {
      // Cleanup must never delay rejection or expose a transport error.
      try {
        void iterator.return?.().catch(() => undefined);
      } catch {
        // A synchronous cleanup failure must also leave the request rejected.
      }
    }
  }
}

export function browserSessions(store: Custody, clock = Date.now, invalidate?:(handle:string)=>void) {
  // Notify only for a real session removed under custody, never for an arbitrary cookie.
  function retire(records:Map<string,Entry>,key:string) {
    if (records.get(key)?.kind==="session" && records.delete(key)) invalidate?.(key);
  }
  return {
    begin() {
      return store.exclusive(async records => {
        const handle = secret(), state = secret(), verifier = secret();
        records.set(handle, { kind: "flow", state, verifier, expires: clock() + 300_000 });
        return { cookie: set(flowName, handle, 300), state,
          challenge: createHash("sha256").update(verifier).digest("base64url") };
      });
    },
    finish(headers: Headers, state: string, exchange: (verifier: string) => Promise<string | undefined>) {
      return store.exclusive(async records => {
        const key = cookie(headers, flowName);
        const flow = records.get(key);
        if (flow?.kind !== "flow" || flow.expires <= clock() || !matches(flow.state, state)) return;
        records.delete(key);
        const tokens = await exchange(flow.verifier);
        if (!tokens || flow.expires <= clock()) return;
        retire(records,cookie(headers,sessionName));
        const handle = secret();
        records.set(handle, { kind: "session", tokens, csrf: secret(),
          expires: clock() + idle, deadline: clock() + absolute });
        return [set(flowName, "", 0), set(sessionName, handle, absolute / 1000)];
      });
    },
    operate(headers: Headers, action: "csrf" | "read" | "rotate" | "logout",
      verify: (tokens: string) => Promise<string | undefined>,
      read: () => Promise<string | undefined>, revoke: (tokens: string) => Promise<void>) {
      return store.exclusive(async records => {
        const key = cookie(headers, sessionName);
        const entry = records.get(key);
        if (entry?.kind !== "session") return;
        if (entry.expires <= clock()) {
          retire(records,key);
          return;
        }
        if (action !== "csrf" && !matches(entry.csrf, headers.get("x-csrf-token"))) return;
        if (action === "logout") {
          retire(records,key);
          await revoke(entry.tokens).catch(() => undefined);
          return { cookie: set(sessionName, "", 0) };
        }
        // An indeterminate refresh may already have consumed the old credential.
        let tokens: string | undefined;
        try {
          tokens = await verify(entry.tokens);
        } catch {
          retire(records,key);
          return;
        }
        if (!tokens || entry.expires <= clock()) {
          retire(records,key);
          return;
        }
        entry.tokens = tokens;
        entry.expires = Math.min(clock() + idle, entry.deadline);
        if (action === "rotate") {
          retire(records,key);
          const handle = secret();
          entry.csrf = secret();
          records.set(handle, entry);
          return { cookie: set(sessionName, handle, Math.floor((entry.deadline - clock()) / 1000)) };
        }
        if (action === "csrf") return { csrf: entry.csrf };
        const text = await read();
        if (entry.expires <= clock()) {
          retire(records,key);
          return;
        }
        return text === undefined ? undefined : { text };
      });
    },
  };
}
