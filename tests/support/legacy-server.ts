import "server-only";
import { ChapterService } from "../../src/modules/storage/chapter-service.ts";
import { createR2Content } from "../../src/infrastructure/r2/client.ts";
import { createPool, type DatabaseConfig } from "../../src/infrastructure/postgres/pool.ts";
import { metadata } from "../../src/infrastructure/postgres/metadata.ts";
import { createAdmission, type AuthConfig } from "../../src/infrastructure/postgres/session.ts";

// Server startup configuration only. No request selects a provider or supplies an owner.
export function createChapterServer(config: {
  auth: AuthConfig;
  admittedOwner: string;
  database: DatabaseConfig;
  bucket: Parameters<typeof createR2Content>[0];
}) {
  const admit = createAdmission(config.auth, config.admittedOwner);
  const expectedHost = config.auth.origin === "http://127.0.0.1:54321"
    ? "127.0.0.1" : "db." + new URL(config.auth.origin).hostname;
  if (config.database.host !== expectedHost) throw new Error("DATABASE_CONFIG");
  const content = createR2Content(config.bucket);
  const sql = createPool(config.database);
  return {
    async read(token: string, chapter: string) {
      const owner = await admit(token);
      return new ChapterService(metadata(sql, owner), content).read(owner, chapter);
    },
    async publish(token: string, chapter: string, expected: string | null, text: string, requestId: string) {
      const owner = await admit(token);
      return new ChapterService(metadata(sql, owner), content).publish(owner, chapter, expected, text, requestId);
    },
    usage: () => content.usage(),
    async close() {
      content.close();
      await sql.end({ timeout: 5 });
    },
  };
}
