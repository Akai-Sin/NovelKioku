# Phase 02 — System Architecture

> **Accepted for development.** Design and synthetic storage prototypes. [Prior phase](../01-foundation/phase-01-foundation.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-02-acceptance-and-phase-03-handoff--2026-12-12) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md)

Status: accepted 6/6 at design and synthetic prototype scope on 2026-12-12. Foundation was accepted at 10/10 on 2026-12-12. See [acceptance and downstream gates](phase-02-acceptance.md). No live provider adapter, deployed API, authentication or real content is introduced.

## ADR-001: split metadata and immutable content

Accepted product decision: Supabase PostgreSQL holds metadata and current/draft pointers; private Cloudflare R2 holds Vietnamese chapter bodies, revision bodies and covers. Use provider-neutral ports, server-oriented orchestration, and test-only in-memory adapters. Reject full-text duplication in metadata and do not store Japanese originals. Preserve Vietnamese Unicode and line breaks exactly; normalized search, if later justified, is a separate concern. Plain UTF-8 text is the initial portable prototype format; richer formatting and versioned envelope format require a later decision.

## Proposed module boundaries

- Auth: server-side verified identity and authorization policy; never trust owner IDs from clients.
- Library: metadata queries and chapter order; no chapter body retrieval.
- Reader: resolve authorized revision, fetch exactly its private object, validate integrity, deliver with private cache policy.
- Translation Studio: draft and immutable revision lifecycle, compare-and-swap on expected version, preserve conflicts.
- Storage: metadata and content ports; providers implement atomic metadata publication and immutable object semantics.
- Recovery: independent encrypted backup with manifest linking metadata and object IDs; validate every reference on restore.

## Initial read and publish prototype

The chapter service is not wired to Next.js routes. It accepts trusted owner identity from a future server authorization layer. Reads fetch metadata before any object; missing or mismatched ownership fails closed. Publish writes UTF-8 bytes under a random immutable key, reads back and verifies SHA-256/length, then atomically moves the metadata pointer if the expected base revision still matches. The test adapter records history and never overwrites objects. SHA-256 here is an integrity check, not encryption or cryptographic authentication against a malicious storage provider. Prototype byte limit: 2 MiB, subject to measurement. The Vietnamese-only policy is a product/input scope, not unreliable automatic language detection.

## Remaining decisions and failure handling

- The prototype now reserves a request before writing an object and atomically finalizes its outcome. Production durable records, retention policy, and provider-specific atomicity remain unverified.
- Preserve conflicting drafts in the future editor; a failed publish does not currently create a recoverable draft record.
- Reconcile unreferenced objects with grace period and transactional reference checks; no automatic deletion in prototype.
- ADR-003 selects authenticated server delivery for the first release; implementation and live-provider testing are deferred to later phases.
- Define database constraints, RLS, atomic publish RPC/transaction and real R2 conditional writes during Phase 03; verify permissions and integrity against real services later.
- Benchmark synthetic Vietnamese payloads for read/write latency and metadata/object request counts; do not extrapolate in-memory timing as cloud performance.
- Define portable export/recovery manifest, versioned encryption envelope and key recovery with Phase 04 and Phase 10 gates.

## Acceptance checklist

1. ADR and module/data boundaries reviewed.
2. Storage contract and synthetic prototype verified on Linux and Windows.
3. Upload failure, tamper, stale write, concurrency and durable idempotent retry semantics verified at architecture/prototype scope. CI 48952157400 supplies local on-disk transaction/reopen evidence; actual PostgreSQL/R2 semantics are mandatory Phase 03 implementation gates, not verified here.
4. Authorization and private delivery decisions documented.
5. Synthetic workload measurements and quota estimate recorded, distinguished from live-provider metrics.
6. Recovery requirements, portable format and architecture acceptance reviewed. Live-provider verification remains mandatory before real data.

See `src/modules/storage/`, `tests/storage-architecture.test.ts`, `tests/support/storage-prototype.ts` and `docs/research/foundation-baseline.md`. CI evidence is recorded in PROJECT_STATUS.md; new changes require their own completed run.

## ADR-002: recoverable publication request (prototype)

