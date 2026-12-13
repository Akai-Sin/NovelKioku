import { verifyShelf } from "./verify-shelf.ts";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createCatalogServer } from "../../src/infrastructure/server.ts";
import { createCatalogPool, createPool } from "../../src/infrastructure/postgres/pool.ts";
import type { AuthConfig } from "../../src/infrastructure/postgres/session.ts";
import { check, type Catalog } from "./catalog.ts";
import { target } from "./operator.ts";

// Run only after the independent restore and encrypted publication checks.
export async function verifyCatalog(auth: AuthConfig, token: string, owner: string,
  restored: Catalog, publisherPassword: string) {
  const start = performance.now();
  const reader = { host: "127.0.0.1", port: 54322, database: "postgres", password: randomBytes(32).toString("hex") };
  const catalog = createCatalogServer({ auth, reader, admittedOwner: owner });
  const sql = createCatalogPool(reader);
  const publisher = createPool({ ...reader, password: publisherPassword });
  target(`BEGIN; CREATE ROLE nk_reader LOGIN NOINHERIT PASSWORD '${reader.password}';
    GRANT nk_catalog_call TO nk_reader WITH INHERIT FALSE, SET TRUE; COMMIT;`);
  try {
    const denied = { code: "42501" };
    await assert.rejects(sql`set role nk_catalog_owner`, denied);
    await assert.rejects(sql`set role nk_publisher`, denied);
    await assert.rejects(sql`set role postgres`, denied);
    await assert.rejects(sql`select * from novelkioku_private.novels limit 1`, denied);
    await assert.rejects(sql`select * from nk_cipher.requests limit 1`, denied);
    await assert.rejects(sql`select nk_catalog.read_page('listNovels',null,null,1,null,null)`, denied);
    await assert.rejects(sql.begin(async tx => {
      await tx`set local role nk_catalog_call`;
      await tx`select nk_cipher.publish('head',gen_random_uuid(),null,null,null,null,null,null,null)`;
    }), denied);
    await assert.rejects(publisher`set role nk_catalog_call`, denied);
    await assert.rejects(publisher.begin(async tx => {
      await tx`set local role nk_publisher`;
      await tx`select nk_catalog.read_page('listNovels',null,null,1,null,null)`;
    }), denied);
    for (const bearer of [auth.apiKey, token]) {
      const response = await fetch(auth.origin + "/rest/v1/rpc/read_page?op=listNovels", {
        headers: { apikey: auth.apiKey, Authorization: "Bearer " + bearer, "Accept-Profile": "nk_catalog" },
        signal: AbortSignal.timeout(5000), redirect: "error",
      });
      check(response.status === 406);
    }
    const read = (q: unknown) => catalog.read(token, q);
    const novels = { operation: "listNovels" };
    const get = { operation: "getNovel", novelId: owner };
    const volumes = { operation: "listVolumes", novelId: owner };
    const chapters = { operation: "listChapters", novelId: owner, volumeId: owner };
    await assert.rejects(read({ ...chapters, cursor: { ...chapters, volumeId: randomUUID(), after: 1 } }),
      /INVALID_CATALOG_REQUEST/);
    check(catalog.usage().attempts === 0);
    const [book, list, parts, contents] = await Promise.all([read(get), read(novels), read(volumes), read(chapters)]);
    check(book && "title" in book && book.title === restored.novels.find(n => n.novel_id === owner)?.title && book.novelId === owner);
    check(list && "rows" in list && list.rows.length === 3 && list.rows.some(r => r.novelId === owner && r.title === book.title));
    check(parts && "rows" in parts && parts.rows.length === 2 && parts.rows.every((row,i) =>
      "volumeId" in row && row.position === (i ? 2147483647 : 1) && restored.volumes.some(v =>
        v.novel_id === owner && v.volume_id === row.volumeId && v.title === row.title && v.position === row.position)));
    check(contents && "rows" in contents && contents.rows.length === 3 && contents.rows.every((row,i) =>
      "chapterId" in row && row.position === [1,3,2147483647][i] && restored.chapters.some(c =>
        c.chapter_id === row.chapterId && c.position === row.position && c.title === row.title && c.source_ref === row.sourceRef)));
    check(catalog.usage().calls === 4);
    console.log("CATALOG_LOGIN_RESTORED_OK", catalog.usage());

    // Separate post-restore disposable data. No change to the captured generation.
    const foreign = randomUUID(), empty = randomUUID(), batch = randomUUID();
    target(`BEGIN; SET LOCAL search_path=novelkioku_private,pg_catalog;
      INSERT INTO auth.users(id) VALUES ('${foreign}');
      INSERT INTO novels(owner_id,novel_id,title) VALUES
        ('${foreign}','${foreign}','Khác'),('${foreign}','${owner}','Khác'),
        ('${owner}','${empty}','Trống'),('${owner}','${batch}','Đêm 🌙');
      INSERT INTO volumes(owner_id,novel_id,volume_id,position,title) VALUES
        ('${foreign}','${owner}','${foreign}',2,'Khác'),('${owner}','${owner}','${empty}',2,'Trống'),
        ('${owner}','${batch}','${batch}',1,'Tập');
      INSERT INTO chapters(owner_id,novel_id,volume_id,chapter_id,position,title,source_ref)
        SELECT '${owner}','${batch}','${batch}',gen_random_uuid(),i,'Đêm 🌙',NULL FROM generate_series(1,52) i;
      COMMIT;`);
    for (const id of [foreign, randomUUID()]) {
      check(await read({ ...get, novelId: id }) === null);
      check(await read({ ...volumes, novelId: id }) === null);
      check(await read({ ...chapters, volumeId: id }) === null);
    }
    check(await read({ ...chapters, novelId: batch }) === null);
    for (const q of [{ ...volumes, novelId: empty }, { ...chapters, volumeId: empty }]) {
      const page = await read(q);
      check(page && "rows" in page && !page.rows.length && page.next === null);
    }
    for (const q of [novels, volumes]) {
      const first = await read({ ...q, pageSize: 1 });
      check(first && "rows" in first && first.rows.length === 1 && first.next);
      const rest = await read({ ...q, cursor: first.next });
      check(rest && "rows" in rest && rest.rows.length === (q === novels ? 4 : 2) && !rest.next);
    }
    const q = { ...chapters, novelId: batch, volumeId: batch, pageSize: 50 };
    const first = await read(q);
    check(first && "rows" in first && first.rows.length === 50 && first.next?.after === 50);
    const tail = await read({ ...q, cursor: first.next });
    check(tail && "rows" in tail && tail.rows.length === 2 && !tail.next && tail.rows[1]?.title === "Đêm 🌙");
    await verifyShelf({auth,admittedOwner:owner,reader},token,restored);
    target(`UPDATE novelkioku_private.chapters SET title=repeat(chr(1),512),
      source_ref=repeat(chr(1),2046)||lpad(position::text,2,'0')
      WHERE owner_id='${owner}' AND novel_id='${batch}';`);
    const escaped = await read({ ...q, pageSize: 32 });
    check(escaped && "rows" in escaped && escaped.rows.length === 32 && catalog.usage().maxBytes === 514591);
    await assert.rejects(read({ ...q, pageSize: 33 }), { message: "CATALOG_UNAVAILABLE" });
    check(await read(get));
    const usage = catalog.usage();
    check(usage.calls === 22 && usage.attempts === usage.calls);
    console.log("CATALOG_PAGING_RESET_OK", JSON.stringify({ ...usage, dataRow: usage.maxBytes+11,
      elapsedMs: Math.round(performance.now()-start) }));
  } finally {
    await Promise.all([sql.end(), publisher.end(), catalog.close()]);
    target("DROP ROLE nk_reader;");
  }
}
