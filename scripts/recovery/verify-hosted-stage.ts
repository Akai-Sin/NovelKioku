import { createHmac, randomUUID } from "node:crypto";
import { throws } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { isRevisionId } from "../../src/shared/revision-values.ts";
import { check } from "./catalog.ts";
import type { openCloud } from "./cloud-open.ts";
import { columns, query } from "./hosted-sql.ts";
import { recover, reconcileStories, metadata } from "./hosted.ts";
import { localIdentity } from "./identity.ts";
import { summaryQuery } from "./review-query.ts";
import { review } from "./review.ts";
import { target } from "./operator.ts";

// Only the generated single-story fixture in hosted-check.ts enters this drill.
export async function verifyHostedStage(
  stage: Awaited<ReturnType<typeof openCloud>>,
) {
  const admin = process.env.NK_TARGET_ADMIN;
  check(
    process.env.GITHUB_ACTIONS === "true" &&
      basename(process.cwd()) === "nkrestore" &&
      admin,
  );
  check(target("select to_regnamespace('nk_accounts') is null") === "t");
  const owner = stage.rows.identities[0]?.id;
  const object = stage.rows.editions[0]?.object_id;
  check(isRevisionId(owner) && isRevisionId(object));
  const bytes = stage.objects.get(object);
  check(bytes && stage.objects.size === 1);
  const { auth, token } = await localIdentity(owner, true);
  const stranger = await localIdentity(randomUUID(), true);

  const accounts = new URL("../../supabase/accounts/", import.meta.url);
  const migrations = new URL("supabase/migrations/", accounts);
  target(readFileSync(new URL("install.sql", accounts), "utf8"));
  // Replay application migrations up to lost-Authenticator recovery. No scheduler.
  for (const file of readdirSync(migrations).sort()) {
    if (
      /^\d{14}_\w+\.sql$/.test(file) &&
      file <= "20261228205211_lost_authenticator.sql"
    ) {
      console.log("Restore schema", file);
      target(readFileSync(new URL(file, migrations), "utf8"));
    }
  }
  const base = auth.origin + "/storage/v1/object/";
  const key = "nk-editions/" + object;
  const options = { redirect: "error", cache: "no-store" } as const;
  const upload = await fetch(base + key, {
    ...options,
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: {
      apikey: admin,
      authorization: "Bearer " + admin,
      "content-type": "application/octet-stream",
      "x-upsert": "false",
    },
    body: new Uint8Array(bytes),
  });
  await upload.body?.cancel();
  check(upload.ok);
  const read = (bearer: string, path = "authenticated/") =>
    fetch(base + path + key, {
      ...options,
      signal: AbortSignal.timeout(10000),
      headers: { apikey: auth.apiKey, authorization: "Bearer " + bearer },
    });
  async function denied(bearer: string, path?: string) {
    const response = await read(bearer, path);
    await response.body?.cancel();
    check([400, 401, 403, 404].includes(response.status));
  }
  const tables = ["settings", "administrator", "stories", "editions"] as const;
  const inserts = tables
    .map((name) => {
      const fields = columns[name];
      const rows = Buffer.from(JSON.stringify(stage.rows[name])).toString(
        "hex",
      );
      return `insert into nk_accounts.${name} (${fields}) overriding system value
      select ${fields} from jsonb_populate_recordset(null::nk_accounts.${name},
      convert_from(decode('${rows}','hex'),'UTF8')::jsonb);`;
    })
    .join("\n");
  target("begin;" + inserts + "rollback;");
  check(target("select count(*) from nk_accounts.editions") === "0");
  await denied(token);
  target(
    "begin;" +
      inserts +
      "alter table nk_accounts.stories alter column id restart with 10002;commit;",
  );
  await denied(stranger.token);
  await denied(auth.apiKey);
  await denied(auth.apiKey, "public/");
  const restored = await recover(target(query), stage.keys, async (id) => {
    check(id === object);
    const response = await read(token);
    check(response.ok);
    return Buffer.from(await response.arrayBuffer());
  });
  check(restored.objects.get(object)?.equals(bytes));
  console.log("HOSTED_AUTH_STORAGE_RESTORE_OK");

  // Use the recovered projection but never enable Cron or HTTP in this drill.
  const probe = summaryQuery
    .replace("cron.job_run_details", "fixture_runs")
    .replace("cron.job", "fixture_job")
    .replace("net._http_response", "fixture_http")
    .replaceAll("nk_backup.objects", "fixture_registry");
  const sample = target(`with fixture_job as (
      select 1 jobid, 'nk-daily-backup' jobname, true active, '0 17 * * *' schedule
    ), fixture_runs as (
      select 1 jobid, 'succeeded' status, now() start_time
    ), fixture_http as (
      select 200 status_code, false timed_out, null::text error_msg, now() created,
        '{"day":"2027-01-01","bytes":27001,"verified":true}' content
    ), fixture_registry(object_name) as (
      values ('daily/2027-01-01.nkb'), ('daily-2027-01-01.nkb')
    ) select row_to_json(report) from (${probe}) report`
    .replaceAll("now()", "timestamptz '2026-12-31 17:00:00+00'"));
  check(review(JSON.parse(sample), new Date("2026-12-31T17:04:00Z")) === "reported");
  console.log("BACKUP_REVIEW_PROJECTION_OK");

  const before = target(query);
  reconcileStories(stage.snapshot, before);
  const head = stage.rows.stories[0]?.head;
  check(isRevisionId(head));
  const proof = createHmac("sha256", stage.keys.account)
    .update("rpc\0v1")
    .digest("hex");
  const handle = randomUUID();
  target(`insert into nk_accounts.sessions(digest,subject,sealed,expires)
    values ('${handle}','${owner}','fixture',now()+interval '5 minutes')`);
  const erase = (op: "erase" | "ack") =>
    target(`select public.nk_story_v3('${proof}','${op}','${handle}',
    '{"id":"${owner}","story":10001,"base":"${head}","removed":["${object}"]}'::jsonb)::text`);
  check(erase("erase") === JSON.stringify([object]));
  throws(
    () => reconcileStories(stage.snapshot, target(query)),
    /Invalid recovery input/,
  );
  const removal = await fetch(base + "nk-editions", {
    ...options,
    method: "DELETE",
    signal: AbortSignal.timeout(10000),
    headers: {
      apikey: auth.apiKey,
      authorization: "Bearer " + token,
      "content-type": "application/json",
    },
    body: JSON.stringify({ prefixes: [object] }),
  });
  await removal.body?.cancel();
  check(removal.ok && erase("ack") === '"done"');
  await denied(token);
  const after = target(query);
  const rows = metadata(after);
  check(
    !rows.stories.length &&
      !rows.editions.length &&
      rows.erased_requests.length === 2,
  );
  throws(
    () => reconcileStories(stage.snapshot, after),
    /Invalid recovery input/,
  );
  for (const receipt of rows.erased_requests) {
    throws(
      () =>
        metadata(JSON.stringify({ ...stage.rows, erased_requests: [receipt] })),
      /Invalid recovery input/,
    );
  }
  reconcileStories(after, after);
  console.log("HOSTED_ERASURE_RECONCILIATION_OK");
}
