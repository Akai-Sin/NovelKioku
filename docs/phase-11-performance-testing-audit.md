# Phase 11 — Performance, Testing & Audit

The seven checkpoints below divide the existing 7% weight equally. The plan separates measurement from subsequent experiments so a single noisy runner cannot justify a production change. Credit a point only after documenting the scope, evidence and limitations in PROJECT_STATUS.md. 11.1 is verified. Authorization extends through 11.2.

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

Stop before 11.3. Phase 12 and hosted operations require separate direction.

## 11.2 — PostgreSQL performance and metadata growth

Run scripts/benchmark-postgres.ts only inside the existing isolated Ubuntu gate, in the third blank Supabase project after migrations and before portable import. A single rollback-only transaction grows from a minimum owner/peer pair through two fourfold increases to expose allocation steps. No recovery input or live database is used. Synthetic identifiers and placeholder digests represent metadata only. No object requests or chapter bodies.

| Owners | Chapters | Search scope | Commits | Draft attempts | Progress | Bookmarks |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 64 | 32 | 80 | 16 | 32 | 16 |
| 8 | 352 | 128 | 320 | 64 | 128 | 64 |
| 32 | 1504 | 512 | 1280 | 256 | 512 | 256 |

Each owner has a novel and volume, 24 committed chapters (four with five versions), eight more chapter slots, six saved drafts and two pending attempts. The measured owner gets additional metadata-only titles. Reused chapter IDs across owners exercise scope. Historical and current locations coexist. Each owner remains within the object count and byte budget. Changing both scope and library count means the sample cannot isolate their individual effects.

After ANALYZE, record row count, sum of pg_column_size on composite rows, table allocation including auxiliary storage and separate index allocation for novels, volumes, chapters, requests, commits, progress, bookmarks and draft attempts in that order. Assert the sum matches pg_total_relation_size for each. Whole-fixture ratios divide total bytes by all rows, chapters or commits. Marginal bytes per added chapter divide successive allocation differences by chapter growth. These are mixed workload estimates with page allocation steps. They exclude auth, WAL, backups, vacuum overhead outside measured relations and hosted quota accounting.

Six restricted function calls use SET LOCAL ROLE and owner context. Verify peer denial, catalog positions 11–21 including lookahead, common and selective Vietnamese title matches, next search page, head, descending history with continuation and current progress offset. Reject direct table access and an oversized search page. Existing API and SQL access tests remain mandatory. A separate privileged latest-commit query exposes the access path without supplying permission evidence.

Each of seven probes runs 3 warmups and 30 measured EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) statements per scale. Report server planning and execution p50/p95, root rows/loops, operator names and inclusive root hits, reads and temporary blocks summed over measured executions. Scalar functions return a single Result row. Their internal plans are opaque. Inspect the separately asserted payloads for page sizes. Avoid summing child buffers twice. No raw plans, queries or parameter values in logs.

Record container cgroup v2 CPU delta and current memory before and after the whole batch including seeding, statistics, psql and background activity. Node peak RSS covers the harness. These are not per-query resource readings. Five-second statement and two-second lock timeouts, 90-second client deadline, 8 MiB output limit and 110-second outer timeout bound execution. Verify empty counts before and after rollback, a separate deliberate statement timeout and a final clean connection. Rollback restores logical contents but may leave allocated pages in the disposable database. No new indexes, policies or schema changes. See PROJECT_STATUS.md for measured results.

### 11.2 measured status — 2026-12-14 ICT

