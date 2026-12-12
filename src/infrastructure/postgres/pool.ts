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
    !config.password ||
    !config.database ||
    !config.host ||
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
    ssl: local ? false : "verify-full",
    max: 1,
    prepare: false,
    fetch_types: false,
    idle_timeout: 15,
    connect_timeout: 5,
    debug: false,
    onnotice: () => {},
  });
}
