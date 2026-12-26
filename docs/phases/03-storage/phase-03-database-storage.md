# Phase 03 — Database & Storage

> **Accepted for development.** Development storage gates with separate provider evidence. [Prior phase](../02-architecture/phase-02-system-architecture.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-038-acceptance-and-phase-03-development-closure--2026-12-12) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md)

See [current acceptance evidence](../../../PROJECT_STATUS.md) for verified milestones and open gates. Hosted archive integration remains open. The account extension has a [separate scope](../../policies/account-access.md). Follow [NovelKioku Development Plan](../../../ROADMAP.md), [Phase 02 acceptance](../02-architecture/phase-02-acceptance.md) and [architecture standard](../../architecture-standard.md). Preserve the private application, Vietnamese-translation-only scope, TypeScript-first implementation and zero recurring cloud charges (domain fees excluded).

## Execution and acceptance checklist

| Step | Deliverable | Required evidence |
| --- | --- | --- |
| 03.1 | Review PostgreSQL metadata model: owner, novel/catalog, volume/chapter ordering, revision lineage, current/draft pointers, cover references, bookmarks/progress and optional provenance; define publication request records and constraints | Schema review, migration files, typed contracts and documented compatibility/rollback strategy; no chapter bodies in SQL |
| 03.2 | Reproducible migrations, relational constraints and ownership rules in an isolated test database | Fresh migration and rollback/reapply tests; duplicate/foreign-key/pointer/invalid-state rejection; verify RLS and grants, no unauthorized direct table/RPC access |
| 03.3 | Durable publication transactions and idempotency | Real concurrent PostgreSQL requests from the same base, duplicate replay, changed payload rejection, rollback after updates, ambiguous commit response; scoped request identity and immutable history |
| 03.4 | Private object adapter | Real conditional create/readback, same-key different-byte rejection, bounded streaming, cancellation and deadlines, retry budgets, missing/tampered/truncated object and transport error tests; synthetic data only |
| 03.5 | Strict TypeScript server-only provider integration | Generated database types, runtime validation, scoped query contracts, secret isolation, no provider dependencies in domain modules; update boundary rules in the same reviewed change when genuine composition is needed |
| 03.6 | End-to-end synthetic storage workflow | Authorized test identity through metadata and private content ports; verified publish/read, exact Vietnamese UTF-8 round trip, stale updates/conflicts and failure recovery; no mock fallback in deployed app |
| 03.7 | Storage and quota measurement | Actual metadata/index growth and R2 bytes/operation counts, p50/p95 and retry overhead; published free allowances, available usage observations and bounded-operation policy (manual R2 billing verification not required), documented stop/defer behavior and no automatic paid upgrade |
| 03.8 | Recovery compatibility and final verification | Consistent snapshot/reference tests against actual schema; review portable format fields and isolated staging/rollback plan; both OS CI green, provider integration evidence documented, no real data; full encrypted clean restore still mandatory before real content |

## Order and restrictions

Start with the metadata model and constraints; derive migrations and generated TypeScript types after reviewing provider documentation and current versions. Keep owner-scoped keys and foreign references; compare-and-swap, history and request outcomes must commit atomically. Use explicit least-privilege grants and deny-by-default RLS on exposed tables; no user-editable ownership claims, no browser secrets, no privilege escalation to bypass policy errors. Review actual Data API exposure and function grants before using any RPC. Do not expose private object keys as authorization credentials. Separate metadata and content, and retain immutable references until safe cleanup can be proven.

Use only synthetic fixtures, a local or explicitly approved isolated test environment, and reviewed provider credentials. No production resource/schema changes, billable features or real data without explicit approval. CI remains read-only and secret-free. Provider-specific version/CLI commands, migration implementation, security policies, performance measurements and integration results must be verified before crediting the corresponding steps. Do not adopt SQLite as an application database; the prior adapter was test-only. Do not start real content import before Phase 04 security and the minimal independent encrypted recovery drill are verified.

The [publication protocol](phase-03-publication.md) and [private R2 adapter](phase-03-r2.md) are verified with synthetic fixtures. See the [server-only integration](phase-03-providers.md) and the latest verification in PROJECT_STATUS.md.

## 03.1 increment — 2026-12-12

Catalog tests verified in CI 48956876564. Expanded eleven-relation design uses the core SQL draft followed by the [extension draft](../../schema/phase-03-extension-draft.sql). Added revision-bound locator contract and six synthetic tests; see [metadata model](phase-03-metadata-model.md). No generated migration, SQL execution or live provider integration yet. Next: verify CI and prepare isolated PostgreSQL migration, constraint and rollback/reapply checks. 0/8 verified.

## Isolated PostgreSQL draft validation gate

The existing Linux quality job now invokes scripts/check-postgres-drafts.sh against a fresh runner-local PostgreSQL cluster. Minimal test-only auth.users and role fixtures are defined in tests/sql/schema-test-bootstrap.sql. Core and extension drafts are applied, checked using tests/sql/schema-draft-checks.sql, and explicitly reversed using tests/sql/schema-draft-rollback.sql; repeat twice. The runner has no remote project credentials. No changes to real auth, provider resources or data. SQLSTATE, default-deny grants/RLS and rollback assertions are pending CI. This is draft validation only, not a generated Supabase migration or full 03.2 acceptance. See PROJECT_STATUS.md for verified evidence.