Use an opaque, caller-generated request ID reused for retries, scoped by verified owner and chapter. Validate ID length and alphabet. Persist the expected base revision, byte length, digest, format, reserved revision ID/object key, and state (pending, committed, conflict) before object upload. A retry with differing input fails with IDEMPOTENCY_MISMATCH. A committed retry returns the original revision even if the chapter head advanced. A pending retry uses conditional create-or-verify-identical semantics; never overwrite different bytes. Finalize ownership, compare-and-swap, append revision, update head and request state in one DB transaction. Terminal conflicts never delete objects. A lost response may be retried with the same ID; a new ID is a different operation.

Test-only adapters emulate transaction atomicity in a single JS process; they do not demonstrate durable persistence, network behavior, real R2 conditional requests, or PostgreSQL locks. For cleanup, retain pending reservations and all committed objects; conflicting objects are candidates only after a retention interval and a final reference/state check. Do not run a deletion worker until races with uploads, retries, backup references and transactions are addressed. No automatic garbage collection or draft recovery is implemented. The production request ID must be generated and retained by the client/application before first submission; the service's optional random default is only prototype convenience, not a retry guarantee. Request retention must exceed the supported retry window; define expiry and cleanup policy before production.

Run 48927363371 verified the original 7 architecture tests on both OSes. Eight additional tests exercise replay, conflicting inputs, lost upload response, pre/post-commit errors, concurrent replay, terminal conflict and unauthorized/invalid request IDs. All eight retry tests passed in run 48930379717 on Windows and Linux; provider persistence remains unverified.

## ADR-003: private chapter delivery

Decision for initial release: authenticated server-side delivery, not direct browser access to R2 and not bearer signed URLs. Verify the identity and authorization for each request before resolving the chapter's current revision; do not accept an owner ID or object key from the browser. Resolve metadata with owner-scoped queries and deny-by-default RLS; only the server accesses a private storage object, verifies integrity, decrypts when the reviewed encryption format is available, and returns the authorized Vietnamese content. No plaintext shared-cache/CDN caching; private responses use Cache-Control: private, no-store. Do not log bodies, credentials or object URLs. Handle missing and unauthorized content without leaking existence. Bound object size and enforce content type and integrity checks. Keep backup credentials separate from the application. Use verified sessions, not user-editable metadata, for ownership checks. No real route or provider implementation is introduced by this ADR.

Tradeoff: server delivery adds compute and transfer usage on Vercel, but allows access checks and future decryption before delivery and avoids bearer links. Revisit signed URLs only after measurement and a separate threat-model review; never expose plaintext from a private bucket simply to optimize latency. Phase 03 must validate RLS, actual provider behavior and conditional writes; Phase 04 must verify sessions, crypto/key custody and negative authorization cases. Until then only synthetic fixtures are allowed.

## Synthetic benchmark and quota model

Run pnpm benchmark:storage with Node 24. The script uses test-only in-memory ports, 5 warmup and 30 measured publish/read cycles at approximately 16, 64 and 256 KiB. It verifies round trips, reports p50/p95 milliseconds and exact object adapter call counts, and asserts one immutable write and two reads per successful publish-plus-read. No timing threshold or live-provider latency claim. CI runs on Linux and Windows; results must be collected from completed logs before crediting the measurement gate.

Normal fresh publish currently calls metadata getHead, reservePublish and finishPublish (three metadata adapter calls), one object write and one verification read. Normal chapter read calls one metadata lookup and one object read. A committed replay requires two metadata calls and zero object calls. These are logical operations, not guaranteed billable HTTP/SQL request counts. Conditional writes, retries, encryption envelopes, drafts and backup traffic add overhead.

Illustrative workload (not provider entitlement): 10,000 chapters × 64 KiB × 3 retained immutable bodies = 1,966,080,000 bytes (about 1.97 GB decimal), before drafts, covers, backups and encryption overhead. At 100 chapter openings/day for 30 days, 3,000 logical object reads, plus publish verification reads. At 300 fresh publishes/month, 300 logical object writes and 300 verification reads. PostgreSQL metadata byte usage remains to be measured against actual schema and indexes; do not derive it from JavaScript object size. Account-specific quotas and billing remain open.

## Orphan safety boundary

No delete worker in Phase 02. Retain every pending reservation and committed object; a terminal conflicting reservation is only a candidate after a grace period, a durable reference check across current/draft/history/backup references, and exclusion of in-flight operations. Production must use a fenced state transition before deletion and must not allow the old request to recreate the object. Final retention and recovery rules require Phase 03/04/10 evidence. Never apply bucket-wide expiry to revisions.

