import assert from "node:assert/strict";
import type { Sql, TransactionSql } from "postgres";

// Use the actual application login. SET ROLE from a fixture administrator would
// retain its session_user and would not prove that role changes are forbidden.
export async function checkLogin(pool: Sql, owner: string) {
  const denied: ((tx: TransactionSql) => Promise<unknown>)[] = [
    tx => tx`select owner_id from novelkioku_private.chapters limit 0`,
    tx => tx`update novelkioku_private.chapters set current_revision_id=null where false`,
    tx => tx`insert into novelkioku_private.novels default values`,
    tx => tx`delete from novelkioku_private.publish_requests where false`,
    tx => tx`select id from auth.sessions limit 0`,
    tx => tx`set local role nk_publication_executor`,
    tx => tx`alter role nk_publication_executor nologin`,
    tx => tx`create schema nk_forbidden`,
    tx => tx`create table novelkioku_private.nk_forbidden(id integer)`,
    tx => tx`alter schema novelkioku_private rename to nk_forbidden`,
    tx => tx`alter function novelkioku_private.publication(text,uuid,text,uuid,text,integer,text) security definer`,
  ];
  for (const publisher of [false, true]) {
    for (const attempt of denied) {
      await assert.rejects(pool.begin(async tx => {
        if (publisher) await tx`set local role nk_publisher`;
        await attempt(tx);
        throw new Error("UNEXPECTED_ROLE_PERMISSION");
      }), { code: "42501" });
    }
  }
  await assert.rejects(pool.begin(async tx => {
    await tx`select set_config('novelkioku.verified_owner', ${owner}, true)`;
    await tx`select novelkioku_private.publication('head',null)`;
    throw new Error("SETTING_GRANTED_ACCESS");
  }), { code: "42501" });
  await assert.rejects(pool.begin(async tx => {
    await tx`set local role nk_publisher`;
    await tx`select novelkioku_private.publication('head',null)`;
    throw new Error("MISSING_OWNER_ACCEPTED");
  }), { code: "42501", message: "IDENTITY_REQUIRED" });
  await assert.rejects(pool.begin(async tx => {
    await tx`set local role nk_publisher`;
    await tx`select set_config('novelkioku.verified_owner','malformed',true)`;
    await tx`select novelkioku_private.publication('head',null)`;
    throw new Error("INVALID_OWNER_ACCEPTED");
  }), { code: "22P02" });
  console.log("AUTHZ_LOGIN_DENIALS_OK");
}