[CI #143](https://github.com/Akai-Sin/NovelKioku/actions/runs/49244981393) verified 11.2 on 4638d69, Ubuntu x64 Node 24.22.3 and PostgreSQL 17.12. All sizes in bytes. Last column gives marginal allocation per added chapter.

| Owners | Chapters | Commits | Logical | Tables | Indexes | Total | Per chapter | Per commit | Per row | Marginal |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 64 | 80 | 44239 | 188416 | 311296 | 499712 | 7808 | 6246 | 1711 |  |
| 8 | 352 | 320 | 188070 | 417792 | 540672 | 958464 | 2723 | 2995 | 758 | 1593 |
| 32 | 1504 | 1280 | 763662 | 1048576 | 1269760 | 2318336 | 1541 | 1811 | 450 | 1180 |

Planning and execution p50/p95 in ms. All roots returned one row in one loop. Hits and reads are shared blocks. Temp combines blocks read and written. Three warmups and 30 measured executions per row, 693 EXPLAIN calls including warmups.

| Owners | Probe | Operators | Planning | Execution | Hits | Reads | Temp |
| ---: | --- | --- | --- | --- | ---: | ---: | ---: |
| 2 | catalog | Result | 0.007/0.019 | 0.243/0.286 | 90 | 0 | 0 |
| 2 | common | Result | 0.009/0.019 | 0.877/0.92 | 90 | 0 | 0 |
| 2 | selective | Result | 0.009/0.012 | 0.833/0.885 | 90 | 0 | 0 |
| 2 | head | Result | 0.007/0.013 | 0.087/0.142 | 184 | 0 | 0 |
| 2 | history | Result | 0.006/0.011 | 0.125/0.245 | 507 | 0 | 0 |
| 2 | progress | Result | 0.015/0.029 | 0.079/0.135 | 214 | 0 | 0 |
| 2 | direct | Limit/Index Scan | 0.033/0.061 | 0.01/0.027 | 60 | 0 | 0 |
| 8 | catalog | Result | 0.007/0.021 | 0.295/0.356 | 270 | 0 | 0 |
| 8 | common | Result | 0.013/0.027 | 1.874/1.955 | 270 | 0 | 0 |
| 8 | selective | Result | 0.011/0.023 | 1.784/1.849 | 270 | 0 | 0 |
| 8 | head | Result | 0.005/0.007 | 0.068/0.086 | 270 | 0 | 0 |
| 8 | history | Result | 0.006/0.019 | 0.111/0.141 | 660 | 0 | 0 |
| 8 | progress | Result | 0.014/0.022 | 0.071/0.092 | 360 | 0 | 0 |
| 8 | direct | Limit/Index Scan | 0.036/0.054 | 0.011/0.014 | 90 | 0 | 0 |
| 32 | catalog | Result | 0.006/0.009 | 0.239/0.256 | 150 | 0 | 0 |
| 32 | common | Result | 0.014/0.023 | 5.264/5.459 | 660 | 0 | 0 |
| 32 | selective | Result | 0.014/0.027 | 5.071/5.254 | 660 | 0 | 0 |
| 32 | head | Result | 0.006/0.008 | 0.086/0.104 | 270 | 0 | 0 |
| 32 | history | Result | 0.006/0.018 | 0.117/0.141 | 660 | 0 | 0 |
| 32 | progress | Result | 0.016/0.029 | 0.128/0.165 | 660 | 0 | 0 |
| 32 | direct | Limit/Index Scan | 0.04/0.068 | 0.012/0.021 | 90 | 0 | 0 |

Container CPU was 965428 µs. Memory went from 130785280 to 152784896 bytes. Harness peak RSS was 86136 KiB. The batch passed peer denial, ordering, cursor, access, timeout and rollback assertions. Portable import then passed on the clean logical target.

Common and selective searches grew together as the scoped title count went from 32 to 512. Both touched 660 shared blocks over the largest series. The function normalizes the bounded candidate set before ranking and limiting matches. Selectivity alone therefore offers little relief in this sample. The single-row 11.1 threshold applies to the direct lookup, which stayed below 0.03 ms execution p95 and used an index at every scale. No measured temporary I/O or shared reads occurred after warmup. Cold-cache behavior remains unknown. Existing indexes occupied about 55% of the largest footprint. Adding an index would also raise write and storage costs. This trial does not establish a benefit or justify changing search semantics. The falling allocation ratios reflect fixed overhead and the changing chapter mix. Do not extrapolate them to hosted capacity.
