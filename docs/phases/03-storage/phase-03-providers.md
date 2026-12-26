# Phase 03.5 — server-only providers

> **Accepted for development.** Development storage gates with separate provider evidence. [Related scope](phase-03-database-storage.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-038-acceptance-and-phase-03-development-closure--2026-12-12) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md)

## Generated contract

The existing isolated Linux check runs CLI 3.6.0 against the local PostgreSQL 17.12 stack after both migration passes. Its help confirms local targeting by default. Use `supabase gen types --lang typescript --schema novelkioku_private` there, then `pnpm exec prettier --parser typescript`. Compare with src/infrastructure/postgres/database.types.ts. Never link a project or expose the schema to PostgREST. The reviewed [generation run](https://github.com/Akai-Sin/NovelKioku/actions/runs/48986159254) includes eleven tables and publication with seven arguments and a Json result. All arguments are bound explicitly, including SQL NULL for omitted defaults. The JSON type alone cannot establish ownership, terminal state or fingerprint equality. Validate inside the transaction before commit and verify the exact final reference again in ChapterService.

## Trust boundary

Only the server composition receives trusted configuration. For each operation it calls [Supabase Auth](https://supabase.com/docs/reference/javascript/auth-getuser) with a bearer token and project publishable or local anonymous key. Require an authenticated, non-anonymous UUID from the configured user endpoint. Ignore editable metadata. No client owner parameter, token decoding, service-role key, redirects or caching. Do not expose the internal port or connection. This verifies the user for a single operation. [Phase 04.2](../04-security/phase-04-admission.md) adds private admission and online session controls. Rate limits and browser protections remain release gates.

Use a dedicated direct database login nk_server with NOINHERIT, no administrative privileges, no table grants and only nk_publisher membership. Only disposable tests provision this role. No grants change in migrations. The server is trusted to bind the verified UUID. Never give clients SQL access. Use a single bounded connection per instance, verified TLS outside loopback and no prepared statement cache. Review [connection limits and pooling](https://supabase.com/docs/guides/database/connecting-to-postgres) before deployment. No hosted pooler compatibility claim.

Each call uses READ COMMITTED with local timeouts, role and owner. Retry only SQLSTATE 40001 or 40P01 twice. Return bounded errors without query parameters. Preserve the original request key for ambiguous outcomes. Object writes and verification run between database calls. Integration tests reuse one backend across owners, a failed statement, explicit rollback and commits. Administrative psql remains confined to test fixtures, lock probes and independent assertions.

## Dependency review and limits

Pinned postgres 4.3.0 (Unlicense) for native TypeScript declarations, tagged parameters and managed transactions. Pinned server-only 0.0.1 (MIT) to reject client imports. Both have no runtime dependencies. Reviewed npm metadata and GitHub advisories before installation, then ran low-severity audit. Keep the lockfile, browser chunk smoke check and architecture tests. Provider credentials are injected at runtime only. No application route, automatic fallback, hosted change, live R2 test or real data. Full workflow, quotas, encryption and recovery remain separate gates.
