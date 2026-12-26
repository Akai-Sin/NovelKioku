# Phase 04.3 — authorization and least privilege

> **Accepted for development.** Isolated archive security and recovery. [Related scope](phase-04-security-encryption.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-048--final-regression-results) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md) Earlier runtime descriptions apply only to this isolated scope.

## Scope and trust

The sole private application boundary is the [admitted server](phase-04-admission.md). Resolve owner from live Auth on each operation. Bind that verified ID in a short transaction on the restricted connection. R2 receives only canonical immutable references following an authorized metadata operation. No private browser or catalog endpoint exists. Inspect the [Supabase security guidance](https://supabase.com/docs/guides/database/secure-data), [roles](https://supabase.com/docs/guides/database/postgres/roles) and [production checklist](https://supabase.com/docs/guides/platform/going-into-prod) again before deployment. Hosted grants, TLS connectivity, Auth settings and credentials remain unverified.

| Principal | Intended effective private access |
| --- | --- |
| anon, authenticated, service_role, authenticator, unrelated login | No schema usage, table or column privileges, or publication execution, even with an owner setting. The provider service role can bypass RLS elsewhere. Never supply it to the app. |
| nk_server | Dedicated LOGIN, NOINHERIT. Can SET ROLE nk_publisher without admin option. No direct private grants. |
| nk_publisher | NOLOGIN. Schema USAGE and EXECUTE on publication only. Cannot delegate, assume the executor or access relations directly. |
| nk_publication_executor | NOLOGIN, NOBYPASSRLS, no memberships. Owns publication, not the schema or tables. No DDL grants on the application schema or deletion rights. |
| Fixture administrators | Create isolated roles, observe data and apply migrations. No runtime or backup authorization inferred. |

The executor can read only owner_id, chapter_id and current_revision_id on chapters and update the head. It can select and insert chapter_objects, chapter_revisions and publish_requests, updating only state and committed_revision_id on requests. Each has one owner policy. [PostgreSQL applies USING to new rows](https://www.postgresql.org/docs/17/sql-createpolicy.html) when ALL omits WITH CHECK. Privileges and RLS are separate checks. Novels, volumes, draft_objects, drafts, cover_objects, reading_progress and bookmarks have no executor access or permissive policies.

Keep the single [SECURITY DEFINER function](https://supabase.com/docs/guides/database/functions) to avoid granting arbitrary writes to the caller. It has fixed pg_catalog, pg_temp search order, qualified application relations and static operations. Function ownership carries inherent power to change that function. Never allow an application principal to assume its owner. The login can choose a valid owner setting after assuming the publisher role. Compromise of that trusted credential permits impersonation and cannot be contained by this setting or by RLS alone. No client SQL or client-chosen context. Treat compromise as a private-data incident.

## How to verify

Both Ubuntu PostgreSQL and Supabase runs inventory all eleven relations, policy shape, function signature and owner, search path, role attributes, memberships and effective privileges including PUBLIC and inherited access. A rollback-only probe observes defaults for newly created objects under the test creator. In particular PostgreSQL normally gives PUBLIC function execution. Never rely on schema isolation alone. Revoke defaults and review effective ACLs for each new object and each actual creator in the same migration transaction. Public built-ins, database CONNECT and TEMPORARY may remain available. Temporary object creation is distinct from permanent application DDL. No blanket provider privilege changes.

The real disposable login separately checks denied role changes, DDL, direct CRUD, Auth session access and missing or malformed context in transactions that always roll back. The synthetic server tests compare independent SQL snapshots and signed request counts. Concurrent operations share the single-connection pool and verify cleanup after errors. The existing Auth admission, API non-exposure, replay, measurement and recovery gates remain required.

## Future Novel Library contract

Require the same live admission before any catalog operation. Never accept an owner, SQL fragment or object path. Provide small, explicitly granted server operations with bounded pagination and deterministic ordering. Scope every lookup, join, cursor and uniqueness check to the owner. Verify novel → volume → chapter ancestry, cover and draft ownership, and revision membership for progress and bookmarks. Validate position, expected version and all cross-references transactionally. Return indistinguishable absence for foreign and missing targets. No object I/O until authorization succeeds. Add separate capability and negative tests before any CRUD. Do not extend publisher privileges as a shortcut.

## Credential operations

1. Separate disposable, preview, production and backup resources. CI and builds use synthetic inputs only. Never place private settings in NEXT_PUBLIC variables, cache keys, source, artifacts, telemetry or error bodies. Limit preview access to disposable resources. Static imports and browser chunk scans are defense in depth.
2. Provision nk_server outside migrations with a generated unique password in a server secret store. Verify exact membership and effective permissions before enabling traffic. Use the direct db.<project>.supabase.co hostname corresponding to the Auth origin, certificate and hostname verification, and the project's publishable Auth key. Only literal IPv4 loopback is plaintext for tests. No pooler, custom host, service-role or admin fallback. Check network reachability and certificate chain in a separately authorized environment.
3. Issue [bucket-scoped R2 credentials](https://developers.cloudflare.com/r2/api/tokens/) only for the required private environment. Separate backup and application principals. Object Read & Write can include deletion, so immutable application behavior is not a provider-side deletion barrier. Keep independent recovery copies inaccessible to the app. Never use account administration credentials for signed content requests.
4. Rotate under a maintenance fence. Validate replacements with isolated synthetic checks, update every runtime secret, drain pools, restart instances and revoke old credentials. On suspected compromise disable the login, revoke membership and R2 keys, terminate old sessions, invalidate affected app sessions and investigate access before re-enabling. Verify both denial of retired credentials and correct new access. Do not log keys or put passwords in shell arguments. These are operator steps for future authorized deployment only.
