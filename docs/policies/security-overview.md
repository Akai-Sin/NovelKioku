# Security overview

See [account access](account-access.md) for reader registration and the sole administrator, and [publication](member-publication.md) for public visibility. Earlier member privileges are superseded. Preserve retired ownership and private records.


This document summarizes NovelKioku's security architecture and operational expectations. It is an index and orientation guide, not a substitute for the canonical [engineering rules](../../AGENTS.md), [project status](../../PROJECT_STATUS.md), detailed phase documents or actual test results.

Hosted public reads, reader sessions and administrator publishing are separate from the [isolated archive](../phases/11-audit/phase-11-acceptance.md). See [current readiness](../../PROJECT_STATUS.md) and [security audit](../phases/11-audit/phase-11-security-audit.md).

## Trust boundaries

The matrix and isolated capability sections describe archive and preview verification only. Hosted sessions and public projections use the separate policies above. Earlier rollout instructions in dated records are historical.

| Boundary | Design and verified isolated controls | Limitations and outstanding checks |
| --- | --- | --- |
| Browser and preview | Synthetic public presentation; isolated browser tests for CSP, CSRF, session behavior, safe rendering and no-store handling | No production private-content endpoint or durable session custody verified |
| Authentication | Fixed trusted Auth origin, online configured-owner admission, bounded responses and generic failures before private I/O | Hosted invite-only configuration, logout/revocation behavior and production session lifecycle require review |
| PostgreSQL | Scoped parameterized capabilities, forced owner RLS, dedicated runtime roles and transaction-local context; catalog and chapter read are separate from write authority | A compromised trusted SQL credential can assert owner context; hosted privileges, TLS and credential provisioning remain unverified |
| Chapter objects | Private R2 design, immutable encrypted revisions, bounded transport and verified reads in signed loopback tests | Hosted R2 configuration and end-to-end delivery are separate gates |
| Recovery | Independently encrypted archive, integrity checks, quarantine rollback and clean restore in disposable environments | Real independent custody, recovery location, key recovery, operational drills and recovery objectives remain open |
| Supply chain | Frozen lockfile, reviewed full-SHA workflow action references, read-only CI, strict types and dependency audit | Advisory scans do not prove absence of vulnerabilities; repository settings do not mandate full-SHA pins |

## Data classification and handling

Public: project-owned software, documentation, synthetic test data and sanitized verification results. Private: Vietnamese translations, catalog metadata and provenance, reading positions, revision history, backup contents and account identifiers. Sensitive credentials: authentication tokens, database credentials, storage credentials, encryption and recovery keys.

Do not publish private or sensitive material in commits, issues, screenshots, PRs, CI, artifacts, caches or demo data. Optional source identifiers are metadata only; never fetch or retain Japanese original text as part of the translation workflow. Treat portable Vietnamese export files as readable private documents, not encrypted backups.

## Authorization and encryption

Authentication establishes an admitted identity; authorization must still validate the requested resource and exact ancestry. Missing and foreign resources must not reveal another owner's data. Keep the runtime reader read-only and separate from publication, metadata mutation and recovery privileges. Never expose privileged provider calls, raw provider responses or server secrets to the browser.

The reviewed NKCE1 envelope uses server-side AES-GCM authenticated encryption, wrapped per-object content keys, scope binding, ciphertext integrity and request fingerprint verification. The server can decrypt content: this is **not end-to-end encryption**. Titles, metadata, linkage, approximate lengths and timing may be visible to trusted infrastructure. Runtime compromise and coherent historical rollback remain threats.

The isolated reader binds decrypted text to the same verified committed revision, enforces the existing 2 MiB plaintext bound and does not prefetch or persist private plaintext. A concurrent publication can leave an in-flight read on an earlier verified revision; this is not a latest-at-response guarantee. Reading locators are revision-bound UTF-8 scalar offsets, not cross-revision positions.

Detailed contracts: [admission](../phases/04-security/phase-04-admission.md), [authorization](../phases/04-security/phase-04-authorization.md), [encryption design](../phases/04-security/phase-04-encryption-design.md), [encrypted publication](../phases/04-security/phase-04-encrypted-publication.md), [Novel Library](../phases/06-library/phase-06-novel-library.md), [Novel Reader](../phases/07-reader/phase-07-novel-reader.md).

## Secrets and repository safety

