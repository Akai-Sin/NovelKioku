import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { isRevisionId } from "../../src/shared/revision-values.ts";
import { check } from "./catalog.ts";
import type { openCloud } from "./cloud-open.ts";
import { columns, query } from "./hosted-sql.ts";
import { recover } from "./hosted.ts";
import { localIdentity } from "./identity.ts";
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
}
