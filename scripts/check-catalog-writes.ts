import { exerciseOrder } from "./check-order.ts";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createCatalogServer, createCatalogWriter } from "../src/infrastructure/server.ts";
import { createCatalogPool, createPool, createWriterPool } from "../src/infrastructure/postgres/pool.ts";
import type { AuthConfig } from "../src/infrastructure/postgres/session.ts";
import { isRevisionId } from "../src/modules/storage/revision-validation.ts";
import { inspect } from "../tests/support/composed-storage.ts";

export async function exerciseWriter(auth: AuthConfig, token: string, owner: string,
  chapterId: string, sibling: string, publisherPassword: string, objectCalls: () => number) {
  const start = performance.now(), baseline = objectCalls();
  const database = { host: "127.0.0.1", port: 54322, database: "postgres" };
  const writer = { ...database, password: randomBytes(32).toString("hex") };
  const reader = { ...database, password: randomBytes(32).toString("hex") };
  inspect(`BEGIN;
    CREATE ROLE nk_catalog_writer LOGIN NOINHERIT PASSWORD '${writer.password}';
    GRANT nk_edit_call TO nk_catalog_writer WITH INHERIT FALSE, SET TRUE;
    CREATE ROLE nk_reader LOGIN NOINHERIT PASSWORD '${reader.password}';
    GRANT nk_catalog_call TO nk_reader WITH INHERIT FALSE, SET TRUE;
    COMMIT;`);
  const open = () => createCatalogWriter({ auth, writer, admittedOwner: owner });
  const a = open(), b = open();
  const catalog = createCatalogServer({ auth, reader, admittedOwner: owner });
  const sql = createWriterPool(writer), read = createCatalogPool(reader);
  const publish = createPool({ ...database, password: publisherPassword });
  const write = (value: unknown) => a.write(token, value);
  const denied = { code: "42501" };
  const novelId = owner, volumeId = owner;
  const novel = { operation: "createNovel", novelId, title: "Bản thử", sourceRef: null };
  const volume = { operation: "createVolume", novelId, volumeId, position: 1, title: "Tập" };
  const chapter = { operation: "createChapter", novelId, volumeId, chapterId, position: 1, title: "Một", sourceRef: null };
  const get = { operation: "getNovel", novelId };
  const close = async () => {
    await Promise.all([sql.end(), read.end(), publish.end(), a.close(), b.close(), catalog.close()]);
    inspect("DROP ROLE nk_catalog_writer,nk_reader;");
  };
  try {
    await assert.rejects(read`set role nk_order_call`, denied);
    await assert.rejects(publish`set role nk_order_call`, denied);
    await assert.rejects(sql`set role nk_edit_owner`, denied);
    await assert.rejects(sql`set role nk_catalog_call`, denied);
    await assert.rejects(sql`set role nk_publisher`, denied);
    await assert.rejects(read`set role nk_edit_call`, denied);
    await assert.rejects(publish`set role nk_edit_call`, denied);
    await assert.rejects(sql`update novelkioku_private.novels set title='x' where false`, denied);
    await assert.rejects(sql`select nk_edit.mutate(null,null,null,null,null,null,null,null,null)`, denied);
    await assert.rejects(read.begin(async tx => {
      await tx`set local role nk_catalog_call`;
      await tx`select nk_edit.mutate(null,null,null,null,null,null,null,null,null)`;
    }), denied);
    await assert.rejects(publish.begin(async tx => {
      await tx`set local role nk_publisher`;
      await tx`select nk_edit.mutate(null,null,null,null,null,null,null,null,null)`;
    }), denied);
    for (const probe of ["read","publish","table"]) {
      await assert.rejects(sql.begin(async tx => {
        await tx`set local role nk_edit_call`;
        if (probe === "read") await tx`select nk_catalog.read_page('listNovels',null,null,1,null,null)`;
        if (probe === "publish") await tx`select nk_cipher.publish('head',gen_random_uuid(),null,null,null,null,null,null,null)`;
        if (probe === "table") await tx`select * from novelkioku_private.novels limit 1`;
      }), denied);
    }
    for (const bearer of [auth.apiKey,token]) {
      const response = await fetch(auth.origin+"/rest/v1/rpc/mutate", {
        method: "POST", headers: { apikey: auth.apiKey, Authorization: "Bearer "+bearer,
          "Content-Profile": "nk_edit", "Content-Type": "application/json" },
        body: "{}", redirect: "error", signal: AbortSignal.timeout(5000),
      });
      assert.equal(response.status,406);
    }
    await assert.rejects(write({ ...novel, body: "x" }), /INVALID_CATALOG_WRITE/);
    await assert.rejects(a.write(token+"bad",novel), /SESSION_REQUIRED/);
    assert.equal(a.usage().attempts,0);
    const foreign = inspect(`SELECT novel_id FROM novels WHERE owner_id<>'${owner}' LIMIT 1`);
    assert.ok(isRevisionId(foreign));
    const others = () => inspect(`SELECT md5(string_agg(to_jsonb(n)::text,',' ORDER BY owner_id,novel_id))
      FROM novels n WHERE owner_id<>'${owner}'`);
    const untouched = others();
    for (const id of [foreign,randomUUID()]) {
      assert.equal(await write({ ...volume, novelId: id }),"missing");
      assert.equal(await write({ ...chapter, novelId: id, volumeId: id }),"missing");
      assert.equal(await write({ ...novel, operation: "editNovel", novelId: id,
        expected: { title: "Mẫu", sourceRef: null } }),"missing");
    }
    assert.equal(others(),untouched);
    assert.deepEqual((await Promise.all([write(novel), b.write(token,novel)])).sort(),["created","replayed"]);
    const timestamp = () => inspect(`SELECT created_at FROM novels WHERE owner_id='${owner}'`);
    const createdAt = timestamp();
    assert.ok(createdAt);
    assert.equal(await write({ ...novel, title: "Khác" }),"conflict");
    assert.equal(await write(volume),"created");
    assert.equal(await write(volume),"replayed");
    assert.equal(await write({ ...volume, position: 2 }),"conflict");
    assert.equal(await write({ ...volume, volumeId: randomUUID() }),"conflict");
    assert.equal(await write(chapter),"created");
    assert.equal(await write(chapter),"replayed");
    const second = { ...chapter, chapterId: sibling, title: "Hai", position: 2 };
    const competing = { ...second, chapterId: randomUUID(), position: 3, sourceRef: "fixture-03", title: "Trống" };
    assert.deepEqual((await Promise.all([write(second), b.write(token,{ ...second, title: "Hai khác" })])).sort(),
      ["conflict","created"]);
    assert.equal(await write(competing),"created");
    assert.equal(await write({ ...competing, position: 4, chapterId: randomUUID() }),"conflict");
    assert.equal(await write({ ...chapter, chapterId: randomUUID() }),"conflict");
    const edit = { operation: "editNovel", novelId, expected: { title: novel.title, sourceRef: null },
      title: "Thử 🌙", sourceRef: "opaque/1" };
    const choices = [edit,{ ...edit, title: "Thử khác" }];
    const winners = await Promise.all([write(choices[0]), b.write(token,choices[1])]);
    const winner = choices[winners.indexOf("edited")];
    assert.ok(winner && winners.includes("conflict"));
    assert.equal(await write(winner),"conflict");
    const current = await catalog.read(token,get);
    assert.ok(current && "title" in current && current.title === winner.title && current.sourceRef === winner.sourceRef);
    assert.equal(await write({ ...novel, novelId: randomUUID(), sourceRef: winner.sourceRef }),"conflict");
    assert.equal(timestamp(),createdAt);
    const rename = { operation: "editVolume", novelId, volumeId, expected: { title: volume.title }, title: "Tập một" };
    // Discard the first acknowledgement. A stale replay must reconcile through the reader.
    await write(rename);
    assert.equal(await write(rename),"conflict");
    const parts = await catalog.read(token,{ operation: "listVolumes", novelId });
    assert.ok(parts && "rows" in parts && parts.rows[0]?.title === rename.title);
    assert.equal(await write({ ...rename, expected: { title: rename.title } }),"unchanged");
    assert.equal(await write({ ...rename, volumeId: randomUUID() }),"missing");
    // Hold a real row lock and roll back a successful edit. The competing pool must
    // fail generically on lock_timeout and clear role and context on reuse.
    await assert.rejects(sql.begin(async tx => {
      await tx`set local role nk_edit_call`;
      await tx`select set_config('novelkioku.verified_owner',${owner},true)`;
      const [changed] = await tx`select nk_edit.mutate('editVolume',${novelId},${volumeId},
        null,null,'Rollback',null,${rename.title},null) as status`;
      assert.equal(changed?.status,"edited");
      await assert.rejects(write(rename),{ message: "CATALOG_WRITE_UNAVAILABLE" });
      throw new Error("ROLLBACK_TEST");
    }), /ROLLBACK_TEST/);
    assert.equal(await write({ ...rename, expected: { title: rename.title } }),"unchanged");
    assert.equal(objectCalls(),baseline);
    console.log("CATALOG_WRITE_CREATE_CAS_LOCK_OK", JSON.stringify({ a:a.usage(), b:b.usage(),
      elapsedMs:Math.round(performance.now()-start) }));
  } catch (error) {
    await close();
    throw error;
  }
  return {
    close,
    async afterPublication() {
      const calls = objectCalls();
      const cipher = () => inspect(`SELECT md5(string_agg(to_jsonb(r)::text,',' ORDER BY revision))
        FROM nk_cipher.requests r WHERE owner_id='${owner}';
        SELECT md5(string_agg(to_jsonb(c)::text,',' ORDER BY revision))
        FROM nk_cipher.commits c WHERE owner_id='${owner}';`);
      const before = cipher();
      const change = { operation: "editChapter", novelId, volumeId, chapterId,
        expected: { title: chapter.title, sourceRef: null }, title: "Một a\u0306\u0301 🌙", sourceRef: "opaque/2" };
      assert.equal(await write({ ...change, sourceRef: "fixture-03" }),"conflict");
      assert.equal(await write({ ...change, volumeId: randomUUID() }),"missing");
      assert.equal(await write(change),"edited");
      assert.equal(await write({ ...change, expected: { title: change.title, sourceRef: null } }),"conflict");
      const page = await catalog.read(token,{ operation: "listChapters", novelId, volumeId });
      const first = page && "rows" in page && page.rows[0];
      assert.ok(first && "chapterId" in first && first.chapterId === chapterId && first.position === 1 &&
        first.title === change.title && first.sourceRef === change.sourceRef);
      const other = inspect(`SELECT novel_id FROM novels WHERE owner_id<>'${owner}' LIMIT 1`);
      assert.ok(isRevisionId(other));
      await exerciseOrder(auth,token,owner,other,writer,a,catalog);
      assert.equal(cipher(),before);
      console.log("CATALOG_ORDER_HISTORY_OK");
      assert.equal(objectCalls(),calls);
      console.log("CATALOG_WRITE_ENCRYPTED_HISTORY_ZERO_R2_OK",a.usage(),b.usage());
    },
  };
}
