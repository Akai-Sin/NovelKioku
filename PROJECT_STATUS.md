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
- [x] Pass lint, typecheck, audit and production build (committed patched dependency set)
- [x] Create/access public GitHub repository and push source
- [x] Verify successful GitHub Actions run on both platforms
- [ ] Verify Vercel preview and cloud account readiness

## Verification

- CI run 46282238552 at commit 9e52347 completed successfully: Node 24, frozen install, lint, typecheck, unit tests, audit and build (Linux).
- Run 48915329362 at commit 74c7a50: Windows environment, frozen install, lint, typecheck and four unit tests passed on Windows and Linux. Audit failed with cross-spawn advisories (1 critical, 2 high, 1 low total); build and smoke skipped.
- Run 48915893594 at commit 5801f4e passed Linux and Windows including audit, production build and HTTP smoke tests with regenerated patched lockfile. The patched lockfile is committed.
- Repository visibility verified public on 2026-12-12. Runtime library/data remain private.
- Git whitespace check passed.
- Run [48917932210](https://github.com/Akai-Sin/NovelKioku/actions/runs/48917932210), commit 21ce2d6: frozen-only install, lint, typecheck, tests, audit, build and HTTP smoke including icon passed on Linux and Windows.
- Vercel project novelkioku: Next.js / Node 24.x; production and protected preview READY for commit 21ce2d6. Preview homepage and health returned HTTP 200, including icon metadata and expected health JSON.
- Official domain novelkioku.com is attached and verified in Vercel. Cloudflare zone is Active / Free Website. Added two DNS-only apex A records using Vercel's rank-1 recommended values. Vercel DNS configuration now reports misconfigured=false, no conflicts. Custom-domain HTTPS/HTTP response has not yet been independently verified.
- Supabase organization plan Free, no projects. Cloudflare R2 list returned code 10042: enable R2 in dashboard. No bucket, billing activation or Supabase project created. Vercel account plan not confirmed by connector.
- See `docs/phase-01-verification.md`.

## Blockers

Both frozen-only CI jobs and Vercel preview checks passed. Remaining Foundation gate: verify custom-domain HTTPS and Vercel free-plan eligibility, confirm R2 readiness and cost controls without activating billing automatically. Developer PC has not been tested separately. Production contains demo data only; no app authentication yet.

## Next action

Verify custom-domain HTTPS, provider entitlements and cost controls; finish Foundation acceptance before beginning Phase 02. No real content or paid provisioning. No production data or paid resources.

## Foundation research update

- Research baseline prepared in `docs/research/foundation-baseline.md`; design decisions and open questions are documented, not implemented.
- Checklist: 9/10 (90% Foundation, 4.5% weighted project progress); the combined cloud-readiness gate remains open. No phase is formally accepted yet.
- Approved book-and-stars icon added at public/icon.png (192x192 PNG derived from the approved artwork), configured as browser and Apple touch icon.
