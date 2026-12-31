# NovelKioku — Architecture

Use the [document map](docs/README.md) and [decision register](docs/DECISIONS.md) to distinguish implemented paths from approved designs.


This is the root architecture entry point for contributors and Codex. Read [AGENTS.md](AGENTS.md) first; the [architecture standard](docs/architecture-standard.md) is the detailed engineering policy. [ROADMAP.md](ROADMAP.md) defines planned scope and [PROJECT_STATUS.md](PROJECT_STATUS.md) records verified implementation status. Historical design documents are not proof of current deployment.

## System overview

NovelKioku combines a public Vietnamese catalog and reader with private account features, administrator publishing and a separate isolated archive.

| Layer | Technology and responsibility |
| --- | --- |
| Presentation | Next.js App Router, React, TypeScript/TSX, CSS/Tailwind; thin pages and route handlers |
| Application/domain | Strict TypeScript modules and provider-neutral storage ports |
| Metadata | Supabase PostgreSQL 17.12 baseline. Account and story metadata, progress and lists use a separate migration set from the private archive. |
| Content | Private R2 objects for story content and recovery copies. See the [publication policy](docs/policies/member-publication.md) for separate cover metadata. |
| Hosting | Vercel; Cloudflare DNS for novelkioku.com; GitHub for source and CI |
| Identity | Server-verified administrator session and separate reader credentials and sessions. Public reading needs neither. Optional [email recovery](docs/policies/account-access.md#email-recovery) uses keyed mailbox fingerprints, a server-side mail sender and the existing identity providers. [Google linking](docs/policies/account-access.md#google-linking) adds a server-side identity check without changing account ownership. [Address display](docs/policies/account-access.md#address-display) uses authenticated encryption separate from lookup digests. [Session devices](docs/policies/account-access.md#session-devices) use independent opaque selectors on the existing role-specific sessions. [Lost Authenticator recovery](docs/policies/account-access.md#factor-code-storage) uses a fresh password check, one verifier and a server-only factor removal without granting a session. |

The target modular monolith uses provider-neutral storage ports. Hosted pages and the isolated archive have separate composition paths. Replacement providers must satisfy the same contracts, integrity, access and recovery checks before cutover.

## Source map and dependency direction

- [App Router](src/app) hosts catalog pages, the account API, health and isolated previews.
- [src/modules/storage/](src/modules/storage): domain contracts, historical test-only ChapterService path, validation, bounded reads and recovery contracts.
- [src/infrastructure/postgres/](src/infrastructure/postgres): generated private-schema types, runtime validation, restricted database adapter, pool and Auth session verification.
- [src/infrastructure/r2/](src/infrastructure/r2): conditional immutable object writes and bounded reads.
- [src/infrastructure/server.ts](src/infrastructure/server.ts): designated server-only composition boundary.
- [supabase/migrations/](supabase/migrations): reviewed PostgreSQL migrations.
- [tests/](tests) and [scripts/](scripts): synthetic fixtures and verification tooling; never production dependencies.

Domain modules must not import infrastructure, UI, other feature internals or unreviewed external packages. Infrastructure must not import app code; shared code cannot depend on higher layers. Only the documented server composition may wire storage, database and R2 together. App code must not import these providers until a reviewed boundary change permits the required integration. Follow [architecture boundary tests](tests/architecture-boundaries.test.ts) and the Phase 03.5 boundary in the detailed standard.

## Isolated archive data flow and trust boundaries

1. Verify the server-side identity and require the [configured owner](docs/phases/04-security/phase-04-admission.md) on every read and publication before private data access. Ignore editable claims.
2. Resolve the owner-scoped NKCE head through nk_cipher.publish from the greatest committed sequence. The historical chapters.current_revision_id must remain null. For publication, reserve a durable request with an immutable fingerprint and expected base revision.
3. Commit the reservation before object I/O. Use conditional R2 creation, bounded readback and exact length and digest verification. Authenticate the stored envelope against all scoped IDs, decrypt on the trusted server, decode strict UTF-8 and verify the pinned request HMAC before use. Never overwrite differing bytes.
4. In a separate short transaction, finalize only after verified readback; atomically append history, advance the head and record the outcome. Reuse the same request identity on ambiguous outcomes. Do not hold database locks during object I/O.
5. Keep private delivery authenticated and fail closed; never expose object keys as credentials, browser secrets or private RPC. Test-only providers must never become production fallbacks.

The current restricted database adapter uses a server-verified UUID, transaction-local role and owner settings, parameter binding and bounded retries. The owner setting is not itself authentication. Maintain pool isolation, [least privilege](docs/phases/04-security/phase-04-authorization.md) and deny-by-default policies. See [publication protocol](docs/phases/03-storage/phase-03-publication.md), [R2 adapter](docs/phases/03-storage/phase-03-r2.md) and [server integration](docs/phases/03-storage/phase-03-providers.md).

## Language, security and operational constraints

Use strict TypeScript by default for application code, API, domain logic, providers, tests and Node tooling. SQL, CSS, JSON/YAML, platform shell tooling and required JavaScript tool configuration are valid exceptions. Document necessary or measured alternatives; do not rewrite accepted migrations for language statistics. Use the pinned Node/pnpm baselines, reviewed dependencies and committed lockfile. Preserve AGPL-3.0-only and third-party license requirements.

Target zero recurring service charges excluding the registered domain; use published free allowances and retain headroom where measurable; follow the owner-approved R2 telemetry exception in AGENTS.md. R2 is metered, and alerts are not hard spending caps. No paid changes or production resources without approval. No secrets or real translations in public source, logs, previews, artifacts or fixtures. Do not import real data before authentication, authorization, encryption and independent recovery are verified. Integrity hashes are not encryption. Portable exports and verified restore remain required.

## Design and implementation references

- [Phase 02 architecture decisions](docs/phases/02-architecture/phase-02-system-architecture.md) and [acceptance scope](docs/phases/02-architecture/phase-02-acceptance.md)
- [Phase 03 execution checklist](docs/phases/03-storage/phase-03-database-storage.md) and [metadata model](docs/phases/03-storage/phase-03-metadata-model.md)
- [Testing](TESTING.md) and [Codex handoff](HANDOFF.md)

Update the relevant detailed architecture policy and tests when changing a boundary; record evidence in PROJECT_STATUS.md. Do not treat planned features as implemented.

## Phase 04.4

See [browser and HTTP isolation](docs/phases/04-security/phase-04-browser.md) for dynamic nonce rendering, the server-only custody contract, isolated test boundaries and outstanding hosted gates.

## Phase 04.6

The [encrypted server](docs/phases/04-security/phase-04-encrypted-publication.md) replaces plaintext publication in the application composition. Historical workflow and recovery probes use a separate test-only server before the cutover migration.

## Phase 04.7

[Independent encrypted recovery](docs/phases/04-security/phase-04-independent-recovery.md) is an offline operator boundary under scripts/recovery. It adds no route, migration or runtime privilege.

See the [security and readiness matrix](docs/phases/04-security/phase-04-readiness.md) for verified boundaries and outstanding hosted checks.

### Catalog navigation and verified library

The [approved navigation](docs/phases/12-release/phase-12-design-direction.md) lives in the App Router catalog group. Search combines built-in samples with public listings. Local route lookup uses the built-in sample metadata. Numeric sample IDs have no relation to private records. The separate /preview path preserves the original component and scenario harness. The separate account boundary below supersedes the original login placeholder. The verified administrator can publish. The sample editor uses page memory only. Local catalog views share a document, while editor boundaries retain document navigation to preserve unsaved-draft warnings. A direct library document can include the verified shelf and owned listings under the [account policy](docs/policies/account-access.md#account-and-library-navigation). Never substitute private data into these fixtures. Private access still requires the server-side owner, session and recovery gates.

## Hosted account and publication flow

The [account endpoint](src/app/api/account/route.ts) validates session type and request shape. Reader sessions can manage only personal lists and synchronized reading data. Guest progress stays on the browser. Private account snapshots seed the initial view. Revision checks protect updates. The administrator alone can change published works. See [access](docs/policies/account-access.md) and [publication](docs/policies/member-publication.md).

```mermaid
flowchart LR
  Browser -->|Public read| Catalog
  Browser -->|Same origin POST| Account
  Account -->|Verified subject| Metadata[(Supabase)]
  Account -->|Admin write| Publication
  Catalog -->|Visible head| Publication
  Publication --> Metadata
  Publication -->|Server only| Objects[(Private R2)]
```

The [publication facade](src/infrastructure/publication.ts) binds server-side keys and object access. The [account migrations](supabase/accounts/supabase/migrations) evolve separately from archive migrations. Independent hosted recovery and operational readiness remain open in [status](PROJECT_STATUS.md).

### Account boundary

Only src/app/api/account/route.ts may import the server-only postgres/accounts.ts facade. It has no driver, R2, archive or administrative credentials. The facade uses the existing live Supabase identity verifier for each shelf operation. The new shelf binds sample references to a verified account independently of the original single-owner archive. No user can select a subject in the request. The API requires same-origin POST and a custom request header, disallows redirects, and never returns provider tokens. Public reads must only use a published projection. Drafts, revisions and membership remain private. Publishing real text still requires approved encrypted storage and recovery.

### Administrator publication boundary

The catalog server pages and the account route use the server-only publication facade. Only this facade additionally imports the R2 client, story service and NKCE keyring. Shared input validation has no provider dependencies. The account route retains the host, origin, custom-header and live session gates. Public reads resolve only visible committed heads. The story database adapter never imports the object provider. The account extension keeps its own CLI migration directory separate from the twelve immutable archive migrations.

## Persistent administrator sessions

The hosted single administrator uses persistent sign-in with rolling cookie and database deadlines. Keep short-lived Auth tokens, server-side rotation, live verification and logout revocation. See [account access](docs/policies/account-access.md). Earlier isolated Phase 04 session limits remain scoped to those fixtures.

## Planned feature boundaries

The [extension](docs/phases/12-release/phase-12-feature-plan.md) requires stable chapter identity across edits, imports, notifications and exports. B1 stores ordered volumes and stable chapter IDs in the existing encrypted story payload. See [NK-028](docs/DECISIONS.md) for numbered links and recovery compatibility. Keep discovery public-only, previews and exports owner-only, and reader recovery separate from administrator authentication. No schema, provider or runtime change follows from the plan.

## Hosted application recovery

The [independent snapshot](docs/DECISIONS.md#nk-034--independent-hosted-application-snapshots) is an operator-only TypeScript tool outside runtime and deployment. It reads a stable allowlisted projection twice around bounded Storage reads. The existing NKCE implementation verifies every revision and part. The tool retains original SQL JSON text for numeric precision and seals that projection, immutable ciphertext and application key material under a fresh AES-256-GCM key with an authenticated format header. The separate checkpoint binds the generation identifier and SHA-256 digest. Restore builds fresh private row sets and an object map in memory without provider credentials. No automatic failover or production writer is included.

## Daily recovery operator

[Capacity and compatibility](docs/DECISIONS.md#nk-039--bounded-backup-growth-and-ci-cache-reuse) use the same projection, envelope formats, providers and private registry. Confirm the deployed limits against [status](PROJECT_STATUS.md) before interpreting operator alerts.

[Cloud scheduling](docs/DECISIONS.md#nk-036--hosted-daily-recovery) replaces the interactive proposal. Supabase Cron invokes the dedicated Edge Function through pg_net. Gateway JWT verification and an independent private job header guard entry. A transaction lock serializes operations. The function uses trusted server access for the allowlisted SQL projection and private edition ciphertext. Both destinations receive the same encrypted generation with a keyed authentication tag. A new AES-GCM key is wrapped to an offline RSA-OAEP recipient. Server-side checks cover stored ciphertext hashes, stable metadata and both readbacks. Only the offline operator opens the sealed application keys and validates the full edition chain. The same locked operator performs [five-generation retention](docs/DECISIONS.md#nk-037--daily-backup-retention) after both readbacks. Loss of Supabase stops new captures. Compromise of the runner could affect both write destinations. Use [separate recovery key custody](docs/DECISIONS.md#nk-038--recovery-key-custody) and review access regularly.
