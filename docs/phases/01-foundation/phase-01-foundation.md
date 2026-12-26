# Phase 01 — Foundation

> **Accepted for development.** Foundation and public build checks. [Foundation](../../architecture-standard.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-01-acceptance--2026-12-12) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md)

## Scope

Prepare tooling, source repository, demo shell, documentation and automated quality checks. No database schema, production auth, encryption implementation or real data yet. Future chapter content is Vietnamese translation only; Japanese original chapter content and bilingual editing/storage are out of scope.

## Execution sequence

| Step | Work | Evidence |
| --- | --- | --- |
| 01.1 | Verify Node 24, pnpm, Git on Windows | Tool versions and exit code from Windows CI; developer PC verification separately if needed |
| 01.2 | Verify public source repository | Visibility and access verified |
| 01.3 | Initialize scaffold and lock dependencies | Committed package and lockfile |
| 01.4 | Validate source and run smoke checks | Lint, typecheck, tests, audit, build; local URLs |
| 01.5 | Configure CI | Successful workflow run and protected main checks where available |
| 01.6 | Verify cloud readiness and demo deployment | Vercel preview URL, verified account quotas; no real data |
| 01.7 | Review and document | All acceptance items and status updated |

## Acceptance

- App builds and starts on Windows with documented commands, verified on a Windows runner; record developer-PC testing separately.
- Home and health endpoint return expected results in production-mode HTTP smoke checks on Linux and Windows.
- Lint, typecheck, unit tests, dependency audit (high/critical findings resolved) and production build pass.
- Frozen lockfile install is reproducible; public source repository and CI verified.
- No real content, secrets, or unnecessary privileges; preview uses demo data only.
- Cloud account eligibility and free-tier quotas checked. No billing enabled or paid resources created without approval.
- Preview verified; deployment rollback path documented.
- Foundation research baseline records data classes, threat-model outline, architecture and research decisions.
- PROJECT_STATUS.md updated with evidence, blockers and phase closure.

## Cloud readiness

Vercel: confirm Hobby eligibility and deployment settings. Supabase: verify access and plan; do not initialize production schema until Phase 03. Cloudflare: confirm R2 eligibility and billing implications; do not enable billable features. Use separate environments and least privilege. No domain purchase required for Phase 01.

## Parallel software track

Phase 02 software architecture may begin while the cloud-readiness gate remains open after successful Foundation software CI. This does not waive any Foundation acceptance criterion. See ROADMAP.md and PROJECT_STATUS.md. No real data until security and recovery gates pass.

## Rollback

For preview use the previous known-good Git commit or remove the demo deployment; no persistent database changes are introduced in this phase.
