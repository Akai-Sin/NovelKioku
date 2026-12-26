# Phase 03.4 — Codex handoff: private R2 storage adapter

> **Historical handoff.** Development storage gates with separate provider evidence. [Related scope](phase-03-database-storage.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-038-acceptance-and-phase-03-development-closure--2026-12-12) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md) Earlier execution authority has expired.

Status: accepted at synthetic adapter scope on 2026-12-12. See [isolated CI and live R2 results](phase-03-r2.md). Phase 03 is 4/8 (50%), weighted checklist 17%, formally accepted phases 2/12 (12%). Work stops before 03.5. The original handoff below records the starting assumptions and requirements.

## Resume and environment

Read AGENTS.md, PROJECT_STATUS.md, docs/phases/03-storage/phase-03-database-storage.md, docs/phases/03-storage/phase-03-publication.md, docs/phases/02-architecture/phase-02-acceptance.md, src/modules/storage/contracts.ts, chapter-service.ts, revision-validation.ts and bounded-stream.ts. Check current HEAD, pending local changes and CI before any push. Main remains the development branch; no overlapping CI. Keep PostgreSQL 17.12 (.postgres-version) aligned with hosted release. Preserve both accepted migrations and the existing privilege and replay checks.

Use TypeScript on the Node 24 server boundary. Existing ChapterContentPort remains the contract: putImmutable(key, bytes) and get(key, maxBytes). Existing v1 revision keys are revisions/<canonical lowercase UUIDv4>, with maximum 2 MiB synthetic plaintext. No restore-as-new mapping changes or real translation content at this step. Existing R2 endpoint/bucket credentials stay server-side and must never be printed, exposed to browser code or placed in Git/CI. Keep provider SDKs in infrastructure and review module import boundary rules before changing them. Verify current dependency versions, license, security audit and lockfile; prefer the supported AWS SDK for JavaScript v3 S3 client over hand-rolled signing if the reviewed dependency footprint is acceptable. This is a design candidate, not a selected or installed dependency.

## Adapter requirements

- Use a fixed validated HTTPS R2 S3 endpoint, configured bucket and explicit credentials in server-only composition; region auto per provider guidance. Reject arbitrary URL/key/bucket input and production fallback to mocks. Local emulator endpoints must be explicit test-only configuration. No public bucket, signed download links or shared plaintext cache.
- Use atomic conditional PutObject with If-None-Match: * on every write attempt. Do not use HEAD-then-unconditional-PUT. Do not overwrite on conflict. A 412 PreconditionFailed requires a bounded readback and exact byte comparison to the intended data; equal bytes are a successful retry, otherwise fail closed. Check current R2 conditional-write and ambiguity semantics before implementation; retain the same key and request fingerprint on uncertain transport outcomes. Verify the response/readback before ChapterService finishes publication. Do not rely on ETag or user-set metadata alone for integrity.
- Only classify a verified missing-object response as null (review NoSuchKey vs NoSuchBucket and access-denied semantics); transport, permission, invalid configuration and server errors must fail, not appear as missing data. Keep stable sanitized error categories, without raw provider response bodies, content, signed URLs, or credentials in logs.
- Validate byte budget before I/O and enforce it while streaming. Use the existing bounded reader or a reviewed equivalent and terminate the underlying stream on overflow, truncation, cancellation and timeout. Cover zero-length data. Do not buffer unlimited provider responses or trust Content-Length. Ensure the operation deadline covers response-body consumption, not only receipt of headers; no orphaned reads or unresolved cancellation. Preserve exact bytes. ChapterService already verifies SHA-256, length and UTF-8.
- Use explicit per-operation and total deadlines, capped attempts/backoff, transient-only retry classification and bounded concurrency. Avoid multiplying application retries by SDK retries. A retry must keep the same conditional write and key. Do not retry authorization/validation failures or confirmed different-byte conflicts. Do not finalize database requests after failed/uncertain verification; retain the pending reservation.
- Use a disposable synthetic local endpoint first and deterministic test doubles for fault injection. Actual R2 provider semantics are a separate required test: only use a separately approved private isolated test bucket/credentials after verifying account quota headroom and obtaining explicit authorization for cloud writes/cleanup. Do not use the production bucket or backup bucket as a test target. Do not create paid resources, change billing, alter bucket privacy or delete existing objects. If authorization or safe test capacity is unavailable, stop and report the remaining blocker. Emulator success is not live R2 evidence.

## Acceptance evidence for 03.4

1. Real R2 conditional creation and bounded readback, including exact synthetic Vietnamese UTF-8 bytes and zero-length content. Concurrent equal and differing writes on the same previously absent key must show no overwrite; confirm readback of original bytes after collision.
2. Identical retry (including a lost write response) succeeds with the original immutable key; same-key different-byte retry rejects; demonstrate durable publication does not advance when verification fails. Never claim the database can itself verify R2 object existence.
3. Missing object vs denied/unavailable service, tampered or truncated bytes, oversized body, invalid key/limit, transport errors, stalled response, timeout, cancellation, retry exhaustion and non-retryable failure cases. Inject adversarial transport faults locally when they cannot safely be generated on the real provider; distinguish the evidence.
4. Verify credential isolation, owner-scoped call prerequisites, private delivery, no new public route, no production data and no secret leakage. Track request counts and bytes, include failed conditional requests in cost budget, preserve quota headroom. Full measurement acceptance belongs to 03.7; encryption and independent recovery remain mandatory before real content.
5. Run existing lint, typecheck, tests, benchmark, audit low, build, smoke and database checks. Record local/provider test evidence and CI in PROJECT_STATUS.md; synchronize rule changes. No acceptance until all required evidence is available. Stop after 03.4; do not silently begin 03.5 or deploy application routes.

## Documentation to verify before implementation

Cloudflare R2 current indexed documentation identifies atomic S3 conditional PutObject support. Reopen the full provider docs and verify installed SDK types/options before implementing; search results are not a live API test:
- https://developers.cloudflare.com/r2/api/s3/conditional-operations/
- https://developers.cloudflare.com/r2/api/s3/api/
- https://developers.cloudflare.com/r2/reference/consistency/
- https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/
- https://developers.cloudflare.com/r2/api/error-codes/
- https://developers.cloudflare.com/r2/local-development/
- https://developers.cloudflare.com/r2/pricing/
- https://developers.cloudflare.com/changelog/post/2026-12-08-r2-pricing-update/ (announced future pricing change; verify free allowance and actual account usage before any provider test).

No CLI, SDK install, migration, cloud write or integration test was executed for this handoff.
