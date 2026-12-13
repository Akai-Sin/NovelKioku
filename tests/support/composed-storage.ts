import { bookmarkStore } from "../../src/infrastructure/postgres/bookmarks.ts";
import { progressStore } from "../../src/infrastructure/postgres/progress.ts";
import { createChapterReader } from "../../src/infrastructure/server.ts";
import { createCatalogOrganizer } from "../../src/infrastructure/postgres/catalog-order.ts";
import { createCatalogWriter } from "../../src/infrastructure/postgres/catalog-writer.ts";
import { createCatalogServer } from "../../src/infrastructure/postgres/catalog.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createChapterServer } from "./legacy-server.ts";
import type { AuthConfig } from "../../src/infrastructure/postgres/session.ts";
import { isRevisionId } from "../../src/modules/storage/revision-validation.ts";
import { checkLifecycle } from "./auth-lifecycle.ts";
import { checkRecovery } from "./postgres-recovery.ts";
import { measureStorage } from "./measure-storage.ts";
import { loopback, synthetic } from "./r2-loopback.ts";

interface Identity {
  id: string;
  token: string;
}

// Independent fixture setup and inspection in the disposable CLI stack only.
// No Auth tokens or content enter SQL. Suppress diagnostics containing login material.
export function inspect(statement: string) {
  try {
    return execFileSync("docker", [
      "exec", "-i", "supabase_db_nkverify", "psql", "-XqAt", "-v", "ON_ERROR_STOP=1",
      "-U", "supabase_admin", "-d", "postgres",
    ], {
      input: "SET search_path=novelkioku_private,pg_catalog;\n" + statement,
      stdio: "pipe", encoding: "utf8", timeout: 15000,
    }).trim();
  } catch {
    throw new Error("WORKFLOW_FIXTURE_SQL_FAILED");
  }
}

