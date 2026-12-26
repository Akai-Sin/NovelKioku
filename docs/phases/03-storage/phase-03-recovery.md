# Phase 03.8 — recovery compatibility

> **Accepted for development.** Development storage gates with separate provider evidence. [Related scope](phase-03-database-storage.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-038-acceptance-and-phase-03-development-closure--2026-12-12) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md)

## What the integration gate proves

The existing disposable Supabase 17.12 job runs the [PostgreSQL probe](../../../tests/support/postgres-recovery.ts) after the measurement batches. Its fixture administrator selects only bounded metadata within the temporary CLI container. No application login gains export privileges. Administrative observation demonstrates data consistency only. Production authorization for backup, export and restore remains unimplemented.

One owner has a populated chapter and an empty chapter. Another has unrelated history. The reader selects chapters and left joins committed history and objects by owner and chapter. It orders by chapter UUID and revision sequence. A 65th row rejects the whole fixture instead of silently truncating it. One read-only REPEATABLE READ transaction reads the rows twice. After the first complete result, the server commits a new publication on a separate restricted connection. The second read must match the old result. A new session must see the new head and both revisions. A separate query checks head, ordered IDs and request states. Pending and conflicting uploads do not become committed revisions.

Verification runs after closing the snapshot. Match the portable UTF-8 JSON projection against the trusted owner-scoped result before object access. A different valid UUID and matching key can pass structural validation alone. The test rejects substitutions, omissions, duplicate IDs, invalid paths and excessive workloads before GET. Signed loopback GETs verify retained historical and current objects, exact lengths, hashes and UTF-8. Missing, changed or truncated bytes fail. Production code must retain referenced immutable versions throughout capture and verification, with deletion fenced against in-flight snapshots.

## Compatibility envelope

V1 is plaintext metadata for this append-only fixture. It carries version, chapter IDs, heads and ordered references with revision ID, derived key, length, format and SHA-256. The fixture verifies sequence and parent before dropping those columns. It assumes the head is the final revision and one object per revision. Fail closed on incompatible object reuse or a nonmatching head. V1 cannot authenticate an owner, prove completeness independently, recover the catalog or rebuild the entire application.

A future complete format needs authenticated owner and library binding, schema and migration versions, snapshot generation and time, counts, a complete object inventory and authenticated encryption metadata. Include novel and volume identities, hierarchy, positions, Vietnamese titles, allowed provenance, chapters, drafts, covers, progress, bookmarks, timestamps, explicit parent and sequence, separate object IDs and current pointers. Preserve idempotency keys, fingerprints, pending and terminal outcomes in a separate recovery ledger. Reconcile unfinished operations without publishing them automatically. Exclude source-language bodies, credentials and raw session tokens.

## Isolated staging and rollback plan

1. Create an independent empty target behind a write fence. Keep the original database and object namespace intact. Authenticate the operator, destination, owner mapping, backup generation and encrypted inventory before trusting any manifest paths. Reject unknown versions or missing keys.
2. Apply the reviewed migrations to staging. Enforce item, byte, read and retry limits before and during decryption. Resolve opaque keys only within the approved namespace. Write immutable objects conditionally and verify every staged byte independently.
3. Load catalog and history in dependency order, then heads and user state. Check uniqueness, foreign keys, ordered lineage, object inventory, pending reconciliation, role grants and cross-owner denial. Independently regenerate the projection, compare counts and hashes, and read representative Vietnamese text through an authorized session.
4. On any failure, roll back the staging transaction, quarantine the new namespace and retain the old generation. Remove only independently identified staging objects after reference checks and approval. Never erase the source to make a retry succeed.
5. Only after independent verification and approval, switch the database and object generation together under the fence. Recheck access, counts and readback before reopening writes. On failure restore the previous generation under the same fence. Reconcile any intervening writes before a later rollback.

This is a plan. No production cutover, complete encrypted archive or independent clean restore is claimed. The security and real-content readiness gates remain open.
