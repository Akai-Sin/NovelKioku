import { Buffer } from "node:buffer";
import { createHmac, timingSafeEqual } from "node:crypto";
import { validJob } from "../../../scripts/recovery/job.ts";
import { registry } from "../../../scripts/recovery/ownership.ts";
import postgres from "postgres";
import { remote, backupDay } from "../../../scripts/recovery/daily.ts";
import {
  driveStore,
  renewedDrive,
} from "../../../scripts/recovery/drive-store.ts";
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
    if (
      req.method !== "POST" ||
      !validJob(
        setting("NK_DAILY_JOB"),
        req.headers.get("x-nk-time"),
        req.headers.get("x-nk-job"),
      )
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
    const sign = (b: Buffer, date: string) =>
      createHmac("sha256", signing).update(date).update(b).digest();
    const db = postgres(setting("SUPABASE_DB_URL"), {
      max: 2,
      prepare: false,
      connect_timeout: 8,
      onnotice: () => {},
    });
    let r2: ReturnType<typeof remote> | undefined;
    try {
      phase = "database";
      const bytes = await db.begin(async (tx) => {
        const [lock] =
          await tx`select pg_try_advisory_xact_lock(1821730156) as acquired`;
        requireValid(lock?.acquired === true);
        // Persist successful creations independently of the lock transaction.
        const rows = await tx<
          { object_name: string; stamp: string }[]
        >`select object_name,stamp from nk_backup.objects`;
        const ledger = registry(rows, async (key, stamp) => {
          await db`insert into nk_backup.objects(object_name,stamp) values (${key},${stamp})`;
        });
        r2 = remote(config.r2, ledger);
        const project = async () => {
          const [row] = await tx.unsafe(query);
          requireValid(typeof row?.snapshot === "string");
          return row.snapshot;
        };
        phase = "drive-auth-config";
        const grant = renewedDrive(
          config.drive,
          Deno.env.get("NK_DAILY_DRIVE"),
        );
        const drive = await driveStore(grant, ledger, (stage) => {
          phase = stage;
        });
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
            return Buffer.concat([sign(archive, day), archive]);
          },
          (b, date) =>
            b.length > 452 &&
            timingSafeEqual(sign(b.subarray(32), date), b.subarray(0, 32)),
        );
      });
      return Response.json({ day, bytes, verified: true });
    } finally {
      r2?.close();
      await db.end({ timeout: 2 });
    }
  } catch {
    console.error("Daily recovery stopped at " + phase);
    return Response.json({ phase }, { status: 503 });
  }
});