## Verified draft baseline and constraint refinement — 2026-12-12

CI 48958687829 verified both isolated PostgreSQL 18.7 draft apply/check/rollback cycles. Refine the indexed provenance UTF-8 byte limit and linear revision predecessor FK; add one TypeScript test and four negative SQLSTATE assertions (20 expected per cycle), positive boundary writes and valid history fixtures. New CI pending. The migration generation and provider-specific acceptance gates remain open. 0/8 verified; no production data, provider calls or schema deployment.

## Initial migration candidate preparation — 2026-12-12

CI 48960330118 verified the refined eleven-table draft and both PostgreSQL cycles. The Linux SQL gate now creates a candidate through official pinned Supabase CLI v3.6.0 in a disposable unlinked workspace, combines reviewed DDL into one transaction, records the generated filename/hash and exercises the exact candidate with the existing checks. Pending CI. No migration has been committed yet; 03.1 and 03.2 stay open. After verified generation, commit the exact file and test it directly; no remote apply. See metadata model for limitations and next steps.

## 03.1 metadata model acceptance — 2026-12-12

- [x] 03.1: reviewed complete metadata model, typed catalog/locator contracts, rollback strategy and exact initial migration generated by Supabase CLI v3.6.0 and tested in CI 48960776934. Promoted [initial migration](../../../supabase/migrations/20261212100105_initial_metadata.sql) with matching SHA-256 `b684e4b288be1c7119bcdc2646596073eed19b79e61ffaf535b06032fef363ef`. Next CI tests committed bytes directly; no schema changes in promotion.
- [ ] 03.2: actual Supabase-compatible migration execution/history and ownership/permission checks; isolated vanilla PostgreSQL baseline already verified, not sufficient for full acceptance. 03.3–03.8 remain open.

Current Phase 03 checklist 1/8 (12.5%); weighted roadmap checklist 13.25%; formally accepted phases 2/12 (12%). Do not count the rest of the phase as verified. See metadata model and PROJECT_STATUS.md. No live apply.

## Phase 03.2 migration history and target compatibility — 2026-12-12

CI 48961160257 confirms committed initial migration checksum and both PostgreSQL 18.7 SQL cycles. 03.1 is verified. Read-only target inspection: hosted PostgreSQL 17.12, UTF8, 8192-byte blocks, auth.users present, private application schema absent. No live write. Do not assume target compatibility from PostgreSQL 18 results.

The existing Linux gate now additionally uses pinned official Supabase CLI v3.6.0 with a clean unlinked workspace, the exact committed migration, and a fixed loopback URI verified against the disposable runner cluster. The two original psql/rollback cycles are unchanged. Check migration up twice, migration list, single expected migration-history entry, eleven relations and repeated SQL/RLS/grant tests. Temporary history and password are destroyed by cluster cleanup. No hosted project access. This is a one-time CLI evidence increment, not full Supabase stack or target-major testing; remove repeated download after evidence. New CI pending. 03.2 remains open, Phase 03 1/8. Next: inspect CLI results, target-major compatibility and real Supabase authorization/advisor checks in isolated environments.

## PostgreSQL 17.12 and provider compatibility

The development and CI baseline is PostgreSQL 17.12 (`.postgres-version`), matching the upstream release in hosted Supabase build 17.12.0.002. Both the isolated PostgreSQL container and the local Supabase stack must report that exact release. When the hosted release changes, review the baseline, pinned Docker image digest and CLI stack together. Earlier 18.7 results below are historical evidence. Never reuse an 18.x data directory with 17.x binaries.

Run CI manually on GitHub Actions to force the isolated Supabase test. It also runs when the final commit changes database tests, scripts, version or migrations. A disposable CLI workspace starts Auth, gateway, PostgREST and PostgreSQL. The test applies the migration twice, compares history and table identity, runs SQL fixtures under real roles and verifies that private metadata stays outside the Data API. The local security advisor fails the job on errors. Cleanup removes the test stack and volumes. Never supply hosted credentials. CLI replay covers migration bookkeeping only. Publication request replay remains a separate 03.3 requirement.

## Initial-schema RPC boundary — 2026-12-12

CI 48962893681 passed the PostgreSQL 18.7 baseline, real local Supabase 17.12 migration replay and direct table access denial. Add SQL assertions that the initial private schema has no routines or views/foreign tables. The isolated API probe verifies the authenticated session through Auth, uses bounded requests with no redirects, and checks absent public RPC routing (GET/POST 404 PGRST202 control) versus private schema denial (GET/POST 406 PGRST106), for both anonymous and authenticated callers. No new RPC, grants or policies, no change to the immutable migration. This verifies non-exposure, not future RPC authorization. Pending CI. Preserve the supported security-advisor gate pending a verified replacement. 03.2 remains open until acceptance review; 03.3 publication transactions and positive authorization remain separate. No hosted upgrade or deployment requested.

## 03.2 acceptance — 2026-12-12

