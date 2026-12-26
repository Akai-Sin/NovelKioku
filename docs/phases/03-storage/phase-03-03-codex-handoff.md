# Phase 03.3 — Codex handoff: durable publication transactions

> **Historical handoff.** Development storage gates with separate provider evidence. [Related scope](phase-03-database-storage.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-038-acceptance-and-phase-03-development-closure--2026-12-12) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md) Earlier execution authority has expired.

Status: completed at isolated metadata scope. [CI 48965776210](https://github.com/Akai-Sin/NovelKioku/actions/runs/48965776210) verified ba29331. See [publication protocol](phase-03-publication.md) and [acceptance evidence](phase-03-database-storage.md). Phase 03 is 3/8 (37.5%), the weighted checklist is 15.75% and formal acceptance is 2/12 (12%). The original handoff follows for traceability. No hosted deployment or 03.4 work.

## Resume point

- Read AGENTS.md, PROJECT_STATUS.md, docs/phases/03-storage/phase-03-database-storage.md, docs/phases/03-storage/phase-03-metadata-model.md and the initial migration.
- Reconcile the latest HEAD, CI and any local uncommitted work; do not overwrite concurrent changes. Wait for the existing CI to finish before another push. Work on main before official release.
- Preserve initial migration 20261212100105_initial_metadata.sql and its SHA-256 b684e4b288be1c7119bcdc2646596073eed19b79e61ffaf535b06032fef363ef. Use the CLI to generate a new migration if needed. Never invent a migration timestamp.
- Use PostgreSQL 17.12 for development and isolated Supabase compatibility tests, matching .postgres-version. Check actual local versions and CLI help. Only disposable, unlinked test databases and synthetic Vietnamese data; do not connect to hosted production or change billing.

## Implementation target

Implement the durable metadata operations corresponding to ChapterMetadataPort in src/modules/storage/contracts.ts and the workflow in chapter-service.ts. First review the trust boundary and database role model; preserve private schema and deny direct table writes to client/API roles. Do not solve permission problems by giving broad grants or adding unreviewed SECURITY DEFINER functions. Any callable function requires reviewed ownership verification, tightly scoped privileges, safe search_path, explicit execute grants/revocations, and unauthorized-call tests. No user-supplied owner ID as proof of identity. Production session integration remains subject to later phases.

Reserve atomically within owner/chapter scope: compare the persisted request fingerprint (expected base, digest, byte length, format) for retries; return original reservation or terminal result without generating new object references. For new requests compare the current head, persist immutable reference/reservation before object write. Finalize atomically using a consistent lock order: compare expected head, append one committed revision with valid linear parent/ordinal, update head and request outcome together; stale pending requests must resolve to conflict. Do not hold SQL transactions open during object I/O. Actual R2 adapter and readback evidence remain 03.4. Resolve the prototype RevisionRef assumption that revision ID equals object ID explicitly; avoid silent incompatible mapping. Preserve prior committed history and request replay records; do not add automatic deletion. Review how integer sequence exhaustion and transaction retry errors are handled.

## Evidence required before acceptance

1. Real concurrent PostgreSQL transactions: distinct request IDs from the same base; exactly one successful head advance, durable conflict for the losing reservation; no duplicate revisions or lost updates.
2. Concurrent duplicate request ID and identical payload; replay pending and committed outcomes, including replay after a later head change. Changed expected base, digest, length or format under the same request ID is rejected.
3. Cross-owner/chapter requests and unauthorized direct table or function calls rejected; positive authorized paths demonstrated in the isolated test environment. No user-editable metadata trusted.
4. Inject failure after changes but before commit, verify pointer/history/request rollback; simulate lost response after commit, verify retry returns the original result. Keep request scope and immutable history.
5. Validate fresh migration and replay/rollback compatibility in disposable PostgreSQL 18 and Supabase 17 stack; update test harness expectations for new migrations/routines without weakening existing denial, checksum, RLS, API and advisor checks. Keep conditional CI selection robust for changed database paths. Preserve strict TS, frozen lockfile, benchmark, low audit, build and smoke. No production data, credentials or paid resources.

Record actual local command results and CI results in PROJECT_STATUS.md. Update acceptance evidence and progress only when all 03.3 requirements are verified. Synchronize project rule changes in AGENTS.md. Do not proceed into 03.4 or apply migrations to hosted production under this handoff.
