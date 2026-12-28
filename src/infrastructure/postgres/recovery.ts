import "server-only";
import { readAddress, sealAddress } from "./address-box.ts";
import { randomBytes, randomInt } from "node:crypto";
import { passwordAllowed, username } from "../../lib/credentials.ts";
import { recoveryEmail, resetToken } from "../../lib/recovery.ts";
import { isRevisionId } from "../../shared/revision-values.ts";

export async function deliver(email: string, code: string, reset: boolean) {
  const key = process.env.NK_RESEND_KEY;
  if (!key || process.env.VERCEL_ENV !== "production")
    throw Error("MAIL_DISABLED");
  const result = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "NovelKioku <account@mail.novelkioku.com>",
      to: [email],
      subject: reset
        ? "Đặt lại mật khẩu NovelKioku"
        : "Xác minh email NovelKioku",
      text:
        (reset
          ? "Liên kết đặt lại mật khẩu chỉ dùng một lần trong 15 phút:\nhttps://novelkioku.com/reset#" +
            code
          : "Mã xác minh có hiệu lực trong 10 phút: " + code) +
        "\nNếu bạn không yêu cầu, hãy bỏ qua thư này. Không chia sẻ thông tin này.",
    }),
  });
  await result.body?.cancel();
  if (!result.ok) throw Error("MAIL_UNAVAILABLE");
}

export function replacePassword(origin: string, id: string, password: string) {
  return changeAuth(origin, id, { password });
}
export function removeLostFactor(origin: string, id: string, factor: string) {
  if (!isRevisionId(factor)) throw Error("INVALID_FACTOR");
  return changeAuth(origin, id, { factor });
}
async function changeAuth(
  origin: string,
  id: string,
  change: { password: string } | { factor: string },
) {
  const key = process.env.NK_RECOVERY_ADMIN;
  const local = origin === "http://127.0.0.1:54321";
  if (
    !key ||
    !isRevisionId(id) ||
    (!local &&
      (!key.startsWith("sb_secret_") ||
        process.env.VERCEL_ENV !== "production"))
  )
    throw Error("RESET_DISABLED");
  const path =
    "/auth/v1/admin/users/" +
    id +
    ("factor" in change ? "/factors/" + change.factor : "");
  const result = await fetch(origin + path, {
    method: "factor" in change ? "DELETE" : "PUT",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
    headers: {
      apikey: key,
      ...(local ? { Authorization: "Bearer " + key } : {}),
      "Content-Type": "application/json",
    },
    ...("password" in change ? { body: JSON.stringify(change) } : {}),
  });
  await result.body?.cancel();
  if (!result.ok) throw Error("RESET_UNAVAILABLE");
}

type Inputs = {
  mac: (scope: string, value: string) => string;
  request: (
    op: string,
    handle: string,
    payload: Record<string, unknown>,
  ) => Promise<unknown>;
  limit: (key: string) => Promise<boolean>;
  verifier: (name: string, password: string) => Promise<string>;
  admin: (
    handle: string,
    password: unknown,
    reauth: boolean,
  ) => Promise<{ id: string; name: string; digest: string }>;
  send: typeof deliver;
  origin: string;
};
export async function recover(
  { mac, request, limit, verifier, admin, send, origin }: Inputs,
  handle: string,
  data: Record<string, unknown>,
  source: string,
) {
  const { op, password, code } = data;
  const name = typeof data.name === "string" ? username(data.name) : undefined;
  if (!name || typeof op !== "string") return;
  const principal = mac("recovery-name", name);
  const email = recoveryEmail(data.email);
  const address = email && mac("recovery-email", email);
  if (
    op !== "status" &&
    (!(await limit(mac("recovery-ip-" + op, source))) ||
      !(await limit(mac("recovery-limit-" + op, name))))
  )
    return;
  if (op === "forgot") {
    if (!email || !address) return;
    const token = randomBytes(32).toString("hex");
    const cap = mac("reset", token);
    if ((await request(op, cap, { principal, address, cap })) === true)
      await send(email, token, true);
    return;
  }
  if (op === "redeem") {
    if (
      !resetToken(code) ||
      typeof password !== "string" ||
      !passwordAllowed(password)
    )
      return;
    const ticket = mac("reset", code);
    const result = await request(op, ticket, {
      principal,
      verifier: await verifier(name, password),
    });
    if (result === true) return true;
    if (!isRevisionId(result)) return;
    await replacePassword(
      origin,
      result,
      mac("password", name + "\0" + password),
    );
    return (await request("finish", ticket, { principal })) === true;
  }
  if (!handle || !["bind", "confirm", "remove", "status"].includes(op)) return;
  const reauth = op === "bind" || op === "remove";
  if (reauth && (typeof password !== "string" || !passwordAllowed(password)))
    return;
  const reader = /^r_[0-9a-f]{64}$/.test(handle);
  const identity = reader ? undefined : await admin(handle, password, reauth);
  if (identity && identity.name !== name) return;
  const digest = identity?.digest ?? mac("reader-token", handle);
  const context = {
    principal,
    name,
    ...(identity
      ? { id: identity.id }
      : reauth && typeof password === "string"
        ? { verifier: await verifier(name, password) }
        : {}),
  };
  if (op === "bind") {
    if (!email || !address) return;
    const pin = randomInt(10000000, 100000000).toString();
    if (
      (await request(op, digest, {
        ...context,
        address,
        box: sealAddress(mac, "recovery:" + principal, email),
        cap: mac("confirm-email", principal + pin),
      })) !== true
    )
      return;
    await send(email, pin, false);
    return true;
  }
  if (op === "confirm") {
    if (typeof code !== "string" || !/^\d{8}$/.test(code)) return;
    return (
      (await request(op, digest, {
        ...context,
        cap: mac("confirm-email", principal + code),
      })) === true
    );
  }
  const result = await request(op, digest, context);
  if (
    op === "status" &&
    result &&
    typeof result === "object" &&
    "verified" in result &&
    "pending" in result
  ) {
    return {
      verified: result.verified,
      pending: result.pending,
      email:
        result.verified && "box" in result
          ? readAddress(mac, "recovery:" + principal, result.box)
          : undefined,
    };
  }
  return result;
}
