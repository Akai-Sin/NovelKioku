# NovelKioku Architecture Standard

Use the [system map](../ARCHITECTURE.md) for implemented composition paths. Phase-specific restrictions on archive adapters remain scoped to the archive. Hosted story reads and writes use the separate server-only [publication facade](../src/infrastructure/publication.ts). See the [decision register](DECISIONS.md) for scope and evidence.

Adopted 2026-12-12. Applies to every phase of NovelKioku Development Plan and supersedes weaker language and cloud-cost preferences.

## Language and maintainability

- Maximize practical TypeScript coverage over the entire lifecycle and every roadmap phase. Prefer TypeScript implementations for new capabilities and refactors, including automation, import/export, backup orchestration, provider integration, offline/sync and testing, whenever feasible. Evaluate existing exceptions when their tooling or requirements change, but do not churn stable files for a language statistic.
- TypeScript is the primary development language. Default to strict TypeScript for frontend (TSX), API, application/domain logic, storage, auth, security orchestration, tests and Node tooling.
- SQL for PostgreSQL schema, migrations, RLS and database operations; CSS/Tailwind for styles; JSON/YAML for configuration and CI; platform-specific shell scripts and compatible ESLint/PostCSS JavaScript configurations are legitimate exceptions.
- Other languages (including Rust/Wasm) are permitted only for a technical requirement or a measured material improvement. Document why TypeScript is insufficient, benchmark the improvement where relevant, evaluate build/runtime cost, security, portability, test coverage and maintenance, and record the exception before adoption. Avoid extra runtimes or paid cloud dependencies without necessity.
- Keep strict type checking, runtime validation at external boundaries, shared domain/API contracts, explicit null handling, typed errors, consistent formatting and imports. Generate database types from reviewed migrations at the provider boundary. Do not treat compile-time types as validation of network input.
- Node 24 native TypeScript execution uses explicit .ts extensions for runtime-relative imports in scripts/tests and type-only imports for erased types. Next.js application code may use its configured alias. Keep noEmit and allowImportingTsExtensions; avoid TypeScript constructs requiring runtime transpilation in native scripts.
- Migration stages: (1) all six remaining application/test/script .mjs files to .ts, allowJs=false, baseline strict checks and automated language-policy test; (2) tighten unchecked indexed access, exact optional properties and unused checks, then add architectural import rules in a separately verified increment; (3) integrate runtime schemas, generated database contracts and adapter contract tests as features are implemented. Preserve tests and behavior throughout. No new dependency just for migration.

## Architecture

Use a feature-based modular monolith, evolving incrementally. Keep Next.js presentation and route handlers thin. Application use cases coordinate authorization and workflows; domain types and logic do not import provider SDKs or UI. Define ports where a genuine external boundary exists, implement Supabase/R2 adapters on the server, and inject them at composition boundaries. Avoid speculative abstractions or empty feature folders. Add automated boundary checks incrementally.

Use versioned API/data contracts where compatibility is needed, reviewed migrations, backwards-compatible readers, encrypted portable exports and independent recoverability. Treat server-only secrets, session verification, RLS, private content delivery and tested restore as requirements; no real content before acceptance gates. Store Vietnamese translations only. Do not persist Japanese chapter originals.

## Free-first infrastructure (mandatory long-term cost target)

- Target zero recurring cloud service charges during development and long-term use, excluding the already registered domain's registration/renewal fees. GitHub Free, Vercel Hobby (where eligible), Supabase Free and Cloudflare DNS Free / R2 within its free allowance are the existing intended providers. R2 is metered; a free allowance or billing alert is not a hard spending cap.
- Verify account entitlement and terms; review quota when available and when plan terms or usage change. For R2, the owner-approved telemetry exception in AGENTS.md supersedes mandatory manual billing-usage verification. Keep provider-specific thresholds configurable and auditable; estimate monthly requests, compute, storage, backup growth, egress, database size and CI use. Reserve headroom, alert before exhaustion, stop/defer nonessential writes and jobs when thresholds are exceeded or usage telemetry is unreliable, except for owner-authorized bounded R2 operations under AGENTS.md, preserve essential safe reads/exports as feasible, and avoid unbounded retries, logs, polling and data retention.
- Do not enable paid services, add automatic paid upgrades, or circumvent plan terms. If the workload cannot fit free allowances, pause the affected operation, optimize or reduce scope, and evaluate legitimate free alternatives. Provider offerings and quota policies can change; no architecture can guarantee a permanent zero invoice.
- Use provider-independent ports and portable formats, not vendor-specific constructs in core logic. A provider move requires compatibility review and verified migration, not an assumption that swapping one adapter is sufficient. Do not delete backups or weaken security to meet cost limits. Record actual evidence versus projections.

## Quality gates and reporting

Run frozen dependency install, lint, typecheck, unit tests, synthetic benchmark, dependency audit, build and HTTP smoke on Windows and Linux. Review Vercel deployment where relevant. No overlapping CI; unreleased project develops on main. Report each CI run with commit, link, job results, skipped checks, failures, outstanding limitations, current weighted phase progress and next action. Never count unverified gates as passed. Keep PROJECT_STATUS.md and ADRs current. Do not alter production resources or billing as part of a source migration.

## Strict compiler policy

After the initial migration passed CI, the second increment enables noUncheckedIndexedAccess, exactOptionalPropertyTypes, noUnusedLocals and noUnusedParameters in addition to the existing strict compiler settings. Handle possible undefined indexed values explicitly, and keep absence distinct from explicit undefined for optional properties. The foundation test checks these settings to prevent regressions. All changes remain subject to successful Windows and Linux CI before the increment is credited.

