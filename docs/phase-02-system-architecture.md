# Phase 02 — System Architecture

Status: initial design and synthetic prototype. Foundation software CI is green; its infrastructure acceptance remains open. No live provider adapter, deployed API, authentication or real content is introduced.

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
- Evaluate authenticated server delivery versus short-lived signed URLs; consider encryption, cache isolation, URL leakage, latency and quota usage before choosing.
- Define database constraints, RLS, atomic publish RPC/transaction and real R2 conditional writes during Phase 03; verify permissions and integrity against real services later.
- Benchmark synthetic Vietnamese payloads for read/write latency and metadata/object request counts; do not extrapolate in-memory timing as cloud performance.
- Define portable export/recovery manifest, versioned encryption envelope and key recovery with Phase 04 and Phase 10 gates.

## Acceptance checklist

1. ADR and module/data boundaries reviewed.
2. Storage contract and synthetic prototype verified on Linux and Windows.
3. Upload failure, tamper, stale write, concurrency and durable idempotent retry semantics verified or explicitly completed before architecture acceptance.
4. Authorization and private delivery decisions documented.
5. Synthetic workload measurements and quota estimate recorded, distinguished from live-provider metrics.
6. Recovery requirements, portable format and architecture acceptance reviewed. Live-provider verification remains mandatory before real data.

See `src/modules/storage/`, `tests/storage-architecture.test.mjs`, `tests/support/storage-prototype.ts` and `docs/research/foundation-baseline.md`. All new tests are pending CI until a completed run is observed.

## ADR-002: recoverable publication request (prototype)

Use an opaque, caller-generated request ID reused for retries, scoped by verified owner and chapter. Validate ID length and alphabet. Persist the expected base revision, byte length, digest, format, reserved revision ID/object key, and state (pending, committed, conflict) before object upload. A retry with differing input fails with IDEMPOTENCY_MISMATCH. A committed retry returns the original revision even if the chapter head advanced. A pending retry uses conditional create-or-verify-identical semantics; never overwrite different bytes. Finalize ownership, compare-and-swap, append revision, update head and request state in one DB transaction. Terminal conflicts never delete objects. A lost response may be retried with the same ID; a new ID is a different operation.

Test-only adapters emulate transaction atomicity in a single JS process; they do not demonstrate durable persistence, network behavior, real R2 conditional requests, or PostgreSQL locks. For cleanup, retain pending reservations and all committed objects; conflicting objects are candidates only after a retention interval and a final reference/state check. Do not run a deletion worker until races with uploads, retries, backup references and transactions are addressed. No automatic garbage collection or draft recovery is implemented. The production request ID must be generated and retained by the client/application before first submission; the service's optional random default is only prototype convenience, not a retry guarantee. Request retention must exceed the supported retry window; define expiry and cleanup policy before production.

Run 48927363371 verified the original 7 architecture tests on both OSes. Eight additional tests exercise replay, conflicting inputs, lost upload response, pre/post-commit errors, concurrent replay, terminal conflict and unauthorized/invalid request IDs. New results pending CI.
