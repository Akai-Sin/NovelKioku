import "server-only";
import postgres from "postgres";

export interface DatabaseConfig {
  readonly host: string;
  readonly port: number;
  readonly database: string;
  readonly password: string;
}

export function createPool(config: DatabaseConfig) {
  return connect(config, "nk_server");
}

export function createSearchPool(config: DatabaseConfig) {
  if (config.host !== "127.0.0.1" && config.port !== 5432) throw new Error("DATABASE_CONFIG");
  return connect(config, "nk_search_login");
}

export function createCatalogPool(config: DatabaseConfig) {
  if (config.host !== "127.0.0.1" && config.port !== 5432) throw new Error("DATABASE_CONFIG");
  return connect(config, "nk_reader");
}

export function createWriterPool(config: DatabaseConfig) {
  if (config.host !== "127.0.0.1" && config.port !== 5432) throw new Error("DATABASE_CONFIG");
  return connect(config, "nk_catalog_writer");
}

export function createOrderPool(config: DatabaseConfig) {
  if (config.host !== "127.0.0.1" && config.port !== 5432) throw new Error("DATABASE_CONFIG");
  return connect(config, "nk_organizer");
}

export function createChapterPool(config: DatabaseConfig) {
  if (config.host !== "127.0.0.1" && config.port !== 5432) throw new Error("DATABASE_CONFIG");
  return connect(config, "nk_chapter_reader");
}

export function createDraftPool(config:DatabaseConfig) {
  if (config.host!=="127.0.0.1" && config.port!==5432) throw new Error("DATABASE_CONFIG");
  return connect(config,"nk_draft_login");
}

export function createHistoryPool(config: DatabaseConfig) {
  if (config.host !== "127.0.0.1" && config.port !== 5432) throw new Error("DATABASE_CONFIG");
  return connect(config, "nk_history_login");
}

export function createProgressPool(config:DatabaseConfig) {
  if (config.host!=="127.0.0.1" && config.port!==5432) throw new Error("DATABASE_CONFIG");
  return connect(config,"nk_progress_login");
}

export function createBookmarkPool(config:DatabaseConfig) {
  return connect(config,"nk_book_login");
}

function connect(config: DatabaseConfig, user: "nk_search_login" | "nk_server" | "nk_reader" | "nk_catalog_writer" | "nk_organizer" | "nk_chapter_reader" | "nk_progress_login" | "nk_book_login" | "nk_history_login" | "nk_draft_login") {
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
    user,
    queue_timeout: 5, query_timeout: 5, cancel_timeout: 1,
      connection: { statement_timeout: 4000, idle_in_transaction_session_timeout: 5000 },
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