## Recorded benchmark evidence — CI 48936920526

Both OSes passed; 30 samples per size, 5 warmup cycles; 30 object writes and 60 reads per size. Node 24.22.3 Linux, 24.23.0 Windows. Milliseconds, synthetic in-memory only.

| Target | Linux publish p50/p95 | Linux read p50/p95 | Windows publish p50/p95 | Windows read p50/p95 |
| --- | --- | --- | --- | --- |
| 16 KiB | 0.090 / 0.124 | 0.029 / 0.037 | 0.142 / 0.203 | 0.044 / 0.057 |
| 64 KiB | 0.264 / 0.425 | 0.087 / 0.125 | 0.392 / 0.879 | 0.150 / 0.457 |
| 256 KiB | 1.164 / 1.565 | 0.425 / 0.857 | 1.612 / 2.722 | 0.659 / 1.282 |

Audit gate passed with one low-severity advisory remaining. No provider performance inference.

## ADR-004: recovery manifest prototype

Version 1 is a metadata-only synthetic snapshot of committed revision references per chapter. Validate exact field sets, known version, unique chapter/revision IDs, bounded counts and byte lengths, canonical opaque object keys, hashes, current pointer membership and UTF-8 format. Verify each historical and current object sequentially by byte length and digest, rejecting missing, tampered or invalid UTF-8 data. No writes or deletion; no production routes. Single-owner restoration would bind a separately authenticated owner, never trust a supplied owner ID. Prototype limits are 10,000 chapters, 100,000 revisions and the existing 2 MiB per-body limit, not production caps. Validate input size before JSON parsing in any future endpoint. SHA-256 alone does not authenticate an untrusted manifest; real backup needs a reviewed authenticated encryption/integrity format, encrypted manifest, versioned keys and independent backup credentials. The full format must also cover catalog, ordering, revision lineage, drafts, covers, bookmarks, reading progress and consistent snapshot watermarks. Restore into an isolated target; verify all references and authorization before atomic publication. Test interruption, wrong key, tamper, missing historical object and rollback on a clean target. No claim of complete backup, data portability, or disaster recovery. Seven new synthetic tests pending CI.

### Recovery prototype CI correction

CI 48940932753 failed at TS5097 on both platforms before unit tests. The runtime import from recovery-manifest.ts to chapter-service.ts uses an explicit TypeScript extension for Node 24 native type stripping. Enable allowImportingTsExtensions in the existing noEmit/bundler TypeScript configuration rather than remove the extension, suppress type errors, or skip tests. Verification requires a new completed CI run.

## ADR-005: TypeScript-first and free-first long-term standard

User approved TypeScript as the primary language and the long-term zero-recurring-cloud-cost requirement, with justified language exceptions. See docs/architecture-standard.md for the cross-phase standard. Migrate remaining application JavaScript, tests and Node scripts, keep the compatible ESLint/PostCSS configuration files, and validate strict compilation and native Node execution in both CI environments. Further strict flags and architecture boundary checks are staged after a green migration CI. No provider or data changes.

## ADR-006: incremental dependency boundary enforcement

Use a TypeScript AST-based test with the existing compiler dependency, no new runtime dependency. Enforce initial source/test separation, feature and shared dependency direction, provider SDK isolation and temporary storage prototype isolation. Add positive and negative test cases for aliases, relative paths, import/reexport/import-type/require/dynamic import syntax and computed imports. This is a static first-stage guard, not a complete graph or security guarantee. Future Phase 03 composition boundaries and explicit cross-feature public contracts will require reviewed policy updates. No production route, provider or data change. See docs/architecture-standard.md for limitations. Verification pending CI.

## ADR-007: canonical revision metadata boundary

The read and publish prototype previously relied on typed adapter results without checking the runtime reference shape before accessing object storage. Centralize the existing recovery reference validation in revision-validation.ts (canonical UUID v4, revisions/<id> key, bounded integer length, lowercase SHA-256, exact plain UTF-8 format, exact reference fields). The chapter service checks current references before object access, verifies reserved request ID/base/payload metadata before upload or committed replay, and requires finalization to match the reserved revision exactly. Pending retries may legitimately return the originally reserved ID instead of the newly proposed ID. Malformed or mismatched responses fail with INVALID_STORAGE_METADATA. A malformed finalization response does not roll back an already committed transaction; retry the same request ID to reconcile it. Five new synthetic tests cover reference validation, pre-access rejection, response mismatch and retry behavior. Recovery uses the same validator; no additional cloud calls or dependencies. This does not prove owner scoping, durable provider behavior, authenticity or bounded network streaming. Real adapters still require Phase 03/04 verification. No real data or deployed storage route.