Keep recovery files, DPAPI material and OAuth downloads outside the checkout and deployment inputs. The [repository checks](../../TESTING.md#daily-backup-checks) cover conventional filenames. Git ignores cannot prevent a forced add, detect every renamed credential or protect a separate upload directory.

Keep actual credentials outside Git and browser-accessible environment variables. Use separate least-privilege credentials per capability and separate operational recovery authority. Never copy production values into local fixtures or CI. Review public changes, dependencies, workflow pins and build cache contents before pushing. Use synthetic-only cache inputs and never persist private runtime data in build caches.

If a secret is suspected of exposure, restrict affected access, revoke or rotate the credential, invalidate related sessions when appropriate, preserve sanitized incident evidence, and inspect deployments, logs, caches and backups. Deleting a Git file or rewriting history is not sufficient to invalidate an exposed credential. For encryption keys, preserve an authorized recoverable key set and follow the reviewed recovery/rotation plan before retiring old keys. Avoid unapproved destructive actions.

## Security verification

Run the existing quality gates on Windows and Ubuntu: frozen installation, lint, strict type checking, tests, storage benchmark, dependency audit, build and smoke. Ubuntu additionally runs the PostgreSQL baseline and relevant disposable Supabase integration and recovery gates. Keep test fixtures synthetic and reconcile every completed CI in PROJECT_STATUS.md.

The [Phase 07.3 CI](https://github.com/Akai-Sin/NovelKioku/actions/runs/49062765677) passed both OS jobs with 128/128 tests each and no known dependency vulnerabilities reported at that time. Its isolated reader authorization, immutable content verification, bounded retry, race and restored-read evidence does not certify the hosted application.

## Production and real-data readiness

Before authorizing real content, verify the applicable gates in the [readiness matrix](../phases/04-security/phase-04-readiness.md), including:

- Hosted Auth onboarding, authorization, revocation and session custody.
- Exact deployed schema, restricted runtime grants, trusted TLS and private object delivery.
- Key custody, encryption integrity, recovery identity and independently stored recovery material.
- Clean restore of every enabled entity and an operational recovery drill.
- Browser/session privacy, cache isolation, public source compliance and sanitized observability.
- Resource and cost limits, bounded retries and operational monitoring.

In the isolated archive, stored covers and legacy locator tables remain disabled. Hosted story covers follow the separate [publication limits](member-publication.md). Isolated progress and bookmarks use the separate encrypted-history capabilities below. Hosted writes remain gated. Delayed R2 billing telemetry alone is not a development blocker under AGENTS.md; known exhaustion or material cost risk still requires stopping or deferring. Budget alerts are not hard spending caps.

Do not interpret this documentation or a successful CI as permission to modify production resources, expose private routes or import real translations.

## Further reading

- [Security policy and private vulnerability reporting](../../SECURITY.md)
- [Threat model and security phase](../phases/04-security/phase-04-security-encryption.md)
- [Browser security](../phases/04-security/phase-04-browser.md)
- [Independent recovery](../phases/04-security/phase-04-independent-recovery.md)
- [Architecture](../../ARCHITECTURE.md) and [testing](../../TESTING.md)
- [Verified development status](../../PROJECT_STATUS.md)

### Reading progress (07.6, isolated)

The separate NOINHERIT nk_progress_login may SET LOCAL ROLE nk_progress_call to execute only the fixed nk_progress.locate operation within this capability. Recheck Auth and the pinned owner before SQL. Check role and owner reset on checkout. The NOLOGIN definer has forced owner RLS, bounded column access, no deletes or recovery role. The composite FK targets encrypted commits exclusively. The function verifies novel, volume, chapter and current edition at READ COMMITTED under the publisher's chapter lock. First inserts also serialize per owner for the 64-row limit. SQL enforces byte length, version comparison and database timestamps. The trusted server checks actual scalar boundaries against verified content. A stolen database login could supply owner context and bypass application checks. Locator metadata is sensitive and visible to privileged database operators. No hosted rollout, public schema exposure, bookmark write or browser credentials.

### Bookmarks (07.7, isolated)

Migration nine adds nk_book.locations with a composite foreign key to committed encrypted history. It stores sensitive locator metadata until explicit removal. Earlier encrypted backups may retain deleted records. The private NOINHERIT nk_book_login uses SET LOCAL ROLE nk_book_call and the fixed-search-path nk_book.manage definer. The call role cannot access tables. The scoped NOLOGIN owner reads the required ancestry, head and length columns and can select, insert specific columns and delete its own scoped bookmarks under forced RLS. No progress, publisher, recovery or object access is added to runtime roles.

Verify live admission before SQL and verify owner and role reset at checkout. Check scalar boundaries on the trusted server. The caller cannot supply an owner, revision, timestamp, database ID or storage path through the browser. The server holds only a small handle map alongside the existing chapter binding. A compromised login could forge owner context. SQL alone cannot establish scalar boundaries. No new public route, client persistence or hosted change. Disposable rollback removes only the new capability, with an isolated-stack guard and no runtime login. Dropping a populated table would lose bookmarks and is outside hosted scope.

### Studio history access

Provision nk_history_login separately as NOINHERIT with only SET membership in nk_history_call. Keep its credentials and the verified owner setting inside the trusted server. The login does not authenticate end users. Only the call role may invoke nk_history.inspect_revision through this composition. The fixed-path NOLOGIN definer has column-limited SELECT under forced owner RLS. Neither role receives publisher, recovery, direct write or schema creation privileges. Use a dedicated single-connection pool, verify a clean role and empty owner before each read-only transaction, and set both locally. Limit admission work to two concurrent operations and retain database slots through settlement on timeout. Return sanitized failures and counters only. Never expose internal results or key material to public routes.

### Draft access

The admitted server validates the exact request before Auth and binds owner to chapter ancestry. Provision nk_draft_login as NOINHERIT with SET-only membership in nk_draft_call. Grant only schema use and manage execution to that call role. The NOLOGIN definer has forced owner RLS, fixed search path, limited chapter and cipher SELECT, draft SELECT and INSERT and updates to state and digest only. No legacy draft writes, history calls or recovery privileges. Chapter publication also checks the combined capacity under an owner lock before reservation. The draft adapter uses a separate pool with transaction-local role and owner, two outstanding operations, bounded SQL and object attempts and no public routes. Keep credentials private. See the [protocol](../phases/08-translation/phase-08-translation-studio.md) and [recovery requirements](../phases/04-security/phase-04-independent-recovery.md).

### Isolated Studio presentation

The private editor uses the existing admitted catalog, immutable history and draft capabilities behind session-local handles. The trusted host supplies exact references and must call close before switching identities or releasing providers. It may retain the current draft and request reference on the trusted side. No public endpoint or new database authority is enabled. A revoked action cannot start another request. Late responses cannot repopulate the disposed view. Submitted writes can settle after logout. The test surface uses a blocked service worker, private no-store responses, same-origin test assets under CSP and memory-only text. See [08.5 lifecycle and residual risks](../phases/08-translation/phase-08-translation-studio.md).

### Studio publication

The trusted host opts in by supplying the separate publisher to a private editor session. The browser receives no publisher, object key, provider credentials, source UUIDs or owner selection. Confirmation accepts only an opaque challenge and no text. Publication binds the admitted owner, exact source and expected head. A separate history read verifies the committed result. Publisher transactions use finite pool, queue, cancellation and statement deadlines. Existing grants, forced RLS, chapter then owner-capacity lock order and provider separation remain in force. No public route or schema change. See [08.6 replay and custody](../phases/08-translation/phase-08-translation-studio.md).

### Local Vietnamese formatting

The isolated editor processes terms and previews in bounded session memory. No glossary data goes to storage, URLs, logs, public chunks, analytics, outside services or the archive. Only confirmed edits enter the normal working buffer and existing encrypted save protocol. Render samples and options as text. Recheck the exact text and selection on apply. Revoke local controls and clear the term map on disposal. These controls enforce neither linguistic classification nor physical memory erasure. See [08.7 limits](../phases/08-translation/phase-08-translation-studio.md).

## Studio acceptance boundary

[CI 49161005860](https://github.com/Akai-Sin/NovelKioku/actions/runs/49161005860) on [b60014f](https://github.com/Akai-Sin/NovelKioku/commit/b60014fff8bb2400563fac731ddbc73104012fca) verified Phase 08 for isolated development on 2026-12-14 ICT. Translation Studio reached 8/8, eight of twelve phases complete and 78% weighted progress. The later Phase 09 acceptance is recorded below. Admitted services verified the exact selected draft and restored history under independent credentials. The synthetic browser and signed loopback provide no hosted assurance. Keep the 64 combined reservations, 8 MiB declared ciphertext and 64 draft receipt limits. No automatic cleanup, durable browser receipt, glossary or draft discovery index is authorized. Recovery of saved drafts requires their references. Unsaved edits and terms are session-only. Production use still requires independent custody, access and recovery review.

## Admitted title search

Provision nk_search_login independently as LOGIN NOINHERIT with SET-only membership in nk_search_call. The definer nk_search_owner has only the twelve identity, ancestry and title column grants under forced owner RLS. Never expose the login or owner setting to clients. The trusted server validates before live Auth. No published body, locator, provenance, draft, operator or object capability. Keep SQL parameters and errors out of telemetry and disable provider parameter logging before hosted use. Do not place queries or results in URLs or persistent caches. Search remains isolated.

## Selected chapter find

The term stays in the current process. No term, excerpt, token digest or normalized chapter goes to a database, URL, log or index. The trusted server binds search to the admitted reader and reuses its exact head, ancestry, key, context, digest, AEAD, fatal decoding and fingerprint checks. Failure never falls back to drafts, history or cached text. The shared reader value contract validates shapes and scalar offsets only. It confers no authority. The internal result includes private identifiers, revision and offsets. Do not serialize it to a public route. A local find within an open verified result has no independent admission or current-head guarantee. Discard on session teardown and revalidate before new access. Memory erasure is not guaranteed.

## Private search presentation

The optional title capability uses its own restricted search pool. The server derives scope and holds one page of targets and a single continuation. No owner, raw cursor, provenance, chapter ID or storage reference is an input to the UI action. A fresh open rechecks admission and ancestry. Local find checks the active session display token and returns only bounded offsets bound to it. It adds no new Auth check. Explicit host teardown must accompany logout and revocation. See the [browser boundary](../phases/04-security/phase-04-browser.md) and [search scope](../phases/09-sync/phase-09-search-sync-offline.md).

## Phase 09.6 — Session loss

Private responses remain no-store with strict CSP, cookie and CSRF controls. Public fingerprinted static assets retain their separate caching policy. No private service worker, persisted query, body, key or offline mutation queue. [Session retirement](../phases/04-security/phase-04-browser.md) is a trusted host event. It cannot promise live detection of revocation, remote wipe or erasure of already displayed text. Never treat browser connectivity as proof of identity. The isolated host and browser bindings are test infrastructure only. Distributed production custody, notification and device security remain open. See [offline policy](../phases/09-sync/phase-09-search-sync-offline.md).

## Phase 09 acceptance boundary

[CI 49204760399](https://github.com/Akai-Sin/NovelKioku/actions/runs/49204760399) on [ccf43c8](https://github.com/Akai-Sin/NovelKioku/commit/ccf43c8705dddfd0d04adae4559fa337eeeef4ce) verified Phase 09 for isolated development on 2026-12-14 ICT. Search, Sync & Offline reached 7/7, nine of twelve phases complete and 85% weighted progress. A wrong configured owner stopped before SQL. Title searches and open-page find issued no object requests. New chapter selections used restricted live reads. Keep the [offline and access limits](../phases/09-sync/phase-09-search-sync-offline.md), no-store responses and independent recovery fence. Production, real content, device custody and physical accessibility validation remain separate.

## Phase 10 acceptance boundary

[Isolated recovery evidence](../phases/10-recovery/phase-10-backup-disaster-recovery.md) covers exact encrypted inventory, independent checkpoint validation, failure quarantine, lost-key refusal and authorized historical reads. The supervisor and disposable targets share one runner. Independent provider custody, durable key recovery, Windows ACL verification, crash reconciliation, real activation and rollback remain open. No new production endpoint or permission is granted.

### Historical multi-account update — 2026-12-14 ICT

The owner authorized [username accounts and private shelves](account-access.md) and public reading of published works. Only the separate account surface supersedes prior invite-only planning. Existing archive admission stays unchanged. The new /login has sign-in and registration modes and fails closed without server configuration. CI #154 verified isolated Supabase before the hosted rollout. Keep uploads disabled until publication and recovery are verified. No 12.2 acceptance or release.

## Member publication

See [member publication](member-publication.md) for the separate account-scoped public projection, author checks, storage restrictions and recovery limits. The historical archive stays private.

### Historical member publication — 2026-12-15 ICT

[CI #157](https://github.com/Akai-Sin/NovelKioku/actions/runs/49347772672) verified [fef185b](https://github.com/Akai-Sin/NovelKioku/commit/fef185bed322b2f1c34e08ded18750436de43cce), previously deployed on [novelkioku.com](https://novelkioku.com). The prior publication hold is lifted for [member stories](member-publication.md) only. Hosted testing confirmed guest reading, author-only edits and withdrawal. The legacy archive remains private. Full hosted disaster recovery and release are outstanding.

### Single administrator live — 2026-12-15 ICT

[CI #158](https://github.com/Akai-Sin/NovelKioku/actions/runs/49354205646) verified [c4d8802](https://github.com/Akai-Sin/NovelKioku/commit/c4d8802294f37ad166735fdfbae654e4b6283225), now live on [novelkioku.com](https://novelkioku.com). Production checks verified guest reading, denied registration, administrator sign-in, private history isolation and logout. Previous application sessions were revoked. No prior data was reassigned or deleted.

## Planned feature checks

Before 12.2 acceptance, verify history isolation, owner-only preview and export, account recovery, device revocation, single-use codes and free email capacity. Retain earlier hosted security and disaster recovery gates. See the [approved plan](../phases/12-release/phase-12-feature-plan.md) for acceptance criteria. These are pending requirements.