## Automated architecture boundary checks

A first-stage TypeScript AST check runs under pnpm test using the already installed TypeScript compiler API. It scans tracked source directories at runtime (src .ts/.tsx files), recognizes relative paths and the configured @/ alias, and checks static imports, reexports, import types, direct require and dynamic imports. Computed import expressions are rejected. Source cannot import outside src; feature modules cannot import other features, presentation, infrastructure or unreviewed external packages. Shared/lib cannot depend on higher layers. Infrastructure cannot depend on app. Current core is server-oriented and may import Node built-ins; future browser-safe modules require separate client/server rules. Phase 02 storage prototype isolation is a temporary additional constraint: other application source may not import it until approved provider/auth integration. Tests and scripts may use test-only adapters. No new dependency or dedicated cloud job.

The check is lexical path classification, not full TypeScript module resolution or a complete dependency graph, and does not prove absence of transitive cycles, indirect runtime loading, client-side secret leaks or provider-specific behavior. Review alias changes, package entrypoints, server/client boundaries, symlinks and cross-feature contracts as the codebase grows. Keep typecheck, review and integration/security tests mandatory. Six new boundary tests include actual source scan and positive/negative fixtures; CI must verify them before claiming enforcement passed.

## Dependency security gate

CI runs pnpm audit --audit-level low on both Windows and Linux. CI 48949650648 confirmed the scoped minimatch update (11.0.12) with frozen install, 44 tests and no known vulnerabilities reported. Do not suppress audit findings, weaken this gate or widen an override without reviewed evidence. This is a dependency advisory check, not a complete application security audit.

2026-12-30 ICT. The 12.3B review raised the same development-only override to 11.0.25 for [GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr). Its updated dependencies are brace-expansion 5.1.6 (MIT) and @isaacs/nonrecursive-glob-match 1.1.14 (BlueOak-1.0.0). The override remains limited to @typescript-eslint/typescript-estree.

## Repository progress and rule synchronization

After every completed CI (success, failure or cancellation), record verified evidence and project progress in PROJECT_STATUS.md, including failures, skips, blockers and next action, before another implementation push. Reconcile unrecorded runs. Combine with the next substantive commit when possible; for a standalone PROJECT_STATUS.md-only report, a [skip ci] commit prevents recursive reporting CI. Never skip CI for implementation, rules, dependencies or workflow changes. Update AGENTS.md and affected canonical project documents whenever the user adds, changes or removes a rule. This policy applies across all projects, using their own canonical status and rule files. Preserve read-only CI and the no-overlap rule.

## Explicit ESM and CI runtime compatibility

Declare type: module in the root package.json for native TypeScript/ESM execution; keep CommonJS interop explicit where required and retain strict compiler checks. The foundation test asserts this declaration. Use reviewed official GitHub Actions releases pinned by full commit SHA, compatible with Node 24 and hosted runners; preserve read-only token permissions, no persisted checkout credentials and no unnecessary automatic caching. Trace deprecations rather than hiding them. Changes must pass all existing CI gates on both operating systems. See PROJECT_STATUS.md for evidence and outstanding warnings.

## Next.js CI build cache (approved exception)

Use the reviewed official actions/cache release pinned by full commit SHA, for trusted main push builds only. Persist only .next/cache/turbopack with synthetic secret-free build inputs. Use the pinned restore and save sub-actions. Separate ISO weeks in UTC and restore only within a compatible week. Keys separate OS, runner architecture, actual Node version, dependency/configuration hash and source/public asset hash; restore prefix never crosses dependency/configuration/runtime scopes. Only the first successful build and smoke run after a miss saves a seed. An exact or prefix match skips the save. Always run the full build. GitHub may evict old caches or force another miss. PR and non-main builds remain cold. Do not cache node_modules, pnpm store, full .next output, environment files, credentials or private runtime content. Public repository caches must be considered readable by pull request authors. Reassess before introducing real-data integrations or server-side build fetches; disable caching if confidentiality cannot be assured. Keep every existing CI quality gate and read-only repository token. Stay within GitHub's included cache allowance; do not raise the configured limit or enable paid capacity. Verify actual usage and settings before relying on the cache for long-term operation. A first run can still warn, and eviction or incompatible changes can cause later misses; verify actual save and restore logs before reporting resolution or speed gains.

## CLI handoff boundary

Repository review, documentation, and connector-supported updates may continue without local CLI work. When the next implementation step requires hands-on CLI execution, stop and notify the user for Codex handoff before that step. Do not work around this boundary through remote terminals or newly constructed CI jobs. Preserve normal existing CI and no-overlap policy; report verified evidence and the next acceptance target. See AGENTS.md for the canonical rule.

## Phase 03.4 private object boundary

The R2 adapter src/infrastructure/r2/client.ts may import the storage port types and revision validators from storage. It uses a Node streaming reader with explicit stream destruction and bounded error handling. The static boundary rejects S3/Smithy imports outside that file and application imports of the adapter. Phase 03.5 limits composition to the server entry below. AWS SDK v3 and its Node handler stay on the server. Tests inject loopback routing below the signed request using synthetic credentials. There is no production endpoint override, client delivery, shared cache, fallback adapter or public route.

### Phase 03.5 server boundary

Only src/infrastructure/server.ts may compose ChapterService with R2 and authenticated private metadata. The postgres directory may use storage contracts and revision validation. Only pool.ts and metadata.ts there may import postgres. Keep server composition, database modules and R2 inaccessible to app, shared and feature code. No public route. Use server-only markers at the server and database entry points and test that ordinary Node imports fail closed. The existing R2 module remains directly testable. Test-only bindings are outside src.