export async function checkWorkflow(auth: AuthConfig, a: Identity, b: Identity, guest: string, refresh: string) {
  assert.equal(auth.origin, "http://127.0.0.1:54321");
  assert.ok(isRevisionId(a.id) && isRevisionId(b.id) && a.id !== b.id);
  const chapter = randomUUID();
  const other = randomUUID();
  const sibling = randomUUID();
  const password = randomBytes(32).toString("hex");
  const database = { host: "127.0.0.1", port: 54322, database: "postgres", password };
  const scope = `owner_id='${a.id}' AND chapter_id='${chapter}'`;
  function history() {
    return inspect(`SELECT current_revision_id FROM chapters WHERE ${scope};
      SELECT revision_id FROM chapter_revisions WHERE ${scope} ORDER BY sequence_number;`);
  }
  const request = (key: "first" | "recover" | "race") =>
    inspect(`SELECT state, reserved_revision_id FROM publish_requests WHERE ${scope} AND request_id='${key}';`);

  inspect(`BEGIN;
    INSERT INTO novels(owner_id,novel_id,title)
      SELECT id,id,'Mẫu' FROM auth.users WHERE id IN ('${a.id}','${b.id}');
    INSERT INTO volumes(owner_id,novel_id,volume_id,position,title)
      SELECT id,id,id,1,'Tập' FROM auth.users WHERE id IN ('${a.id}','${b.id}');
    INSERT INTO chapters(owner_id,novel_id,volume_id,chapter_id,position,title) VALUES
      ('${a.id}','${a.id}','${a.id}','${chapter}',1,'Một'),
      ('${a.id}','${a.id}','${a.id}','${sibling}',2,'Khác'),
      ('${b.id}','${b.id}','${b.id}','${other}',1,'Hai');
    CREATE ROLE nk_server LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS PASSWORD '${password}';
    GRANT nk_publisher TO nk_server;
    COMMIT;`);
  try {
    const bucket = await loopback();
    try {
      const open = (admittedOwner: string) => createChapterServer({ auth, database, bucket: synthetic, admittedOwner });
      const connections = () => inspect("SELECT count(*) FROM pg_stat_activity WHERE usename='nk_server';");
      const snapshot = () => inspect(`SELECT chapter_id,current_revision_id FROM chapters
        WHERE chapter_id IN ('${chapter}','${other}','${sibling}') ORDER BY chapter_id;
        SELECT md5(string_agg(to_jsonb(p)::text,',' ORDER BY owner_id,chapter_id,request_id)) FROM publish_requests p;
        SELECT md5(string_agg(to_jsonb(r)::text,',' ORDER BY revision_id)) FROM chapter_revisions r;
        SELECT count(*) FROM chapter_revisions; SELECT count(*) FROM publish_requests;
        SELECT count(*) FROM chapter_objects;`);
      async function deny(token: string, target = chapter) {
        const before = snapshot();
        const calls = bucket.calls.length;
        // A new lazy pool with no connections must remain unused on both operations.
        const books=bookmarkStore({auth,admittedOwner:a.id,bookmarks:database});
        try {
          await assert.rejects(books.run(token,{ownerId:a.id,novelId:a.id,volumeId:a.id,chapterId:target,
            revisionId:randomUUID(),state:"published",byteLength:0,text:""},{op:"list"}),/BOOKMARK_UNAVAILABLE/);
          assert.equal(books.usage().attempts,0);
        } finally { await books.close(); }
        const progress=progressStore({auth,admittedOwner:a.id,progress:database});
        try {
          await assert.rejects(progress.run(token,{ownerId:a.id,novelId:a.id,volumeId:a.id,chapterId:target,
            revisionId:randomUUID(),state:"published",byteLength:0,text:""},null,null),/PROGRESS_UNAVAILABLE/);
          assert.equal(progress.usage().attempts,0);
        } finally { await progress.close(); }
        const cold = open(a.id);
        const ring=()=>({active:1,keys:[{id:1,raw:randomBytes(32)}]});
        const readOnly=createChapterReader({auth,database,bucket:synthetic,admittedOwner:a.id,
          encryption:{wrapping:ring(),fingerprints:ring()}});
        try {
          await assert.rejects(readOnly.read(token,{novelId:a.id,volumeId:a.id,chapterId:target}),/SESSION_REQUIRED/);
          assert.ok(!readOnly.usage().sql.attempts && !readOnly.usage().objects.getAttempts);
        } finally { await readOnly.close(); }
        const organizer = createCatalogOrganizer({ auth, admittedOwner: a.id,
          organizer: { ...database, password: randomBytes(32).toString("hex") } });
        const writer = createCatalogWriter({ auth, admittedOwner: a.id,
          writer: { ...database, password: randomBytes(32).toString("hex") } });
        const catalog = createCatalogServer({ auth, admittedOwner: a.id,
          reader: { ...database, password: randomBytes(32).toString("hex") } });
        try {
          assert.equal(connections(), "0");
          await assert.rejects(organizer.arrange(token, { operation: "ensureDefaultVolume",
            novelId: a.id, volumeId: a.id, entries: [] }), /SESSION_REQUIRED/);
          assert.deepEqual(organizer.usage(), { attempts: 0, calls: 0 });
          await assert.rejects(writer.write(token, { operation: "createNovel", novelId: a.id,
            title: "Thử", sourceRef: null }), /SESSION_REQUIRED/);
          assert.deepEqual(writer.usage(), { attempts: 0, calls: 0 });
          await assert.rejects(catalog.read(token, { operation: "listNovels" }), /SESSION_REQUIRED/);
          assert.deepEqual(catalog.usage(), { attempts: 0, calls: 0, maxBytes: 0 });
          await assert.rejects(cold.read(token, target), /SESSION_REQUIRED/);
          await assert.rejects(cold.publish(token, target, null, "Thử", "deny"), /SESSION_REQUIRED/);
          assert.equal(connections(), "0");
          assert.equal(bucket.calls.length, calls);
          assert.equal(snapshot(), before);
        } finally {
          await Promise.all([cold.close(), catalog.close(), writer.close(), organizer.close()]);
        }
      }
      await deny(b.token, other);
      await deny(guest);
      await deny(a.token + "bad");
      console.log("AUTH_ADMISSION_NO_PRIVATE_IO_OK");
      const server = open(a.id);
      const peerServer = open(b.id);
      try {
        const text = "Đêm ở Đà Nẵng\r\n\nChữ ắ và a\u0306\u0301.\n";
        const publish = () => server.publish(a.token, chapter, null, text, "first");
        const first = await publish();
        assert.deepEqual(bucket.objects.get(first.objectKey), Buffer.from(text));
        assert.equal(await server.read(a.token, chapter), text);
        assert.equal(request("first"), "committed|" + first.id);
        const before = history();
        assert.equal(before, [first.id, first.id].join("\n"));

        const calls = bucket.calls.length;
        assert.deepEqual(await publish(), first);
        await assert.rejects(server.publish(a.token, chapter, null, text + "!", "first"), /IDEMPOTENCY_MISMATCH/);
        await assert.rejects(server.publish(a.token, chapter, null, text, "stale"), /REVISION_CONFLICT/);
        for (const [token, error] of [[a.token + "bad", /SESSION_REQUIRED/], [b.token, /SESSION_REQUIRED/]] as const) {
          await assert.rejects(server.read(token, chapter), error);
          await assert.rejects(server.publish(token, chapter, first.id, text, "blocked"), error);
        }
        await assert.rejects(peerServer.read(b.token, chapter), /CHAPTER_NOT_FOUND/);
        await assert.rejects(peerServer.publish(b.token, chapter, first.id, text, "blocked"), /CHAPTER_NOT_FOUND/);
        assert.equal(bucket.calls.length, calls);
        assert.equal(bucket.objects.size, 1);
        assert.equal(history(), before);
        assert.equal(inspect(`SELECT count(*) FROM publish_requests WHERE ${scope};`), "1");
        const peerText = "Dữ liệu riêng.\n";
        const peer = await peerServer.publish(b.token, other, null, peerText, "first");
        assert.notEqual(peer.objectKey, first.objectKey);
        assert.equal(await peerServer.read(b.token, other), peerText);
        assert.equal(await server.read(a.token, chapter), text);
        console.log("WORKFLOW_AUTH_SCOPE_UTF8_REPLAY_OK");

        const unchanged = snapshot();
        const initialCalls = bucket.calls.length;
        const bad = "invalid' OR '1'='1";
        await Promise.all([
          assert.rejects(server.read(a.token, other), { message: "CHAPTER_NOT_FOUND" }),
          assert.rejects(server.publish(a.token, other, peer.id, text, "first"), { message: "CHAPTER_NOT_FOUND" }),
          assert.rejects(server.publish(a.token, chapter, peer.id, text, "foreign"), { message: "REVISION_CONFLICT" }),
          assert.rejects(server.publish(a.token, sibling, first.id, text, "first"), { message: "REVISION_CONFLICT" }),
          assert.rejects(server.read(a.token, bad), { message: "ACCESS_DENIED" }),
          assert.rejects(server.publish(a.token, chapter, bad, text, "invalid"), { message: "INVALID_STORAGE_METADATA" }),
          assert.rejects(server.publish(a.token, chapter, first.id, text, bad), { message: "INVALID_REQUEST_ID" }),
          assert.rejects(peerServer.publish(b.token, other, null, text, "first"), { message: "IDEMPOTENCY_MISMATCH" }),
        ]);
        assert.equal(snapshot(), unchanged);
        assert.equal(bucket.calls.length, initialCalls);
        console.log("AUTHZ_SERVER_SCOPE_OK");

        const next = text + "Bản sau.\n";
        const retry = () => server.publish(a.token, chapter, first.id, next, "recover");
        bucket.state.fault = "tamper";
        await assert.rejects(retry(), /CONTENT_INTEGRITY/);
        assert.equal(history(), before);
        const [state, reserved] = request("recover").split("|");
        assert.equal(state, "pending");
        assert.ok(isRevisionId(reserved));
        assert.deepEqual(bucket.objects.get("revisions/" + reserved), Buffer.from(next));
        bucket.state.fault = "";
        assert.equal(await server.read(a.token, chapter), text);
        const count = bucket.calls.length;
        const recovered = await retry();
        assert.equal(recovered.id, reserved);
        assert.deepEqual(await retry(), recovered);
        assert.deepEqual(bucket.calls.slice(count), ["PUT", "GET", "GET"]);
        assert.equal(request("recover"), "committed|" + reserved);
        assert.equal(bucket.objects.size, 3);
        assert.equal(history(), [reserved, first.id, reserved].join("\n"));
        assert.equal(await server.read(a.token, chapter), next);
        console.log("WORKFLOW_PENDING_RECOVERY_OK");

        // Leave a pending reservation, then advance its base before finalization.
        const loser = () => server.publish(a.token, chapter, reserved, text, "race");
        bucket.state.fault = "missing";
        await assert.rejects(loser(), /CONTENT_INTEGRITY/);
        bucket.state.fault = "";
        const pending = request("race");
        assert.match(pending, /^pending\|/);
        const winner = await server.publish(a.token, chapter, reserved, peerText, "winner");
        await assert.rejects(loser(), /REVISION_CONFLICT/);
        assert.equal(request("race"), pending.replace("pending|", "conflict|"));
        const terminal = bucket.calls.length;
        await assert.rejects(loser(), /REVISION_CONFLICT/);
        assert.equal(bucket.calls.length, terminal);
        assert.equal(history(), [winner.id, first.id, reserved, winner.id].join("\n"));
        assert.equal(await server.read(a.token, chapter), peerText);
        assert.equal(inspect("SELECT count(*) FROM pg_stat_activity WHERE usename='nk_server' AND state='idle';"), "2");
        console.log("WORKFLOW_TERMINAL_CONFLICT_OK");
        await measureStorage(inspect, server, bucket, a);
        await checkRecovery(inspect, peerServer, bucket, b, other, peer, peerText, first);
      } finally {
        await Promise.all([server.close(), peerServer.close()]);
      }
      await deny(b.token, other);
      await checkLifecycle(auth, a.token, refresh, deny, async token => {
        const renewed = open(a.id);
        try {
          assert.equal(await renewed.read(token, chapter), "Dữ liệu riêng.\n");
        } finally {
          await renewed.close();
        }
      });
      console.log("BOOKMARK_DENIED_ZERO_IO_OK");
      console.log("PROGRESS_DENIED_ZERO_IO_OK");
      console.log("CHAPTER_LIVE_DENIALS_ZERO_IO_OK");
      console.log("CATALOG_LIVE_DENIALS_ZERO_IO_OK");
      console.log("CATALOG_WRITE_LIVE_DENIALS_ZERO_IO_OK");
      console.log("CATALOG_ORDER_LIVE_DENIALS_ZERO_IO_OK");
    } finally {
      bucket.close();
    }
  } finally {
    inspect("DROP ROLE nk_server;");
  }
}
