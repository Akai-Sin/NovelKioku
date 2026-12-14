import "server-only";
import { createR2Content } from "./r2/client.ts";
import { storyService } from "./postgres/stories.ts";
import { keyring } from "./postgres/envelope.ts";

let instance: ReturnType<typeof storyService> | undefined;
export function publication() {
  if (process.env.VERCEL_ENV !== "production" || !process.env.NK_STORY_WRAP)
    return;
  if (instance) return instance;
  function setting(name: string) {
    const value = process.env[name]?.trim();
    if (!value) throw new Error("PUBLISH_CONFIG");
    return value;
  }
  function ring(name: string) {
    const hex = setting(name);
    if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error("PUBLISH_CONFIG");
    return { active: 1, keys: [{ id: 1, raw: Buffer.from(hex, "hex") }] };
  }
  const endpoint = new URL(setting("R2_ENDPOINT"));
  const match = /^([a-f0-9]{32})\.r2\.cloudflarestorage\.com$/.exec(
    endpoint.hostname,
  );
  if (!match?.[1] || endpoint.protocol !== "https:")
    throw new Error("PUBLISH_CONFIG");
  const backend = createR2Content({
    accountId: match[1],
    bucket: setting("R2_BUCKET_NAME"),
    accessKeyId: setting("R2_ACCESS_KEY_ID"),
    secretAccessKey: setting("R2_SECRET_ACCESS_KEY"),
  });
  instance = storyService(
    {
      origin: setting("NK_ACCOUNT_ORIGIN"),
      apiKey: setting("NK_ACCOUNT_KEY"),
      secret: setting("NK_ACCOUNT_SECRET"),
    },
    backend,
    keyring({
      wrapping: ring("NK_STORY_WRAP"),
      fingerprints: ring("NK_STORY_MAC"),
    }),
  );
  return instance;
}
