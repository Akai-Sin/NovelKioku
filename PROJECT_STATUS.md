# NovelKioku — Project Status

- Current software phase: 03 — Database & Storage (03.1 SQL test delimiter fix and AGPL license pending CI; 0/8 verified)
- Foundation: Phase 01 accepted on 2026-12-12 (10/10)
- Status: In progress
- Target milestone: v0.1.0 (not released)
- System Architecture: Phase 02 accepted on 2026-12-12 (6/6, design/prototype scope)
- Accepted phases: 2/12
- Verified overall milestone progress: 12% by roadmap weight

## Phase 01 acceptance — 2026-12-12

- Foundation is **10/10 (100%)**. The protected preview and cloud account readiness checks are complete. Foundation accounts for 5% of the full roadmap. At Foundation acceptance, Phase 02 was 4/6 and weighted checklist progress was 9.67%. Phase 02 has since been accepted at 6/6; see the current acceptance section below.
- [CI 48947397047](https://github.com/Akai-Sin/NovelKioku/actions/runs/48947397047) at `3dbde32` passed frozen install, lint, strict typecheck, all 44 tests, synthetic benchmark, high-severity audit gate, production build and HTTP smoke on Windows and Linux. The Windows-only environment check passed on its runner and was skipped on Linux by design. No quality gate failed. The audit reported one low `minimatch` advisory on both runners.
- This Windows PC independently passed environment verification, frozen install, lint, strict typecheck, 44/44 tests, synthetic benchmark, high-severity audit gate, production build and loopback HTTP smoke using Node 24.24.0 and the pinned pnpm 11.29.0. npm and the pinned pnpm were supplied per command because the default shell exposes pnpm 11.25.0 and has no npm on PATH.
- Vercel preview `21ce2d6` and the apex deployment at `3dbde32` both returned authenticated HTTP 200 for the demo and health. Unauthenticated health requests redirected to Vercel SSO. Authenticated `www` returned HTTP 308. The Vercel usage dashboard confirmed Hobby and usage within its included limits. Supabase confirmed Free and a healthy Singapore project.
- Cloudflare lists the existing usage-based R2 subscription as `R2 Paid`. The R2 dashboard showed usage within the free allowance and no billable usage at the time checked. Both buckets are private and empty. A project budget notification is enabled. R2 can charge for usage above the included allowance. No cloud or billing changes were made during acceptance. See the [Phase 01 verification report](docs/phase-01-verification.md).

## Phase 02 CI and website progress — 2026-12-12

- [CI 48950050268](https://github.com/Akai-Sin/NovelKioku/actions/runs/48950050268) at `facd41d` passed on Windows and Linux. Both ran 49 tests with zero failures or skips. Frozen install, lint, strict typecheck, storage benchmark, build and HTTP smoke passed. The low-severity audit gate found no known advisories on either runner. The Windows environment check ran on Windows only.
- ADR-009's bounded object read contract is verified with synthetic adapters. The Phase 02 checklist remains 4/6. Durable provider retry and full recovery review are still open.
- The development homepage shows the Foundation acceptance and current Phase 02 checklist totals, with a link to this report. [CI 48950496433](https://github.com/Akai-Sin/NovelKioku/actions/runs/48950496433) at `3e95c44` passed on Windows and Linux with 49/49 tests per runner, no failed or skipped tests, no known audit advisories, and successful build and HTTP smoke. The Windows environment check ran on Windows only. Vercel production reached READY for the same commit. Authenticated requests to [the homepage](https://novelkioku.com/) and `/api/health` returned HTTP 200 with the new progress and existing health payload respectively. An unauthenticated homepage request returned HTTP 302 to SSO.
- Supabase reported the NovelKioku project healthy in Singapore. Cloudflare reported the domain zone active, both R2 buckets present and DNSSEC pending. The progress update uses the Vercel Git deployment and this report for cloud status.

## Earlier consolidated status — 2026-12-12

This historical snapshot supersedes the older cloud snapshots below. CI 48936920526 (747925a) passed on both OSes, including all 19 existing tests and benchmark. Supabase project NovelKioku now ACTIVE_HEALTHY in Singapore (ap-southeast-1), Free organization, no public tables. Vercel reports seven production-only variables (two Supabase public configuration names, five sensitive R2 variables), READY deployment, SSO enabled with deploymentType=all, and authenticated apex health HTTP 200. Both domains have valid DNS. R2 storage and backups remain private, APAC Standard, empty. Provider API access is not proof that production runtime credentials work. Prior project-chat reports record Vercel Hobby, 2FA, cache excess billing disabled, R2 budget alert and synthetic provider-level write/read/delete; those dashboard details are not independently reproduced here. Cloudflare billing scope is still missing and DNSSEC pending. No real content.

Security remediation: Supabase Security Advisor initially returned two warnings on public.rls_auto_enable(). Verified it is the SECURITY DEFINER event trigger function backing ensure_rls; applied migration restrict_rls_auto_enable_execute to revoke EXECUTE from PUBLIC, anon and authenticated. Rechecked both role privileges=false, event trigger enabled, and advisor lints empty. No table/data changes or trigger removal. Runtime trigger execution and application RLS policies still require testing.

## Scope update — 2026-11-29

Vietnamese translations only; Japanese original chapter content and bilingual editing/storage are excluded. Optional source provenance identifiers remain metadata. No existing content or schema migration is required at the Foundation stage. See ROADMAP.md for revised downstream deliverables. Phase weights and acceptance status are unchanged.

## Phase 01

- [x] Prepare scaffold and config files
- [x] Prepare baseline secret hygiene rules and demo-only page
- [x] Prepare unit tests and CI workflow
- [x] Prepare roadmap, agent instructions, and acceptance checklist
- [x] Verify Windows environment and dependency installation
- [x] Regenerate and commit security-patched pnpm lockfile
- [x] Pass lint, typecheck, audit and production build (committed patched dependency set)
- [x] Create/access public GitHub repository and push source
- [x] Verify successful GitHub Actions run on both platforms
- [x] Verify Vercel preview and cloud account readiness

## Verification

- CI run 46282238552 at commit 9e52347 completed successfully: Node 24, frozen install, lint, typecheck, unit tests, audit and build (Linux).
- Run 48915329362 at commit 74c7a50: Windows environment, frozen install, lint, typecheck and four unit tests passed on Windows and Linux. Audit failed with cross-spawn advisories (1 critical, 2 high, 1 low total); build and smoke skipped.
- Run 48915893594 at commit 5801f4e passed Linux and Windows including audit, production build and HTTP smoke tests with regenerated patched lockfile. The patched lockfile is committed.
- Repository visibility verified public on 2026-12-12. Runtime library/data remain private.
- Git whitespace check passed.
- Run [48917932210](https://github.com/Akai-Sin/NovelKioku/actions/runs/48917932210), commit 21ce2d6: frozen-only install, lint, typecheck, tests, audit, build and HTTP smoke including icon passed on Linux and Windows.
- Vercel project novelkioku: Next.js / Node 24.x; production and protected preview READY for commit 21ce2d6. Preview homepage and health returned HTTP 200, including icon metadata and expected health JSON.
- Official domain novelkioku.com is attached and verified in Vercel. Cloudflare zone is Active / Free Website. Added two DNS-only apex A records using Vercel's rank-1 recommended values. Vercel DNS configuration now reports misconfigured=false, no conflicts. Custom-domain HTTPS health check returned HTTP 200; see current cloud evidence below.
- Supabase organization Free with an active project. The signed-in dashboards verified Vercel Hobby and the existing R2 subscription and usage. See the acceptance evidence above.
- See `docs/phase-01-verification.md`.

## Open follow-up

DNSSEC is pending. Supabase and R2 production runtime integration and application authentication are later-phase work. The deployed demo contains synthetic content only.

## Next action

Begin Phase 03 step 03.1, metadata model review and migration/constraint design, after verifying the acceptance/website update CI. Preserve mandatory actual provider transaction, conditional write, security and recovery gates.

## Foundation research update

- Research baseline prepared in `docs/research/foundation-baseline.md`; design decisions and open questions are documented, not implemented.
- Approved book-and-stars icon added at public/icon.png (192x192 PNG derived from the approved artwork), configured as browser and Apple touch icon.

## Phase 02 — System Architecture

- Prior [CI 48921468934](https://github.com/Akai-Sin/NovelKioku/actions/runs/48921468934) for 8de3267: Linux and Windows all checks passed.
- [x] Review architecture ADR and module/data boundaries (ADR-001–006 reviewed; CI 48946236377 passed architecture tests)
- [x] Verify storage interfaces and synthetic in-memory read/publish prototype (CI 48927363371)
- [x] Verify failure handling, concurrent saves and durable idempotent retry semantics at architecture/prototype scope (CI 48930379717 and 48952157400; local SQLite transactions and reopen verified; live PostgreSQL/R2 gates remain mandatory in Phase 03)
- [x] Finalize authorization and private content delivery design (ADR-003: authenticated server delivery; implementation pending)
- [x] Record synthetic latency, request counts and capacity estimates (CI 48936920526; see architecture report)
- [x] Review recovery, portable format and acceptance evidence (CI 48952527000; design review in docs/phase-02-acceptance.md; actual encrypted restore remains a mandatory later gate)

Phase 02 checklist: 6/6 (100%), accepted at design/prototype scope. Weighted checklist and formal accepted progress: 12%. The prototype remains isolated from app routes. Live provider integration, security and actual encrypted recovery remain mandatory later.

### Historical Phase 02 and cloud updates

The entries below report progress at the time of each check. See the acceptance section above for the current phase totals.

#### Publication retry update

- CI [48927363371](https://github.com/Akai-Sin/NovelKioku/actions/runs/48927363371): Linux and Windows passed frozen install, lint, typecheck, tests, audit, build and smoke for e5c50dd.
- Added reservation/finalization protocol and eight synthetic tests for idempotent retries and ambiguous upload/commit outcomes. CI 48930379717 succeeded on Windows and Linux; cleanup worker, real DB transactions, conditional R2 writes, auth, encryption and recovery remain pending.

## Cloud recheck and baseline hardening — 2026-12-12

- Apex HTTPS health returned HTTP 200. Vercel SSO deployment protection remains enabled except custom domains; the demo is not application-authenticated. No Vercel project environment variables reported, including hidden production count. Latest observed deployment READY for 04417f5.
- Cloudflare zone Active/Free; minimum TLS 1.2, TLS 1.3 enabled, Always Use HTTPS enabled and Full (strict) verified. These settings apply to proxied traffic, not the current DNS-only Vercel route. DNSSEC remains pending.
- Added verified Vercel www.novelkioku.com redirect (308 to novelkioku.com) and DNS-only CNAME using the rank-1 Vercel target. Vercel reports no DNS conflict and misconfigured=false. HTTPS redirect request not yet verified; apex remains healthy.
- Existing R2 buckets novelkioku-storage and novelkioku-backups: APAC, Standard, empty, r2.dev disabled, no custom domains or CORS policy, no retention lock, default multipart abort after seven days. Do not configure destructive expiry or public access. Both buckets share one provider/account; not an independent disaster recovery copy. No new buckets, credentials or billing changes.
- Supabase organization Free, no database project yet. Vercel plan unavailable through team read; Cloudflare billing endpoint denied with missing billing scope. Account-specific entitlements remain unresolved.
- Added a limited baseline CSP and Permissions-Policy with matching HTTP smoke assertions. Not a complete script/style XSS policy. CI 48935471018 and live apex health headers verified.

## Current cloud and architecture follow-up — 2026-12-12

- CI [48935471018](https://github.com/Akai-Sin/NovelKioku/actions/runs/48935471018) completed successfully on Linux and Windows, all quality gates including header smoke. Vercel latest deployment READY; apex health HTTP 200 with CSP, Permissions-Policy, HSTS and no-store. www HTTPS returned 308 to apex; both DNS configurations valid. Vercel authenticated fetch may attach an internal temporary share query; do not persist it.
- R2 storage and backup buckets remain private, empty, APAC Standard, managed public URLs disabled and no custom domains. Five R2 environment variable names reported by Vercel, all sensitive and production-only; values not retrieved, changed, or tested. Credentials' scope and live S3 data-plane access not established. Cloudflare TLS settings unchanged; DNSSEC pending; billing read denied for missing scope. No new cloud resources or billing changes.
- Supabase organization Free, project list empty. Vercel plan not returned by team API. No backend credentials or production data added.
- ADR-003 selects authenticated server delivery. Added synthetic storage benchmark and CI step, plus illustrative capacity/request model and orphan safety boundary. Benchmark output pending new CI; no live latency or actual database storage measurement claimed.

## Cross-thread consolidation and recovery prototype

- User-approved Midnight Memory palette: background #0F172A, surface #1E293B, border #334155, primary #818CF8, secondary #A78BFA, text #E2E8F0, muted #94A3B8, identity gradient #6366F1 to #A78BFA. Design decision only, implementation belongs to Phase 05.
- Research chat reports seven skill updates (novelkioku-chapter-import, codebase-design, novelkioku-storage-integrity, novelkioku-data-protection, threat-model, tdd, novelkioku-reader-quality); not a repository feature completion or independent installation verification.
- Benchmark results recorded in architecture report. Versioned metadata-only recovery manifest validator and seven tests added. No live restore, encryption or cleanup worker. New CI pending. Foundation remains 9/10; no formal phase acceptance.

## Recovery manifest CI correction — 2026-12-12

Run [48940932753](https://github.com/Akai-Sin/NovelKioku/actions/runs/48940932753) failed on both Linux and Windows at TypeScript TS5097 in recovery-manifest.ts: the explicit .ts runtime import was not permitted by the compiler configuration. Frozen install and lint passed; all later gates were skipped. Enable allowImportingTsExtensions with existing noEmit=true and moduleResolution=bundler, retaining strict type checking and the explicit extension required by native Node 24 TypeScript test execution. No dependency, workflow, security gate, or cloud changes. Recovery manifest tests and full build remain pending the next CI result. Checklist progress unchanged.

## TypeScript-first long-term standard and migration — 2026-12-12

CI [48942467466](https://github.com/Akai-Sin/NovelKioku/actions/runs/48942467466), commit c683de0, completed successfully on Windows and Linux, including recovery tests, benchmark, audit gate, build and smoke. The user approved TypeScript as the primary development language, justified exceptions, and zero recurring cloud service charges as a long-term requirement (domain fees excluded). Recorded in AGENTS.md, ROADMAP.md and docs/architecture-standard.md; architecture remains modular monolith with selective ports/adapters.

Migration increment 1: converted src/lib/project, all three test files, storage benchmark and HTTP smoke scripts from .mjs to .ts; updated imports and package commands; set allowJs=false and added explicit compiler checks and a language-policy test. Retain eslint.config.mjs, postcss.config.mjs and platform-required SQL/CSS/PowerShell/YAML/JSON. No dependencies, production resource or billing changes. Existing functionality and gates retained. Migration source changes committed; new CI result pending. Further strict flags (noUncheckedIndexedAccess, exactOptionalPropertyTypes, noUnusedLocals, noUnusedParameters) and architecture boundary checks follow only after successful verification. Do not change formal phase acceptance or weights based on migration alone.

## TypeScript migration CI correction — 2026-12-12

CI [48944071651](https://github.com/Akai-Sin/NovelKioku/actions/runs/48944071651) failed on Linux and Windows at TypeScript TS2339 in tests/foundation.test.ts. Recursive readdirSync without an explicit encoding was inferred as returning string | NonSharedBuffer; replaceAll is only available on strings. Explicitly request UTF-8 filenames so the string-returning overload is selected. No type casts, suppressions, relaxed compiler flags, test removals, dependency changes or cloud changes. Frozen install and lint passed in the failed run; tests, benchmark, audit, build and smoke were skipped. Full migration verification awaits the correction CI. Phase checklist progress unchanged.

## Strict TypeScript migration increment 2 — 2026-12-12

- CI [48945118509](https://github.com/Akai-Sin/NovelKioku/actions/runs/48945118509), a55b713, succeeded on Windows and Linux. All 27 tests passed in the inspected Linux log, including language-policy enforcement; audit gate passed with one low-severity advisory on each OS. Benchmark, build and smoke passed. The previous TS2339 failure is resolved.
- CI [48945332236](https://github.com/Akai-Sin/NovelKioku/actions/runs/48945332236), f411e06 (English README update), completed successfully. No overlap with the next push.
- Enable noUncheckedIndexedAccess, exactOptionalPropertyTypes, noUnusedLocals and noUnusedParameters. Replace unchecked fixture and percentile indexing with typed fixture references and explicit guards; keep negative tests meaningful. Assert these four flags in the existing foundation policy test. No dependency, cloud, data or workflow changes; no type suppressions. Verification awaits new CI. Architecture boundary enforcement remains next. Phase checklist unchanged until additional acceptance evidence is verified.

## Long-term TypeScript coverage rule — 2026-12-12

CI [48945525622](https://github.com/Akai-Sin/NovelKioku/actions/runs/48945525622), commit 0072827, completed successfully. Strict compiler increment 2 is verified on Windows and Linux. User clarified that TypeScript should cover as much of the entire future development roadmap as technically practical. Strengthened AGENTS.md, ROADMAP.md and docs/architecture-standard.md accordingly, retaining required or evidence-backed language exceptions and the long-term free-cloud requirement. Documentation-only change; no dependency, application, cloud or billing changes. Architecture boundary checks remain the next software increment; no phase acceptance or weighted progress change solely from this policy update.

## Architecture boundary enforcement increment — 2026-12-12

- CI [48945746954](https://github.com/Akai-Sin/NovelKioku/actions/runs/48945746954), e6c35e0, completed successfully on Windows and Linux: frozen install, lint, strict typecheck, tests, benchmark, audit, build and smoke. No active CI before next push.
- Added TypeScript AST-based dependency checks using existing TypeScript compiler API and six tests (source scan, allowed dependencies, provider/UI/cross-feature rejection, prototype/test isolation, import syntax, computed import rejection). Updated ADR-006, architecture standard, AGENTS.md and module guidance. No new package or cloud change. First-stage lexical boundary rules, not complete graph/security verification. New CI pending. Phase 02 checklist remains 3/6 pending review and verification; Foundation 9/10; weighted checklist progress 8.0%, no formal phase acceptance.

## Architecture review and canonical metadata validation — 2026-12-12

CI [48946236377](https://github.com/Akai-Sin/NovelKioku/actions/runs/48946236377), f441921, passed both OSes with 33/33 tests, no skipped or failed tests, synthetic benchmark, audit gate (one low advisory on each OS), build and HTTP smoke. Reviewed ADR-001–006 and module/data boundaries against the accepted architecture. Design review item now checked (4/6 Phase 02; 66.7%, weighted overall checklist 9.17%; formal acceptance 0/12). Durable provider retry and full recovery review remain open. Added shared runtime revision validation, defensive reservation/finalization checks and five tests under ADR-007; no provider calls/dependencies added or cloud changes. New CI pending; 38 tests expected, not yet verified. Finalization response validation cannot undo a committed transaction; retry uses original request ID. Foundation remains 9/10. Next: verify CI and complete remaining review/acceptance evidence; no live data until mandatory gates pass.

## Bounded recovery verification preflight — 2026-12-12

CI [48947011719](https://github.com/Akai-Sin/NovelKioku/actions/runs/48947011719), d48db4f, succeeded on Windows and Linux. Both logs report 38 passed, zero failed/skipped; benchmark, audit gate (one low advisory on each OS), build and smoke passed. ADR-007 verified at synthetic scope. Added ADR-008: bounded UTF-8 manifest decoding, complete preflight of declared content bytes and logical reads, explicit budget validation, refusal before object access when over budget, and six synthetic tests. Defaults are prototype per-job limits, not provider quotas or billing caps. New CI pending; 44 tests expected. No dependencies, provider calls or cloud changes. Phase 01 remains 9/10; Phase 02 4/6 (66.7%); weighted checklist 9.17%; formal acceptance 0/12. Real provider durability and full recovery review remain open.

## Dependency security maintenance — 2026-12-12

- Acceptance commit a2c4a3e and CI [48948910749](https://github.com/Akai-Sin/NovelKioku/actions/runs/48948910749) passed Windows and Linux with 44/44 tests, zero failures or skipped tests, all quality gates, and one low minimatch advisory (GHSA-3924-r96c-gp9w per acceptance report). Phase 01 remains accepted at 10/10; Phase 02 remains 4/6; weighted checklist 9.67%, formal acceptance 1/12 (5%).
- Replace the transitive minimatch 11.0.9 instance with 11.0.12 using a parent-scoped @typescript-eslint/typescript-estree>minimatch override. Retain minimatch 3.1.5 and cross-spawn override; no runtime package additions. 11.0.12 includes fixes for the reported cache-integrity advisory and subsequent related advisories. Verified the upstream v11.0.12 package manifest and matched the SHA-512 integrity and dependency ranges against published package-lock metadata from modelcontextprotocol/servers. Existing resolved brace-expansion 5.1.0 and nonrecursive-glob-match 1.1.0 satisfy those ranges. Authoring environment lacks pnpm and cannot resolve npm registry; lockfile updated deterministically, not generated by pnpm locally. Frozen install in CI must verify it against the registry. No temporary unfrozen install or advisory suppression.
- Raise CI audit threshold from high to low so any known reported advisory at low or above fails the gate. New CI pending; do not claim zero findings or successful installation until verified. No application logic, cloud or billing changes. Continue Phase 02 after successful verification.

## Verified dependency remediation and bounded read contract — 2026-12-12

- CI [48949650648](https://github.com/Akai-Sin/NovelKioku/actions/runs/48949650648), 4e5f59e, completed successfully on Windows and Linux. Both logs: 44/44 tests passed, zero failed/skipped, frozen install and all other quality gates passed, pnpm audit --audit-level low returned No known vulnerabilities found. The prior minimatch warning is resolved in the inspected dependency audit. Record verified evidence without claiming a comprehensive security audit.
- ADR-009: require the validated byte limit at every content adapter read, including publish readback and recovery. Reject oversized memory-adapter results before copying, retain exact content integrity verification, and add five synthetic tests. Document required streaming cancellation and provider acceptance cases for Phase 03. No runtime dependencies, real provider calls or cloud changes. 49 tests expected; new CI pending. Phase 01 remains accepted 10/10; Phase 02 4/6 (66.7%); weighted checklist progress 9.67%; accepted phases 1/12 (5%). Real durable provider retries and full recovery review remain open.

## CI reconciliation, repository rules and bounded stream prototype — 2026-12-12

- Latest completed [CI 48950653448](https://github.com/Akai-Sin/NovelKioku/actions/runs/48950653448), 5a15c99 (docs: verify website progress rollout), succeeded on Windows and Linux: 49/49 tests per OS, zero failed/skipped, frozen install, lint, strict typecheck, benchmark, low-severity audit (No known vulnerabilities found), build and HTTP smoke passed. Windows environment check passed on Windows and was skipped on Linux by design. CI 48950050268 and 48950496433 are already recorded in the current status section. No active CI before this change.
- User established two global rules: update the project's GitHub status file after each completed CI, regardless of outcome; synchronize the project's canonical rule file on every rule addition/change/removal. Updated AGENTS.md and architecture standard; status-only report commits may use [skip ci] solely to prevent a recursive reporting loop. All substantive changes require CI. No write permissions added to CI.
- ADR-010: added provider-neutral bounded Web Streams reader and six synthetic tests. No production integration, dependency or cloud changes. 55 tests expected; new CI pending. Foundation 10/10 accepted; Phase 02 4/6 (66.7%); weighted checklist 9.67%; accepted phases 1/12 (5%). Next: verify CI and continue durable publication/recovery acceptance work. No increase in progress solely from code awaiting CI.

## Bounded stream verification and durable metadata prototype — 2026-12-12

- [CI 48951500780](https://github.com/Akai-Sin/NovelKioku/actions/runs/48951500780), 2eabd5e, succeeded on Windows and Linux. Both logs: 55/55 tests passed, zero failed/skipped, frozen install, lint, strict typecheck, benchmark, audit at low (No known vulnerabilities found), production build and HTTP smoke passed. Windows environment check passed on Windows and was skipped on Linux by design. ADR-010 verified at synthetic scope. No active CI at the start of the next change.
- ADR-011: add a test-only on-disk SQLite metadata adapter using Node 24 built-in node:sqlite; six tests cover pending reservation reopen, rollback after both SQL updates, committed replay after reopen and later publication, overlapping service calls from two connections, persisted terminal conflict and scoped request identity. Uses temporary synthetic databases removed by test cleanup, existing in-memory content adapter, no production imports, no new dependency or provider calls. 61 tests expected, pending CI; no local execution claimed.
- Foundation 10/10 accepted; Phase 02 remains 4/6 (66.7%); overall checklist 9.67%, formal acceptance 1/12 (5%). This is local database durability evidence only if CI passes, not evidence of PostgreSQL concurrency, crash/power-loss recovery, R2 persistence or production authorization. Next: verify the new CI, reconcile the durable-publication design checklist and complete recovery format/review and provider acceptance handoff. No cloud or billing changes.

## Durable publication verification and consistent recovery snapshot — 2026-12-12

- [CI 48952157400](https://github.com/Akai-Sin/NovelKioku/actions/runs/48952157400), 3bbbb5b, succeeded on Windows and Linux. Both logs: 61/61 tests, zero failed/skipped, frozen install, lint, strict typecheck, benchmark, low-severity audit (No known vulnerabilities found), build and HTTP smoke passed. Windows environment check passed on Windows and was skipped on Linux by design. No active CI before the next push.
- ADR-011 is verified at architecture/prototype scope. Checklist item 3 is satisfied by local on-disk transaction, rollback, reopen, replay and scope evidence plus prior failure/concurrency tests. Actual PostgreSQL locking, authorization, real R2 conditional writes, and process-crash/network fault behavior remain mandatory Phase 03/04 gates; this is not live-provider verification. Phase 01 accepted 10/10, Phase 02 5/6 (83.3%), weighted checklist 10.83%, accepted 1/12 (5%). No formal Phase 02 acceptance yet. Synchronize demo progress and smoke expectation to 5/6.
- ADR-012: add consistent committed-only snapshot capture to test-only SQLite adapter, bounded portable JSON encoder and five synthetic tests. 66 tests expected, pending CI. No real export/restore route or provider, dependencies or billing changes. Full recovery review remains the final Phase 02 checklist item. Next: verify CI, finalize recovery format and restore acceptance design; retain all mandatory later-phase live-provider/security/recovery checks. No real content.

## Phase 02 acceptance and Phase 03 handoff — 2026-12-12

- [CI 48952527000](https://github.com/Akai-Sin/NovelKioku/actions/runs/48952527000), 3bc8e06, completed successfully on Windows and Linux: 66/66 tests per OS, zero failed/skipped, frozen install, lint, strict typecheck, benchmark, low-severity audit (No known vulnerabilities found), build and HTTP smoke passed. Windows environment check passed on Windows and was skipped on Linux by design. Non-failing Node MODULE_TYPELESS_PACKAGE_JSON warning remains; no suppression applied. ADR-012 verified at synthetic scope.
- Reviewed all six architecture criteria, including committed-only snapshot/portable format, staged restore, independent encrypted backup, bounded resources and provider acceptance handoff in [Phase 02 acceptance](docs/phase-02-acceptance.md). Phase 02 accepted at 6/6 design/prototype scope; Phase 01 remains accepted at 10/10. 2/12 phases, 12% by roadmap weight. No claim of live transactions, RLS, encryption or completed restore. The evidence predates this acceptance commit; documentation/website changes require new CI.
- Open [Phase 03](docs/phase-03-database-storage.md) with an explicit 8-item implementation checklist, 0/8 verified. Next: 03.1 metadata schema and constraint design. Update README, roadmap, AGENTS.md phase context, website progress and HTTP smoke expectations consistently; keep health API's existing foundation marker unchanged for compatibility. No new dependency, cloud API action, resource, billing or production data change. Existing Git deployment may roll out the demo progress after the commit; live deployment has not been checked. New CI pending. DNSSEC, actual provider integration, authorization/encryption, independent encrypted recovery and quota enforcement remain outstanding.

## Phase 02 acceptance CI verification and warning remediation — 2026-12-12

- [CI 48953012866](https://github.com/Akai-Sin/NovelKioku/actions/runs/48953012866), ac650e2, passed Windows and Linux: frozen install, lint, strict typecheck, 66/66 tests per OS (zero failed/skipped), storage benchmark, audit at low (No known vulnerabilities found), production build and HTTP smoke. Windows environment check passed on Windows and skipped on Linux by design. Phase 02 acceptance and Phase 03 homepage update now verified in CI; live Vercel deployment was not rechecked. Progress remains 2/12 phases, 12% by weight; Phase 03 0/8.
- Inspected both CI logs: MODULE_TYPELESS_PACKAGE_JSON in native TypeScript tests/benchmark/smoke; DEP0040 (built-in punycode) around pnpm bootstrap and Next server smoke startup; Node 20 action runtime deprecation for checkout v4.2.2 and setup-node v4.4.0. These are not audit vulnerabilities. Root package did not declare module type; set type: module and assert it in the existing foundation test. Tracked configs already use ESM; preserve explicit createRequire for the smoke script. No dependency version or lockfile change.
- Upgrade official GitHub checkout to v7.0.1 (3d3c42e5aac5ba805825da76410c181273ba90b1) and setup-node to v7.2.0 (8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce), verified tag commit signatures and action.yml Node 24 runtime. Preserve read-only permissions, persist-credentials: false, no overlapping CI and all existing quality gates. Explicitly disable automatic package-manager caching. Enable --trace-deprecation in CI to identify the remaining DEP0040 call stack; no warning suppression, guessed dependency override or runtime patch. Exact punycode caller is not established from old logs; next CI will determine whether it persists and which dependency/tool needs an upstream fix. No local execution claimed. 66 tests expected; new CI pending. Next: inspect CI and trace, address confirmed cause if feasible; then Phase 03.1. No cloud or production data changes.

## Warning verification and initial Phase 03.1 model — 2026-12-12

- [CI 48953381066](https://github.com/Akai-Sin/NovelKioku/actions/runs/48953381066), bdbcc92, completed successfully on Windows and Linux: 66/66 tests each, zero failed/skipped, frozen install, lint, strict typecheck, synthetic benchmark, low-severity audit (No known vulnerabilities found), production build and smoke passed. Windows environment verification passed on Windows and skipped on Linux by design. Neither complete log contains MODULE_TYPELESS_PACKAGE_JSON, DEP0040, nor the Node 20 action runtime deprecation. No warning suppression applied. DEP0040 did not recur with tracing enabled, so the exact prior caller remains unknown; no speculative dependency changes. Next.js reports no build cache found on each OS, an informational performance warning; clean build intentionally retained rather than introduce a cache in this increment. No CI active before next push.
- Begin 03.1: [metadata model draft](docs/phase-03-metadata-model.md), core six-relation SQL design (not migration), owner-scoped keys and FK/unique/check constraints, explicit default-deny schema and table grants/RLS, hand-authored TypeScript chapter metadata projection with runtime validation and five synthetic tests. Reviewed PostgreSQL constraints and current Supabase Data API exposure guidance. No SQL executed, live cloud or billing changes, new dependency or production route. The authoring environment has no Supabase CLI/PostgreSQL/Docker; generate and test real migrations in an isolated environment later. Full draft/cover/progress/bookmark model and provider-specific validation remain open. 71 tests expected; new CI pending. Phase 03 remains 0/8; accepted 2/12 (12%), weighted checklist 12%. Next: verify CI and complete 03.1 model and migration preparation. Preserve all security/recovery gates.

## Phase 03.1 catalog test lint fix — 2026-12-12

- [CI 48954009735](https://github.com/Akai-Sin/NovelKioku/actions/runs/48954009735) failed on commit 608e05c on Ubuntu and Windows. Both frozen installs passed. The Windows environment check passed on Windows and was skipped on Ubuntu by design. ESLint flagged the unused _sourceRef binding in tests/catalog-metadata.test.ts. Both jobs stopped at lint, so typecheck, tests, storage benchmark, audit, build and HTTP smoke were skipped.
- Construct the complete fixture from a projection missing sourceRef. This preserves coverage for both an absent field and an explicit null. All five catalog tests passed locally. Next, verify the full matrix. Phase 03 remains 0/8, with 2/12 phases accepted and 12% overall progress. The remaining metadata model and migration checks are still open.

## Phase 03.1 catalog test verification — 2026-12-12

- [CI 48956876564](https://github.com/Akai-Sin/NovelKioku/actions/runs/48956876564) passed on commit b3230b6 on Ubuntu and Windows. Each job passed frozen install, lint, strict typecheck, 71/71 tests (zero failures or skips), storage benchmark, audit at low (no known vulnerabilities), production build and HTTP smoke. Only the Windows environment check was skipped on Ubuntu as designed. It passed on Windows.
- The catalog projection tests now pass on both systems. CI did not execute the SQL draft. Phase 03 remains 0/8 with 2/12 phases accepted and 12% overall progress. Next, complete the 03.1 metadata model and prepare migrations and rollback checks in an isolated environment.

## Phase 03.1 expanded metadata design — 2026-12-12

- Rechecked [CI 48956876564](https://github.com/Akai-Sin/NovelKioku/actions/runs/48956876564), b3230b6, on both actual job logs: 71/71 tests each, zero failed/skipped, all quality gates green, low-severity audit reports no known vulnerabilities; Windows environment check passed on Windows and skipped on Linux by design. Next.js no-build-cache notice remains. Prior failed CI 48954009735 and unused-variable lint fix already recorded. HEAD 5335ce0 differs from tested commit only in PROJECT_STATUS.md via documented status-only [skip ci] policy. No active CI before push.
- Add separate extension SQL draft containing five metadata relations (eleven total): draft_objects, drafts, cover_objects, reading_progress and bookmarks, scoped cover pointer, indexes and default-deny RLS/revocation. Add revision-bound UTF-8 byte location contract and six synthetic tests; helper requires verified valid UTF-8 for exact revision. Document provisional cover limits, version semantics and isolated rollback order. No new dependencies, real migration or SQL execution; no cloud/data/billing changes. 77 tests expected; new CI pending. Phase 03 remains 0/8; accepted 2/12 (12%). Next: verify CI and prepare isolated PostgreSQL migration and constraint/rollback tests. All provider/security/recovery gates remain mandatory.

## Phase 03.1 verification and Next.js build cache — 2026-12-12

- [CI 48957851970](https://github.com/Akai-Sin/NovelKioku/actions/runs/48957851970), e2b25d4, succeeded on Windows and Linux. Both logs confirm 77/77 tests, zero failed/skipped, frozen install, lint, strict typecheck, benchmark, audit at low (No known vulnerabilities found), build and smoke passed. Windows environment check passed on Windows and was skipped on Linux by design. Six reading-location tests verified. SQL drafts still not executed. No active CI before this push. Phase 03 remains 0/8, accepted 2/12 (12%).
- User requested resolution of Next.js No build cache found warning. Add official actions/cache v6.1.0 pinned to verified commit 55cc8345863c7cc4c66a329aec7e433d2d1c52a9 (Node 24 action runtime; successful-job post save). Cache only .next/cache immediately before build for trusted main push runs; distinguish OS, architecture, actual Node version, lockfile/configuration and application source/public assets. Fallback restores only within identical dependency/configuration/runtime scope. PRs/non-main runs intentionally remain cold. Do not cache node_modules, pnpm store, full .next output, environment files or private application data. Preserve frozen installation, all quality gates, read-only repository token and no persisted checkout credentials. Update AGENTS.md and architecture standard accordingly. Next.js official CI build caching guidance: https://nextjs.org/docs/app/guides/ci-build-caching. GitHub cache security/limits: https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching. Included allowance is 10 GB per repository; connector denied the storage-limit/usage API request, so actual configured limit and consumption are unverified. Do not raise storage limit or enable billable capacity. First run/new scope can miss and warn normally; success of save/restore and timing improvement require actual CI evidence. 77 tests expected; new CI pending. No dependency, schema, cloud or billing changes. Next: verify first cache save, subsequent compatible main run restore, and continue isolated PostgreSQL migration preparation.

## Build cache seed verified and isolated PostgreSQL draft gate — 2026-12-12

- [CI 48958239701](https://github.com/Akai-Sin/NovelKioku/actions/runs/48958239701), b8cbf92, succeeded on Windows and Linux: 77/77 tests per OS, zero failed/skipped, all quality gates passed, low audit reports no known vulnerabilities; Windows-only environment check passed on Windows/skipped on Linux. Both jobs missed the new cache, produced the expected initial no-cache notice, then explicitly logged Cache saved with key and successful post-save. Restore and speedup not yet verified. Changing ci.yml changes the configuration cache hash and may produce a fresh miss. No active CI before push.
- Add a Linux-only SQL draft verification step to the existing CI, using PostgreSQL binaries installed on the GitHub-hosted Ubuntu runner. A fresh private temporary cluster listens only on a restricted Unix socket, with fixed synthetic roles and minimal auth.users fixture, not a Supabase service. Execute core and extension drafts, valid metadata fixtures, 16 exact SQLSTATE negative assertions, RLS/grant catalog checks for all eleven tables, direct API-role denial and an RLS-only probe. Roll back fixture rows and temporary grants, explicitly drop the eleven empty tables in dependency order without CASCADE, then reapply and repeat. Stop and remove the temporary cluster on exit. Shell/SQL are platform-required test tooling; no new application dependency or credential, no live database operation. Existing 77 TypeScript tests expected unchanged; Linux SQL gate pending; Windows skips this step intentionally. No local PostgreSQL binary available, so no execution claim before CI. This validates SQL draft semantics, not actual Supabase migrations, session/RPC policies, real provider integration or full concurrency. Review indexed source_ref UTF-8 byte budget, lineage/retention/version CAS and provider compatibility in the next increment. Phase 03 stays 0/8; 2/12 accepted (12%). Next: inspect SQL gate, fix any failed checks, generate verified migration with local Supabase CLI and continue 03.1. No paid resources or production changes.

## PostgreSQL draft verification and constraint refinement — 2026-12-12

- [CI 48958687829](https://github.com/Akai-Sin/NovelKioku/actions/runs/48958687829), 8a433e3, succeeded on Windows and Linux: 77/77 tests each, zero failed/skipped; frozen install, lint, strict typecheck, benchmark, low audit (No known vulnerabilities found), production build and HTTP smoke passed. Ubuntu used PostgreSQL 18.7 and explicitly logged POSTGRES_SCHEMA_DRAFT_PASS_OK 1 and 2: eleven relations, 16 negative SQLSTATE cases per cycle, default-deny RLS/grants and rollback/reapply verified. Windows skipped SQL by design; Ubuntu skipped Windows environment verification by design. Both jobs missed the cache after the workflow hash changed and explicitly saved new caches. No cache restore or speed gain verified. No active CI before push.
- Refine the core draft: limit indexed source_ref to 2048 UTF-8 bytes in SQL and TypeScript, preserve title scalar bound; add stored generated predecessor ordinal and composite FK enforcing exact same-chapter previous sequence. One new TS test, four additional negative SQLSTATE assertions (20 per cycle expected) and positive SQL fixtures for exact byte limit and linear history. No workflow/dependency changes; compatible prior cache should be eligible for fallback restoration, subject to actual runner/runtime/key availability. 78 TypeScript tests expected, pending CI. No local SQL/TS execution claimed. All 11 tables remain draft-only. Phase 03 0/8, accepted 2/12 (12%). Actual Supabase CLI migration generation and target provider-version compatibility remain unverified; preserve live-provider, security, encrypted recovery and cost gates. Next: verify refined SQL and cache restore, prepare real isolated migration via verified CLI, review request-retention/transaction constraints. No production or billing change.

## Phase 03.1 refinement CI failure — 2026-12-12

- [CI 48959623908](https://github.com/Akai-Sin/NovelKioku/actions/runs/48959623908), 059bd59, completed with failure. Both OS jobs passed frozen install, lint, strict typecheck, 78/78 TypeScript tests (zero failed/skipped), storage benchmark and low-severity audit (No known vulnerabilities found). Windows passed environment verification, cache restore, production build, HTTP smoke and cache save; SQL is intentionally Linux-only. Ubuntu skipped Windows environment verification by design. Ubuntu PostgreSQL 18.7 failed in the first schema verification cycle: tests/sql/schema-draft-checks.sql lines 102–105 use single-dollar DO block delimiters (DO $ BEGIN / END $;), causing syntax error at or near "$", reported at line 104, exit code 3. Core/extension DDL applied and the log reached the successful fixture inserts before the malformed block; full SQL verification, RLS checks and rollback/reapply of this refinement cannot be credited. Ubuntu cache restore, build and smoke were skipped after failure.
- Windows restored a compatible prior build cache (20,487,260 bytes), compiled successfully in 453ms, and saved the new source-key cache. The no-build-cache warning did not appear in the inspected Windows log. Linux cache restore remains unverified because the SQL gate failed before that step. No comparative speedup claimed from a single compilation measurement.
- Next: correct the malformed SQL DO block delimiters, rerun the unchanged full CI matrix, verify both SQL cycles and Linux cache restore, then continue migration preparation. This status-only update uses [skip ci] under the repository synchronization policy; no implementation change requested in this check. Phase 03 remains 0/8, accepted phases 2/12 (12%). No cloud, billing or production data change.

## Project license and SQL test correction — 2026-12-12

- User selected GNU Affero General Public License v3.0 for NovelKioku. Adopt AGPL-3.0-only for project-owned software; root LICENSE contains the complete unmodified license text from GitHub Choose a License's AGPL template (front matter excluded). Add README license badge/section, package SPDX identifier, canonical AGENTS.md rule, minimal source/license links in the demo footer and one foundation license test. Preserve private application data, third-party rights and existing package private flag. Exact corresponding deployed source availability must be verified before production release; no claim of completed license compliance audit or permission to license third-party assets. No dependency or provider change.
- Also correct the known SQL test syntax error from CI 48959623908 with matching named dollar-quoted delimiters; no schema or test assertion changes. Prior failed CI results already recorded in ea712b8, a PROJECT_STATUS.md-only [skip ci] commit. No active CI before push. New full CI expected 79 TypeScript tests per OS, two PostgreSQL cycles with 20 negative SQLSTATE checks per cycle on Linux, and cache restore verification. No local execution claimed; package.json/source changes can cause fresh cache misses. Phase 03 remains 0/8 and 2/12 phases accepted (12%). Next: confirm new CI and continue migration preparation. No production data, resource or billing change.
