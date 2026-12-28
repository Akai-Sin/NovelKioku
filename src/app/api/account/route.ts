import { isSessionRequest } from "@/lib/session-devices";
import { validPersonal, validSeen } from "@/lib/personal";
import { username } from "@/lib/credentials";
import { validChange, validRemoval } from "@/lib/reader-sync";
import { after, NextResponse, type NextRequest } from "next/server";
import { publication } from "@/infrastructure/publication";
import { storyId, record } from "@/lib/story";
import {
  accounts,
  FactorRequired,
} from "@/infrastructure/postgres/accounts.ts";
import { accountCookie as cookie } from "@/app/account-cookie";

// Streaming keeps large authenticated editor responses outside the buffered path.
function privateDocument(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let offset = 0;
  return new NextResponse(
    new ReadableStream<Uint8Array>({
      pull(controller) {
        if (offset >= bytes.length) {
          controller.close();
          return;
        }
        controller.enqueue(bytes.subarray(offset, offset + 65536));
        offset += 65536;
      },
    }),
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
}

function reply(status: number, body: unknown = {}, handle?: string) {
  const response = NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
  if (handle !== undefined)
    response.cookies.set(cookie, handle, {
      secure: true,
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: handle ? 400 * 24 * 60 * 60 : 0,
    });
  return response;
}

export async function POST(request: NextRequest) {
  const headers = request.headers;
  const site = process.env.NK_ACCOUNT_SITE;
  const local = site === "http://127.0.0.1:3198" && !process.env.VERCEL;
  if (
    !local &&
    !(
      site === "https://novelkioku.com" &&
      process.env.VERCEL_ENV === "production"
    )
  )
    return reply(503);
  if (
    !site ||
    headers.get("origin") !== site ||
    headers.get("host") !== new URL(site).host ||
    headers.get("sec-fetch-site") !== "same-origin" ||
    headers.get("x-nk-account") !== "1" ||
    headers.get("content-type") !== "application/json" ||
    request.nextUrl.search ||
    [
      "rsc",
      "next-router-prefetch",
      "content-encoding",
      "x-http-method-override",
      "purpose",
      "sec-purpose",
    ].some((k) => headers.has(k))
  )
    return reply(403);
  const size = Number(headers.get("content-length"));
  if (!Number.isInteger(size) || size < 2 || size > 531000) return reply(400);
  const secret = process.env.NK_ACCOUNT_SECRET;
  const origin = process.env.NK_ACCOUNT_ORIGIN;
  const apiKey = process.env.NK_ACCOUNT_KEY;
  if (
    !secret ||
    !origin ||
    !apiKey ||
    local !== (origin === "http://127.0.0.1:54321")
  )
    return reply(503);
  const handle = request.cookies.get(cookie)?.value ?? "";
  try {
    const data: unknown = await request.json();
    if (!record(data)) return reply(400);
    const { action } = data;
    if (action === "register") return reply(403);
    const reader = /^r_[a-f0-9]{64}$/.test(handle);
    if (
      reader &&
      action !== "devices" &&
      action !== "google" &&
      action !== "recovery" &&
      action !== "reading" &&
      action !== "clearHistory" &&
      action !== "personal" &&
      action !== "logout" &&
      action !== "list" &&
      action !== "login" &&
      action !== "joinReader"
    )
      return reply(401);
    if (
      action !== "publish" &&
      action !== "clearHistory" &&
      (action === "personal"
        ? size > 54000
        : action === "saveProfile"
          ? size > 83000
          : size > 2048)
    )
      return reply(400);
    if (
      action === "publish" ||
      action === "exportCheck" ||
      action === "edit" ||
      action === "mine" ||
      action === "eraseStory"
    ) {
      if (!handle) return reply(401);
      try {
        const stories = publication();
        if (!stories) return reply(503);
        if (action === "exportCheck") {
          if (
            !storyId(data.book) ||
            typeof data.version !== "string" ||
            Object.keys(data).length !== 3
          )
            return reply(400);
          return (await stories.canExport(handle, data.book, data.version))
            ? reply(200, { allowed: true })
            : reply(403);
        }
        if (action === "eraseStory") {
          const state = await stories.erase(handle, data);
          if (!state) return reply(403);
          return reply(
            state === "conflict"
              ? 409
              : state === "busy"
                ? 423
                : state === "more"
                  ? 202
                  : 200,
            { state },
          );
        }
        if (action === "mine")
          return privateDocument((await stories.mine(handle)) ?? []);
        if (action === "edit") {
          if (!storyId(data.book) || Object.keys(data).length !== 2)
            return reply(400);
          const owned = await stories.read(data.book, handle);
          return owned ? privateDocument(owned) : reply(403);
        }
        const result = await stories.write(handle, data);
        if (result === "staged") return reply(202);
        if (result === "invalidCover") return reply(422);
        if (result === "conflict") return reply(409);
        if (result === "limit") return reply(429);
        return result ? reply(200, result) : reply(403);
      } catch {
        return reply(503);
      }
    }
    const service = accounts({ secret, origin, apiKey });
    const fields = Object.keys(data).sort().join(",");
    const agent = headers.get("user-agent") ?? "";
    function remember(session: string) {
      after(async () => {
        await service.devices(session, agent).catch(() => undefined);
      });
    }
    if (action === "lostFactor") {
      if (
        reader ||
        fields !== "action,code,name,password" ||
        typeof data.name !== "string" ||
        typeof data.password !== "string" ||
        typeof data.code !== "string"
      )
        return reply(400);
      const source = local ? "loopback" : headers.get("x-vercel-forwarded-for");
      if (!source) return reply(503);
      return (await service.lostFactor(
        data.name,
        data.password,
        data.code,
        source,
      ))
        ? reply(200, {}, "")
        : reply(401);
    }
    if (action === "backupCodes") {
      if (!handle || reader) return reply(401);
      return reply(200, await service.backupCodes(handle, data));
    }
    if (action === "devices") {
      if (!handle) return reply(401);
      if (!isSessionRequest(data)) return reply(400);
      const rows = await service.devices(handle, agent, data);
      return rows ? reply(200, rows) : reply(403);
    }
    if (action === "google") {
      const source = local ? "loopback" : headers.get("x-vercel-forwarded-for");
      if (
        !source ||
        typeof data.op !== "string" ||
        !["status", "start", "finish", "factor", "unlink"].includes(data.op)
      )
        return reply(400);
      if (
        !process.env.NK_GOOGLE_CLIENT ||
        !process.env.NK_GOOGLE_SECRET ||
        !process.env.NK_RECOVERY_ADMIN
      )
        return reply(503);
      const key = "__Host-nk-google";
      function pending(response: NextResponse, value = "") {
        response.cookies.set(key, value, {
          httpOnly: true,
          secure: true,
          sameSite: "strict",
          path: "/",
          maxAge: value ? 300 : 0,
        });
        return response;
      }
      try {
        const result = await service.google(
          handle,
          data,
          source,
          request.cookies.get(key)?.value ?? "",
        );
        if (!result) return reply(403);
        if ("url" in result)
          return pending(reply(200, { url: result.url }), result.flow);
        if ("linked" in result)
          return reply(200, {
            linked: result.linked,
            email: "email" in result ? result.email : undefined,
            reader: "reader" in result && result.reader === true,
          });
        if (result.ticket)
          return pending(reply(409, { requiresCode: true }), result.ticket);
        if (result.session) {
          remember(result.session);
          if (handle)
            await (
              reader ? service.readerLogout(handle) : service.logout(handle)
            ).catch(() => undefined);
          return pending(reply(200, { reader: result.reader }, result.session));
        }
      } catch {
        return reply(403);
      }
      return reply(403);
    }
    if (action === "recovery") {
      const source = local ? "loopback" : headers.get("x-vercel-forwarded-for");
      if (
        !source ||
        typeof data.op !== "string" ||
        ![
          "availability",
          "status",
          "bind",
          "confirm",
          "remove",
          "forgot",
          "redeem",
        ].includes(data.op)
      )
        return reply(400);
      if (
        !local &&
        (!process.env.NK_RESEND_KEY || !process.env.NK_RECOVERY_ADMIN)
      )
        return reply(503);
      if (data.op === "availability") return reply(200);
      if (data.op === "forgot") {
        after(async () => {
          await service.recovery("", data, source).catch(() => undefined);
        });
        return reply(202);
      }
      try {
        const result = await service.recovery(handle, data, source);
        if (result === true) return reply(200);
        if (
          data.op === "status" &&
          record(result) &&
          typeof result.verified === "boolean" &&
          typeof result.pending === "boolean"
        )
          return reply(200, {
            verified: result.verified,
            pending: result.pending,
            email: typeof result.email === "string" ? result.email : undefined,
          });
      } catch {
        return reply(400);
      }
      return reply(400);
    }
    if (action === "clearHistory") {
      if (!handle) return reply(401);
      if (
        !validRemoval(data.removal) ||
        (reader
          ? fields !== "action,reader,removal" ||
            typeof data.reader !== "string"
          : fields !== "action,removal")
      )
        return reply(400);
      return privateDocument(
        await service.clearHistory(
          handle,
          data.removal,
          typeof data.reader === "string" ? data.reader : undefined,
        ),
      );
    }
    if (reader && action === "list" && fields === "action") {
      const [personal, reading] = await Promise.all([
        service.personal(handle),
        service.reading(handle).catch(() => undefined),
      ]);
      remember(handle);
      return reply(200, { personal: { ...personal, reading } });
    }
    if (
      action === "personal" &&
      (fields === "action" || fields === "action,reader,update")
    ) {
      if (!handle) return reply(401);
      if (fields === "action")
        return reply(200, await service.personal(handle));
      if (
        (data.reader !== null && typeof data.reader !== "string") ||
        (!validPersonal(data.update) && !validSeen(data.update)) ||
        Buffer.byteLength(JSON.stringify(data.update)) > 48000
      )
        return reply(400);
      return reply(
        200,
        await service.personal(handle, data.update, data.reader),
      );
    }
    if (
      reader &&
      action === "reading" &&
      fields === "action,legacy,reader,update"
    ) {
      if (
        typeof data.reader !== "string" ||
        typeof data.legacy !== "boolean" ||
        !validChange(data.update)
      )
        return reply(400);
      return reply(
        200,
        await service.reading(handle, data.update, data.reader, data.legacy),
      );
    }
    if (!reader && action === "reading" && fields === "action,update") {
      if (!handle) return reply(401);
      if (!validChange(data.update)) return reply(400);
      return reply(200, await service.reading(handle, data.update));
    }
    if (action === "profile" && fields === "action")
      return reply(200, await service.profile(handle));
    if (
      typeof action === "string" &&
      ["saveProfile", "password", "enroll", "activate", "disable"].includes(
        action,
      )
    ) {
      const result = await service.manage(handle, data);
      return reply(200, result, "reauthenticate" in result ? "" : undefined);
    }
    if (action === "logout" && fields === "action") {
      try {
        if (reader) await service.readerLogout(handle);
        else await service.logout(handle);
        return reply(200, {}, "");
      } catch {
        return reply(503, {}, "");
      }
    }
    if (
      (action === "login" || action === "joinReader") &&
      (fields === "action,name,password" ||
        fields === "action,code,name,password") &&
      "name" in data &&
      typeof data.name === "string" &&
      "password" in data &&
      typeof data.password === "string"
    ) {
      const source = local ? "loopback" : headers.get("x-vercel-forwarded-for");
      if (!source) return reply(503);
      if (
        action === "joinReader" ||
        (!local && username(data.name) !== process.env.NK_ADMIN_NAME)
      ) {
        if (fields !== "action,name,password") return reply(403);
        const session = await service.readerEnter(
          action === "joinReader",
          data.name,
          data.password,
          source,
        );
        if (session) remember(session);
        if (session && reader)
          await service.readerLogout(handle).catch(() => undefined);
        return session ? reply(200, { reader: true }, session) : reply(401);
      }
      const fresh = await service.enter(
        action,
        data.name,
        data.password,
        source,
        typeof data.code === "string" ? data.code : undefined,
      );
      if (!fresh) return reply(401);
      if (handle)
        await (
          reader ? service.readerLogout(handle) : service.logout(handle)
        ).catch(() => undefined);
      remember(fresh);
      return reply(200, {}, fresh);
    }
    if (
      (action === "list" && fields === "action") ||
      ((action === "add" || action === "remove") && fields === "action,book")
    ) {
      if (!handle) return reply(401);
      const result = await service.shelf(
        handle,
        action,
        "book" in data && typeof data.book === "number" ? data.book : undefined,
      );
      if (result && action === "list") {
        const [reading, personal] = await Promise.all([
          service.reading(handle).catch(() => undefined),
          service.personal(handle).catch(() => undefined),
        ]);
        remember(handle);
        return reply(200, { ...result, reading, personal }, handle);
      }
      return result ? reply(200, result) : reply(401);
    }
    return reply(400);
  } catch (error) {
    if (error instanceof FactorRequired)
      return reply(409, { requiresCode: true });
    return reply(401);
  }
}