Architecture review: ADR-001 through ADR-006 reviewed against module isolation, canonical data flow, private delivery and free-first requirements. Boundary enforcement and 33 tests passed CI 48946236377 on both OSes. The module/data-boundary review checklist item is complete at design/prototype scope; durable idempotency and complete recovery review remain open. ADR-007 changes await CI.

## ADR-008: bounded recovery verification preflight

CI 48947011719 verified ADR-007 with 38/38 tests on both OSes. Introduce a portable UTF-8 JSON decoder for the prototype metadata manifest with an independent 16 MiB serialized input cap (prior to decoding/parsing, not a network streaming cap). Reject invalid UTF-8/JSON and unsupported schema. Preflight every canonical reference, count all historical/current revisions and declared content bytes, and reject a job before any object read when its explicit budget is insufficient. Default prototype per-operation budgets: 10,000 logical object reads and 512 MiB declared content bytes; zero is valid, negative/fractional/non-finite/unsafe integers are invalid. These are conservative test/prototype policy choices, not current provider allowances or monthly hard caps. Successful verification uses one logical read per revision and validates actual length/digest/UTF-8. No write, delete, automatic retry, scheduled task, or provider integration. Six synthetic tests cover serialization, bounds, exact/insufficient budgets, invalid budget and actual integrity.

Production acceptance still needs streaming byte limits before allocation, authenticated/encrypted manifest and objects, independent backup credentials, snapshot consistency and full catalog/draft/progress/cover coverage, staged restore with atomic publication, and account-wide quota reservation/monitoring covering concurrent jobs and actual provider operations. A per-job declared-byte plan does not bound malicious object transfer or guarantee billing. No new cloud calls or dependency. CI pending; recovery and durable provider review items remain open.

## ADR-009: bounded object read contract and provider acceptance handoff

CI 48949650648 verified the minimatch patch and low-severity audit gate: 44/44 tests on each platform, no known vulnerabilities reported, all quality gates green. Close the dependency maintenance action without changing Phase 01 acceptance.

ADR-008 budgets are preflight counts, not a guarantee of bounded network responses. Change ChapterContentPort.get to require maxBytes from the already validated reference, not from a provider-supplied header. Chapter reads, publish readback and recovery verification pass the exact reference byte length (including zero). The memory adapter rejects oversized content before copying; callers keep exact length and digest verification as defense in depth. Five synthetic tests cover the forwarded limit, empty/missing objects, bad limits, oversized publish/readback, recovery early termination and noncompliant adapters. No additional object calls or runtime dependency. New CI must verify this increment.

Phase 03 adapter acceptance contract: for an R2/S3 GET, reject a trustworthy reported length above the limit but never rely on headers alone; enforce an actual byte counter during streaming and cancel/abort on overflow or transport failure; reject malformed, missing or truncated bodies as appropriate; avoid automatic unbounded retries and do not persist partial data. Verify exact byte count and digest after reading; enforce owner-scoped metadata and versioned encryption-envelope limits before serving data. Test zero-length objects, absent/misleading length headers, overflow midstream, cancellation, interrupted reads, retry budgets and real conditional writes. The current memory adapter demonstrates logical bounds only, not network cancellation or provider billing enforcement. Preserve the existing requirement for durable owner-scoped reservation/finalization transactions, persistent idempotency records, and independent authenticated recovery. No live providers or production resources touched. Durable retry and complete recovery review remain open.

## ADR-010: bounded stream reader prototype

CI 48950050268, 48950496433 and 48950653448 passed with 49 tests on Windows and Linux and no known dependency vulnerabilities (audit threshold low). ADR-009 is verified at synthetic scope. The website progress rollout is recorded in PROJECT_STATUS.md.

