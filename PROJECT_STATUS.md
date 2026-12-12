# NovelKioku — Project Status

- Current phase: 01 — Foundation
- Status: In progress; scaffold prepared, acceptance pending
- Target milestone: v0.1.0 (not released)
- Accepted phases: 0/12
- Verified overall milestone progress: 0%

## Scope update — 2026-11-29

Vietnamese translations only; Japanese original chapter content and bilingual editing/storage are excluded. Optional source provenance identifiers remain metadata. No existing content or schema migration is required at the Foundation stage. See ROADMAP.md for revised downstream deliverables. Phase weights and acceptance status are unchanged.

## Phase 01

- [x] Prepare scaffold and config files
- [x] Prepare baseline secret hygiene rules and demo-only page
- [x] Prepare unit tests and CI workflow
- [x] Prepare roadmap, agent instructions, and acceptance checklist
- [ ] Verify Windows environment and dependency installation
- [x] Generate and commit pnpm lockfile
- [x] Pass lint, typecheck, audit and production build
- [x] Create/access private GitHub repository and push source
- [x] Verify GitHub Actions run
- [ ] Verify Vercel preview and cloud account readiness

## Verification

- CI run 46282238552 at commit 9e52347 completed successfully: Node 24, frozen install, lint, typecheck, unit tests, audit and build (Linux).
- Git whitespace check passed.
- Vercel and Supabase read-only discovery succeeded; Cloudflare identity lookup succeeded. Account plans, quotas and deployment not verified.
- See `docs/phase-01-verification.md`.

## Blockers

Previous lockfile and ESLint issues are resolved. Windows runner verification and HTTP smoke checks are added in this change but their results are pending. Developer PC has not been inspected. Cloud eligibility, quotas and preview remain unverified.

## Next action

Verify both Linux and Windows CI with the new smoke checks, then verify cloud eligibility and a demo-only preview. No production data or paid resources.

## Foundation research update

- Research baseline prepared in `docs/research/foundation-baseline.md`; design decisions and open questions are documented, not implemented.
- Estimated checklist progress on previously verified evidence: 8/10 (80% of Foundation; 4% weighted project progress). No phase is formally accepted yet.
