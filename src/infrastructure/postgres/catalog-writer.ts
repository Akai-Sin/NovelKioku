import "server-only";
import { parseCatalogWrite } from "../../modules/library/catalog-writes.ts";
import { createAdmission, type AuthConfig } from "./session.ts";
import { createWriterPool, type DatabaseConfig } from "./pool.ts";

export type MutationArguments = {
  op: string; novel: string; volume: string; chapter: string; slot: number;
  new_title: string; new_source: string; old_title: string; old_source: string;
};

export function createCatalogWriter(config: {
  auth: AuthConfig;
  admittedOwner: string;
  writer: DatabaseConfig;
}) {
  const admit = createAdmission(config.auth, config.admittedOwner);
  const host = config.auth.origin === "http://127.0.0.1:54321"
    ? "127.0.0.1" : "db." + new URL(config.auth.origin).hostname;
  if (config.writer.host !== host) throw new Error("DATABASE_CONFIG");
  const sql = createWriterPool(config.writer);
  let attempts = 0, calls = 0;
  return {
    async write(token: string, input: unknown) {
      const q = parseCatalogWrite(input);
      const owner = await admit(token);
      const prior = "expected" in q ? q.expected : null;
      const args: { [K in keyof MutationArguments]: MutationArguments[K] | null } = {
        op: q.operation, novel: q.novelId, volume: "volumeId" in q ? q.volumeId : null,
        chapter: "chapterId" in q ? q.chapterId : null, slot: "position" in q ? q.position : null,
        new_title: q.title, new_source: "sourceRef" in q ? q.sourceRef : null,
        old_title: prior?.title ?? null, old_source: q.operation === "editNovel" || q.operation === "editChapter" ? q.expected.sourceRef : null,
      };
      const signal = AbortSignal.timeout(10000);
      const deadline = new Promise<never>((_,reject) =>
        signal.addEventListener("abort", () => reject(new Error()), { once: true }));
      try {
        attempts++;
        const transaction = sql.begin("isolation level read committed", async tx => {
          signal.throwIfAborted();
          const [before] = await tx`select session_user as login,current_user as role,
            nullif(current_setting('novelkioku.verified_owner',true),'') as prior`.signal(signal);
          if (before?.login !== "nk_catalog_writer" || before.role !== before.login || before.prior !== null)
            throw new Error();
          await tx`set local statement_timeout = '4s'`.signal(signal);
          await tx`set local lock_timeout = '2s'`.signal(signal);
          await tx`set local idle_in_transaction_session_timeout = '5s'`.signal(signal);
          await tx`set local role nk_edit_call`.signal(signal);
          const [scope] = await tx`select session_user as login,current_user as role,
            set_config('novelkioku.verified_owner',${owner},true) as owner`.signal(signal);
          if (scope?.login !== "nk_catalog_writer" || scope.role !== "nk_edit_call" || scope.owner !== owner)
            throw new Error();
          calls++;
          const rows = await tx`select nk_edit.mutate(${args.op},${args.novel},${args.volume},
            ${args.chapter},${args.slot}::integer,${args.new_title},${args.new_source},
            ${args.old_title},${args.old_source}) as outcome`.signal(signal);
          signal.throwIfAborted();
          const status: unknown = rows[0]?.outcome;
          if (rows.length !== 1 || !rows[0] || Object.keys(rows[0]).length !== 1) throw new Error();
          if (status === "invalid" || status === "conflict" || status === "missing") return status;
          if (prior === null && (status === "created" || status === "replayed")) return status;
          if (prior !== null && (status === "edited" || status === "unchanged")) return status;
          throw new Error();
        });
        return await Promise.race([transaction, deadline]);
      } catch {
        // Commit may have succeeded. Never retry or expose provider diagnostics.
        throw new Error("CATALOG_WRITE_UNAVAILABLE");
      }
    },
    usage: () => ({ attempts, calls }),
    close: () => sql.end({ timeout: 5 }),
  };
}
