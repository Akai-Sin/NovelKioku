import { NextResponse, type NextRequest } from "next/server";
import { documentPolicy } from "./lib/csp";

// Transport policy only. Never authorize a user in Proxy.
export function proxy(request: NextRequest) {
  const { nonce, policy } = documentPolicy();
  const headers = new Headers(request.headers);
  headers.set("content-security-policy", policy);
  headers.set("x-nonce", nonce);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/((?!_next/static/|_next/image|icon.png).*)"] };
