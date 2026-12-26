# Phase 11 — Final regression and acceptance

> **Accepted for development.** Isolated performance and regression audit. [Related scope](phase-11-performance-testing-audit.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-11-accepted--2026-12-14-ict) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md) Earlier runtime descriptions apply only to this isolated scope.

Isolated development only. See the [measurement protocol](phase-11-performance-testing-audit.md), [security review](phase-11-security-audit.md), [recovery drill](../10-recovery/phase-10-backup-disaster-recovery.md) and [current status](../../../PROJECT_STATUS.md). The public preview displays completed phases. No user data, live provider access or production approval is implied.

## Acceptance matrix

| Step | Original evidence | Required repeat and decision |
| --- | --- | --- |
| 11.1 Baseline | [#142 d27be64](https://github.com/Akai-Sin/NovelKioku/actions/runs/49242413588) | Four loopback sizes, exact synthetic Vietnamese bytes, 82 B envelope overhead, one successful PUT and GET per pair, read-only single-row lookup after restore and 30 preview loads. Keep latency diagnostic. |
| 11.2 Metadata | [#143 4638d69](https://github.com/Akai-Sin/NovelKioku/actions/runs/49244981393) | PostgreSQL 17.12, three scales, seven queries per scale, 693 EXPLAIN calls including warmups, owner separation, rollback, timeout and clean connection. Compare logical rows separately from index page allocation. |
| 11.3 Storage | [#144 523e2b7](https://github.com/Akai-Sin/NovelKioku/actions/runs/49248720609) | Four serial and four concurrent sizes per OS. Fault attempts in order for denial, absent bucket, throttle, unavailable, transport, oversize and truncation must be 1/1/3/3/3/1/1. Require four authenticated Ubuntu service sizes, foreign and changed-input refusals, idempotent replay, conflict and drain. |
| 11.4 Codecs | [#145 a83b680](https://github.com/Akai-Sin/NovelKioku/actions/runs/49259383756) | 36 series per OS with byte-exact restore and bounded rejection. Compare matched corpora, including noisy data. Keep raw storage. Compression remains experimental. |
| 11.5 Browser | [#146 d74b320](https://github.com/Akai-Sin/NovelKioku/actions/runs/49264230295) | Verify active find on reflow, manual navigation, long text, keyboard and touch, accessibility, exact conflict draft preservation and teardown. [#148 d11b003](https://github.com/Akai-Sin/NovelKioku/actions/runs/49270316930) adds a recent UI comparison only. |
| 11.6 Security | [#147 c011e7f](https://github.com/Akai-Sin/NovelKioku/actions/runs/49267942568) | Recheck empty and oversized input cleanup, mixed-meter defer precedence, migration hashes, CI pins and cache scope, private session, access, crypto and recovery controls below. |
| 11.7 Regression | [#149 73f8118](https://github.com/Akai-Sin/NovelKioku/actions/runs/49272581064) | Compare full manual run with the normal preview push. [Preview push #150](https://github.com/Akai-Sin/NovelKioku/actions/runs/49274612318) passed both OS jobs, isolated Ubuntu integration and the visible 7/7 row. |

## Matched measurements

### Serial baseline and production-build preview

At 2 MiB, seal and open include the raw authenticated envelope. PUT and GET use loopback. HTML is decoded bytes per navigation. Times throughout are p50/p95 in ms over 30 samples after three warmups. Compare the same OS and fixture. A dash denotes a series unavailable in that run.

| CI | OS | Node | Chrome | Load | HTML B | Seal | Open | PUT | GET |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 142 | linux | v24.22.3 | 158.0.8127.88 | 73.187/85.05 | 31126 | 8.922/13.359 | 4.235/9.011 | 5.737/12.18 | 3.061/7.993 |
| 142 | win32 | v24.23.0 | 158.0.8127.108 | 74.956/97.217 | 31126 | 8.96/18.199 | 5.713/13.586 | 7.68/18.552 | 4.733/16.654 |
| 143 | linux | v24.22.3 | 158.0.8127.88 | 69.314/83.14 | 31126 | 8.819/16.837 | 3.804/9.794 | 5.37/10.29 | 2.953/8.421 |
| 143 | win32 | v24.23.0 | 158.0.8127.108 | 46.81/53.763 | 31126 | 4.702/9.36 | 2.767/8.95 | 4.961/12.578 | 3.105/8.616 |
| 144 | linux | v24.22.3 | 158.0.8127.88 | 71.264/88.343 | 31126 | 9.435/16.444 | 4.281/10.236 | 6.035/11.387 | 3.436/8.097 |
| 144 | win32 | v24.23.0 | 158.0.8127.108 | 79.406/103.926 | 31126 | 10.796/21.977 | 6.255/15.366 | 8.65/19.815 | 5.591/14.141 |
| 145 | linux | v24.22.3 | 158.0.8127.88 | 69.308/87.545 | 31126 | 8.639/12.994 | 4.226/8.437 | 5.463/9.421 | 2.957/7.638 |
| 145 | win32 | v24.23.0 | 158.0.8127.108 | 78.973/98.211 | 31126 | 9.094/18.543 | 5.336/15.117 | 7.103/17.747 | 5.631/15.403 |
| 146 | linux | v24.22.3 | 158.0.8127.88 | 53.212/65.333 | 31126 | 7.798/11.468 | 4.121/7.657 | 5.116/9.497 | 2.713/7.705 |
| 146 | win32 | v24.23.0 | 158.0.8127.108 | 59.682/72.485 | 31126 | 5.325/13.722 | 3.128/12.623 | 5.963/15.879 | 3.707/7.26 |
| 147 | linux | v24.22.3 | 158.0.8127.88 | 61.598/79.605 | 31126 | 8.249/12.374 | 3.733/8.94 | 5.725/11.416 | 3.251/4.224 |
| 147 | win32 | v24.23.0 | 158.0.8127.108 | 74.853/93.178 | 31126 | 10.593/22.404 | 6.188/15.627 | 8.139/19.349 | 5.544/12.938 |
| 148 | linux | v24.22.3 | 158.0.8127.88 | 50.021/64.585 | 31126 | 7.365/11.733 | 3.68/7.707 | 4.827/9.339 | 2.541/6.992 |
| 148 | win32 | v24.23.0 | 158.0.8127.108 | 62.756/71.535 | 31126 | 6.845/16.171 | 3.869/11.789 | 6.116/16.947 | 3.991/11.009 |
| 149 | linux | v24.22.3 | 158.0.8127.88 | 52.21/80.732 | 31126 | 7.402/12.506 | 4.55/8.209 | 4.743/10.502 | 2.667/3.272 |
| 149 | win32 | v24.23.0 | 158.0.8127.108 | 80.1/104.968 | 31126 | 11.129/22.616 | 6.331/15.91 | 9.132/22.507 | 5.948/13.601 |
| 150 | linux | v24.22.3 | 158.0.8127.88 | 56.762/70.922 | 31562 | 6.019/10.652 | 2.793/8.616 | 4.404/8.846 | 2.159/6.719 |
| 150 | win32 | v24.23.0 | 158.0.8127.108 | 62.287/78.721 | 31562 | 6.819/16.066 | 3.952/12.202 | 6.61/16.952 | 4.041/14.558 |

### Concurrency, service and codec

2 MiB objects. Batch uses three concurrent SDK operations. Authenticated service columns include admission and SQL on Ubuntu. Concurrent read uses width three. The experimental Zstandard write uses the varied fixture.

| CI | OS | Batch PUT | Batch GET | Publish | Read | Replay | Concurrent read | Zstd write |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 144 | linux | 13.299/18.568 | 15.752/17.468 | 87.319/96.055 | 26.075/35.188 | 38.836/43.544 | 55.227/87.918 | - |
| 144 | win32 | 20.205/21.298 | 23.448/24.684 | - | - | - | - | - |
| 145 | linux | 13.524/17.034 | 15.169/17.949 | 82.62/90.641 | 25.825/33.566 | 32.17/41.655 | 55.082/86.22 | 17.327/20.816 |
| 145 | win32 | 17.394/18.295 | 23.201/27.073 | - | - | - | - | 19.031/20.534 |
| 146 | linux | 12.958/15.894 | 13.342/13.681 | 74.337/84.217 | 22.862/31.017 | 29.172/38.323 | 48.133/81.48 | 15.284/17.833 |
| 146 | win32 | 12.895/16.046 | 16.107/18.219 | - | - | - | - | 12.703/14.606 |
| 147 | linux | 13.083/15.951 | 14.119/15.431 | 77.098/92.069 | 23.052/31.782 | 36.77/44.479 | 49.77/77.421 | 16.976/20.493 |
| 147 | win32 | 19.855/20.789 | 23.189/28.541 | - | - | - | - | 21.908/24.651 |
| 148 | linux | 11.908/15.168 | 12.806/13.613 | - | - | - | - | 15.188/17.382 |
| 148 | win32 | 21.479/24.87 | 11.318/12.067 | - | - | - | - | 16.09/17.973 |
| 149 | linux | 12.422/15.564 | 12.961/14.269 | 76.16/89.789 | 22.567/30.319 | 28.907/38.566 | 49.802/78.462 | 15.295/17.039 |
| 149 | win32 | 21.068/22.507 | 24.064/26.435 | - | - | - | - | 22.644/25.464 |
| 150 | linux | 10.599/13.864 | 11.953/13.223 | 63.677/73.494 | 20.485/32.098 | 24.819/33.042 | 44.719/66.706 | 14.28/18.445 |
| 150 | win32 | 14.266/15.033 | 17.113/17.727 | - | - | - | - | 15.979/18.251 |

### Reader and Studio

Desktop opens with Enter. Touch uses Chromium emulation. The difference includes automation overhead. Each run from #146 has four 64 KiB series per OS plus 256 KiB long-content checks.

| CI | OS | Desktop open | Touch open | Touch first save |
| --- | --- | --- | --- | --- |
| 146 | linux | 23.928/31.893 | 70.415/73.101 | 14.916/19.071 |
| 146 | win32 | 32.652/41.558 | 73.109/97.956 | 13.49/15.272 |
| 147 | linux | 35.028/41.605 | 70.266/80.17 | 16.032/22.614 |
| 147 | win32 | 41.648/44.965 | 91.971/95.518 | 15.16/17.33 |
| 148 | linux | 21.498/29.663 | 61.491/73.394 | 14.503/21.188 |
| 148 | win32 | 34.973/39.564 | 79.279/88.65 | 12.469/13.486 |
| 149 | linux | 24.814/33.332 | 61.477/68.54 | 16.779/20.363 |
| 149 | win32 | 47.683/56.199 | 85.719/96.827 | 17.312/19.659 |
| 150 | linux | 31.869/40.796 | 65.762/75.578 | 15.989/21.966 |
| 150 | win32 | 34.516/38.348 | 76.717/92.463 | 12.551/14.283 |

## Isolated regression evidence

[CI #149](https://github.com/Akai-Sin/NovelKioku/actions/runs/49272581064) on 73f8118 passed on Ubuntu 151594393632 and Windows 151594394190. Both passed frozen install, lint, typecheck, 168/168 tests each (zero failed, cancelled or skipped), storage benchmarks, low audit with no known vulnerabilities reported, license inventory, build and smoke. Manual dispatch skipped push-only caching on both platforms. Ubuntu skipped Windows setup and passed PostgreSQL 17.12 baseline and rollback, Supabase history, replay, access, recovery and portable fresh identity. Windows skipped the three Linux database steps. Local Windows Node 24.24.0 with pnpm 11.29.0 passed all application gates.

The Ubuntu lookup p95 was 0.239 ms planning and 0.088 ms execution across 30 lookups. At 1,504 chapters, 763,662 logical bytes matched #143. Allocation changed from 2,318,336 B to 2,301,952 B with index page variation. The 693-probe run rolled back. Service drain confirmed 132 objects, 80,570,952 B retained across 11 owners and 31 refusals. Fault counts matched the matrix. At 2 MiB the 30-pair loopback runs used 1,182,195/2,017,000 µs CPU and process peaks 317,876/265,096 KiB on Ubuntu/Windows. Both stayed inside the initial diagnostic budgets. All 240 measured browser visits returned FCP and zero observed long tasks. Windows warm load and desktop open p95 rose over 25% from #148 on unchanged application code. The preview push repeated both measurements below.

The clean restore verified 25 objects and two expected absences. Exactly one deliberately later edit fell outside the snapshot. End-to-end recovery was 21,865 ms in one trial. Retention kept two generations after 21 refusals, reducing 92,640 B to 61,760 B. No production recovery objective follows.

## Verified preview and closure — 2026-12-14 ICT

[CI #150](https://github.com/Akai-Sin/NovelKioku/actions/runs/49274612318) verified 4bf08608bc63d828f4441f78ac74ceb6e896860e on [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/49274612318/job/151601382402) and [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/49274612318/job/151601383158). Both passed frozen install, lint, strict typecheck, 168/168 tests each (zero failures, cancellations or skipped tests), storage and codec benchmarks, low audit with no known vulnerabilities reported, license listing, build, HTTP and browser smoke. Ubuntu skipped only Windows environment verification. Windows skipped only the three Linux database steps. Ubuntu passed PostgreSQL 17.12 baseline and rollback, isolated Supabase migration history, idempotent replay, access and recovery including portable fresh identity. The built preview passed the eleven-row check with 7/7 for Phase 11 and 97% weighted progress. Local Windows Node 24.24.0 and pnpm 11.29.0 passed all application checks again.

- The preview grew by 436 decoded bytes to 31,562 B. Windows load and desktop open p95 returned to 78.721 and 38.348 ms after the #149 increase. The rise did not persist. Both OSes passed reflow at 320, 768 and 1440 px, all eight browser profiles, 240 FCP observations and zero observed long tasks. Local synthetic sessions exercised CSP nonces, no-store, CSRF, inert text, rotation, expiry and teardown.
- The restored single-row diagnostic measured 0.290/0.105 ms planning/execution p95 and 704,512 B allocated. Scale totals were 499,712 / 958,464 / 2,318,336 B with 693 EXPLAIN calls, no temporary blocks and a clean rollback. The largest common/selective searches measured 5.244/5.052 ms p95 against 5.459/5.254 in #143. These wider searches are distinct from the single-row budget. No reproducible change requiring an index or policy edit emerged.
- Serial 2 MiB CPU was 950,641/1,780,000 µs and peak 314,076/274,128 KiB on Ubuntu/Windows. All four healthy sizes passed with zero retries, including the concurrent adapter. Fault attempts matched 1/1/3/3/3/1/1. Service drain matched #149. The 2 MiB varied corpus stored 62,917,020 / 5,755,880 / 8,737,787 B for raw/gzip/Zstandard over 30 samples, matching #145. Keep raw authenticated storage.
- The twelve migration hashes, restricted SQL role and RLS denials, login and owner scope, exact UTF-8 replay, key rotation, authenticated envelope digest and fingerprint, concurrent publication and historical locators passed. The v1–v4 recovery suite retained wrong or unavailable key rejection, rollback and quarantine. The final single recovery sample took 26,273 ms end to end, restoring 25 objects with two expected absences and one post-snapshot edit missed by design. Retention kept two generations, rejected 21 unsafe cases and reduced 92,691 B to 61,794 B. Fresh-identity portable restore passed separately.
- HTTP early cleanup and quota stop precedence passed alongside workflow SHA and cache guards. The license categories matched #147 per platform and the local Windows graph still reported 384 package versions. No credential pattern matched the two #150 job streams, 11 local browser assets or nine local check logs. Pattern screening and advisory results cannot prove absence of secrets or defects. The unchanged synthetic capacity case still reserves 36 PUT and 72 GET attempts plus separate backup traffic, with 975,696,720 projected byte-days over 30 days including two archive ceilings. No cloud balance inferred.

All seven checkpoints passed for isolated development. See the [Phase 12 scope](../12-release/phase-12-production-release.md).

## Outstanding release conditions

Keep the [security audit](phase-11-security-audit.md) and [readiness requirements](../04-security/phase-04-readiness.md) in force. Verify independent key and checkpoint custody, restart and power-loss reconciliation, hosted TLS and roles, private bucket, durable sessions, ingress and revocation, cutover and rollback, actual resource headroom, physical devices, manual assistive technology, distribution notices and version-matched corresponding source. Preserve bounded retries and reservations, the limited R2 telemetry exception and mandatory stop on known exhaustion or material cost risk. No paid upgrade, deployment or release. [12.1 Final UI/UX Polish](../12-release/phase-12-production-release.md) requires separate direction and owner design review.
