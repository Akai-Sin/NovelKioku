# NovelKioku — Architecture

Current access policy supersedes earlier registration and member workflows. [One administrator](docs/account-access.md) may sign in and publish. Visitors read public stories without accounts. Preserve retired records, revoke old application sessions and keep both stores private.


This is the root architecture entry point for contributors and Codex. Read [AGENTS.md](AGENTS.md) first; the [architecture standard](docs/architecture-standard.md) is the detailed engineering policy. [ROADMAP.md](ROADMAP.md) defines planned scope and [PROJECT_STATUS.md](PROJECT_STATUS.md) records verified implementation status. Historical design documents are not proof of current deployment.

## System overview

NovelKioku is a private Vietnamese web-novel translation library, reader and translation editor. The source repository is public; library data and access remain private. Store Vietnamese translations only, with optional source provenance metadata, never Japanese chapter bodies or bilingual content.

| Layer | Technology and responsibility |
| --- | --- |
| Presentation | Next.js App Router, React, TypeScript/TSX, CSS/Tailwind; thin pages and route handlers |
| Application/domain | Strict TypeScript modules and provider-neutral storage ports |
| Metadata | Supabase PostgreSQL 17.12 baseline; owner-scoped catalog, encrypted requests and ordered commits, with reading metadata reserved for future use |
| Content | Private Cloudflare R2; immutable chapter/revision objects and planned covers |
| Hosting | Vercel; Cloudflare DNS for novelkioku.com; GitHub for source and CI |
| Authentication | Server-verified Supabase identity; authorization before accessing metadata or objects |

The target is a feature-based modular monolith, not microservices. Library, Reader, Translation Studio, search/offline and recovery capabilities are introduced in roadmap order. Current source is a development preview with server-side provider components, not a released data-serving application.

## Source map and dependency direction

- [src/app/](src/app/): presentation and demo/health endpoints; no private data API yet.
- [src/modules/storage/](src/modules/storage/): domain contracts, historical test-only ChapterService path, validation, bounded reads and recovery contracts.
- [src/infrastructure/postgres/](src/infrastructure/postgres/): generated private-schema types, runtime validation, restricted database adapter, pool and Auth session verification.
- [src/infrastructure/r2/](src/infrastructure/r2/): conditional immutable object writes and bounded reads.
- [src/infrastructure/server.ts](src/infrastructure/server.ts): designated server-only composition boundary.
- [supabase/migrations/](supabase/migrations/): reviewed PostgreSQL migrations.
- [tests/](tests/) and [scripts/](scripts/): synthetic fixtures and verification tooling; never production dependencies.

Domain modules must not import infrastructure, UI, other feature internals or unreviewed external packages. Infrastructure must not import app code; shared code cannot depend on higher layers. Only the documented server composition may wire storage, database and R2 together. App code must not import these providers until a reviewed boundary change permits the required integration. Follow [architecture boundary tests](tests/architecture-boundaries.test.ts) and the Phase 03.5 boundary in the detailed standard.

## Data flow and trust boundaries

1. Verify the server-side identity and require the [configured owner](docs/phase-04-admission.md) on every read and publication before private data access. Ignore editable claims.
2. Resolve the owner-scoped NKCE head through nk_cipher.publish from the greatest committed sequence. The historical chapters.current_revision_id must remain null. For publication, reserve a durable request with an immutable fingerprint and expected base revision.
3. Commit the reservation before object I/O. Use conditional R2 creation, bounded readback and exact length and digest verification. Authenticate the stored envelope against all scoped IDs, decrypt on the trusted server, decode strict UTF-8 and verify the pinned request HMAC before use. Never overwrite differing bytes.
4. In a separate short transaction, finalize only after verified readback; atomically append history, advance the head and record the outcome. Reuse the same request identity on ambiguous outcomes. Do not hold database locks during object I/O.
5. Keep private delivery authenticated and fail closed; never expose object keys as credentials, browser secrets or private RPC. Test-only providers must never become production fallbacks.

The current restricted database adapter uses a server-verified UUID, transaction-local role and owner settings, parameter binding and bounded retries. The owner setting is not itself authentication. Maintain pool isolation, [least privilege](docs/phase-04-authorization.md) and deny-by-default policies. See [publication protocol](docs/phase-03-publication.md), [R2 adapter](docs/phase-03-r2.md) and [server integration](docs/phase-03-providers.md).

