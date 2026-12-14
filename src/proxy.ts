import { NextResponse, type NextRequest } from "next/server";
import { documentPolicy } from "./lib/csp";

// Transport policy only. Never authorize a user in Proxy.
export function proxy(request: NextRequest) {
  const { nonce, policy } = documentPolicy();
  const headers = new Headers(request.headers);
  headers.set("content-security-policy", policy);
  headers.set("x-nonce", nonce);
  headers.delete("x-nk-library-document");
  if (
    request.nextUrl.pathname === "/library" &&
    request.method === "GET" &&
    headers.get("sec-fetch-dest") === "document" &&
    headers.get("sec-fetch-mode") === "navigate" &&
    !headers.has("rsc") &&
    !headers.has("purpose") &&
    !headers.has("sec-purpose")
  ) headers.set("x-nk-library-document", "1");
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/((?!_next/static/|_next/image|icon.png).*)"] };
