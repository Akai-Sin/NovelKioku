# Phase 01 verification report

Date: 2026-11-29 (Vietnam time)

## Observed results

- Authoring environment: Linux, Node.js 22.16.0, npm 10.9.2, Git 2.47.3; pnpm unavailable.
- `node --test tests/*.test.mjs`: 4 passed, 0 failed. This verifies pure foundation configuration and the health payload, not the Next.js HTTP endpoint.
- `git diff --cached --check`: passed.
- npm registry DNS resolution failed (EAI_AGAIN); dependency installation and lockfile generation blocked. No framework build, lint, typecheck, audit, browser test or Windows execution verified.
- GitHub: private repository Akai-Sin/NovelKioku access and push permission verified.
- Vercel: project search returned no matching project. Supabase: project list empty. Cloudflare identity lookup succeeded. No resource creation, plan/quota verification, or billing changes performed.

## Release gate

Pending local install with Node 24, lockfile generation, dependency review, quality checks, green CI, and demo preview. No real content allowed. No phase completion or release claimed.

## CI follow-up

- Run 46199420748: failed because the lockfile was missing.
- Run 46200090956: lockfile generated and frozen installation succeeded; lint failed on postcss.config.mjs anonymous default export. Later gates skipped.
- The generated lockfile is committed; restored mandatory frozen install and fixed PostCSS export. New CI result pending.

## Follow-up — 2026-12-12

- Run [46282238552](https://github.com/Akai-Sin/NovelKioku/actions/runs/46282238552), commit `9e52347`: confirmed success for frozen install, lint, typecheck, tests, dependency audit and production build on Node 24/Linux.
- The next change extends CI to Linux and Windows, verifies Windows tooling, and adds production HTTP smoke checks on a loopback port. These checks are not credited until a completed workflow reports success. Developer PC and cloud preview are still unverified.

## Security regression and public source — 2026-12-12

- Run [48915329362](https://github.com/Akai-Sin/NovelKioku/actions/runs/48915329362): both platforms passed install, lint, typecheck and all four unit tests; Windows tooling passed. Audit failed (1 critical, 2 high, 1 low total). Build and smoke were skipped.
- Audit identifies cross-spawn and recommends at least 7.1.1 for the high/critical findings (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f). Targeted pnpm override added, remediation not yet verified. npm registry unavailable in authoring environment, so a temporary main-only lockfile regeneration step is used. Remove it after committing the generated lockfile. No audit exemptions.
- Source repository is now public; package remains private to prevent accidental npm publication. App data and credentials remain private. No cloud provisioning.

## Remediation and approved identity — 2026-12-12

- Run [48915893594](https://github.com/Akai-Sin/NovelKioku/actions/runs/48915893594) succeeded on Linux and Windows, including high-severity audit, build and HTTP smoke checks. The generated lockfile is now committed and temporary regeneration removed. A subsequent frozen-only run is required.
- User-approved book-and-stars artwork integrated as a web-optimized 192x192 transparent PNG with browser and Apple touch metadata. HTTP smoke checks extended to verify metadata, PNG response and dimensions. New CI results pending. No PWA installability or deployed preview is claimed.
