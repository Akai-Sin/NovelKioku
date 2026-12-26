# Phase 11 — Performance, Testing & Audit

> **Accepted for development.** Isolated performance and regression audit. [Prior phase](../10-recovery/phase-10-backup-disaster-recovery.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-11-accepted--2026-12-14-ict) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md) Earlier runtime descriptions apply only to this isolated scope.

The seven checkpoints below divide the existing 7% weight equally. The plan separates measurement from subsequent experiments so a single noisy runner cannot justify a production change. Credit a point only after documenting the scope, evidence and limitations in PROJECT_STATUS.md. All seven checkpoints passed in isolation. See the [11.7 acceptance matrix](phase-11-acceptance.md). See the [Phase 12 scope](../12-release/phase-12-production-release.md).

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

See the [Phase 12 scope](../12-release/phase-12-production-release.md). Phase 12 and hosted operations require separate direction.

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

## 11.3 — Object storage and API performance

The V1 corpus is shared across all three workloads. Each size uses 3 warmups and 30 measured distinct chapters, serial or in ten measured batches of three. Report nearest-rank p50/p95 milliseconds per operation. Latency is diagnostic. Preserve all existing correctness gates.

- BASELINE_LOOPBACK_V1 measures serial SDK calls. OBJECT_BATCH_OK times three signed conditional PUTs together, followed by three GETs together, on both OSes. Encrypt before and verify digest, AEAD and byte identity after timing. Batch CPU covers SDK and loopback work only. Serial baseline CPU also includes crypto. Fixture timeouts are 2/6 seconds for the original serial control and production defaults of 4/10 seconds for the batch probe. Compare healthy latencies only.
- OBJECT_SERVICE_OK runs on Ubuntu after portable import and the existing draft and reader checks. Use fresh disposable Auth accounts, restricted nk_server with nk_publisher, the existing single-connection SQL pool and a signed in-memory loopback. Each owner publishes three chapters per size. The first owner warms up. Ten subsequent owners supply measured operations including pool startup where applicable. Each chapter goes through initial publish, serial read and identical publish replay, then a group of three concurrent reads. Each call verifies the session. A new publish reserves, seals, conditionally creates, reopens, verifies and commits. Replay must return the same receipt without object I/O. Require the exact text, digest, fingerprint and committed count. Reject altered idempotency input and another owner's session before object access.
- Service timings cover in-process method calls including local Auth and PostgreSQL. No public HTTP endpoint is created. Receipt bytes are UTF-8 JSON, read bytes are UTF-8 text per serial series. The publication SQL counter records reserve and finish calls including replay, excluding read-head and transaction control statements. Node CPU includes loopback, client and verification work, excluding database and Auth processes. RSS samples occur after each group and the process high-water mark includes retained fixtures. The 120-second disposable process limit and 256 MiB V8 heap are independent of RSS.

### Failure and capacity checks

OBJECT_FAULTS_OK separately injects 403, 404, 429, 503, socket loss, oversize, short and corrupt responses. Conditional 412 after a lost PUT response and a conflicting PUT must preserve the original verified ciphertext. Reject missing data without fallback. Unit tests cover successful throttle retry, four occupied slots, R2_BUSY on the fifth, drain, stalled headers and bodies, total timeout, cancellation on supported generic methods and close. Encrypted calls have no caller-provided abort signal. Keep the existing three-attempt transport cap, private no-store and If-None-Match checks. Attempt counts represent SDK operations, not billable usage. Payload excludes headers, error XML, TLS and transport overhead.

For a synthetic capacity example use two revision sets and one draft set, each containing one object at each size. Each set is 2441544 bytes including four 82-byte envelopes. Twelve objects consume 7324632 bytes, leaving 52 slots but only 1063976 bytes within the 64-object and 8 MiB boundary. One more maximum chapter cannot fit. Reserve two independent archive ceilings of 12 MiB plus 16 KiB each separately. The combined peak is 32523224 bytes or 975696720 byte-days across 30 days. This model excludes temporary staging, rollback copies beyond the two reservations and unrelated account usage. Actual archive sizes and provider placement vary.

Twelve conditional creates with twelve readbacks and twelve subsequent reads imply 12 write and 24 read operations. Reserve up to 36 PUT and 72 GET attempts before additional backup, recovery, conflict reconciliation or other traffic. The advisory quota test defers publication at 75% including existing usage and reservations. Preserve the separate background 60% and read/export 90% thresholds, free-tier headroom and delayed R2 telemetry exception. No assumed cloud balance, billing guarantee, real R2 operations or private provider benchmark. See the [Phase 12 scope](../12-release/phase-12-production-release.md).

### 11.3 measured status — 2026-12-14 ICT

