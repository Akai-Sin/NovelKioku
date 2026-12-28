import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import {
  accounts,
  type AccountConfig,
} from "../../src/infrastructure/postgres/accounts.ts";
import { transfer } from "../../src/lib/story-transfer.ts";
import { storyService } from "../../src/infrastructure/postgres/stories.ts";
import { keyring } from "../../src/infrastructure/postgres/envelope.ts";

export async function checkStories(
  config: AccountConfig,
  a: string,
  b: string,
) {
  const source = new Map<string, Buffer>();
  let touches = 0,
    interrupt = true;
  const objects = {
    async createEnvelope(path: string, bytes: Uint8Array) {
      touches++;
      if (!source.has(path)) source.set(path, Buffer.from(bytes));
      if (interrupt) {
        interrupt = false;
        throw new Error("INJECTED_LOST_ACK");
      }
    },
    async getEnvelope(path: string) {
      touches++;
      return source.get(path) ?? null;
    },
  };
  const ring = () => ({ active: 1, keys: [{ id: 1, raw: randomBytes(32) }] });
  const keys = { wrapping: ring(), fingerprints: ring() };
  const service = storyService(config, objects, keyring(keys));
  const auth = accounts(config);
  const content = {
    title: "Đèn trên đồi",
    discovery: {
      writer: "Tác giả mẫu",
      status: "Đang tiến hành",
      genres: ["Đời thường"],
    },
    summary: "Một buổi tối.",
    chapters: [
      {
        title: "Mưa",
        text: "\ufeffTôi nghe tiếng mưa.\r\n\nĐèn sáng a\u0306\u0301.",
      },
    ],
    visible: true,
  };
  const create = {
    action: "publish",
    account: (await auth.identity(a))?.name,
    request: randomUUID(),
    rights: true,
    base: null,
    book: null,
    content,
  };
  assert.equal(await service.write("", create), undefined);
  assert.equal(await service.write(a, { ...create, rights: false }), undefined);
  assert.equal(touches, 0);
  await assert.rejects(service.write(a, create), /INJECTED_LOST_ACK/);
  assert.deepEqual(await service.catalog(), []);
  const published = await service.write(a, create);
  assert.ok(published && typeof published === "object");
  const { id, version } = published;
  assert.equal(await service.canExport(a, id, version), true);
  assert.equal(await service.canExport(b, id, version), false);
  assert.equal(await service.canExport("", id, version), false);
  assert.equal(await service.canExport(a, id, randomUUID()), false);
  console.log("OWNER_EXPORT_ACCESS_OK");
  assert.deepEqual(await service.write(a, create), published);
  assert.equal(source.size, 1);
  assert.equal((await service.catalog())[0]?.id, id);
  assert.deepEqual((await service.catalog())[0]?.discovery, content.discovery);
  assert.deepEqual((await service.read(id))?.chapters, content.chapters);
  assert.deepEqual(await service.mine(b), []);
  const update = {
    ...create,
    book: id,
    base: version,
    request: randomUUID(),
    content: { ...content, title: "Đèn đêm" },
  };
  const before = touches;
  assert.equal(await service.read(id, b), undefined);
  assert.equal(await service.write(b, create), undefined);
  assert.equal(
    await service.write(b, {
      ...update,
      account: (await auth.identity(b))?.name,
    }),
    undefined,
  );
  await assert.rejects(
    service.write(a, { ...create, content: update.content }),
  );
  assert.equal(touches, before);
  const other = await auth.identity(b);
  const key = Array.from(source.keys())[0];
  assert.ok(key && other);
  const forbidden = await fetch(
    config.origin +
      "/storage/v1/object/authenticated/nk-editions/" +
      key.slice(10),
    {
      headers: {
        apikey: config.apiKey,
        authorization: "Bearer " + other.token,
      },
      signal: AbortSignal.timeout(5000),
    },
  );
  assert.ok(!forbidden.ok);
  await forbidden.body?.cancel();
  const original = source.get(key);
  assert.ok(original && !original.includes("Tôi nghe"));
  source.set(key, Buffer.alloc(original.length));
  await assert.rejects(service.read(id));
  source.clear();
  await assert.rejects(service.read(id));
  const restored = storyService(config, objects, keyring(keys));
  assert.deepEqual(
    (await restored.read(id, a, true))?.chapters,
    content.chapters,
  );
  assert.ok(source.get(key)?.equals(original));
  assert.deepEqual((await service.read(id))?.chapters, content.chapters);
  assert.ok((await auth.shelf(b, "add", id))?.books.includes(id));
  const changes = await Promise.all([
    service.write(a, update),
    service.write(a, { ...update, request: randomUUID() }),
  ]);
  assert.equal(changes.filter((v) => v === "conflict").length, 1);
  const current = await service.read(id, a);
  assert.equal(current?.title, "Đèn đêm");
  const hidden = await service.write(a, {
    ...update,
    request: randomUUID(),
    base: current?.version,
    content: { ...content, visible: false },
  });
  assert.ok(hidden && typeof hidden === "object");
  assert.equal(await service.read(id), undefined);
  assert.equal(await service.read(id, b), undefined);
  assert.deepEqual(await service.catalog(), []);
  assert.equal((await service.mine(a))?.[0]?.visible, false);
  assert.equal((await service.read(id, a))?.visible, false);
  await assert.rejects(auth.shelf(b, "add", id));
  assert.deepEqual((await auth.shelf(b, "remove", id))?.books, []);
  console.log("MEMBER_STORY_OWNER_REPLAY_RECOVERY_OK");
  const long = {
    ...content,
    chapters: Array.from({ length: 132 }, (_, i) => ({
      title: "Phần " + (i + 1),
      text: i === 30 ? "Đêm mưa 🌧️\r\n".repeat(27000) : "Gió thổi.",
    })),
  };
  const attempt = {
    ...create,
    request: randomUUID(),
    book: id,
    base: hidden.version,
    content: long,
  };
  const parts = await Array.fromAsync(transfer(long));
  assert.ok(parts.length > 3);
  const start = { ...attempt, content: parts[0] };
  assert.equal(await service.write(b, start), undefined);
  interrupt = true;
  await assert.rejects(service.write(a, start), /INJECTED_LOST_ACK/);
  assert.equal(await service.write(a, start), "staged");
  assert.equal(await service.read(id), undefined);
  await assert.rejects(
    service.write(a, { ...attempt, content: parts.at(-1) }),
    /INCOMPLETE/,
  );
  const large = await service.write(a, attempt);
  assert.ok(large && typeof large === "object");
  const reordered = {
    chapters: long.chapters.map(({ text, title }) => ({ text, title })),
    summary: long.summary,
    title: long.title,
    visible: long.visible,
    discovery: long.discovery,
  };
  assert.deepEqual(
    await service.write(a, { ...attempt, content: reordered }),
    large,
  );
  assert.equal((await service.catalog())[0]?.count, 132);
  assert.deepEqual((await service.catalog())[0]?.discovery, long.discovery);
  console.log("STORY_DISCOVERY_REPLAY_OK");
  assert.deepEqual((await service.read(id))?.chapters, long.chapters);
  assert.equal(await service.read(id, b), undefined);
  source.clear();
  assert.deepEqual((await restored.read(id, a, true))?.chapters, long.chapters);
  const unpublished = await service.write(a, {
    ...attempt,
    base: large.version,
    request: randomUUID(),
    content: { ...long, visible: false },
  });
  assert.ok(unpublished && typeof unpublished === "object");
  assert.equal(await service.read(id), undefined);
  console.log("SEGMENTED_STORY_RETRY_RECOVERY_OK");
}
