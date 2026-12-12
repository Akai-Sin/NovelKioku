import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createCatalogOrganizer, type createCatalogServer, type createCatalogWriter } from "../src/infrastructure/server.ts";
import { createOrderPool, createWriterPool, type DatabaseConfig } from "../src/infrastructure/postgres/pool.ts";
import type { AuthConfig } from "../src/infrastructure/postgres/session.ts";
import { inspect } from "../tests/support/composed-storage.ts";

export async function exerciseOrder(auth: AuthConfig, token: string, owner: string,
  foreign: string, writer: DatabaseConfig, edit: ReturnType<typeof createCatalogWriter>,
  reader: ReturnType<typeof createCatalogServer>) {
  const start = performance.now();
  const organizer = { ...writer, password: randomBytes(32).toString("hex") };
  inspect(`BEGIN; CREATE ROLE nk_organizer LOGIN NOINHERIT PASSWORD '${organizer.password}';
    GRANT nk_order_call TO nk_organizer WITH INHERIT FALSE, SET TRUE; COMMIT;`);
  const sql = createOrderPool(organizer), old = createWriterPool(writer);
  const open = () => createCatalogOrganizer({ auth, admittedOwner: owner, organizer });
  const a = open(), b = open();
  const arrange = (q: unknown) => a.arrange(token,q);
  const write = (q: unknown) => edit.write(token,q);
  const read = (q: unknown) => reader.read(token,q);
  const denied = { code:"42501" };
  try {
    await assert.rejects(sql`set role nk_order_owner`,denied);
    await assert.rejects(sql`set role nk_edit_call`,denied);
    await assert.rejects(sql`set role nk_catalog_call`,denied);
    await assert.rejects(sql`set role nk_publisher`,denied);
    await assert.rejects(old`set role nk_order_call`,denied);
    await assert.rejects(old.begin(async tx => {
      await tx`set local role nk_edit_call`;
      await tx`select nk_order.arrange(null,null,null,null)`;
    }),denied);
    await assert.rejects(sql`select nk_order.arrange(null,null,null,null)`,denied);
    await assert.rejects(sql.begin(async tx => {
      await tx`set local role nk_order_call`;
      await tx`update novelkioku_private.volumes set position=1 where false`;
    }),denied);
    for (const bearer of [auth.apiKey,token]) {
      const reply = await fetch(auth.origin+"/rest/v1/rpc/arrange", {
        method:"POST", headers:{ apikey:auth.apiKey, Authorization:"Bearer "+bearer,
          "Content-Profile":"nk_order", "Content-Type":"application/json" },
        body:"{}", redirect:"error", signal:AbortSignal.timeout(5000),
      });
      assert.equal(reply.status,406);
    }
    const novelId = randomUUID(), volumeId = randomUUID();
    const ensure = { operation:"ensureDefaultVolume", novelId, volumeId, entries:[] };
    await assert.rejects(arrange({ ...ensure, title:"Khác" }),/INVALID_CATALOG_ORDER/);
    await assert.rejects(a.arrange(token+"bad",ensure),/SESSION_REQUIRED/);
    assert.equal(a.usage().attempts,0);
    const max = 2147483647;
    const slot = (id: string, expected: number, position: number) => ({ id, expected, position });
    const volumes = { operation:"orderVolumes", novelId:owner, entries:[slot(owner,1,3)] };
    const chapters = { operation:"orderChapters", novelId:owner, volumeId:owner };
    for (const id of [foreign,randomUUID()]) {
      assert.equal(await arrange({ ...ensure, novelId:id }),"missing");
      assert.equal(await arrange({ ...volumes, novelId:id }),"missing");
      assert.equal(await arrange({ ...chapters, volumeId:id, entries:volumes.entries }),"missing");
    }
    assert.equal(await write({ operation:"createNovel", novelId, title:"Mặc định 🌙", sourceRef:null }),"created");
    assert.deepEqual((await Promise.all([arrange(ensure),b.arrange(token,ensure)])).sort(),["created","replayed"]);
    assert.equal(await arrange({ ...ensure,volumeId:randomUUID() }),"conflict");
    assert.equal(await arrange({ ...ensure,novelId:owner,volumeId:owner }),"conflict");
    const defaults = await read({ operation:"listVolumes",novelId });
    const single = defaults && "rows" in defaults && defaults.rows.length === 1 && defaults.rows[0];
    assert.ok(single && "volumeId" in single && single.volumeId === volumeId && single.position === 1 &&
      single.title === "Tập mặc định");

    const another = { operation:"createVolume",novelId:owner,volumeId:randomUUID(),position:2,title:"Tập hai" };
    // The old writer must wait behind an organizer even when inserting into a free slot.
    await sql.begin(async tx => {
      await tx`set local role nk_order_call`;
      await tx`select set_config('novelkioku.verified_owner',${owner},true)`;
      const [row] = await tx`select nk_order.arrange('orderVolumes',${owner},null,
        ${JSON.stringify([slot(owner,1,1)])}) as outcome`;
      assert.equal(row?.outcome,"unchanged");
      await Promise.all([
        assert.rejects(write(another),{ message:"CATALOG_WRITE_UNAVAILABLE" }),
        assert.rejects(arrange(volumes),{ message:"CATALOG_ORDER_UNAVAILABLE" }),
      ]);
    });
    const [ordered,created] = await Promise.all([arrange(volumes),write(another)]);
    assert.ok(ordered === "ordered" || ordered === "conflict");
    assert.equal(created,"created");
    const first = ordered === "ordered" ? 3 : 1;
    const input = [slot(owner,first,max),slot(another.volumeId,2,1)].sort((x,y)=>x.expected-y.expected);
    assert.equal(await arrange(volumes),"conflict");
    assert.equal(await arrange({ ...volumes, entries:input }),"ordered");
    const parts = await read({ operation:"listVolumes",novelId:owner });
    assert.ok(parts && "rows" in parts && parts.rows.length === 2 && parts.rows.every((r,i) =>
      "volumeId" in r && r.volumeId === (i ? owner : another.volumeId) && r.position === (i ? max : 1)));

    const list = { ...chapters, operation:"listChapters" };
    const before = await read(list);
    assert.ok(before && "rows" in before && before.rows.length === 3);
    const entries = before.rows.map(r => {
      assert.ok("chapterId" in r);
      return slot(r.chapterId,r.position,r.position === 1 ? max : r.position === 2 ? 1 : 3);
    });
    const change = { ...chapters,entries };
    assert.equal(await arrange({ ...change, entries:entries.slice(1) }),"conflict");
    assert.equal(await arrange({ ...change, volumeId:another.volumeId }),"conflict");
    assert.deepEqual((await Promise.all([arrange(change),b.arrange(token,change)])).sort(),["conflict","ordered"]);
    // Treat the acknowledgement as lost. Stale replay must not apply a second time.
    assert.equal(await arrange(change),"conflict");
    const after = await read(list);
    assert.ok(after && "rows" in after && after.rows.length === 3);
    const confirmed = after.rows.map(r => {
      assert.ok("chapterId" in r);
      const original = before.rows.find(c => "chapterId" in c && c.chapterId === r.chapterId);
      assert.ok(original && "chapterId" in original && original.title === r.title &&
        original.sourceRef === r.sourceRef && entries.find(e=>e.id===r.chapterId)?.position === r.position);
      return slot(r.chapterId,r.position,r.position);
    });
    assert.equal(await arrange({ ...change,entries:confirmed }),"unchanged");
    console.log("CATALOG_ORDER_LOCK_CAS_DEFAULT_OK",JSON.stringify({ a:a.usage(), b:b.usage(),
      elapsedMs:Math.round(performance.now()-start), requestBytes:Buffer.byteLength(JSON.stringify(change)) }));
  } finally {
    await Promise.all([sql.end(),old.end(),a.close(),b.close()]);
    inspect("DROP ROLE nk_organizer;");
  }
}
