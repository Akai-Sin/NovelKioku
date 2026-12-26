# Phase 11.6 — Isolated security, dependency and resource audit

> **Accepted for development.** Isolated performance and regression audit. [Related scope](phase-11-performance-testing-audit.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-11-accepted--2026-12-14-ict) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md) Earlier runtime descriptions apply only to this isolated scope.

## Remediation scope decided before editing

On 99ecfef, the HTTP UUID parser consumed 10,000 immediately resolved empty chunks under a 5 ms timeout. Its generator remained open after the next oversized chunk. Reject non-progress and request cleanup without waiting on untrusted teardown. Preserve the 1 KiB cap and canonical byte-wise input.

The advisory calculator returned unknown for both orders of a missing reading and a valid 75/100 publication reading. Preserve unknown for missing readings alone, but give any known threshold breach priority. No changes to percentages, provider settings, or authorization.

## Findings and limits

Review baseline 99ecfef, last executable CI [#146](https://github.com/Akai-Sin/NovelKioku/actions/runs/49264230295). Repository-wide tracked-file screening and focused control tracing. Baseline inventory includes 70 src files, 43 scripts, 12 migrations and 87 test files. Manual review prioritized trust boundaries. Synthetic inputs only. No live penetration testing or assurance of exhaustive defect detection.

| Exposure | Evidence and impact | Resolution and remaining risk |
| --- | --- | --- |
| Low, adapter availability | A non-progressing async source could occupy a request despite the byte cap. No evidence that a remote client can cause Node to emit empty chunks. | [Parser](../../../src/infrastructure/http/browser.ts) now rejects the first empty or excessive chunk, requests iterator return on early exit without waiting for cleanup, and still accepts one byte per chunk. [HTTP regression](../../../tests/support/browser-security.ts) checks no advance, cleanup and existing slow-body rejection. A stalled source still needs transport cancellation and ingress limits. |
| Moderate, operational cost | Missing telemetry could obscure a separate stop during manual interpretation of the R2 exception. Advisory only, no automated charge observed. | [Calculator](../../../src/modules/storage/quota.ts) gives valid stops priority. [Tests](../../../tests/quota.test.ts) permute missing and expired readings, preserve unknown below threshold, include reservations and retries. No automatic authorization. |
| High impact if enabled prematurely | Compromised privileged server, missing keys or an untrusted latest checkpoint could expose or lose content. | Keep private routes disconnected, maintain separate trust domains and require the hosted checks below. No evidence of current compromise. |

## Controls, data lifetime and evidence

| Operation and threat | Enforced boundary and lifetime | Negative evidence and residual risk |
| --- | --- | --- |
| Authentication and identity substitution | [Session](../../../src/infrastructure/postgres/session.ts) checks configured Auth origin, redirect denial, 5 s and 64 KiB limits, verified non-anonymous profile, subject, session and time bounds before pinned owner admission. | Provider tests and isolated Auth cover invalid identity and foreign callers. Runtime credentials must remain server-only. Verify hosted issuer, role binding, TLS and revocation. |
| Browser replay, CSRF and XSS | [Browser](../../../src/infrastructure/http/browser.ts) uses one-time five-minute flow, Secure HttpOnly host cookies, strict session, 15 min idle and 8 h absolute limits. Direct JSON POST, exact origin, CSRF on protected actions, rotation and local retirement on logout or uncertain refresh. Private JSON is no-store. | Browser smoke covers replay, expired sessions, cross-origin requests, inert text and nonce [CSP](../../../src/lib/csp.ts). Verify real PKCE, durable shared store, independent expiry, cross-worker fencing, invalidation and global limits before wiring routes. See [OWASP session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). |
| Read, catalog, search and progress | Admitted owner only. [Server](../../../src/infrastructure/server.ts) resolves scoped head before private GET, verifies digest, authenticated scope and fingerprint. Title metadata, progress and bookmarks remain in SQL. Selected chapter find stays in session memory, cleared on teardown. | Isolated SQL role and peer denials, browser logout/offline and no persistent browser state. Public preview contains synthetic data. Verify real proxy cache bypass and teardown on physical devices. |
| Publish, draft, replay and race | nk_server sets local restricted role and owner in a transaction. [Cipher store](../../../src/infrastructure/postgres/cipher-store.ts) uses nk_publisher and scoped SQL functions. Reserve request and parent, conditionally create immutable ciphertext, read back winner, verify exact text, finish atomically. Keep revisions and draft attempts until reviewed retention. | Forced RLS on cipher tables, grants, RPC denials, owner reset, stale parent, changed input and concurrent retry checks in isolated Supabase. RLS trusts the server-set identity. Never expose login or allow caller SQL. Preserve ambiguous objects for reconciliation, no automatic deletion. |
| Encryption and tampering | [Envelope](../../../src/infrastructure/postgres/envelope.ts) uses fresh AES-256-GCM data key, random 96-bit IV, authenticated context, AES-KW wrapping and separate HMAC key. SHA-256 identifies stored bytes. Keep historical key versions for retained copies. | Mutation, scope swap, wrong key, rotation and recovery tests. Trusted runtime can decrypt. Metadata, size and timing remain visible. Verify independent generation, custody, revocation, rotation and restore drills. |
| Import, export and restore | Owner-scoped canonical Vietnamese payloads only. No original fetch. [Portable](../../../src/infrastructure/postgres/portable.ts) bounds escaped and decoded bytes. Operator archives v1–v4 require separate offline custody, checkpoint and empty target. Preserve previous readable state. | Portable denial tests, [recovery](../10-recovery/phase-10-backup-disaster-recovery.md) exercises altered manifests, old keys, fencing, drain, quarantine, rollback and application readback. Verify retention and disposal of exports, independent locations, power loss, restart reconciliation, activation and rollback before live use. |
| Source, build and logs | [Tracked-file checks](../../../tests/security.test.ts) screen credential patterns and runtime logging. [Smoke](../../../scripts/smoke.ts) checks browser assets and absent routes. CI uses read-only permissions, no persisted checkout credentials, pinned actions and trusted main push cache limited to .next/cache. | Synthetic metrics only. No guarantee for history, unrecognized secrets, hosted logs or cache expiry. Inspect retention, remove private telemetry and review pins on each update. Repository settings do not enforce SHA pins. |

## Dependency and distribution review

Frozen pnpm 11.29.0 graph on Windows, including transitive packages. License counts by reported package version, all / production including optional packages.

| Declared | All | Production |
| --- | ---: | ---: |
| MIT | 303 | 47 |
| Apache-2.0 | 46 | 28 |
| Apache-2.0 AND LGPL-3.0-or-later | 1 | 1 |
| ISC | 14 | 6 |
| BSD-2-Clause | 7 | 0 |
| BSD-3-Clause | 2 | 1 |
| MPL-2.0 | 3 | 0 |
| BlueOak-1.0.0 | 3 | 0 |
| Python-2.0, CC0-1.0 (one each) | 2 | 0 |
| CC-BY-4.0, Unlicense, 0BSD (one each) | 3 | 3 |
| Total | 384 | 86 |

No manifest or lockfile change. Review installed platform variants separately. Registry advisory matching cannot detect all vulnerabilities. Preserve [AGPL-3.0-only](../../../LICENSE), copyright, visible source and license links in [preview](../../../src/app/preview/page.tsx). Before release pin the actual deployed revision and verify remote users can obtain complete matching source and build instructions under section 13. Keep private data and keys out of source.

Release follow-up: inspect actual distributed assets and native components, preserve applicable notices, attribution for caniuse-lite, sharp/libvips LGPL source and relinking conditions and any MPL file changes. Windows production package roots for @aws-sdk/{credential-provider-http,credential-provider-login,nested-clients}, @next/{env,swc-win32-x64-msvc}, client-only and server-only lack standalone LICENSE files. Reconcile upstream texts and bundled notices before distribution. postgres supplies UNLICENSE. Metadata alone cannot establish legal compliance.

## Resource headroom

From [11.1–11.5](phase-11-performance-testing-audit.md), keep serial baselines separate from contention. At 1,504 chapters and 1,280 commits, measured tables 1,048,576 B plus indexes 1,269,760 B total 2,318,336 B. Budget Auth, WAL, maintenance, other projects and backups separately. Keep raw NKCE overhead 82 B. Never assume experimental compression savings.

One synthetic owner with eight revisions and four drafts used 7,324,632 B. Two archive ceilings of 12 MiB + 16 KiB each give 975,696,720 byte-days over 30 identical daily peaks. A further maximum object exceeds the 8 MiB fixture budget. Twelve creates, readbacks and subsequent reads reserve 36 PUT and 72 GET attempts at three attempts each. Allow separately for preconditions, backup, staging and reconciliation. [R2](../../../src/infrastructure/r2/client.ts) defaults to four concurrent operations, 4 s per attempt and 10 s total. Replay still costs Auth, SQL and fingerprint CPU. The 11.3 service batch at 2 MiB measured 8,667,933 µs CPU and 437,116,928 B RSS, with 60 MiB decoded across 30 serial reads before HTTP encoding. The 11.5 mobile Studio series recorded 240 requests for 30 contexts on Windows. These include fixture assets and exclude a real hosted identity exchange. Count egress, function CPU/RSS, connections, Auth and browser requests independently. Touch automation timings do not predict hosted compute.

Defer background at 60%, publication at 75%, reads and exports at 90% of any applicable meter including reservations. Require conservative projections and account headroom. Only delayed R2 billing telemetry may use the [bounded owner exception](../03-storage/phase-03-measurement.md). No provider balance assumed. Stop on known exhaustion or material cost risk. No paid upgrades, schedules, production changes or deployment. Physical hardware, manual accessibility, independent operator drills and release authorization remain open. See the [Phase 12 scope](../12-release/phase-12-production-release.md).

## Verified results — 2026-12-14 ICT

[CI #147](https://github.com/Akai-Sin/NovelKioku/actions/runs/49267942568) verified c011e7fbeaa43b98213fd747a3fd1df90f77f89b on [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/49267942568/job/151578463849) and [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/49267942568/job/151578463181). Both passed frozen install, lint, strict typecheck, 168/168 tests each (zero failures, cancellations or skipped tests), storage benchmarks, low audit with no known vulnerabilities reported, license inventory, production build and smoke including HTTP_BROWSER_SESSION_CSRF_INPUT_CACHE_XSS_OK, four browser profiles and long content per OS. Ubuntu passed PostgreSQL 17.12 baseline and rollback, SUPABASE_HISTORY_REPLAY_OK, SUPABASE_VERIFIED_OWNER_OK, SUPABASE_ACCESS_OK, concurrent publication, portable restore and fresh identity, OBJECT_SERVICE_DRAINED and PHASE_10_INTEGRATION_OK. Only OS exclusions were the Windows environment step on Linux and PostgreSQL, database selection and Supabase integration on Windows.

No matches for the repository credential signatures across 11 local browser JS/CSS assets, eight local check logs and both downloaded job log streams. Signature checks are limited to known patterns. CI reported sharp-win32-x64 under the combined Apache and LGPL expression. Ubuntu listed sharp-linux-x64 under Apache-2.0 and sharp-libvips-linux-x64 under LGPL-3.0-or-later separately. The CI table groups package names while the Windows JSON inventory counts versions. No unknown license row appeared. Retain the distribution review above.