Add a reusable provider-neutral TypeScript Web Streams reader for the plaintext prototype. It validates the expected reference length against the existing 2 MiB cap before reading, copies chunks into one bounded output allocation, detects overflow and truncation, requests cancellation on error, releases the reader lock and preserves the original failure. Six tests cover split UTF-8 bytes, empty data, overflow and cancellation, truncated/interrupted input, invalid limits, cancellation failure. This utility is not wired to a production route or R2 client. It does not constrain individual chunks already allocated by a provider, transport buffering, time spent waiting, or network billing; future adapters must enforce request timeout/abort, handle HTTP status and response headers, bound transport buffers, and verify digest/UTF-8. Encrypted object limits require a separate envelope contract. No dependency or cloud changes. CI pending. Durable provider retries and full recovery review remain open; phase acceptance unchanged.

## ADR-011: durable publication protocol prototype with on-disk metadata

CI 48951500780 verified ADR-010 with 55 tests on both operating systems and no known dependency vulnerabilities. Phase 02 still requires durable publication semantics and recovery review. Add a test-only SQLite relational implementation of ChapterMetadataPort using the existing Node 24 runtime's built-in node:sqlite, not a new application database, runtime dependency or provider adapter. Persist owner/chapter-scoped request IDs, original expected revision and canonical immutable reference before object access. Keep the current pointer and request outcome inside one explicit database transaction; committed requests represent fixture history. Use unique revision IDs, scoped primary and foreign keys, and explicit transaction rollback. No object deletion, schema deployment or application composition.

Six synthetic tests use temporary on-disk databases with clean close/reopen and two independent connections in the same process: lost upload response, pre-commit injected failure after both updates, lost commit response followed by a new revision, duplicate request replay across overlapping service calls, terminal conflict persistence and cross-owner/chapter scope. Only metadata is durable on disk; the content adapter remains in memory to model independent object retention. This does not establish crash/power-loss survival, multi-process contention, RLS, PostgreSQL locks/transactions or real R2 conditional writes. Node's SQLite API may emit an experimental-feature warning; it remains confined to tests. Verify on Windows and Linux before crediting evidence. Do not substitute this fixture for the actual Phase 03 provider implementation. The production adapter contract must retain durable scope, atomic pointer/history/outcome, conditional immutable writes and bounded retries; live-provider acceptance tests remain mandatory. No phase checklist increase pending new CI.

## ADR-012: consistent committed-only recovery snapshot prototype

CI 48952157400 completed successfully on Windows and Linux: 61 tests passed per OS, all quality gates passed, low-severity audit found no known vulnerabilities. ADR-011 verifies local on-disk metadata durability, rollback, replay, scoped identity and overlapping service calls; together with prior failure and concurrency tests it completes checklist item 3 at architecture/prototype scope. This is consistent with the original architecture scope: real provider transactions, process crash behavior and R2 conditional writes remain required later, not waived or claimed verified. Phase 03 must test concurrent PostgreSQL transactions with real locks and unique/scoped constraints, rollback and transport ambiguity, immutable conditional R2 creation and readback, and owner-scoped authorization. Keep these gates open until actual evidence exists.

The test-only durable metadata adapter now captures heads and committed revision references for one fixture owner in one SQLite transaction. Pending and terminal conflict requests are excluded. Preserve empty chapters, use existing version-1 manifest validation, deterministic chapter/revision-ID order (not chronological history or lineage), and a validated UTF-8 JSON encoder with the existing 16 MiB serialized limit. The snapshot contains no content bodies, credentials or owner IDs; only synthetic references. Immutable objects must remain retained during snapshot verification; missing historical data fails verification. Five tests cover reopen/history, exclusion of uncommitted requests, scope, subsequent writes and encoding. This is not an atomic cross-provider backup, complete catalog/drafts/progress/cover export, authenticated format, staging/restore workflow or production authorization. The test-only SQLite queries materialize fixture rows; real export must enforce bounds before fetching/serializing, snapshot isolation and retention pins, and independently encrypted backups. The encoder bounds validated entry counts before serialization and encoded output afterward, not peak allocation. Full recovery requirements and provider handoff remain open pending review; no change to cloud resources, dependencies or real data. CI pending for ADR-012.

## Architecture closure

CI 48952527000 verified ADR-012, all 66 tests on Windows and Linux, and the full quality gate including zero known dependency vulnerabilities. The final recovery and portable format design review is recorded in [phase-02-acceptance.md](phase-02-acceptance.md). Phase 02 accepted at 6/6, subject to all explicitly preserved downstream implementation/security/recovery gates. [Phase 03](../03-storage/phase-03-database-storage.md) is opened at 0/8. Earlier ADR statements about pending CI describe their historical state.