## Language, security and operational constraints

Use strict TypeScript by default for application code, API, domain logic, providers, tests and Node tooling. SQL, CSS, JSON/YAML, platform shell tooling and required JavaScript tool configuration are valid exceptions. Document necessary or measured alternatives; do not rewrite accepted migrations for language statistics. Use the pinned Node/pnpm baselines, reviewed dependencies and committed lockfile. Preserve AGPL-3.0-only and third-party license requirements.

Target zero recurring service charges excluding the registered domain; use published free allowances and retain headroom where measurable; follow the owner-approved R2 telemetry exception in AGENTS.md. R2 is metered, and alerts are not hard spending caps. No paid changes or production resources without approval. No secrets or real translations in public source, logs, previews, artifacts or fixtures. Do not import real data before authentication, authorization, encryption and independent recovery are verified. Integrity hashes are not encryption. Portable exports and verified restore remain required.

## Design and implementation references

- [Phase 02 architecture decisions](docs/phase-02-system-architecture.md) and [acceptance scope](docs/phase-02-acceptance.md)
- [Phase 03 execution checklist](docs/phase-03-database-storage.md) and [metadata model](docs/phase-03-metadata-model.md)
- [Testing](TESTING.md) and [Codex handoff](HANDOFF.md)

Update the relevant detailed architecture policy and tests when changing a boundary; record evidence in PROJECT_STATUS.md. Do not treat planned features as implemented.

## Phase 04.4

See [browser and HTTP isolation](docs/phase-04-browser.md) for dynamic nonce rendering, the server-only custody contract, isolated test boundaries and outstanding hosted gates.

## Phase 04.6

The [encrypted server](docs/phase-04-encrypted-publication.md) replaces plaintext publication in the application composition. Historical workflow and recovery probes use a separate test-only server before the cutover migration.

## Phase 04.7

[Independent encrypted recovery](docs/phase-04-independent-recovery.md) is an offline operator boundary under scripts/recovery. It adds no route, migration or runtime privilege.

See the [security and readiness matrix](docs/phase-04-readiness.md) for verified boundaries and outstanding hosted checks.

### Catalog navigation and verified library

The [approved navigation](docs/phase-12-design-direction.md) lives in the App Router catalog group. Search combines built-in samples with public listings. Local route lookup uses the built-in sample metadata. Numeric sample IDs have no relation to private records. The separate /preview path preserves the original component and scenario harness. The separate account boundary below supersedes the original login placeholder. The verified administrator can publish. The sample editor uses page memory only. Local catalog views share a document, while editor boundaries retain document navigation to preserve unsaved-draft warnings. A direct library document can include the verified shelf and owned listings under the [account policy](docs/account-access.md#account-and-library-navigation). Never substitute private data into these fixtures. Private access still requires the server-side owner, session and recovery gates.

## Account boundary — 2026-12-14 ICT

Only src/app/api/account/route.ts may import the server-only postgres/accounts.ts facade. It has no driver, R2, archive or administrative credentials. The facade uses the existing live Supabase identity verifier for each shelf operation. The new shelf binds sample references to a verified account independently of the original single-owner archive. No user can select a subject in the request. The API requires same-origin POST and a custom request header, disallows redirects, and never returns provider tokens. Public reads must only use a published projection. Drafts, revisions and membership remain private. Publishing real text still requires approved encrypted storage and recovery.

## Member publication boundary

The catalog server pages and the account route use the server-only publication facade. Only this facade additionally imports the R2 client, story service and NKCE keyring. Shared input validation has no provider dependencies. The account route retains the host, origin, custom-header and live session gates. Public reads resolve only visible committed heads. The story database adapter never imports the object provider. The account extension keeps its own CLI migration directory separate from the twelve immutable archive migrations.

## Persistent administrator sessions

The hosted single administrator uses persistent sign-in with rolling cookie and database deadlines. Keep short-lived Auth tokens, server-side rotation, live verification and logout revocation. See [account access](docs/account-access.md). Earlier isolated Phase 04 session limits remain scoped to those fixtures.
