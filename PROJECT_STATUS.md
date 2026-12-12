# NovelKioku — Project Status

- Current software phase: 02 — System Architecture (initial prototype verified, retry extension pending CI)
- Parallel infrastructure phase: 01 — Foundation (cloud readiness pending)
- Status: In progress; no phase accepted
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

Verify new architecture prototype CI, continue Phase 02 design and synthetic workload measurements, and independently resolve custom-domain HTTPS, provider entitlements and cost controls. No real content, paid provisioning or production integration.

## Foundation research update

- Research baseline prepared in `docs/research/foundation-baseline.md`; design decisions and open questions are documented, not implemented.
- Checklist: 9/10 (90% Foundation, 4.5% weighted project progress); the combined cloud-readiness gate remains open. No phase is formally accepted yet.
- Approved book-and-stars icon added at public/icon.png (192x192 PNG derived from the approved artwork), configured as browser and Apple touch icon.

## Phase 02 — System Architecture

- Prior [CI 48921468934](https://github.com/Akai-Sin/NovelKioku/actions/runs/48921468934) for 8de3267: Linux and Windows all checks passed.
- Software and cloud tracks proceed in parallel; Phase 01 remains at 9/10 until remaining evidence is available.
- [ ] Review architecture ADR and module/data boundaries (draft committed)
- [x] Verify storage interfaces and synthetic in-memory read/publish prototype (CI 48927363371)
- [ ] Verify failure handling, concurrent saves and idempotent retries (initial cases passed; eight retry tests pending CI; real provider durability unverified)
- [ ] Finalize authorization and private content delivery design
- [ ] Record synthetic latency, request counts and capacity estimates
- [ ] Review recovery, portable format and acceptance evidence

Phase 02 checklist: 1/6 verified (16.7%; weighted overall checklist progress approximately 5.7%, not formally accepted phase progress). The prototype is not reachable from app routes; no cloud resources or secrets are added. Formal acceptance remains 0/12.

### Publication retry update

- CI [48927363371](https://github.com/Akai-Sin/NovelKioku/actions/runs/48927363371): Linux and Windows passed frozen install, lint, typecheck, tests, audit, build and smoke for e5c50dd.
- Added reservation/finalization protocol and eight synthetic tests for idempotent retries and ambiguous upload/commit outcomes. New CI pending. No cloud changes; cleanup worker, real DB transactions, conditional R2 writes, auth, encryption and recovery remain pending.
