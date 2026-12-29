import { probeRuntime } from "@/infrastructure/runtime-inventory";
import { NextResponse, type NextRequest } from "next/server";
import { documentPolicy } from "./lib/csp";

// Transport policy only. Never authorize a user in Proxy.
export function proxy(request: NextRequest) {
  probeRuntime("proxy", request.headers);
  const { nonce, policy } = documentPolicy();
  const headers = new Headers(request.headers);
  headers.set("content-security-policy", policy);
  headers.set("x-nonce", nonce);
  headers.delete("x-nk-document");
  if (
    request.method === "GET" &&
    headers.get("sec-fetch-dest") === "document" &&
    headers.get("sec-fetch-mode") === "navigate" &&
    !headers.has("rsc") &&
    !headers.has("purpose") &&
    !headers.has("sec-purpose")
  ) {
    const path = request.nextUrl.pathname;
    const site = headers.get("sec-fetch-site");
    if (site === "none" || site === "same-origin" || site === "same-site")
      headers.set("x-nk-document", encodeURI(path));
  }
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/((?!_next/static/|_next/image|icon.png).*)"] };
