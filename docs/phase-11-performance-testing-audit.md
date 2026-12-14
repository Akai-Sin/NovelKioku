# Phase 11 — Performance, Testing & Audit

The seven checkpoints below divide the existing 7% weight equally. The plan separates measurement from subsequent experiments so a single noisy runner cannot justify a production change. Credit a point only after documenting the scope, evidence and limitations in PROJECT_STATUS.md. 11.3 is verified. Authorization extends through 11.4.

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

Stop before 11.5. Phase 12 and hosted operations require separate direction.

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

Twelve conditional creates with twelve readbacks and twelve subsequent reads imply 12 write and 24 read operations. Reserve up to 36 PUT and 72 GET attempts before additional backup, recovery, conflict reconciliation or other traffic. The advisory quota test defers publication at 75% including existing usage and reservations. Preserve the separate background 60% and read/export 90% thresholds, free-tier headroom and delayed R2 telemetry exception. No assumed cloud balance, billing guarantee, real R2 operations or private provider benchmark. Stop before 11.5.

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

Compressed length can disclose repeated content or similarity, especially when untrusted input shares a compression context with secrets. Never mix secrets into the corpus or share a dictionary between users. Any future format would require authenticated versioning, length policy, independent per-object compression, CPU and memory limits, portable and recovery compatibility, rollback and explicit review. Current byte accounting and locator semantics remain unchanged. Hosted costs, mobile performance and actual novel ratios remain unverified. Stop before 11.5.
