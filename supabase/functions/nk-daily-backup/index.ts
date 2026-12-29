import { Buffer } from "node:buffer";
import { createHmac, timingSafeEqual } from "node:crypto";
import postgres from "postgres";
import { remote, backupDay } from "../../../scripts/recovery/daily.ts";
import { driveStore } from "../../../scripts/recovery/drive-store.ts";
import { cloudCapture } from "../../../scripts/recovery/cloud-seal.ts";
import { replicate } from "../../../scripts/recovery/replicate.ts";
import { query } from "../../../scripts/recovery/hosted-sql.ts";
import {
  record,
  requireValid,
} from "../../../scripts/recovery/hosted-schema.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (r: Request) => Promise<Response>): void;
};
function setting(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw Error();
  return value;
}
async function readObject(id: string, size: number) {
  const key = setting("SUPABASE_SERVICE_ROLE_KEY");
  const url =
    setting("SUPABASE_URL") +
    "/storage/v1/object/authenticated/nk-editions/" +
    id;
  const res = await fetch(url, {
    headers: { apikey: key, Authorization: "Bearer " + key },
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  requireValid(
    res.status === 200 && Number(res.headers.get("content-length")) === size,
  );
  return Buffer.from(await res.arrayBuffer());
}
Deno.serve(async (req) => {
  let phase = "authorization";
  try {
    const token = Buffer.from(req.headers.get("x-nk-job") ?? "");
    const expected = Buffer.from(setting("NK_DAILY_JOB"));
    if (
      req.method !== "POST" ||
      expected.length !== 64 ||
      token.length !== expected.length ||
      !timingSafeEqual(token, expected)
    )
      return new Response(null, { status: 403 });
    phase = "configuration";
    const day = backupDay(new Date());
    const config: unknown = JSON.parse(
      Buffer.from(setting("NK_DAILY_CONFIG"), "base64").toString("utf8"),
    );
    record(config);
    const { publicKey, keyBox, signing } = config;
    requireValid(
      typeof publicKey === "string" &&
        typeof keyBox === "string" &&
        typeof signing === "string" &&
        signing.length === 64,
    );
    const sign = (b: Buffer) =>
      createHmac("sha256", signing).update(day).update(b).digest();
    const db = postgres(setting("SUPABASE_DB_URL"), {
      max: 1,
      prepare: false,
      connect_timeout: 8,
      onnotice: () => {},
    });
    const r2 = remote(config.r2);
    try {
      phase = "database";
      const bytes = await db.begin(async (tx) => {
        const [lock] =
          await tx`select pg_try_advisory_xact_lock(1821730156) as acquired`;
        requireValid(lock?.acquired === true);
        const project = async () => {
          const [row] = await tx.unsafe(query);
          requireValid(typeof row?.snapshot === "string");
          return row.snapshot;
        };
        phase = "drive-auth";
        const drive = await driveStore(config.drive);
        phase = "inventory";
        return replicate(
          day,
          r2,
          drive,
          async () => {
            phase = "capture";
            const archive = await cloudCapture(
              day,
              publicKey,
              keyBox,
              project,
              readObject,
            );
            phase = "transfer";
            return Buffer.concat([sign(archive), archive]);
          },
          (b) =>
            b.length > 452 &&
            timingSafeEqual(sign(b.subarray(32)), b.subarray(0, 32)),
        );
      });
      return Response.json({ day, bytes, verified: true });
    } finally {
      r2.close();
      await db.end({ timeout: 2 });
    }
  } catch {
    console.error("Daily recovery stopped at " + phase);
    return Response.json({ phase }, { status: 503 });
  }
});