[CI #144](https://github.com/Akai-Sin/NovelKioku/actions/runs/49248720609) passed on 523e2b7. Ubuntu x64 Node 24.22.3, Windows x64 Node 24.23.0. Each latency cell shows p50/p95 ms after three warmups. For each adapter workload and size, 30 PUT and 30 GET attempts with zero healthy retries. Payload is total bytes per direction. CPU and process peak refer to the three-wide run.

| OS | KiB | Serial PUT | Batch PUT | Serial GET | Batch GET | CPU µs | Peak KiB | Payload |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| linux | 16 | 1.33/2.536 | 3.348/6.115 | 1.218/2.458 | 2.695/4.155 | 106418 | 121088 | 493980 |
| linux | 64 | 1.323/1.695 | 3.115/5.368 | 1.133/1.692 | 2.567/3.558 | 92774 | 133376 | 1968540 |
| linux | 256 | 1.871/2.313 | 4.305/5.451 | 1.38/2.019 | 3.427/5.332 | 126257 | 206964 | 7866780 |
| linux | 2048 | 6.035/11.387 | 13.299/18.568 | 3.436/8.097 | 15.752/17.468 | 599507 | 375264 | 62917020 |
| win32 | 16 | 1.437/2.663 | 2.869/4.37 | 1.282/2.09 | 2.749/3.945 | 126000 | 95368 | 493980 |
| win32 | 64 | 1.402/2.603 | 2.912/4.227 | 1.218/1.722 | 2.412/3.872 | 94000 | 104648 | 1968540 |
| win32 | 256 | 1.933/2.949 | 4.186/9.632 | 1.579/3.955 | 3.35/12.066 | 156000 | 169732 | 7866780 |
| win32 | 2048 | 8.65/19.815 | 20.205/21.298 | 5.591/14.141 | 23.448/24.684 | 676000 | 319140 | 62917020 |

Isolated Ubuntu chapter service. Each measured size produced 30 publishes, 30 identical replays, 30 serial reads and 30 concurrent reads. This used 90 publication SQL calls, 30 PUT and 90 GET attempts with no retry. Offered bytes match the corresponding adapter payload above and received bytes were triple that amount. The table reports measured process CPU, maximum sampled RSS and aggregate application response sizes for 30 receipts and 30 serial reads.

| KiB | Publish | Read | Replay | Three concurrent reads | CPU µs | RSS bytes | Receipt bytes | Read bytes |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 16 | 13.782/31.96 | 7.43/8.575 | 5.629/6.65 | 13.245/25.309 | 684459 | 430219264 | 6540 | 491520 |
| 64 | 13.548/28.305 | 7.344/10.152 | 6.112/14.452 | 15.872/30.385 | 1182188 | 422207488 | 6540 | 1966080 |
| 256 | 20.067/32.581 | 9.604/13.787 | 8.734/21.788 | 18.464/32.753 | 2127509 | 425373696 | 6570 | 7864320 |
| 2048 | 87.319/96.055 | 26.075/35.188 | 38.836/43.544 | 55.227/87.918 | 8667933 | 437116928 | 6600 | 62914560 |

Including warmups, 11 owners retained 132 objects and 80570952 bytes in the fixture, 7324632 per owner. Process peak 427056 KiB. Eleven changed-input replays and twenty foreign-session operations failed without object traffic. The encrypted fault sequence on each OS recorded 3 PUT attempts, 2 precondition responses, 17 GET attempts, 49398 bytes offered and 82330 bytes received. Persistent 429, 503 and connection loss took three attempts each. Denial, missing bucket, excess and short responses took one each. Both OS suites passed cancellation, timeout, successful retry and admission tests.

Three-way contention increased individual read latency at 2 MiB. Replay avoided object I/O but still authenticated the user and recomputed the input fingerprint. The data do not isolate the cost of each component or justify raising concurrency or weakening verification. The existing adapter budgets are diagnostic and do not apply to full service latency. Hosted R2 latency, billing and available account headroom remain unverified.

## 11.4 — Compression and encryption measurements

Use pnpm benchmark:storage. scripts/benchmark-compression.ts runs a fresh Node 24 process per corpus, size and codec with a 256 MiB V8 heap and 30-second subprocess timeout. Require built-in gzip and Zstandard on both OSes. No fallback or new dependency. Three warmups followed by 30 measured samples per cell at 16, 64, 256 and 2048 KiB. Rotate the synthetic input by sample index using identical inputs for every codec. Fresh cryptographic randomness is intentional.

- V1 repeats a short Vietnamese block. It strongly favors compression. The varied corpus combines deterministic names, actions, locations and timestamps, with BOM, CRLF, combining marks and emoji. It still repeats vocabulary more than an actual novel. Noise uses seeded pseudorandom base64url text. Its restricted alphabet compresses somewhat and does not represent arbitrary binary data. Empty and tiny inputs have separate byte counts.
- Raw copies bytes. Node gzip uses level 6, 15 window bits, memory level 8 and default strategy. Zstandard uses level 3, window log 21, checksum enabled and maximum decode window log 21. Both use synchronous native calls with 16 KiB chunks. Never enable synchronous compression in a request handler based on these timings alone.
- The isolated TEST1 envelope uses a fresh 256-bit AES-GCM key wrapped by an ephemeral 256-bit AES-KW key. A 66-byte header includes magic, codec, declared plaintext and packed lengths, IV and wrapped key. Authenticate the header and synthetic owner/chapter/revision/object scope as AAD. A 16-byte GCM tag gives 82 bytes of overhead. Verify the pinned SHA-256 digest and GCM before decoding. Compute and verify the existing HMAC fingerprint only on the original and recovered UTF-8 text. Production NKCE/NKDE never receive compressed bytes. This experimental layout cannot read or replace a production envelope.
- Reject inputs over 2 MiB and bound experimental packed data to 2 MiB plus 64 KiB for codec expansion. Require exact declared output with native maxOutputLength set to the declaration (one byte minimum for empty output). This bounds returned output, not all native workspace. Reject invalid UTF-8 with fatal decoding and preserve the BOM. Tests cover altered digest, scope, codec, header, nonce and ciphertext, truncated and damaged streams, wrong lengths, malformed text and high expansion beyond the cap.
- Report nearest-rank p50/p95 in ms. Encode/decode are codec steps including raw copies. Write includes original-text fingerprint, packing, encryption, wrapping and digest. Read includes digest, authenticated unwrap/decrypt, unpacking, UTF-8 decoding and fingerprint recomputation. CPU sums process user and system time across both paths. RSS is sampled per round trip and process peak includes setup, warmups and corpus generation. No SQL, network or provider requests. Output ratio is packed bytes divided by input bytes. Savings compare equal framing. Positive byte savings do not reduce request counts.

Compressed length can disclose repeated content or similarity, especially when untrusted input shares a compression context with secrets. Never mix secrets into the corpus or share a dictionary between users. Any future format would require authenticated versioning, length policy, independent per-object compression, CPU and memory limits, portable and recovery compatibility, rollback and explicit review. Current byte accounting and locator semantics remain unchanged. Hosted costs, mobile performance and actual novel ratios remain unverified. See the [Phase 12 scope](../12-release/phase-12-production-release.md).

### 11.4 measured status — 2026-12-14 ICT

[CI #145](https://github.com/Akai-Sin/NovelKioku/actions/runs/49259383756) passed on a83b680. Both x64 jobs reported Zstandard 1.5.7. Windows used Node 24.23.0 with zlib 1.3.2.1-motley-9f9f52c. Ubuntu used Node 24.22.3 with zlib 1.3.2.1-motley-285e94b. All 72 matched series completed, covering 2160 measured round trips plus 216 warmups.

**Decision. Keep raw UTF-8 inside the existing authenticated storage format.** Zstandard level 3 is the preferred candidate for a future versioned trial if transfer or storage pressure warrants it. Compression stays disabled. The sample shows a trade-off between payload and CPU. It does not establish hosted savings or acceptable mobile memory use.

For varied 2 MiB inputs gzip saved 90.86% of payload, Zstandard 86.12%. Compared with raw, write p95 increased by 38.420 ms and 2.310 ms respectively on Windows, 33.216 ms and 4.573 ms on Ubuntu. In this series gzip used nearly twice the raw round-trip CPU. Zstandard's CPU increase was about 8% on Windows and 10% on Ubuntu. Read and RSS results vary by runner. Timing differences compare sample percentiles and do not isolate codec cost. The repeated V1 control yielded a misleadingly low Zstandard packed ratio of 0.030% at 2 MiB, versus 75.016% for noise. On both platforms the 0, 2 and 21 byte cases grew to 20, 22 and 42 bytes with gzip and 13, 15 and 34 with Zstandard before framing.

Below, input bytes per series are 491520, 1966080, 7864320 and 62914560 in ascending size order. Packed % is remaining payload. Framed totals include 2460 bytes for 30 envelopes. Saved bytes compare with the raw framed total and also represent hypothetical payload savings for one transfer of each sample. All timings are p50/p95 ms. Raw encode/decode measure copies. CPU and peak RSS cover the isolated process as described above.

<details>
<summary>Varied Vietnamese — all 24 series</summary>

| OS | KiB | Codec | Packed % | Packed B | Framed B | Saved B | Encode | Decode | Write | Read | CPU µs | Peak KiB |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| win32 | 16 | raw | 100.000 | 491520 | 493980 | 0 | 0.018/0.038 | 0.015/0.023 | 0.538/0.862 | 0.504/0.818 | 63000 | 64912 |
| win32 | 16 | gzip | 13.043 | 64110 | 66570 | 427410 | 0.352/0.459 | 0.062/0.125 | 0.82/1.331 | 0.485/0.625 | 62000 | 66408 |
| win32 | 16 | zstd | 16.255 | 79895 | 82355 | 411625 | 0.134/0.293 | 0.089/0.154 | 0.627/1.28 | 0.576/0.707 | 47000 | 66180 |
| win32 | 64 | raw | 100.000 | 1966080 | 1968540 | 0 | 0.014/0.141 | 0.041/0.058 | 1.023/1.604 | 1.042/1.186 | 109000 | 72396 |
| win32 | 64 | gzip | 10.351 | 203515 | 205975 | 1762565 | 1.295/1.513 | 0.146/0.252 | 2.177/2.723 | 1.011/1.22 | 172000 | 73296 |
| win32 | 64 | zstd | 14.524 | 285544 | 288004 | 1680536 | 0.39/0.574 | 0.216/0.298 | 1.223/1.942 | 1.076/1.435 | 126000 | 74288 |
| win32 | 256 | raw | 100.000 | 7864320 | 7866780 | 0 | 0.023/0.27 | 0.09/0.226 | 2.555/7.5 | 2.812/3.211 | 281000 | 94608 |
| win32 | 256 | gzip | 9.447 | 742918 | 745378 | 7121402 | 5.107/5.942 | 0.426/0.618 | 7.173/11.136 | 2.741/3.177 | 468000 | 87512 |
| win32 | 256 | zstd | 14.028 | 1103199 | 1105659 | 6761121 | 1.039/1.341 | 0.597/0.779 | 3.131/7.155 | 2.932/4.575 | 281000 | 88768 |
| win32 | 2048 | raw | 100.000 | 62914560 | 62917020 | 0 | 0.413/0.479 | 0.388/2.465 | 16.305/18.224 | 18.324/22.526 | 1140000 | 191916 |
| win32 | 2048 | gzip | 9.145 | 5753420 | 5755880 | 57161140 | 40.374/42.405 | 3.128/3.769 | 53.176/56.644 | 17.985/21.117 | 2203000 | 168668 |
| win32 | 2048 | zstd | 13.884 | 8735327 | 8737787 | 54179233 | 6.054/6.603 | 4.273/4.933 | 19.031/20.534 | 19.327/22.98 | 1231000 | 166780 |
| linux | 16 | raw | 100.000 | 491520 | 493980 | 0 | 0.012/0.026 | 0.013/0.019 | 0.629/1.745 | 0.485/0.746 | 52843 | 89252 |
| linux | 16 | gzip | 13.043 | 64110 | 66570 | 427410 | 0.289/0.437 | 0.06/0.119 | 0.824/2.534 | 0.493/0.719 | 59353 | 87868 |
| linux | 16 | zstd | 16.255 | 79895 | 82355 | 411625 | 0.134/0.226 | 0.073/0.158 | 0.649/1.01 | 0.545/1.334 | 53719 | 89456 |
| linux | 64 | raw | 100.000 | 1966080 | 1968540 | 0 | 0.014/0.027 | 0.008/0.02 | 0.882/1.259 | 0.84/1.19 | 64555 | 96508 |
| linux | 64 | gzip | 10.351 | 203515 | 205975 | 1762565 | 1.083/1.309 | 0.111/0.214 | 1.881/2.619 | 0.871/1.266 | 95454 | 94676 |
| linux | 64 | zstd | 14.524 | 285544 | 288004 | 1680536 | 0.26/0.489 | 0.124/0.173 | 1.05/1.611 | 0.886/1.196 | 72697 | 97708 |
| linux | 256 | raw | 100.000 | 7864320 | 7866780 | 0 | 0.022/0.036 | 0.018/0.033 | 2.175/6.073 | 2.542/3.239 | 214909 | 119436 |
| linux | 256 | gzip | 9.447 | 742918 | 745378 | 7121402 | 4.448/4.982 | 0.309/0.426 | 6.335/8.935 | 2.53/2.85 | 319458 | 115504 |
| linux | 256 | zstd | 14.028 | 1103199 | 1105659 | 6761121 | 0.757/1.118 | 0.347/0.524 | 2.611/4.391 | 2.569/4.843 | 208440 | 115456 |
| linux | 2048 | raw | 100.000 | 62914560 | 62917020 | 0 | 0.167/0.196 | 0.096/0.187 | 14.34/16.243 | 16.331/21.871 | 1030423 | 210056 |
| linux | 2048 | gzip | 9.145 | 5753420 | 5755880 | 57161140 | 35.795/36.349 | 2.098/2.33 | 47.851/49.459 | 16.217/19.74 | 2019688 | 190344 |
| linux | 2048 | zstd | 13.884 | 8735327 | 8737787 | 54179233 | 5.208/6.337 | 2.381/2.494 | 17.327/20.816 | 16.57/18.894 | 1138410 | 196536 |

</details>

<details>
<summary>Repeated V1 control — all 24 series</summary>

| OS | KiB | Codec | Packed % | Packed B | Framed B | Saved B | Encode | Decode | Write | Read | CPU µs | Peak KiB |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| win32 | 16 | raw | 100.000 | 491520 | 493980 | 0 | 0.018/0.047 | 0.016/0.035 | 0.552/0.984 | 0.507/0.683 | 32000 | 65380 |
| win32 | 16 | gzip | 3.180 | 15629 | 18089 | 475891 | 0.229/0.297 | 0.052/0.114 | 0.705/1.148 | 0.459/0.716 | 48000 | 66308 |
| win32 | 16 | zstd | 2.764 | 13588 | 16048 | 477932 | 0.102/0.284 | 0.08/0.141 | 0.593/1.06 | 0.521/0.774 | 32000 | 66188 |
| win32 | 64 | raw | 100.000 | 1966080 | 1968540 | 0 | 0.014/0.309 | 0.043/0.077 | 0.958/1.749 | 0.921/1.375 | 63000 | 68892 |
| win32 | 64 | gzip | 1.467 | 28838 | 31298 | 1937242 | 0.483/0.675 | 0.099/0.156 | 1.253/2.171 | 0.763/1.302 | 109000 | 70136 |
| win32 | 64 | zstd | 0.682 | 13410 | 15870 | 1952670 | 0.255/0.409 | 0.168/0.248 | 1.024/1.399 | 0.884/1.227 | 125000 | 71180 |
| win32 | 256 | raw | 100.000 | 7864320 | 7866780 | 0 | 0.024/0.106 | 0.092/0.215 | 2.28/6.027 | 2.373/3.003 | 173000 | 103916 |
| win32 | 256 | gzip | 0.988 | 77697 | 80157 | 7786623 | 1.475/1.918 | 0.25/0.487 | 3.121/6.913 | 2.08/3.397 | 202000 | 79224 |
| win32 | 256 | zstd | 0.179 | 14043 | 16503 | 7850277 | 0.376/0.605 | 0.299/0.525 | 1.985/5.411 | 2.103/4.295 | 219000 | 80036 |
| win32 | 2048 | raw | 100.000 | 62914560 | 62917020 | 0 | 0.445/0.578 | 0.383/0.552 | 13.981/17.441 | 14.866/19.413 | 1174000 | 168688 |
| win32 | 2048 | gzip | 0.834 | 524442 | 526902 | 62390118 | 11/12.503 | 2.281/4.612 | 20.955/25.378 | 13.451/17.315 | 1263000 | 159556 |
| win32 | 2048 | zstd | 0.030 | 18883 | 21343 | 62895677 | 1.339/1.717 | 2.335/3.578 | 11.107/14.857 | 13.451/17.16 | 905000 | 156688 |
| linux | 16 | raw | 100.000 | 491520 | 493980 | 0 | 0.012/0.031 | 0.01/0.018 | 0.537/2.486 | 0.471/0.793 | 48223 | 90076 |
| linux | 16 | gzip | 3.180 | 15629 | 18089 | 475891 | 0.157/0.232 | 0.051/0.131 | 0.67/1.213 | 0.518/1.372 | 56320 | 88020 |
| linux | 16 | zstd | 2.764 | 13588 | 16048 | 477932 | 0.091/0.221 | 0.062/0.155 | 0.648/2.487 | 0.514/0.742 | 50933 | 89464 |
| linux | 64 | raw | 100.000 | 1966080 | 1968540 | 0 | 0.014/0.033 | 0.009/0.021 | 0.83/1.442 | 0.796/1.352 | 71675 | 92156 |
| linux | 64 | gzip | 1.467 | 28838 | 31298 | 1937242 | 0.345/0.477 | 0.076/0.167 | 1.124/2.514 | 0.763/1.257 | 81279 | 94372 |
| linux | 64 | zstd | 0.682 | 13410 | 15870 | 1952670 | 0.113/0.3 | 0.079/0.119 | 0.932/2.464 | 0.733/1.713 | 73750 | 95144 |
| linux | 256 | raw | 100.000 | 7864320 | 7866780 | 0 | 0.021/0.03 | 0.017/0.037 | 1.867/3.584 | 2.156/5.056 | 191476 | 111452 |
| linux | 256 | gzip | 0.988 | 77697 | 80157 | 7786623 | 1.081/1.335 | 0.165/0.318 | 2.577/4.466 | 1.925/5.107 | 190777 | 100916 |
| linux | 256 | zstd | 0.179 | 14043 | 16503 | 7850277 | 0.149/0.524 | 0.131/0.292 | 1.642/2.612 | 1.903/4.279 | 156676 | 102804 |
| linux | 2048 | raw | 100.000 | 62914560 | 62917020 | 0 | 0.108/0.219 | 0.164/0.347 | 12.206/16.501 | 13.303/20.517 | 986642 | 207440 |
| linux | 2048 | gzip | 0.834 | 524442 | 526902 | 62390118 | 7.933/8.65 | 0.995/1.711 | 17.773/22.472 | 11.601/17.263 | 1044010 | 187660 |
| linux | 2048 | zstd | 0.030 | 18883 | 21343 | 62895677 | 0.989/2.169 | 0.798/1.139 | 10.689/13.902 | 11.402/16.713 | 873309 | 173128 |

</details>

<details>
<summary>Base64url noise — all 24 series</summary>

| OS | KiB | Codec | Packed % | Packed B | Framed B | Saved B | Encode | Decode | Write | Read | CPU µs | Peak KiB |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| win32 | 16 | raw | 100.000 | 491520 | 493980 | 0 | 0.019/0.033 | 0.015/0.029 | 0.469/0.737 | 0.408/0.532 | 47000 | 66476 |
| win32 | 16 | gzip | 75.433 | 370770 | 373230 | 120750 | 0.385/0.517 | 0.089/0.148 | 0.828/1.101 | 0.444/0.608 | 94000 | 68680 |
| win32 | 16 | zstd | 75.306 | 370142 | 372602 | 121378 | 0.142/0.26 | 0.094/0.186 | 0.562/1.051 | 0.469/0.741 | 47000 | 68708 |
| win32 | 64 | raw | 100.000 | 1966080 | 1968540 | 0 | 0.013/0.043 | 0.043/0.072 | 0.744/1.013 | 0.695/0.86 | 78000 | 71396 |
| win32 | 64 | gzip | 75.350 | 1481437 | 1483897 | 484643 | 1.514/1.832 | 0.308/0.398 | 2.177/2.723 | 0.943/1.076 | 109000 | 74280 |
| win32 | 64 | zstd | 75.076 | 1476060 | 1478520 | 490020 | 0.343/0.515 | 0.282/0.333 | 1.058/1.585 | 0.901/1.06 | 109000 | 73972 |
| win32 | 256 | raw | 100.000 | 7864320 | 7866780 | 0 | 0.022/0.176 | 0.09/0.206 | 1.608/5.699 | 1.573/1.998 | 156000 | 92652 |
| win32 | 256 | gzip | 75.329 | 5924113 | 5926573 | 1940207 | 6.058/6.618 | 1.027/1.213 | 7.49/11.566 | 2.455/4.27 | 344000 | 93964 |
| win32 | 256 | zstd | 75.028 | 5900419 | 5902879 | 1963901 | 0.811/1.22 | 0.795/0.968 | 2.157/5.621 | 2.136/3.05 | 266000 | 92924 |
| win32 | 2048 | raw | 100.000 | 62914560 | 62917020 | 0 | 0.41/0.556 | 0.387/0.432 | 9.124/13.327 | 8.991/11.664 | 905000 | 164188 |
| win32 | 2048 | gzip | 75.323 | 47389335 | 47391795 | 15525225 | 48.963/52.423 | 8.067/8.522 | 57.149/62.068 | 15.942/18.694 | 2329000 | 164960 |
| win32 | 2048 | zstd | 75.016 | 47196057 | 47198517 | 15718503 | 4.663/7.201 | 6.057/8.116 | 12.48/18.011 | 13.811/16.638 | 921000 | 165140 |
| linux | 16 | raw | 100.000 | 491520 | 493980 | 0 | 0.013/0.019 | 0.013/0.024 | 0.498/1.625 | 0.415/1.194 | 47863 | 90940 |
| linux | 16 | gzip | 75.433 | 370770 | 373230 | 120750 | 0.318/0.467 | 0.086/0.141 | 0.743/2.957 | 0.462/1.665 | 55173 | 90468 |
| linux | 16 | zstd | 75.306 | 370142 | 372602 | 121378 | 0.123/0.224 | 0.08/0.128 | 0.646/2.349 | 0.497/1.256 | 51468 | 91488 |
| linux | 64 | raw | 100.000 | 1966080 | 1968540 | 0 | 0.013/0.018 | 0.009/0.03 | 0.609/1.408 | 0.484/0.918 | 44541 | 95288 |
| linux | 64 | gzip | 75.350 | 1481437 | 1483897 | 484643 | 1.335/1.776 | 0.266/0.383 | 1.913/4.094 | 0.74/1.086 | 101246 | 96172 |
| linux | 64 | zstd | 75.076 | 1476060 | 1478520 | 490020 | 0.173/0.467 | 0.148/0.245 | 0.74/2.245 | 0.64/1.276 | 66610 | 96748 |
| linux | 256 | raw | 100.000 | 7864320 | 7866780 | 0 | 0.021/0.048 | 0.017/0.039 | 1.083/4.345 | 1.14/1.693 | 133978 | 114960 |
| linux | 256 | gzip | 75.329 | 5924113 | 5926573 | 1940207 | 5.519/6.188 | 0.912/0.996 | 6.517/8.731 | 1.91/2.533 | 307976 | 119224 |
| linux | 256 | zstd | 75.028 | 5900419 | 5902879 | 1963901 | 0.446/1.166 | 0.446/0.616 | 1.363/4.619 | 1.438/2.174 | 146067 | 119568 |
| linux | 2048 | raw | 100.000 | 62914560 | 62917020 | 0 | 0.116/0.218 | 0.098/0.356 | 5.867/10.099 | 5.667/11.51 | 535964 | 193936 |
| linux | 2048 | gzip | 75.323 | 47389335 | 47391795 | 15525225 | 44.706/45.336 | 6.756/8.117 | 49.869/53.587 | 11.718/16.827 | 2024787 | 193416 |
| linux | 2048 | zstd | 75.016 | 47196057 | 47198517 | 15718503 | 3.104/4.836 | 3.094/4.158 | 8.193/13.34 | 7.979/13.334 | 662801 | 196000 |

</details>

## 11.5 — Library, Reader and Translation Studio

Run pnpm smoke after the production build. Preserve BASELINE_PREVIEW_V1 for the warm HTTP preview and existing security, offline, accessibility and editor checks. scripts/benchmark-browser.ts then launches Chrome with a separate 240-second suite deadline. Use the same synthetic Vietnamese input for each area and profile. No real data or network endpoint is involved.

### Method

- Desktop uses 1440×900 with keyboard activation. Mobile uses 390×844 with touch enabled and a tap to open the chapter. Both are desktop Chromium engines under Playwright. Each profile and area gets three warmup contexts, 30 measured fresh contexts with 64 KiB inputs and one separate 256 KiB regression. The browser process stays warm. Each new context starts with empty site state. Repeat reload and save within the active page to measure warm interactions. Assets remain private and no-store.
- Library and Reader cover paging through a 20-item shelf, manual refresh, title search, opening a chapter, scrolling to the end, reloading, finding a unique Vietnamese marker, jumping to the selected range and teardown. Studio covers editing, whitespace preview and cancellation, two manual saves, conflict and teardown. Verify the exact BOM, CRLF, combining marks and emoji through the draft binding, textarea LF display and preservation of the conflicting edit. Control replies are deterministic in-memory bindings. These measurements exclude SQL, server-side search, cryptography and real network latency.
- Navigation load and first contentful paint come from Chromium entries. Report paint percentiles only with all 30 entries. Ready is elapsed page time to Playwright confirmation of the first title or editable field. Action timings include automation, locator waits and the specified result check. Scroll measures an end jump through one frame, not continuous scroll FPS. The find interval ends after keyboard activation with selection checked separately. Teardown measures clearing the mounted DOM, excluding browser shutdown.
- CDP thread ticks provide renderer task, script and layout CPU durations before teardown. They overlap and must not be summed. Report JS heap in bytes and observed DOM element counts at checkpoints. Long tasks come from the browser observer. Node CPU and process peak RSS are harness metrics including warmups and exclude Chrome processes. CPU and JS heap are not whole-device utilization or proof of memory safety.
- Count intercepted GET requests, successful responses and decoded asset bytes. Binding counts and UTF-8 JSON argument and result lengths exclude protocol framing and the unacknowledged close notification. These are separate from HTTP. Keep blocked service workers, no unexpected requests, no persisted browser state and teardown assertions.
- Check one main landmark, named interactive controls, keyboard focus indicator, current contrast thresholds, visible button and summary targets at least 44×44 CSS pixels, reduced motion, landscape orientation, 320 px reflow, 2× simulated pinch scale and 200% text. The existing preview suite adds forced colors, spacing and accessibility checks. Automated coverage cannot establish WCAG compliance. Manual screen-reader testing, physical Android/iOS hardware, actual device zoom, other engines, slow connections and hosted latency remain unverified.

### Reader regression

On a Windows Chrome 159 fixture with the active middle match of a 64 KiB chapter, the selected text survived rotation but its top moved to −1580 CSS px in an 844×390 viewport. At 320 px and enlarged text it was far below the viewport. The active match now follows reflow only when it would disappear. Release its observer on user navigation, blur, search reset or teardown. The same local probe measured 130 px after rotation and 267 px at the narrow enlarged setting. Verify the original text-node offset and selected marker, viewport intersection, then keyboard navigation to the beginning followed by another resize without jumping back. No reading progress is written by this behavior.

Keep latency diagnostic. Compare only like inputs, Chrome versions and interaction methods. Investigate repeated regressions against the same profile and existing preview budget. See the [Phase 12 scope](../12-release/phase-12-production-release.md).

### 11.5 measured status — 2026-12-14 ICT

[CI #146](https://github.com/Akai-Sin/NovelKioku/actions/runs/49264230295) passed on d74b320. Ubuntu x64 Node 24.22.3 and Chromium 158.0.8127.88, Windows x64 Node 24.23.0 and Chromium 158.0.8127.108. Eight series, each with three warmups and 30 measured contexts, plus eight 256 KiB regression visits. All latency pairs are p50/p95 in milliseconds. Mobile denotes touch emulation. The separate warm HTTP preview load was 53.212/65.333 ms on Ubuntu and 59.682/72.485 ms on Windows.

| OS | Profile | Area | Load | Ready | FCP | Teardown | DOM elements |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| linux | desktop | shelf | 29.2/35.6 | 69/78.5 | 52/72 | 2.267/3.692 | 178/178 |
| linux | desktop | studio | 38.6/42.9 | 104.3/115.3 | 108/116 | 3.52/4.38 | 61/61 |
| linux | mobile | shelf | 27.3/34.2 | 64.8/72.8 | 44/64 | 1.968/2.577 | 178/178 |
| linux | mobile | studio | 36.6/43.5 | 105/121.4 | 104/124 | 3.53/3.991 | 61/61 |
| win32 | desktop | shelf | 23.2/27 | 68/78.3 | 48/68 | 2.459/3.41 | 178/178 |
| win32 | desktop | studio | 30.4/33.9 | 110.7/117.7 | 112/128 | 3.672/5.057 | 61/61 |
| win32 | mobile | shelf | 24.5/27 | 70.2/76.5 | 48/60 | 2.404/3.207 | 178/178 |
| win32 | mobile | studio | 31.8/50.2 | 115.5/139.1 | 116/136 | 4.27/5.008 | 61/61 |

| OS | Profile | Page | Refresh | Title search | Open chapter | Scroll | Warm reload | Find and select |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| linux | desktop | 16.076/19.282 | 21.05/29.71 | 12.967/16.545 | 23.928/31.893 | 13.151/20.649 | 14.56/18.114 | 11.258/12.445 |
| linux | mobile | 14.191/20.9 | 16.364/19.326 | 12.643/15.085 | 70.415/73.101 | 9.873/11.405 | 14.774/15.144 | 10.044/11.007 |
| win32 | desktop | 13.569/36.16 | 11.841/15.566 | 10.254/15.668 | 32.652/41.558 | 11.357/19.821 | 14.265/15.584 | 12.746/17.204 |
| win32 | mobile | 13.856/16.387 | 12.654/16.605 | 11.103/13.911 | 73.109/97.956 | 12.712/17.027 | 15.675/17.796 | 14.723/18.715 |

| OS | Profile | Input | Preview | Save | Warm save | Conflict |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| linux | desktop | 15.759/19.816 | 19.903/24.749 | 14.452/18.408 | 12.369/18.369 | 10.384/12.99 |
| linux | mobile | 15.305/19.571 | 16.557/22.4 | 14.916/19.071 | 11.366/18.927 | 10.328/11.846 |
| win32 | desktop | 14.04/15.691 | 16.175/17.508 | 13.342/15.205 | 12.684/15.245 | 11.673/13.492 |
| win32 | mobile | 15.038/17.073 | 16.156/17.478 | 13.49/15.272 | 13.306/15.166 | 12.617/14.169 |

| OS | Profile | Area | Task CPU ms | Script ms | Layout ms | JS heap bytes | Node CPU µs | Node peak KiB |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| linux | desktop | shelf | 132.56/137.226 | 6.586/7.156 | 21.643/24.044 | 7464928/7505504 | 2646887 | 282208 |
| linux | desktop | studio | 135.967/140.951 | 19.689/21.82 | 19.772/24.24 | 4698044/4871520 | 2125770 | 353520 |
| linux | mobile | shelf | 133.988/140.816 | 6.869/7.241 | 22.214/23.178 | 7553720/7579404 | 2206513 | 370296 |
| linux | mobile | studio | 135.221/143.207 | 19.222/21.488 | 19.36/24.002 | 4672504/4841140 | 2031273 | 376300 |
| win32 | desktop | shelf | 165.661/195.861 | 7.528/9.013 | 52.783/64.599 | 4639040/7499844 | 2828000 | 232460 |
| win32 | desktop | studio | 164.186/189.1 | 16.753/17.913 | 46.723/50.335 | 4736356/4821440 | 2438000 | 314496 |
| win32 | mobile | shelf | 181.22/223.948 | 8.492/10.359 | 55.059/63.84 | 5045696/7540660 | 2656000 | 333892 |
| win32 | mobile | studio | 174.521/186.754 | 16.435/17.88 | 48.272/50.944 | 4810680/4952064 | 2501000 | 344368 |

| OS | Profile | Area | Requests | Responses | Asset bytes | Binding calls | Argument bytes | Result bytes |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| linux | desktop | shelf | 90 | 90 | 1336830 | 210 | 3090 | 4160206 |
| linux | desktop | studio | 240 | 240 | 1325940 | 120 | 6081354 | 2033138 |
| linux | mobile | shelf | 90 | 90 | 1336830 | 210 | 3090 | 4160206 |
| linux | mobile | studio | 240 | 240 | 1325940 | 120 | 6081354 | 2033138 |
| win32 | desktop | shelf | 90 | 90 | 1348110 | 210 | 3090 | 4160206 |
| win32 | desktop | studio | 240 | 240 | 1333620 | 120 | 6081354 | 2033138 |
| win32 | mobile | shelf | 90 | 90 | 1348110 | 210 | 3090 | 4160206 |
| win32 | mobile | studio | 240 | 240 | 1333620 | 120 | 6081354 | 2033138 |

FCP was available in all 240 measured contexts. No long tasks were reported in the observed intervals. The slower touch open includes a Playwright tap while desktop uses Enter, so the difference does not isolate device speed. No evidence supports a broader styling or rendering change. The active match regression passed in both orientations, at enlarged text and after manual navigation. All Studio conflicts preserved unsaved edits. Warm preview minimum normal contrast ratios were 4.90 for text, 3.07 for borders and 5.98 for focus. Browser storage, CSP, no-store, offline behavior and teardown checks passed. No physical device or manual accessibility acceptance is claimed.

## 11.6 — Security, dependency and resource audit

See the [control matrix, findings, inventory and headroom model](phase-11-security-audit.md). Retain all prior gates. No release or operational authorization.
