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

## Frozen CI and cloud verification — 2026-12-12

- [Run 48917932210](https://github.com/Akai-Sin/NovelKioku/actions/runs/48917932210), commit `21ce2d6`: both Linux and Windows passed frozen install, lint, typecheck, unit tests, high-severity audit, build and HTTP smoke including approved icon checks.
- Vercel project `novelkioku` has READY production and protected preview deployments of the same commit. Authenticated preview requests returned HTTP 200 for `/` (NovelKioku, DEVELOPMENT PREVIEW and icon metadata present) and `/api/health` (`{"status":"ok","stage":"foundation"}`). No deployment protection was disabled.
- Cloudflare zone `novelkioku.com` Active / Free Website. Vercel domain was attached and verified but DNS was misconfigured with no apex records. Added DNS-only apex A records `216.198.79.1` and `64.29.17.1` (Vercel rank-1 recommendations); reread both and confirmed Vercel `misconfigured=false`, no conflicts. Custom-domain HTTPS requests not verified yet. No www record created. Rollback: remove only these two added records if a DNS rollback is required.
- Supabase organization Free, no projects; R2 not activated (Cloudflare API code 10042). Vercel plan unavailable from connector. No billing or persistent data resources created. No real content or application authentication claimed.
- Keep Phase 01 open until the remaining cloud-readiness checks are resolved; do not silently advance to Phase 02.

## Cloud readiness recheck — 2026-12-12

See PROJECT_STATUS.md for current evidence superseding the earlier cloud snapshots. Apex HTTPS health HTTP 200; Vercel production READY for 04417f5; www redirect configured and DNS accepted but live HTTPS redirect not verified. Cloudflare R2 accessible, two existing empty private APAC Standard buckets checked; no public domains, CORS or lock rules. Cloudflare TLS settings verified (DNS-only caveat), DNSSEC pending. Supabase Free organization accessible, no project. Vercel plan and Cloudflare billing not verified. CI 48930379717 succeeded on both platforms. Baseline CSP and Permissions-Policy added to source with smoke tests; results pending. No phase acceptance or real content deployment.

## Current cloud verification follow-up — 2026-12-12

CI 48935471018 passed both platforms. Vercel READY; apex health HTTP 200 with new headers; www HTTPS returned 308 to apex, both DNS configurations valid. R2 two private empty APAC Standard buckets; Vercel reports five sensitive production-only R2 environment variables, no values inspected and no credential/data-plane validation. Supabase Free organization, no project; Cloudflare DNSSEC pending, billing read scope absent; Vercel plan not exposed. Foundation remains open. No resource or billing changes.

## Consolidated cloud evidence — 2026-12-12

Supabase NovelKioku is now ACTIVE_HEALTHY in Singapore, Free organization; public schema has no tables. Security Advisor two execute-grant warnings for event-trigger function public.rls_auto_enable() resolved by migration restrict_rls_auto_enable_execute: REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated. Verified both role privileges false, ensure_rls still enabled, advisor lints empty. No actual RLS policy or trigger execution test yet. Vercel READY, SSO protection deploymentType=all, seven production-only env variable names visible without decrypting values. Authenticated apex health 200, both DNS configs valid. R2 buckets private/empty/APAC Standard. Prior project-chat reports record Hobby and R2 alert and provider-level synthetic probes; account-specific billing scope unavailable in current API. DNSSEC pending. Actual Vercel runtime credentials remain unverified. CI 48936920526 succeeded. No real content or new paid resources.
