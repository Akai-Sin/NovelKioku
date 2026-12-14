# Phase 11 — Performance, Testing & Audit

The seven checkpoints below divide the existing 7% weight equally. The plan separates measurement from subsequent experiments so a single noisy runner cannot justify a production change. Credit a point only after documenting the scope, evidence and limitations in PROJECT_STATUS.md. Only 11.1 is authorized.

| Step | Evidence required |
| --- | --- |
| 11.1 | Reproducible synthetic baseline, resource and latency budgets, diagnostics and cross-OS regression |
| 11.2 | PostgreSQL metadata and index growth at multiple cardinalities, bounded plans, owner isolation and rollback |
| 11.3 | Authenticated object operations, contention, fault and retry distribution, capacity and private provider evidence where separately authorized |
| 11.4 | Compare raw, gzip and Zstandard on matched inputs including decompression limits, CPU, memory and envelope overhead before deciding whether to change anything |
| 11.5 | Reader, Studio and browser interaction, responsive layout, accessibility and device measurements, including physical mobile where available |
| 11.6 | Security and failure review, dependency and license evidence, quota headroom and unresolved risks |
| 11.7 | Matched regression, recovery and acceptance matrix with explicit gaps and release blockers |

## Reproduction and interpretation

Use Node 24, pnpm 11.29.0 and the frozen lockfile. Run pnpm benchmark:storage and production build followed by pnpm smoke. PostgreSQL results come only from the existing isolated Linux Supabase job. Preserve the original in-memory storage and repeated-Unicode envelope runs as separate controls. Each V1 series discards three warmups and measures 30 serial operations. Nearest ranks 15 and 29 give p50 and p95 in milliseconds. Samples share a process and warm caches. Compare only like versions, OS, architecture, size, fixture, concurrency and measurement boundaries. Rerun on comparable runners before attributing a change. Do not average percentiles across sizes.

- BASELINE_LOOPBACK_V1 uses a seeded Vietnamese paragraph sequence with dialogue, combining marks, emoji, LF and CRLF. Blocks repeat to reach exact byte targets with code-point-safe padding. Every sample has distinct text, scope and ciphertext. One fresh immutable signed PUT and GET per sample, at most one in-memory object retained. The SDK fixture routes only to localhost. Seal and open timings exclude standalone SHA-256 calculation. CPU sums process user and system time across measured round trips including hashing and the loopback server. RSS samples follow each operation pair and peak KiB is cumulative for the process. Byte counters measure SDK payload, excluding headers. No hosted network or storage is involved.
- BASELINE_POSTGRES_V1 runs EXPLAIN ANALYZE in independent read-only sessions after the timed restore. A validated owner and chapter select exactly one sequence-1 commit. Planning and execution are server measurements excluding Docker, connection and SQL transport costs. Table and index sizes cover the eight restored relations after validation fixtures. This privileged diagnostic query gives no application authorization or growth guarantee.
- BASELINE_PREVIEW_V1 measures Playwright navigation to the local production preview through load in one Chromium page. Each navigation checks response status, no-store and changing CSP nonce. Document bytes are decoded HTTP bodies. Static assets can be warm. Navigation counts exclude subrequests. Browser CPU, real user interaction, rendering milestones and physical devices remain unmeasured.

## Initial review budgets

Correctness assertions enforce exact byte identity, 82 bytes of envelope overhead, one PUT and GET without retries on the healthy path, no missing samples, and a single SQL result. Existing timeouts, size, retry, authorization and quota limits continue to apply. Timing thresholds below trigger investigation only. They allow margin above the first synthetic runs and must be reviewed with more samples.

| Scope | Proposed review trigger |
| --- | --- |
| PostgreSQL | Single-row planning or execution p95 over 5 ms, or eight-relation footprint above 1 MiB for this fixture |
| R2 adapter on loopback | PUT or GET p95 over 15 ms through 256 KiB or 40 ms at 2 MiB |
| Encryption | Seal or open p95 over 12 ms through 256 KiB or 35 ms at 2 MiB |
| Whole loopback process | Peak RSS over 512 MiB or more than 3 CPU seconds per 30 measured pairs at 2 MiB |
| Preview | Local warm load p95 over 200 ms or average decoded HTML above 48 KiB |

Review repeated shifts above 25% against the same environment even below these triggers. Inspect runner load and process memory before proposing optimization. These synthetic budgets do not predict provider charges, hosted latency or mobile performance. Preserve the R2 telemetry exception, zero recurring cloud cost and headroom policy. No live provider measurements, compression, storage format or migration changes.

## CI port 54322

[Attempt 1 of #141](https://github.com/Akai-Sin/NovelKioku/actions/runs/49238981427/attempts/1) failed when Docker could not bind 0.0.0.0:54322 for nkverify. The independent PostgreSQL baseline uses a private Unix socket with TCP disabled. The log does not identify the conflicting socket owner. A transient outbound socket or another listener is possible. The unchanged failed-job retry passed. This is insufficient evidence to change the port or workflow.

If repeated, first record only the stage, address family and busy/free result for 54321 and 54322 before each CLI start and immediately on bind failure. Check listening and established local ports without printing owner, remote endpoint or environment data. A preflight cannot reserve a port. Consider one bounded wait and recheck before startup, then fail visibly on persistent conflict. Never terminate unrelated services or bypass any gate. An isolated runner port reservation would require separate review of runner permissions and every hard-coded client. Until then retain the existing failed-job retry procedure.

Stop before 11.2. Phase 12 and hosted operations require separate direction.
