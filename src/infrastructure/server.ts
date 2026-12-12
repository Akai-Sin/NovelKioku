import "server-only";
import { ChapterService } from "../modules/storage/chapter-service.ts";
import { createR2Content } from "./r2/client.ts";
import { createPool, type DatabaseConfig } from "./postgres/pool.ts";
import { metadata } from "./postgres/metadata.ts";
import { createAdmission, type AuthConfig } from "./postgres/session.ts";

// Server startup configuration only. No request selects a provider or supplies an owner.
export function createChapterServer(config: {
  auth: AuthConfig;
  admittedOwner: string;
  database: DatabaseConfig;
  bucket: Parameters<typeof createR2Content>[0];
}) {
  const admit = createAdmission(config.auth, config.admittedOwner);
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
