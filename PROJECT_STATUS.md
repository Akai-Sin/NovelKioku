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
- [x] Verify Windows environment and dependency installation
- [x] Regenerate and commit security-patched pnpm lockfile
- [x] Pass lint, typecheck, audit and production build (patched dependency set verified on prior CI)
- [x] Create/access public GitHub repository and push source
- [x] Verify successful GitHub Actions run on both platforms (prior remediation run)
- [ ] Verify Vercel preview and cloud account readiness

## Verification

- CI run 46282238552 at commit 9e52347 completed successfully: Node 24, frozen install, lint, typecheck, unit tests, audit and build (Linux).
- Run 48915329362 at commit 74c7a50: Windows environment, frozen install, lint, typecheck and four unit tests passed on Windows and Linux. Audit failed with cross-spawn advisories (1 critical, 2 high, 1 low total); build and smoke skipped.
- Run 48915893594 at commit 5801f4e passed Linux and Windows including audit, production build and HTTP smoke tests with regenerated patched lockfile. That lockfile is now committed; frozen-only CI and icon checks pending.
- Repository visibility verified public on 2026-12-12. Runtime library/data remain private.
- Git whitespace check passed.
- Vercel and Supabase read-only discovery succeeded; Cloudflare identity lookup succeeded. Account plans, quotas and deployment not verified.
- See `docs/phase-01-verification.md`.

## Blockers

The high/critical audit gate passed on the remediation run. The generated lockfile is committed and temporary regeneration removed. Latest icon and frozen-only CI must be verified. Developer PC, cloud eligibility, quotas and preview remain unverified.

## Next action

Verify frozen-only Linux and Windows CI and icon smoke checks, then verify cloud eligibility and a demo-only preview. No production data or paid resources.

## Foundation research update

- Research baseline prepared in `docs/research/foundation-baseline.md`; design decisions and open questions are documented, not implemented.
- Checklist: 9/10 on verified prior CI and committed lockfile (90% Foundation, 4.5% weighted project progress); latest commit CI pending. No phase is formally accepted yet.
- Approved book-and-stars icon added at public/icon.png (192x192 PNG derived from the approved artwork), configured as browser and Apple touch icon.