- [x] 03.2: CI 48963441315 verifies PostgreSQL 18.7 initial migration checksum, two rollback/reapply cycles, 20 negative SQLSTATE cases per cycle, scoped FK/check/unique constraints, default-deny RLS and direct CRUD rejection. Real isolated Supabase 17.12 confirms migration history, idempotent CLI replay, signed-in Auth control and GET/POST private RPC profile denial for anonymous/authenticated sessions. Security advisors found no issues at the checked threshold. This is initial-schema acceptance, not authorization of future callable RPCs.

## 03.3 acceptance — 2026-12-12

- [x] 03.3. [CI 48965776210](https://github.com/Akai-Sin/NovelKioku/actions/runs/48965776210) on ba29331 passed the PostgreSQL 17.12 rollback cycles and isolated Supabase 17.12 checks. Windows CLI probes also passed on 17.12 and 18.7. The [integration probe](../../../scripts/check-publication.ts) observed a blocked second connection, exactly one advancing revision for two competing requests, a stable conflict for the loser and a single result for duplicate reservations and finishes. Replays retained their original result across a later head change. All four fingerprint changes failed.
- A pre-commit exception preserved the previous pointer, history and pending request. A discarded commit response was recovered by request ID. The same request key remained independent across owners and chapters. Direct API-role access and private RPC routing were denied. The test server identity exercised the positive path. Hosted authentication, actual R2 readback and later security and recovery gates remain open.

Current checklist 3/8 (37.5%), weighted roadmap checklist 15.75%, formally accepted phases 2/12 (12%). No hosted apply or production upgrade. Retain the existing advisor gate until a verified replacement is reviewed.

## 03.4 private R2 adapter handoff — 2026-12-12

03.3 acceptance confirmed by CI 48965776210 and follow-up CI 48966027293. Current PostgreSQL baseline is 17.12. Continue with [03.4 Codex handoff](phase-03-04-codex-handoff.md); review the private S3 adapter design and execute implementation/testing in the CLI environment only after user handoff. No provider write, dependency installation or adapter implementation in this increment. Actual R2 test requires approved isolated resources and quota headroom. Phase 03 remains 3/8 (37.5%), weighted checklist 15.75%, formally accepted 2/12 (12%).

## 03.4 isolated implementation — 2026-12-12

The [private adapter and verification plan](phase-03-r2.md) cover conditional writes, bounded reads, retries and pending publication recovery. The endpoint used for automated tests is synthetic.

## 03.4 acceptance — 2026-12-12

- [x] 03.4. [CI 48967821348](https://github.com/Akai-Sin/NovelKioku/actions/runs/48967821348) verified fault handling and the PostgreSQL pending-state checks. A separately authorized private R2 test verified real conditional creation, empty and UTF-8 readback, competing writes, collision safety and retry after a discarded success response. All four created objects were removed and the temporary token revoked. See [live evidence](phase-03-r2.md#live-evidence--2026-12-12).
- Phase 03 is 4/8 (50%), weighted roadmap checklist 17%, formal acceptance 2/12 (12%). Provider composition, complete workflow, operational quota enforcement, encryption and recovery remain open.

## 03.6 synthetic workflow

See the [test procedure](../../../TESTING.md#phase-036-synthetic-workflow) and [current results](../../../PROJECT_STATUS.md). The composed check uses real disposable Supabase Auth and PostgreSQL with the private R2 adapter over a signed loopback transport. Actual cloud operations and later quotas and recovery gates remain separate.

## 03.7 acceptance — 2026-12-12

Owner decision, 2026-12-12: manual verification of actual R2 billing-period usage or remaining quota is no longer a prerequisite for development, milestone acceptance, or otherwise authorized R2 writes. Delayed or unavailable R2 billing telemetry alone must not block such work. Phase 03.7 is accepted under this revised scope on the verified measurement evidence. Keep usage accounting, conservative bounded batches and retries, local reservations, budget alerts and the advisory quota calculator; do not invent a zero usage reading or describe alerts as hard spending caps. Unknown R2 billing telemetry may be handled by a documented operator-authorized bounded operation, not by fabricating meter inputs or disabling security checks. Stop/defer on known exhaustion or material cost risk; retain the zero-recurring-cloud-cost target, no automatic paid upgrades, and other providers' existing controls. Actual R2 writes can incur charges even with alerts. This decision does not waive identity, authorization, private storage, encryption, independent verified recovery, data integrity, or production change approvals. Real Vietnamese content may be imported only once those separate readiness requirements are met and the actual data and destination are identified.

See [measurement evidence](phase-03-measurement.md) and PROJECT_STATUS.md. Development checklist 7/8, 87.5%; weighted development 20.75%. Next: 03.8 isolated recovery compatibility. Manual R2 quota verification is no longer a prerequisite; full encrypted clean restore remains a separate real-data gate.

## 03.8 recovery compatibility

See [snapshot tests, format limits and staging plan](phase-03-recovery.md). The [status log](../../../PROJECT_STATUS.md) records the final CI evidence. The R2 telemetry exception remains in effect. A complete independent encrypted restore is a separate gate.
