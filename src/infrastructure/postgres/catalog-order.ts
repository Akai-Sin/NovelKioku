import "server-only";
import { parseCatalogOrder } from "../../modules/library/catalog-order.ts";
import { createAdmission, type AuthConfig } from "./session.ts";
import { createOrderPool, type DatabaseConfig } from "./pool.ts";

export type OrderArguments = { op: string; novel: string; volume: string; entries: string };

export function createCatalogOrganizer(config: {
  auth: AuthConfig;
  admittedOwner: string;
  organizer: DatabaseConfig;
}) {
  const admit = createAdmission(config.auth, config.admittedOwner);
  const host = config.auth.origin === "http://127.0.0.1:54321"
    ? "127.0.0.1" : "db." + new URL(config.auth.origin).hostname;
  if (config.organizer.host !== host) throw new Error("DATABASE_CONFIG");
  const sql = createOrderPool(config.organizer);
  let attempts = 0, calls = 0;
  return {
    async arrange(token: string, input: unknown) {
      const q = parseCatalogOrder(input);
      const entries = JSON.stringify(q.entries);
      if (Buffer.byteLength(entries)>8192) throw new Error("INVALID_CATALOG_ORDER");
      const args: Omit<OrderArguments,"volume"> & { volume: string | null } = {
        op: q.operation, novel: q.novelId, volume: "volumeId" in q ? q.volumeId : null, entries,
      };
      const owner = await admit(token);
      const signal = AbortSignal.timeout(10000);
      const deadline = new Promise<never>((_,reject) =>
        signal.addEventListener("abort", () => reject(new Error()), { once: true }));
      try {
        attempts++;
        const transaction = sql.begin("isolation level read committed", async tx => {
          signal.throwIfAborted();
          const [before] = await tx`select session_user as login,current_user as role,
            nullif(current_setting('novelkioku.verified_owner',true),'') as prior`.signal(signal);
          if (before?.login !== "nk_organizer" || before.role !== before.login || before.prior !== null)
            throw new Error();
          await tx`set local statement_timeout = '4s'`.signal(signal);
          await tx`set local lock_timeout = '2s'`.signal(signal);
          await tx`set local idle_in_transaction_session_timeout = '5s'`.signal(signal);
          await tx`set local role nk_order_call`.signal(signal);
          const [scope] = await tx`select session_user as login,current_user as role,
            set_config('novelkioku.verified_owner',${owner},true) as owner`.signal(signal);
          if (scope?.login !== "nk_organizer" || scope.role !== "nk_order_call" || scope.owner !== owner)
            throw new Error();
          calls++;
          const rows = await tx`select nk_order.arrange(${args.op},${args.novel},
            ${args.volume},${args.entries}) as outcome`.raw().signal(signal);
          signal.throwIfAborted();
          const bytes: unknown = rows[0]?.[0];
          if (rows.length !== 1 || rows[0]?.length !== 1 || !Buffer.isBuffer(bytes) || bytes.length>16)
            throw new Error();
          const status = bytes.toString("utf8");
          if (status === "invalid" || status === "conflict" || status === "missing") return status;
          if (q.operation === "ensureDefaultVolume" && (status === "created" || status === "replayed")) return status;
          if (q.operation !== "ensureDefaultVolume" && (status === "ordered" || status === "unchanged")) return status;
          throw new Error();
        });
        return await Promise.race([transaction, deadline]);
      } catch {
        // Commit may have succeeded. Never retry or expose provider diagnostics.
        throw new Error("CATALOG_ORDER_UNAVAILABLE");
      }
    },
    usage: () => ({ attempts, calls }),
    close: () => sql.end({ timeout: 5 }),
  };
}
