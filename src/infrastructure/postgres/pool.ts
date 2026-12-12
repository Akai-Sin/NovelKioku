import "server-only";
import postgres from "postgres";

export interface DatabaseConfig {
  readonly host: string;
  readonly port: number;
  readonly database: string;
  readonly password: string;
}

export function createPool(config: DatabaseConfig) {
  const local = config.host === "127.0.0.1";
  if (
    typeof config.password !== "string" || !config.password.trim() ||
    typeof config.database !== "string" || !/^[a-zA-Z0-9_]{1,63}$/.test(config.database) ||
    typeof config.host !== "string" || (!local && !/^db\.[a-z0-9]{20}\.supabase\.co$/.test(config.host)) ||
    !Number.isInteger(config.port) ||
    config.port < 1 ||
    config.port > 65535
  )
    throw new Error("DATABASE_CONFIG");
  return postgres({
    host: config.host,
    port: config.port,
    database: config.database,
    user: "nk_server",
    password: config.password,
    ssl: local ? false : { rejectUnauthorized: true, servername: config.host },
    max: 1,
    prepare: false,
    fetch_types: false,
    idle_timeout: 15,
    connect_timeout: 5,
    debug: false,
    onnotice: () => {},
  });
}
