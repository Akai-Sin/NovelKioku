# Phase 03.3 publication transactions

> **Accepted for development.** Development storage gates with separate provider evidence. [Related scope](phase-03-database-storage.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-038-acceptance-and-phase-03-development-closure--2026-12-12) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md)

[Migration 20261212105132](../../../supabase/migrations/20261212105132_durable_publication.sql) implements the three ChapterMetadataPort operations in one private function. The test binding in [check-publication.ts](../../../scripts/check-publication.ts) exercises ChapterService using synthetic bytes and a fixed authenticated test principal. No application route or hosted credential is wired to it.

## Trust and privileges

Only a trusted server may bind a verified UUID to the transaction-local setting `novelkioku.verified_owner` and assume `nk_publisher`. Neither a request field nor user-editable metadata establishes identity. The function takes no owner argument. The setting is writable by a database session, so it provides **no authentication**. Never grant the publisher role or unrestricted SQL to a client. No login receives that capability in this migration. A compromised publisher could impersonate an owner. Session verification, parameter binding and transaction-pool hygiene are prerequisites for future provider integration.

The publisher gets schema usage and execute only. The single SECURITY DEFINER routine runs as a separate NOLOGIN role without bypass RLS, superuser or schema creation privileges. The role may read the required chapter columns, advance the pointer, insert objects, history and requests, and update only request state and committed reference. No update or delete of committed history, no dynamic SQL, no public RPC, no client execute grants. Owner policies apply to reads and writes. Relations are qualified and search_path is pg_catalog, pg_temp. The deployment role needs role administration and temporary membership for ownership transfer. Failure to provision these in isolation blocks deployment. See [PostgreSQL function security](https://www.postgresql.org/docs/17/sql-createfunction.html) and [Supabase database functions](https://supabase.com/docs/guides/database/functions).

## Transaction protocol

- Read the head and object in one snapshot. A missing chapter returns SQL NULL. A missing head returns a chapter with a null current reference.
- Reserve under READ COMMITTED. Lock the owner-scoped chapter first, then the matching request. Check an existing fingerprint before checking a fresh base. A stale new base raises REVISION_CONFLICT without allocating anything. Identical retries return the stored state and key. Only a new request generates a UUID. V1 uses one v4 UUID for both identities and rejects incompatible historical restore-as-new references explicitly.
- Commit the reservation **before** conditional object creation and verified readback. Never hold a database lock during object I/O. Only the server may finish after verification. The database cannot prove an object exists.
- Finish takes locks in the same order. A stale pending request commits conflict. A current one atomically appends a linear revision, advances the pointer and marks the request committed. The integer ceiling raises REVISION_SEQUENCE_EXHAUSTED before insertion. Preserve the pending record and stop for a reviewed type migration. No wrapping, history rewriting or cleanup.
- On SQLSTATE 40001 or 40P01, roll back and retry the entire short transaction with the same identity, key and fingerprint under a bounded server retry policy. The function never loops. A lost commit response requires replay of that same key. Do not retry changed fingerprints or conflicts as fresh requests. See [PostgreSQL locking](https://www.postgresql.org/docs/17/explicit-locking.html).

## Verification and rollback

CI uses a disposable PostgreSQL 17.12 container and a separate unlinked Supabase stack. The test observes blocking through pg_blocking_pids before releasing the first transaction. Independent sessions cover duplicate reserve and finish, competing reservations, immutable replay, scope, injected failure before commit and discarded commit response. SQL fixtures verify effective grants and RLS. PostgREST checks private routes using anonymous and signed-in clients.

Run the existing CI workflow manually to reproduce all gates. Run PostgreSQL and Supabase integration on Ubuntu only per AGENTS.md. Historical Windows probes are no longer part of the execution procedure.

The old migration stays byte-identical. The test-only rollback removes the function, scoped grants, policies and roles before reversing the empty base schema. The Supabase rehearsal rolls back that removal inside a transaction without editing the ledger. For a populated deployment, suspend publication, preserve all records and use a separately reviewed forward migration. Never apply test rollback to hosted data.
