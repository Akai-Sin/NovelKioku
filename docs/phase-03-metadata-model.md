# Phase 03.1 — PostgreSQL metadata model (draft)

Status: initial design, not an executable verified migration. Review [core SQL draft](schema/phase-03-core-draft.sql) and [Phase 03 checklist](phase-03-database-storage.md). Supabase CLI, PostgreSQL and Docker are unavailable in the current authoring environment; no migration generation, SQL execution or live provider change was performed. The draft deliberately lives outside supabase/migrations. Generate the real migration using the verified local CLI and test in an isolated Supabase environment before approval.

## Core model

| Relation | Responsibility / invariants |
| --- | --- |
| novels | Authenticated owner, stable novel UUID, title and optional opaque provenance; unique source reference per owner when present |
| volumes | Ordered logical groups within a novel, including one logical volume for novels without named volumes; owner/novel-scoped key and unique positive position |
| chapters | Owner-scoped UUID; novel/volume-scoped ordering; optional per-novel provenance; nullable pointer to a committed revision in the same chapter |
| chapter_objects | Immutable content reference only, owner/chapter scope, globally unique object ID/key, size/digest/format; no content bodies |
| chapter_revisions | Committed history, scoped object and parent references, positive unique sequence per chapter; current pointer targets this relation |
| publish_requests | Durable owner/chapter/request identity, expected base, reserved revision and immutable object; pending/committed/conflict with conditional committed reference |

Use application-generated stable UUIDs; DB UUID representation is canonical on read. The draft preserves Phase 02's plaintext reference format for synthetic data. Fresh publications can use the same UUID for object and first revision. The production model separates them so a later restore-as-new revision can reference an existing object; this requires an explicit versioned contract change because the current Phase 02 RevisionRef assumes object key derives from revision ID. Do not silently map an incompatible reference to that contract. Phase 04 must specify encrypted object envelope metadata and separate ciphertext size limits before real content. The SQL constraints do not authenticate the content or prove object existence.

The TypeScript draft ChapterCatalogMetadata projection checks canonical UUIDs, expected owner, positive PostgreSQL integer position, bounded well-formed Unicode title/provenance and exact metadata-only fields. It preserves title bytes without normalization. The TypeScript input checks reject all-whitespace and invalid Unicode/NUL more strictly than the draft SQL btrim predicate. SQL constraints enforce relationships and uniqueness; runtime validation is complementary, not RLS. This is a hand-authored domain projection, not generated Supabase database types.

## Remaining model sections before closing 03.1

- Draft records: owner/chapter/draft identity, expected base, monotonic version, immutable body reference and conflict retention. Review a distinct draft-object namespace and optimistic compare-and-swap; no plaintext in SQL.
- Cover references: owner/novel-scoped immutable asset records with media type, size, integrity metadata, verified image bounds; never reuse chapter-size/format assumptions.
- Reading progress and bookmarks: owner-scoped chapter/revision references, validated location format and update/version semantics; retain no excerpts. Define revision-change mapping before implementing the reader.
- Publication request retention and cleanup fencing: preserve request identity across retry horizon, pin referenced objects, reject stale IDs after restore; no automatic delete. Review source-reference canonicalization and duplicate detection before import. Define ordering moves as atomic operations; no negative/temporary invalid positions.
- Plan indexes against actual queries, including foreign-key lookups and per-owner listing; measure real PostgreSQL growth rather than assume capacity. Review volume/novel identity immutability and full cross-relation constraints. Add the remaining tables and complete rollback/reapply strategy before marking 03.1 verified.

## Transaction and access design

Reserve in one owner-scoped DB transaction: verify chapter/head, find request by composite key, compare expected base plus content identity (digest/bytes/format); if new, insert immutable object reference and reservation before R2 write. Conditional create/verify-identical and bounded readback happen outside SQL. Finalize in one DB transaction with chapter lock and reservation lookup; reject stale base or mark terminal conflict; otherwise insert revision, assign sequence, move head and mark request committed. Replay must return the persisted result. The draft's FK/CHECK/unique constraints are necessary but do not enforce immutable writes, parent-before-child sequencing, the required state machine, or transactional authorization by themselves; implement and test these in 03.2–03.3. Never permit arbitrary direct table writes to bypass publication logic. Test failure between updates, concurrent distinct and identical requests, owner/chapter scope, invalid state and replay after lost response. Keep historical content until safe reclamation is proven.

Keep internal tables in a dedicated non-exposed schema, explicitly revoke PUBLIC and API-role access and enable RLS. The draft intentionally has no grants or permissive policies and is not usable from app routes. Before integration, inspect actual project API exposure/default privileges and design least-privilege connection or reviewed RPCs and ownership enforcement. Do not assume service-role privileges enforce RLS. Authenticated identity is derived from verified session, never a client-provided owner or editable claims. Test cross-account access, direct writes, function grants and security advisor findings in the isolated environment. Supabase changed automatic Data API exposure defaults; do not rely on either old or new defaults.

## Migration and compatibility plan

1. Review full model, exact provider/DB version, auth/role prerequisites, access model and compatibility with Phase 02 references. Use the local Supabase CLI to generate the migration after checking its version/help; no fabricated migration history.
2. Build the migration and reverse dependency rollback on an isolated synthetic database. On a populated system do not use destructive down migrations; prefer forward compatibility or reviewed restore. Do not drop shared auth tables or schemas.
3. Verify fresh apply, rollback/reapply, constraints, API exposure, grants and negative RLS cases, then generate DB types and validate runtime adapters. Record real execution evidence in PROJECT_STATUS.md. Do not execute this design draft on the production project.
4. Before real data, complete Phase 03 integration, Phase 04 security/encryption and independent encrypted restore gates.

References reviewed: [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html), [Supabase Data API security](https://supabase.com/docs/guides/api/securing-your-api), [Supabase API exposure change](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically). No provider-version-specific implementation or current account state asserted.
