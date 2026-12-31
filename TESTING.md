# NovelKioku — Testing

For hosted roles use the [account policy](docs/policies/account-access.md). Exercise reader registration, private lists, history, sync and the absence of publishing controls. Test cross-user conflicts and revocation. The isolated migration test closes legacy enrollment and rejects retired sessions before verifying the sole administrator. This does not disable reader signup.


This is the root testing guide. [AGENTS.md](AGENTS.md) defines mandatory rules; [.github/workflows/ci.yml](.github/workflows/ci.yml) is the executable CI definition. [PROJECT_STATUS.md](PROJECT_STATUS.md) records actual results. Never report an unrun or skipped gate as passing.

## Verification matrix

| Evidence | Procedure and limits |
| --- | --- |
| Environment and continuous checks | Compare runtime pins, frozen install, lint, type generation, unit and regression tests, storage benchmark, audit, licenses, build and HTTP/browser smoke with the workflow on Windows and Ubuntu. Record skipped jobs separately. |
| Integration and security | On Ubuntu check PostgreSQL rollback and the workflow's conditional isolated Supabase history, replay, authorization and recovery gates. Use the phase sections below for tamper, integrity, session, encryption and disaster recovery cases. |
| UI and performance | Use the Phase 05 accessibility and Phase 11 benchmark protocols, plus the UI checklist below. Record hardware, viewport, browser, keyboard and assistive technology. Keep mobile emulation separate from physical verification. |
| Production | Require specific approval, a tested SHA, access and recovery checks. Record the deployed SHA, environment, domain, observed behavior and outstanding gates separately. Never treat a mock response as live authorization evidence. |
| Documentation | Run `node --test tests/documentation.test.ts` from the repository root and check the diff. Inspect semantic accuracy, dates, scope, authority and approval evidence manually. Repeat the handoff exercise using only repository files and verified Git and Actions state. |

The phase-specific procedures below describe the scope tested at each milestone. Use the current workflow for job selection and the release guide for outstanding gates.

## Task-specific verification

Apply the [engineering workflow](AGENTS.md#engineering-workflow) before editing. For a bug, demonstrate the failure with a regression test and rerun it after the fix. For validation, test rejected inputs first and confirm valid inputs still pass. For a refactor, compare the same checks before and after. For documentation changes, verify links, consistency with the canonical rules and the scope of the diff. These checks complement the required CI gates.

## Feature extension verification

Use the [stage criteria](docs/phases/12-release/phase-12-feature-plan.md) for A1–F3. Capture baseline and post-change results for affected guest, reader and administrator flows, including reload, tab return and cross-device conflicts. Include legacy data, large synthetic books, denied access and interrupted operations. Record untested states in [project status](PROJECT_STATUS.md). Repeat the combined regression on physical devices and with assistive technology before 12.2 acceptance.

## Local quality checks

Use Git, Node 24 and pnpm 11.29.0 (see package.json, .node-version and .nvmrc). On Windows verify the environment with PowerShell after installing pnpm:

```powershell
./scripts/check-env.ps1
```

From the repository root, run the same common gates used by CI:

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm benchmark:storage
pnpm audit --audit-level low
pnpm build
pnpm smoke
```

Use a clean, synthetic environment. Keep local port 3100 available for smoke checks. The package shortcut `pnpm check` does not include frozen install, storage benchmark, dependency audit or database integration checks. A green shortcut is not full acceptance.

| Gate | Scope |
| --- | --- |
| Lint/typecheck | ESLint with zero warnings; strict TypeScript and generated Next.js types |
| Unit and contract tests | Node test runner, storage, metadata, read budgets, revisions, architecture boundaries, provider validation and recovery contracts |
| Benchmark | Synthetic storage timings and counts; not live cloud performance |
| Audit | Low-severity dependency advisory gate; not a complete security audit |
| Build and smoke | Production build, loopback health and homepage, headers, icon and client chunk checks |
| Database baseline | Disposable PostgreSQL 17.12, checksum/constraints, scoped privileges and rollback/reapply |
| Full isolated stack | Supabase history/replay, generated private-type drift, publication concurrency/rollback, identity/pool reuse, Auth, access and security advisors |

## Database and provider checks

Linux CI always runs the pinned PostgreSQL baseline container without networking. The full disposable Supabase gate runs on manual workflow dispatch or relevant database/provider/test/dependency changes; see the actual workflow path filter. Windows skips Linux database steps by design. Ubuntu skips Windows environment verification.

[scripts/check-supabase.sh](scripts/check-supabase.sh) is CI-only and creates an unlinked disposable stack with CLI 3.6.0; do not spoof GITHUB_ACTIONS to run it locally. Codex may prepare explicitly isolated local tests following [publication](docs/phases/03-storage/phase-03-publication.md), [provider integration](docs/phases/03-storage/phase-03-providers.md) and the current [Phase 03 checklist](docs/phases/03-storage/phase-03-database-storage.md). Read the actual script and CLI help before executing. Never target a hosted database, run destructive reset/rollback against existing data, or expose a private schema just to generate types. Keep both accepted migrations unchanged unless a new reviewed migration is required.

Distinguish synthetic doubles, disposable real PostgreSQL/Supabase, loopback R2 transport and separately authorized actual R2 tests. Live R2 work needs explicit isolated test/cleanup authorization, scoped private credentials and bounded operation budgets under the R2 telemetry policy in AGENTS.md. Do not use production buckets or real content. The prior live adapter test is not evidence for a newly changed end-to-end workflow.

## Phase 03.6 synthetic workflow

The existing Ubuntu Supabase gate runs scripts/check-local-api.ts with the react-server condition. After private API denial checks, it signs up a second local Auth user with the first user's ID in editable metadata. The [workflow probe](tests/support/composed-storage.ts) uses separate single-owner createChapterServer instances and a dedicated restricted login. Administrative SQL seeds and inspects the disposable database only. Compare the current head, ordered history, request state and immutable bytes independently of service responses.

The test process redirects signed SDK requests to its loopback listener. It simulates corrupt and missing readback, retries the original reservation and tests a competing commit. Server shutdown closes both clients before restoring the transport. The CLI cleanup trap destroys the synthetic users and database. This gate provides no evidence about hosted R2 availability, credentials or production deployment.

## Phase 03.7 measurement

See [measurement procedure and quota policy](docs/phases/03-storage/phase-03-measurement.md) for the isolated batch probe, output columns and limitations.

## Phase 03.8 recovery compatibility

The existing isolated gate checks PostgreSQL snapshot concurrency, preflight rejection without object reads and retained immutable content through signed loopback. Expect RECOVERY_POSTGRES_SNAPSHOT_OK, RECOVERY_PREFLIGHT_NO_IO_OK and RECOVERY_IMMUTABLE_CONTENT_OK. See the [recovery procedure](docs/phases/03-storage/phase-03-recovery.md) for scope and limitations.

## Phase 04.2 private admission

PostgreSQL and Supabase integration runs on Ubuntu only. Windows runs the synthetic provider doubles with no actual database or Auth connection. The [session probe](tests/support/auth-lifecycle.ts) waits out a real disposable token lifetime. Check AUTH_ADMISSION_NO_PRIVATE_IO_OK, AUTH_EXPIRY_ROTATION_OK and AUTH_LOGOUT_REVOKED_OK alongside all earlier checks. See [session policy](docs/phases/04-security/phase-04-admission.md).

## Phase 04.3 authorization

Check AUTHZ_ROLE_MATRIX_RLS_OK in both Ubuntu database gates and AUTHZ_LOGIN_DENIALS_OK, AUTHZ_POOL_REQUEST_SCOPE_OK and AUTHZ_SERVER_SCOPE_OK in the disposable Supabase step. See the [role matrix and operator plan](docs/phases/04-security/phase-04-authorization.md). Windows runs application and configuration tests only.

## Regression and acceptance checklist

- Use synthetic Vietnamese UTF-8 fixtures and exact byte comparisons. Add positive, negative and boundary tests for changes.
- Verify identity, owner scoping, cross-owner denial, immutable history, idempotent replay, conflicting payloads, concurrent writes, ambiguous outcomes, rollback and connection reuse.
- Verify bounded streams and retries, missing versus denied objects, integrity failure, timeout and no pointer advance on failed readback.
- Preserve server-only boundaries, no browser credentials or test fallback, and no public private-data routes. Verify generated types against reviewed schema and runtime validation.
- Measure quota, latency, recovery and encrypted restore separately when their roadmap acceptance requires them. Never credit a later milestone on unit tests alone.

## CI discipline and reporting

Develop on main before official release. Check all current CI runs before a push; do not start another while one is active, and do not cancel active runs to bypass this rule. Use existing read-only CI; no privileged untrusted PR execution. A manual dispatch is appropriate only when required and no run is active. Do not add CI jobs to bypass the CLI handoff rule.

After every completed run (including failure or cancellation), reconcile PROJECT_STATUS.md with the tested commit and run link, each OS and relevant gate, test counts, audit, skipped steps, failures, limitations, verified progress and next action. Combine the update with the next substantive change when appropriate. A strictly status-only report may use [skip ci]; substantive documentation, rule, source, dependency and workflow changes must use normal CI. If checks fail, diagnose and fix the failure before advancing; record what actually ran.

See [architecture](ARCHITECTURE.md), [handoff](HANDOFF.md), and [GitHub Actions](https://github.com/Akai-Sin/NovelKioku/actions).

## Phase 04.4

Run `pnpm smoke` after `pnpm build` with Google Chrome installed in its standard location. Both OS jobs must emit BROWSER_CSP_NEXT_OK with the browser version and HTTP_BROWSER_SESSION_CSRF_INPUT_CACHE_XSS_OK. See [isolated browser evidence](docs/phases/04-security/phase-04-browser.md).

## Phase 04.6

The existing benchmark includes envelope timings. Ubuntu runs the historical workflow at migration two, then verifies three-entry replay, rollback, generated types, restricted access and [encrypted publication](docs/phases/04-security/phase-04-encrypted-publication.md). Legacy recovery evidence does not establish encrypted restore.

## Phase 04.7

The existing Supabase gate stops the source stack after INDEPENDENT_CAPTURE_OK, creates a separate clean local project and requires INDEPENDENT_QUARANTINE_ROLLBACK_OK and INDEPENDENT_CLEAN_RESTORE_OK. See [procedure and limits](docs/phases/04-security/phase-04-independent-recovery.md).

## Phase 04.8

Use the [readiness matrix](docs/phases/04-security/phase-04-readiness.md) with the normal gates. Require FINAL_CAPABILITY_DENIALS_OK in the isolated SQL checks and PUBLIC_ROUTE_AND_CHUNK_CHECK_OK in both smoke runs. Review pnpm licenses list --json and the redacted repository scan separately from dependency audit.

## Phase 05.1–05.2

The existing Chrome smoke verifies MIDNIGHT_MEMORY_PREVIEW_OK against visible DOM phase rows, computed colors, reflow and keyboard focus. For 05.2 require RESPONSIVE_TYPOGRAPHY_OK: exact Vietnamese text including combining marks, bounded reading width/line height, touch target height, 320/768/1440 px layout, and 200% root text-size simulation with a long unbroken token. This simulation is not an actual browser zoom or assistive-technology audit. Preserve all earlier security and provider gates. No new CI workflow.

## Phase 05.3

Require REUSABLE_UI_COMPONENTS_OK on both OSes in existing Chrome smoke, alongside earlier typography, palette and security markers. Verify labeled field and description, local clear and disabled state, anchor navigation, native modal entry/Tab/Escape/close and focus return, 320px modal reflow and minimum control height. These checks cover DOM semantics and browser interaction, not full screen-reader conformance. No new workflow or provider access.

## Phase 05.4

Require APPLICATION_SHELL_NAVIGATION_OK on both OSes in existing Chrome smoke. Verify named navigation and exactly three fixed anchor destinations, top versus side positioning at 320/768/1440 CSS px, no horizontal overflow, keyboard Enter updating fragment and target focus, click navigation remaining at root, and prior touch-height, component, typography and security markers. All content synthetic; no private route changes. This is not full accessibility or hosted verification.

## Phase 05.5

Require LIBRARY_READER_PREVIEW_OK on both OSes: synthetic catalog filtering and empty results, chapter list selection, simulated empty/loading/error states and reset, chapter boundary actions and correct headings, reading size/spacing, 320/768/1440px reflow, no browser errors or CSP violation. Preserve all earlier smoke markers and integration gates. No live provider test implied.

## Phase 05.6

Require TRANSLATION_STUDIO_PREVIEW_OK on both OSes: Vietnamese local-only draft and inert literal markup, simulated save and complete, blocked scenarios retaining draft and disabling save, explicit history-to-draft replacement without altering fixed revisions, blank save denial, 320/768/1440px reflow, 44px controls, reset on reload, no browser errors or CSP violations. Keep prior smoke and full applicable integration gates. This is synthetic UI, not live authentication, publishing or recovery evidence.

## Phase 05.7

Require ACCESSIBILITY_UI_OK alongside existing Chrome markers. Follow the [accessibility matrix and manual steps](docs/phases/05-design/phase-05-accessibility.md) for actual browser zoom and screen-reader review. Media emulation and DOM assertions alone cannot establish assistive technology results or full WCAG conformance.

## Phase 05.8

Require DESIGN_SYSTEM_INTEGRATION_OK and DESIGN_SYSTEM_ASSET_BASELINE alongside all existing smoke markers on both OSes. Record raw static JS/CSS file counts and bytes, not network performance. Review component guide, prior manual AT/native zoom evidence and full Ubuntu isolated Supabase including independent restore before closing Phase 05. Repeat manual review if relevant UI behavior changes. No new workflow or bypass.

## Phase 06.2

Run tests/library-catalog.test.ts with existing test suite on both OSes. Verify default/min/max page sizes, exact operation/cursor scope, no owner field, canonical UUIDs, metadata-only projection, foreign/parent/order/duplicate and lookahead rejection, exact Unicode/provenance bounds, UTF-8 serialized cap, and old catalog metadata regression. Preserve all existing UI/security/integration gates; these tests are pure contract checks, not SQL authorization or transport evidence.

## Catalog read acceptance

Run the existing two disposable PostgreSQL cycles and isolated Supabase CI. Require CATALOG_ACL_SCOPE_RESET_OK, CATALOG_PLAN_BOUNDS_OK, CATALOG_HISTORY_REPLAY_ROLLBACK_OK and CATALOG_GENERATED_TYPES_OK. The rollback-only plan fixture measures projected keyset queries under the definer with 4096 rows per table. Preserve historical checks before the fourth migration. Require live session denials with zero catalog attempts, both login denials, CATALOG_LOGIN_RESTORED_OK, CATALOG_PAGING_RESET_OK and CATALOG_RESTORED_ZERO_R2_OK after independent recovery. Post-restore fixtures stay on the disposable target and outside the archive. See [06.3 boundaries](docs/phases/06-library/phase-06-novel-library.md).

## Catalog write acceptance

Run the existing gates on both platforms. Ubuntu applies the fifth migration after historical reader checks. Require CATALOG_WRITE_ACL_RESET_OK, CATALOG_WRITE_HISTORY_REPLAY_ROLLBACK_OK and CATALOG_WRITE_GENERATED_TYPES_OK. Check actual disposable Auth denials with zero attempts, distinct logins, concurrent inserts and expected-value edits, replay, lost acknowledgement reconciliation, real lock timeout, rollback and pool reuse. The writer creates the original encrypted fixture and edits published chapter metadata before capture. Require CATALOG_WRITE_ENCRYPTED_HISTORY_ZERO_R2_OK and CATALOG_WRITE_RESTORED_EXACT_OK alongside the previous independent restore and read-only probes.

## Catalog organization acceptance

Keep the existing Ubuntu rollback cycles and disposable stacks. Require CATALOG_ORDER_ACL_RESET_OK, CATALOG_ORDER_BOUNDS_ROLLBACK_OK (fault during the second pass, then exact 64-row reverse and stale rejection), CATALOG_ORDER_HISTORY_REPLAY_ROLLBACK_OK and CATALOG_ORDER_GENERATED_TYPES_OK. Check indexed scoped plans on rollback-only fixtures, live denials, default volume replay, old writer lock coordination, simultaneous inserts and reorder, stale permutations, sparse int32 boundaries, no additional object access, unchanged encrypted records and CATALOG_ORDER_RESTORED_EXACT_OK before the previous read regression.

## Vietnamese interchange acceptance

The existing Ubuntu Supabase gate runs a synthetic document through live isolated Auth, the catalog writer and reader and signed encrypted loopback. Require PORTABLE_PREFLIGHT_OK, PORTABLE_STOP_RESUME_OK, PORTABLE_SOURCE_OK, PORTABLE_RESTORE_OK, PORTABLE_CLEAN_OK and PORTABLE_FRESH_IDENTITY_ROUNDTRIP_OK. Compare exact bytes in memory, never log or upload the document. FD 3 passes only a tiny base64-encoded fixture through a non-exported shell variable. Base64 is readable. Do not enable shell tracing. Keep the old archive drill separate. The third blank CLI project gets the same synthetic owner ID and newly generated credentials and encryption keys. It receives no archive. The recovery target also resumes a pending imported chapter from restored authenticated ciphertext after the original history and read checks.

## Phase 06.7 shelf

Run the normal test and smoke commands. Projection tests cover malformed pages, session boundaries, stale results and limits. PRIVATE_SHELF_BROWSER_OK exercises a Chrome page intercepted in memory with exactly three local responses, no outbound data requests or browser storage, and budgets below 16 KiB JS and 8 KiB shelf CSS excluding shared styles. It checks keyboard navigation, accessible names and live status, contrast, reflow, spacing, forced colors, reduced motion, text-only titles, empty/error/retry and late results. This automation does not certify screen-reader speech.

On Ubuntu the existing isolated Supabase gate opens the same UI over restored synthetic data with two records per page. PRIVATE_SHELF_LIVE_OK measures the admitted reader, including sparse navigation, and checks rejection before private SQL. PRIVATE_SHELF_EMPTY_OK verifies a clean identity before portable import. Never point these drills at a hosted project. No cover upload or delivery is enabled.

## Phase 06.8 lifecycle

Use the existing isolated gate. LIBRARY_PREPARE_OK reconciles a lost create acknowledgement, replays the default volume and applies an expected-title edit and sparse move to the same package IDs. Both stale mutations must conflict without object traffic. Require PORTABLE_STOP_RESUME_OK with the first two records replayed. Verify the fenced capture and recovered snapshot contain the two-commit first chapter and exact pending fifth request. PRIVATE_SHELF_LIVE_OK traverses all imported chapter pages and checks that filtering cannot reveal off-page results or issue another read. CATALOG_RESTORED_ZERO_R2_OK covers the traversal.

Require LIBRARY_RESUMED_REVISION_OK for the original reserved revision after authenticated resume and duplicate replay without additional puts. The fresh identity receives current portable bytes only, with one initial revision for the first chapter and no pending reservation. Keep both independent and portable paths and all prior gates.

## Phase 07.3 isolated chapter reads

Keep the seven checksum assertions and two PostgreSQL cycles. Require READER_ACL_OK, READER_HISTORY_REPLAY_ROLLBACK_OK and READER_GENERATED_TYPES_OK. Live denial cases run before the reader migration with a cold login and zero private IO. Mock Auth failures also exercise saturation and deadlines. READER_RESTORED_OK checks restored history, pending, empty and unavailable reads against the independently recovered catalog.

Only after the fresh portable round trip, the third disposable stack tests foreign rows, signed loopback faults, incorrect proofs, missing keys and a GET held across publication. No large object enters the archive. READER_SAMPLE_OK reports nearest-rank p50/p95 for forty sequential verified reads at each size (including admission, SQL and loopback) and process peak RSS. READER_RACE_LIMIT_OK reports aggregate counts including faults. No mobile or cloud performance conclusion.

## Phase 07.4 browser integration

Both smoke jobs require PRIVATE_READING_BROWSER_OK. The intercepted shelf origin serves exactly three in-memory assets. Check text safety, keyboard, status, scope refresh, delayed navigation/teardown, retry, contrast, spacing, forced colors, reduced motion and reflow at 320, 768 and 1440 pixels. The server projection tests include cross-session rejection, saturation until settlement and a maximal escaping fixture.

In the existing Ubuntu gate require READING_RESTORED_OK (sparse pages, empty volume, restored committed text, unpublished and committed-empty chapters) and READING_MAX_OK (third disposable project after portable recovery). Compare the DOM UTF-8 digest in memory, including BOM and CRLF. The maximum probe corrupts the first signed loopback GET and requires an explicit retry. renderMs includes click through digest verification. rssMaxKiB measures the Node process high-water mark, excluding Chrome. These fixtures use no hosted infrastructure.

## Phase 07.5 reading preferences

Require READING_PREFERENCES_OK on both Chrome smoke jobs. Test native controls, option lists, injected unknown values, reset, keyboard, emulated taps, 44px targets, both palettes, forced colors, reduced motion, text spacing, 200% text, 320/768/1440 reflow, retry, navigation and fresh mount defaults. The existing no-network, no-storage and public isolation checks still apply.

Require two READING_LAYOUT_OK measurements in the Ubuntu disposable Supabase gate for restored text and the separate maximum chapter. In order, layoutMs covers size, line height, width, family and theme. Each entry measures change dispatch through synchronous layout, excluding the following digest check and final paint. Require retained focus and text node, identical UTF-8 SHA-256 after every adjustment, unchanged session counters including catalog, chapter and object usage. rssMaxKiB is Node process peak including prior fixtures, excluding browser memory. The measurements are individual synthetic runs.

### 07.6 progress regression

Exercise Unicode and session bounds, stale handles, explicit reconciliation, Chrome keyboard resume and narrow layout in the normal test/smoke suite. The eighth migration adds ACL, 64-row and version-cap probes in rolled-back transactions, ledger replay, generated type and rollback checks. Ubuntu isolation also exercises private RPC denial, invalid Auth, owner and ancestry mismatch, save/publication races, discarded acknowledgement, older history and exact three-row recovery. Check PROGRESS_HISTORY_RACE_OK, PROGRESS_RESTORED_EXACT_OK and PROGRESS_BROWSER_OK for restored and maximum fixtures. Continue the existing signed loopback and independent recovery drills. No hosted or real-data testing.

### 07.7 bookmark evidence

Run the standard suite including BOOKMARK_SESSION_OK and the synthetic browser drill at 320, 768 and 1440 CSS pixels, with keyboard, forced colors, text scaling and storage checks. Ubuntu isolation adds BOOKMARK_ACL_OK, BOOKMARK_CAPACITY_OK, BOOKMARK_HISTORY_REPLAY_ROLLBACK_OK, BOOKMARK_GENERATED_TYPES_OK, BOOKMARK_DENIED_ZERO_IO_OK, BOOKMARK_HISTORY_RACE_OK, BOOKMARK_RESTORED_EXACT_OK, BOOKMARK_RESUME_OK and BOOKMARK_BROWSER_OK. Separate the 2 MiB stress case from the authenticated three-bookmark restore and the fresh current-only portable import. Byte counters measure decoded SQL result strings, excluding network overhead.

### 07.8 reader acceptance

Run the ordinary Windows and Ubuntu smoke suite for SYNTHETIC_EDITION_SWITCH_OK. In Ubuntu isolation the restored shelf exercises the same locator controls with keyboard focus, contrast, 44 CSS pixel targets, 320/768/1440 widths, forced colors, reduced motion, spacing and 200% text. READER_LOCATOR_ACCESS_OK reports minimum contrast ratios. Check both READER_SESSION_OK records for admitted operations, SQL function calls, ciphertext bytes and zero reader PUTs. Counts exclude publisher operations, SQL transaction setup and physical network framing.

Only in the third stack, after the fresh portable round trip, keep a 2 MiB chapter open through a new publication. READER_EDITION_SWITCH_OK requires stale progress and bookmark rejection, one explicit reopened read, historical markers without applying old offsets, replacement, resume, and removal of the old bookmark. READER_DURABLE_SWITCH_OK compares the final chapter head, saved row version, revision references and byte boundaries after all runtime logins are dropped. A failure of either check blocks acceptance. Report independent restore and layout timing as single sequences, separate from the 40-read samples.

## Phase 08.3 history

The normal Ubuntu gate adds the tenth migration, ACL and rollback checks, exact ledger replay and generated history function types. The independent restore compares every synthetic chapter with the authenticated inventory using the restricted reader. It checks pending and conflicting reservations, committed empty content and both versions of the portable sample. After the fresh-identity roundtrip, the third stack tests invalid input, admission, ancestry, direct access denial, pool reset, bigint overflow, broken lineage, object faults, concurrent publication, exact Unicode and 2 MiB bodies, then pages 21 commits as 20 + 1 with zero metadata GETs. STUDIO_* counters describe disposable Auth/Postgres and signed loopback object traffic only. The history capability must make zero PUTs. Keep these fixtures outside the backup and production environments.

## Phase 08.4 drafts

The existing disposable Ubuntu gate checks migration 11, replay, generated types, access, rollback, draft save races and authenticated v4 capture. The second generation verifies rollback, complete restore and pending replay. The portable generation tests publication races, exact 2 MiB draft reads, capacity refusal and object faults separately. Local independent archive tests cover formats 1–4, domain separation, malformed bodies and metadata and aggregate bounds. Measure server counters separately from other adapters and operator traffic.

## Phase 08.5 isolated editor

The normal browser smoke loads private Studio assets only through Playwright interception. EDITOR_BROWSER_OK exercises keyboard and focus, inert markup, contrast, 44px controls, 320/768/1440 layouts, doubled text, forced colors and reduced motion, debounce, throttling, late edits, lost acknowledgements, pause, budget and teardown. The isolated Ubuntu gate adds EDITOR_RESTORED_OK on authenticated v4 recovery and EDITOR_FRESH_OK on the separate portable generation after stress. Counters are specific to the editor providers. Timings include test page startup. Clock advancement is synthetic. Physical mobile and manual assistive technology testing remain outside these checks.

## Phase 08.6 publication checks

Browser smoke verifies explicit review, cancel, dirty blocking, keyboard focus, reflow, lost acknowledgements and teardown. The source generation publishes exact saved text, rotates keys, reconciles and restores an empty historical revision as a new head. The clean target compares both returned editions and old locators. The separate portable stack tests the first publication, competing head, same-text restore, readback failures, bounded 2 MiB publication and capacity refusal. PUBLICATION_MAX_OK lists admissions and SQL in publisher/draft/history order. Each object vector is PUT attempts, GET attempts, offered bytes and received bytes. No live cloud resources.

## Phase 08.7 formatting

Run the normal test and browser gates. The pure tests exercise mixed line endings and mapped ranges, scalar boundaries, literal replacement, invalid terms, overflow, 4,096 changes and repeated 2 MiB input. STUDIO_FORMAT_BROWSER_OK covers inert content, keyboard and focus, contrast, zoom and reflow, stale preview, undo, automatic save, replay, conflict and teardown. FORMAT_RESTORED_OK and FORMAT_FRESH_OK measure isolated editor operations after clean recovery and on the fresh portable stack. Compare provider counters before preview and after apply with no save in between. Admissions and SQL vectors use history, drafts, publisher order with catalog SQL reported separately. Object vectors are PUTs, GETs, offered and received bytes. Transform timing includes keyboard input and browser interaction.

## Phase 09.3 search checks

Run both OS checks and the Ubuntu baseline and Supabase suite. search-checks.sql tests restricted privileges, cross-owner collisions, literal relevance and invalid input. search-plan.sql uses independent rolled-back 4,096-row fixtures and records EXPLAIN ANALYZE with buffers for seven query cases. Inspect SEARCH_SOURCE_OK, SEARCH_RESTORED_OK and SEARCH_FRESH_OK for full traversal versus original metadata, admission attempts including one invalid token, function calls, frame sizes, RSS and zero object traffic. The fresh generation also exercises title and ancestry changes and removal through isolated fixture administration. No runtime delete grant.

## Phase 09.4 selected chapter find

Run the standard application checks plus the existing Ubuntu disposable recovery suite. Verify CHAPTER_FIND_RESTORED_OK, CHAPTER_FIND_FRESH_OK and CHAPTER_FIND_MAX_OK for five samples per mode after a separate opening read. Compare fresh and open results for the same folded query and revision. CPU is process user plus system microseconds, RSS is process high-water KiB, timings are elapsed milliseconds and received bytes include envelope overhead. These are synthetic signed loopback measurements. Verify CHAPTER_FIND_DENIAL_INTEGRITY_RACE_OK, capped hits, exact decomposed byte spans, locator rejection and all existing recovery gates.

## Phase 09.5 private shelf search

The provider test includes SEARCH_HANDLES_OK. Chrome smoke exercises SHELF_SEARCH_BROWSER_OK under blocked service workers, private no-store, keyboard navigation, late completion, timeout, hostile literals, reflow, zoom, forced colors, reduced motion and teardown. Ubuntu exercises TITLE_UI_RESTORED_OK and TITLE_UI_FRESH_OK for five search pages each, separately from normal shelf loads. FIND_UI_OK compares complete session counters before and after two explicit queries and jumps on each admitted body. Ready and jump times include Playwright interaction. CPU covers process user and system time for the scenario, RSS is process peak, and DOM counts are panel descendants.

## Phase 09.6

Smoke covers the Chrome offline hint through Playwright, a paused Studio clock, explicit exact retry, a late completion after logout and read-only retention of an open chapter. Inspect OFFLINE_READER_OK and OFFLINE_STUDIO_OK, route allowlists, storage assertions and two-worker custody retirement tests. Playwright bindings do not model TCP loss. Separate provider fault, expiry, revocation, SQL deadline, object corruption and lost-response tests remain required.

The existing isolated Ubuntu gate runs SYNC_RESTORED_OK and SYNC_FRESH_OK with two independent Auth grants. Compare fresh reads, reranked results, handle isolation, call counts and object deltas. Fresh reader, editor and publication races use the peer grant. Keep credentials, queries and private payloads out of diagnostics. See [policy and limitations](docs/phases/09-sync/phase-09-search-sync-offline.md).

## Phase 09.7 integration

The existing Ubuntu isolated gate must emit SEARCH_RESTORED_SELECTION_OK and SEARCH_LIFECYCLE_OK. The former selects a restored chapter by its exact catalog title through restricted search, verifies original text, then finds a span without another read. The latter nests a shelf session around the fresh Studio lost-ack publication and identical-byte restore, with a separate authenticated peer, an operator-only fixture reorder, controlled disconnect, explicit refresh, stale cursor and locator probes, and offline host teardown. Report aggregate counters only. Reader counters exclude the independent publisher and test setup. Keep the scale probe and 2 MiB tests separate from recovery inventory.

## Phase 10.2

Run the existing provider suite on Windows and Ubuntu. The independent recovery test requires GENERATION_FILES_OK from tests/support/generation-cases.ts. Exercise formats 1–4, ticket and scope rejection, bad keys, malformed pairs, oversized and truncated inputs, exclusive staging, hard links and linked directories, injected flush failure, concurrent claims, substitution during verification, stale heads and in-flight revocation. POSIX also exercises file symlinks. Only temporary synthetic ciphertext is written. No power failure, hostile ACL or distributed custody guarantee.

On the existing isolated Ubuntu gate require GENERATION_COMMITTED_OK, GENERATION_RECEIVED_OK, INDEPENDENT_CLEAN_RESTORE_OK and PORTABLE_FRESH_IDENTITY_ROUNDTRIP_OK. Never print private pipe contents. Keep normal history, access, rollback, search, reader and Studio checks. See [artifact custody](docs/phases/10-recovery/phase-10-backup-disaster-recovery.md).

## Phase 10.3

The existing independent provider case also requires RECOVERY_CONTROL_OK on both OSes. It checks concurrent admission, drain after cancellation, blocked writes, inventory mutation, missing and damaged objects, 503 retries, lost PUT acknowledgement, collisions and local budget refusal. An interrupted pre-claim check must leave the prior generation readable.

In the Ubuntu disposable suite require successful RECOVERY_RUN records for capture, verify and stage, plus separate quarantine records for contamination, lost response, denied upload and SQL rollback. The SQL administrator writer probes run under the held table locks. A successful rollback test alone is insufficient. Also require the verified independent clean restore, portable fresh identity and previous regressions. See [run limits](docs/phases/10-recovery/phase-10-backup-disaster-recovery.md).

## Phase 10.4 retention

Run pnpm test for three RETENTION_DRILL_OK results from independent-cases.ts. Check the interrupted packet unlink leaves ambiguous state, a late claim-4 prevents removal, and clean pruning keeps G2 readable with G3 current. Cases include bounded admission, wrong scope, forged or reused intent, busy operation, missing reserve, primary loss, rotation, wrong key and revocation. Each run allocates its own synthetic directory and accepts no deletion path.

The existing isolated Ubuntu restore passes NK_RETENTION_DRILL=synthetic-only, verifies the received checkpoint before and after the clean scenario and reports retained bytes, one-day projection, refusals, reads, verification counts, elapsed time, CPU and process peak RSS. Require successful process completion as well as the marker. Never point this test at real backup storage.

## Phase 10.5 integrated regression

Run the standard suite and existing isolated Ubuntu Supabase job. Require RECEIVED_FAULTS_REJECTED_OK, quarantine and rollback, independent clean restore, exact history and resumed revision, RETENTION_DRILL_OK, ISOLATED_RECOVERY_SAMPLE_OK, PORTABLE_FRESH_IDENTITY_ROUNDTRIP_OK and PHASE_10_INTEGRATION_OK. Verify the CI exit status. A missing or unordered monotonic sample fails the run. Both OS suites test invalid timestamps and component accounting with deterministic inputs. Use the [measurement boundaries](docs/phases/10-recovery/phase-10-backup-disaster-recovery.md) when reporting results. The synthetic edit runs only on the disposable source after the checkpoint has been verified.

The historical Phase 10 source preview regression checked all ten rendered rows, 5/5 for Backup & Disaster Recovery and 90% weighted progress in HTTP and browser smoke checks. See PROJECT_STATUS.md for CI results.

## Phase 11.1

Follow the [baseline protocol and review budgets](docs/phases/11-audit/phase-11-performance-testing-audit.md). Require four BASELINE_LOOPBACK_V1 records from pnpm benchmark:storage and one BASELINE_PREVIEW_V1 from pnpm smoke per OS. Require BASELINE_POSTGRES_V1 after the isolated restore on Ubuntu. Preserve the existing controls and complete failure, portable and recovery gates. Compare matching series only. Do not gate on runner latency.

## Phase 11.2

Require three PG_SCALE_V1 records and PG_SCALE_ROLLBACK_OK before fresh portable import on Ubuntu. Follow the [fixture and measurement protocol](docs/phases/11-audit/phase-11-performance-testing-audit.md). Both OS suites verify plan summary redaction, inclusive counters, warmup exclusion and malformed input rejection. Inspect actual latency and allocation trends without gating on absolute times. Keep all existing access, rollback and recovery checks.

## Phase 11.3

Run pnpm benchmark:storage for four serial and four concurrent SDK series plus OBJECT_FAULTS_OK. Run pnpm test for admission, cancellation, deadlines, drain and capacity. Require all pre-existing integration markers, four OBJECT_SERVICE_OK records, OBJECT_SERVICE_DRAINED and PHASE_10_INTEGRATION_OK on Ubuntu. Follow the [measurement boundaries](docs/phases/11-audit/phase-11-performance-testing-audit.md). Never supply real credentials or a hosted endpoint.

## Phase 11.4

Require the compression tests plus CODECS_OK and all 36 COMPRESSION_V1 records per OS from pnpm benchmark:storage. Match the [experimental protocol](docs/phases/11-audit/phase-11-performance-testing-audit.md). Verify byte identity and bounded failure separately from noisy timing comparisons. Keep all earlier serial, concurrency, quota, PostgreSQL, Supabase and recovery gates. No production codec is enabled.

## Phase 11.5

Run pnpm smoke including scripts/benchmark-browser.ts. Require the existing HTTP, accessibility, session and offline checks, four BROWSER_PROFILE_OK records and BROWSER_LONG_CONTENT_OK on each OS. Check desktop and touch profile results, exact draft payloads and active search match visibility after reflow. See the [method and device limitations](docs/phases/11-audit/phase-11-performance-testing-audit.md). Physical devices and manual assistive technology are separate evidence.

## Phase 11.6

Run the complete matrix above. Check mixed missing and blocked meters in both orders in tests/quota.test.ts, trusted cache scope in tests/security.test.ts and HTTP iterator cleanup and byte-wise input in the browser smoke suite. Review pnpm licenses list on both platforms and pnpm licenses list --prod --json locally. Avoid publishing absolute inventory paths. Compare with the [audit](docs/phases/11-audit/phase-11-security-audit.md) and record platform differences. Require the isolated Ubuntu database and recovery job.


## Phase 11.7

Require [matched evidence](docs/phases/11-audit/phase-11-acceptance.md) for every checkpoint and the existing full Ubuntu integration gate. The built preview must show exactly eleven ordered rows through Performance, Testing & Audit at 7/7 with 11/12 and 97% weighted. Verify visible text, accessible layout at narrow widths, source link, CSP and private route exclusions. Preserve all earlier assertions.

## Phase 12.1 — Final UI/UX Polish

Follow the [pre-release design checkpoint](docs/phases/12-release/phase-12-production-release.md#121--final-uiux-polish). Require documented owner visual review of synthetic screenshots, responsive and interaction regressions, keyboard/focus/contrast/reduced motion, long Vietnamese content, exact draft retention, session/private-data boundaries and comparison with Phase 11.5 browser performance. Preserve the full existing suite and record actual platform/device/manual accessibility evidence or gaps. No acceptance from a concept alone. After pnpm build run node --conditions=react-server scripts/review-ui.ts locally with Chrome. Keep port 3197 free for the loopback preview. The script captures 61 PNGs at 1440×960, 768×1024 and 390×844 in ignored out/review-12-1. It checks horizontal overflow, active destinations and exact conflict draft retention. The 24 catalog- captures cover seven public sample pages including both account modes at each size. The earlier workspace at /preview produces preview- captures. Remaining views use intercepted synthetic bindings only. The regular smoke gate also checks mobile anchor clearance at 390, 320 px wrapping and keyboard navigation, chapter resume, and existing zoom, contrast and session regressions. Do not upload screenshots from private data or real accounts. Stop for owner review.

For the [approved Midnight Memory direction](docs/phases/12-release/phase-12-design-direction.md), the existing 37 captures describe the earlier layout only. Extend isolated tests to cover direct URLs, reload and browser history, both title and cover links, keyboard menu focus and Escape, diacritic-insensitive search, signed-out and cross-owner privacy, verified resume and unsaved Studio drafts. Capture fresh synthetic views at 1440, 768 and 390 px and check wrapping at 320 px. Verify zoom and long titles. Keep existing functional and security coverage when replacing anchor-specific assertions.

### Phase 12.1 catalog regression

Run pnpm smoke on the production build. The route allowlist covers the synthetic catalog, separate /preview workspace and health check. Unknown sample identifiers and private API routes must fail closed. /login must disable credential entry without account configuration. Test the isolated Auth adapter through scripts/check-accounts.ts after the original Supabase gates. Verify two-account separation, wrong passwords, duplicate and unreserved signup denial, rate bounds, session revocation and persistence. The browser journey checks shelf columns down to 320 px, keyboard menu dismissal, original Vietnamese spelling after accent-insensitive search, cover and title navigation, reload and history, reader preferences across chapters and exact draft retention after canceling navigation. The earlier workspace, private fixtures and long-content benchmarks retain separate coverage. The preview load benchmark now measures /preview. It does not measure home page latency. Signed-in resume and cross-owner checks on the new routes require a future authorized integration.

## Member publication

The Ubuntu isolated stack replays the member installer twice after archive tests. scripts/check-accounts.ts exercises two real local Auth sessions and private Storage with a fault-injected in-memory primary. Verify cross-member denial before object access, retry, hidden listings, stale writes, corruption refusal and authenticated recovery after primary loss. scripts/review-ui.ts uses a simulated member response to check a two-chapter conflict at 390px. Verify real R2 separately with a bounded synthetic hosted check.

## Login latency

The catalog browser smoke test rejects the first simulated login, accepts the second and requires home before private reads complete. Switch tabs and return with a delayed session check. For six consecutive returns with unchanged responses, check both avatars and observe the form and menu for DOM changes. Confirm that a remote photo change still appears. Distinguish browser tab preview scaling from page rendering. Keep the same form, draft and selected portrait mounted. Cancel the photo picker without a rectangular focus outline and verify a visible keyboard ring. Check that the circular header avatar matches the saved image after save and reload, falls back to the display initial after removal and retains its accessible menu label. Exercise both account menu destinations, the read-only login identifier, then the library without a document reload. The isolated Supabase test replays the profile migration and verifies profile storage, a password change, revocation, Authenticator enrollment, second-factor login and removal on a disposable administrator only. Do not log credentials, codes or setup details.

## Persistent administrator sessions

Replay the renewable session migration twice. Check the extended database deadline and let the isolated 60-second access token expire. Two concurrent readers must receive the same renewed identity, followed by successful private operations and logout denial.

## Catalog navigation

Browser smoke checks watch the rendered page during verified account, shelf, detail, chapter, home and search navigation. Assert no extra document loads or transient login and loading text. Delay the account response on direct account, import and studio visits. Require no private form while waiting, then verify the correct controls. Test a denied session separately and retain the draft navigation warning.

## Long publications

Verify old single-object reads, Unicode across transfer boundaries and one chapter larger than a request. Use two isolated accounts to check stale or unauthorized access, missing parts, replay after an interrupted upload, restore and private withdrawal. Exercise multi-part removal and 121 disposable publications with catalog paging. Compare mobile and desktop editor screenshots across tab changes. Keep real stories untouched.

## Chapter order checks

Test one and thirty chapters, duplicate titles, boundary buttons, direct position selection, cancellation and repeated moves. Check the selected text stays paired with its title. Compare the dialog and editor across tab changes. Verify order on save and reload with simulated account responses on desktop and touch layouts.

## Chapter removal checks

In a disposable editor verify cancellation, first/middle/last removal, the one-chapter minimum and undo in reverse order. Check the same editor stays mounted on tab return and that the updated edition preserves other text, cover and visibility. Reload the saved version. Check both narrow and wide layouts.

## Permanent deletion checks

Use disposable records only. Check cancellation, Escape, required confirmation, saved title, mobile layout and tab return. Exercise wrong account, stale version, interrupted removal, retries, replay protection and an unrelated story. Verify signed deletion and read-back on R2 loopback and authenticated removal in isolated Supabase Storage. Keep production tests read-only or intercept account requests with fixtures.

## Story cover checks

Check a 200,000 byte image and reject 200,001 bytes without replacing the preview. Verify default, replace, undo, save and private withdrawal. Confirm the same portrait-shaped area on desktop and Android before and after a tab switch, reload and navigation. Isolated Supabase checks replay the installer and verify ownership, thumbnail visibility, retry, retention and removal. Use synthetic covers.

## Current chapter on story details

Previously only the resume link identified the saved chapter on story details. Require CURRENT_CHAPTER_DOT_OK after guest reload and the same single marker in the two-device reader and administrator checks. On sample and published details, use the validated resume chapter for the dot next to its number. Verify an unread story has no dot. Check that switching chapters moves the dot without shifting rows on mobile or desktop. Guest progress comes from browser storage after hydration.

## Brand assets

Check that the README, catalog and preview share the 192 px transparent PNG and that the ICO embeds those exact bytes. Verify the versioned PNG, Apple and ICO links, the conventional favicon path and cached header reload. Compare the banner and reserved logo dimensions on desktop and mobile before and after an icon change.

## UI comparison before and after a change

Use the [standing interface rules](docs/phases/12-release/phase-12-design-direction.md#standing-interface-rules) on every UI change. Check the affected route and other routes sharing the changed component.

1. Capture the current behavior on main and identify the expected difference. Compare the same state on desktop and a narrow Android viewport. Include touch, keyboard focus, long titles and overflow where relevant. Distinguish emulation from a physical device.
2. Exercise a direct URL, click or tap, Back, Forward, ordinary F5 and a cold load. Observe the first frame through the final state, using a recording or DOM checks to catch brief flashes. Compare positions of the header, relevant rows and footer. A final screenshot alone cannot establish stability.
3. For account-dependent UI, check guest, delayed verification, verified administrator and expired or denied access. Test empty and populated shelves with synthetic data. Confirm the menu, labels and controls match each state and real failures remain actionable.
4. For artwork, check the correct responsive source, reserved dimensions and warm reload transfers with browser caching enabled. Compare resource completion with first paint and visually check for blank frames. Cold loads may download images.
5. Extend regression coverage for changed behavior. Record the reference, expected and observed differences, devices, checks, failures and unverified cases in the handoff or status report. Follow normal CI and deployment rules. After an authorized deployment repeat affected checks on the live site and distinguish hosted results from fixtures.

## Local navigation and reloads

Exercise home, catalog, account, library, sample detail, sample reader, sample studio, new story and story editing under a delayed synthetic session. Reload each document and inspect the initial response and rendered view. Check the returning header, absence of transient login and loading text, private controls only after validation, and no route-data requests during local navigation.

For reload regressions, compare the login fields, author controls, main heading and footer position on the first and subsequent frames. Check guest forms before account verification completes, returning sessions with delayed responses and the verified editor for the requested story only. Exercise reader size and spacing changes before F5, chapter navigation and browser history. Keep the explicit scenario messages in the isolated preview.

## History management

Run tests/clear-history.test.ts and the reader sync scenarios in pnpm smoke. Verify narrow and wide /history, tab return during selection, cancellation, confirmed single, multiple and full removal, server failure and retry, reload, the home shelf and saved chapter dot. Preserve font size, favorites, collections and unrelated scopes. Check a second device after foreground refresh and a stale save after deletion. Reopening deliberately must allow fresh progress. Use only synthetic records for destructive checks.

On Ubuntu replay the [account migration](supabase/accounts/supabase/migrations/20261227061422_clear_reading_history.sql) twice via scripts/check-supabase.sh. Check the HISTORY_REMOVAL_ISOLATION_OK marker in scripts/check-admin.ts, including wrong identity, revoked session and stale revisions.

## Newly published stories

Run tests/new-publications.test.ts for the six-story limit across pages, invalid timestamps, unknown dates, ties and private or erasing rows. In Chrome check the home shelf on narrow and desktop screens with both synthetic and empty catalogs, reload, tab return, catalog navigation and stable covers. Verify NEW_PUBLICATIONS_HOME_OK in smoke. On Ubuntu replay the account extension twice and verify FIRST_PUBLICATION_STABLE_OK after withdrawal, republication and another edit. Confirm all 121 synthetic published stories have timestamps.

## Related story checks

Run tests/related-stories.test.ts and the catalog smoke checks. Verify exact free-text genre matching across whitespace, case and Unicode composition, duplicate suppression, score priority, stable tie ordering and the six-card limit. Exclude the current story, private works, removals and unrelated entries. Check empty and populated story details on narrow and wide screens, reload, tab return, recommendation navigation and Back. Verify no shelf is rendered in chapter content. Use synthetic works for populated checks when no matching public stories exist.

## Volume and mobile action regression

Compare the flat legacy list with grouped, mixed and empty volumes. Exercise rename, reorder, insertion, removal without chapter loss, draft reopen, moved and missing history targets and ordinary numbered URLs. Check the current dot and chapter picker. Verify independent collapse and expansion, reload and tab return. At 320, 384, 390 and 740 px verify a centered cover and paired actions above the synopsis, including resume, favorite and collection, without overflow. Recheck desktop at 1280 px. Verify empty, short and long summaries, preserved line breaks and expand/collapse without moving the actions. Check reload, tab return and navigation between books. Use synthetic stories and accounts only.

## Chapter search regression

Check both chapter picker triggers, sample and published details, and management. Verify Mục lục replaces Studio mẫu, with no inline search. Open the dialog, filter, switch tabs, dismiss to the trigger and reopen to follow a chapter. Check the full inline list stays unchanged. Search short and long lists by exact number, leading zeros, Vietnamese title with and without accents, and volume including unassigned chapters. Combine filters, verify no results and clear. Keep the original chapter numbers, current marker, volume collapse state, font size and focus restoration. Filtering in management must neither select another chapter nor submit the form on Enter. Check mobile widths, reload, tab return and desktop with synthetic content.

## Batch addition regression

Use synthetic Vietnamese TXT and EPUB fixtures only. Check a malformed later file, duplicate exclusion, no selection, cancellation, mixed file order, headingless files, target groups and insertion points. Verify that the preview and selection remain stable on tab return at mobile widths. Confirm that adding issues no write, an interrupted private draft retries with the same request ID and existing chapters keep their IDs and reading anchors. Reload a saved draft. Unsaved file previews do not persist across reload. Exercise 1,000 and 10,000 generated chapters in the insertion tests.

## Duplicate review regression

Compare the previous first warning with a multi-file selection containing repeated normalized titles and bodies. Verify original item numbers across pages and exclusions. Test empty chapters, identical input, multiple editor matches and two candidates for one target. Require explicit confirmation for each replacement and block ambiguous mappings. Exercise deselection, cancellation, tab return, manual draft retry and reload. Check that no file text or decision persists automatically, that old reading keys and volumes survive replacement, and that no publication request is made by reviewing or applying the selection. Test shared match groups with 10,000 synthetic duplicates.

## Private preview regression

Use synthetic unsaved edits after importing into a private draft. Compare the cover, metadata, summary, selected chapter and volume against the editor. Filter the chapter picker, change chapters and font size, switch tabs and close with Escape or Đóng. Check focus, unchanged editor selection, stable geometry, unchanged URL and browser storage, and absence of publication or progress writes. Verify guest exclusion after reload. Exercise 1,000 and 10,000 chapters at mobile and desktop widths.

## Batch editing regression

Check numbering, literal replacement, adding and removing affixes, moving into and out of volumes, stable legacy keys and untouched bodies. Test partial selections at 1,000 and 10,000 chapters. Reject empty selections, invalid targets, unsafe numbers and invalid titles atomically. Compare indirect moves and original titles. Verify cancellation, unchanged coordinates after tab return, apply without writes, undo before save and the existing interrupted draft retry. Confirm before undoing intervening chapter or volume edits. Use synthetic chapters only.

## Favorite chapter notifications

Use synthetic data. Verify menu total, per-story count, Mới markers on both sides of gaps and filtering, and no change to the reading dot. Check F5, visibility return, small screens, guest exclusion and same-account acknowledgment on another device. The Ubuntu account drill replays the SQL, checks direct grant restrictions, publishes to a followed story, retries, edits and moves chapters, rejects stale acknowledgment and another reader, verifies progress isolation and exercises draft, restore and withdrawal. Keep live publication outside the test.

## Owner export regression

Check denied and stale access for saved drafts and published stories in the isolated account drill. Exercise whole work, volume and partial exports after a tab switch. Re-import downloaded synthetic TXT and EPUB and compare title, chapter names, order and exact Vietnamese text. Inspect the first stored mimetype, spine, navigation, metadata, embedded cover and absence of private IDs. Test cancellation, denial before final commit and cleanup of temporary downloads. Verify mobile widths and focus restoration without publishing anything.

## Recovery email

Run tests/recovery.test.ts with the unit suite. On Ubuntu only, scripts/check-supabase.sh replays the account migration, checks RLS, expiry and quota using tests/sql/recovery-email.sql and runs scripts/check-admin.ts with a disposable Auth credential and in-memory delivery. Verify both identities, old email denial, one winner on concurrent redemption, revoked sessions, new password and preserved TOTP. Never send mail from CI.

Compare /login, the reader panel, /account and /reset at narrow and desktop widths. Reload, switch tabs with text entered and verify the same control remains mounted without a loading message or unexpected login. Verify the link disappears from the address bar and no token reaches a URL request. Check invalid, unavailable and delayed responses. Live delivery requires a separately approved test mailbox.

For Google linking, the separate Ubuntu drill uses synthetic Google responses with the actual local Supabase Auth service. Verify PKCE, mismatched state rejection, distinct subjects despite matching email, duplicate denial, unlink, reader identity and an administrator challenge with TOTP and replay denial. Test /google with the production CSP, canceled authorization and a successful callback. Confirm no login flash, horizontal overflow or lost input across tab changes in both roles. Check real provider consent and return separately before acceptance.

For private address display, compare the previous status-only controls with the expanded Email khôi phục and Tài khoản Google controls at /account and /login. Verify long addresses wrap, old links offer guidance, pending replacements preserve the verified address, and removal clears it. Check cross-account denial, invalid ciphertext and unchanged TOTP. Check the separate removal button below each address, password-only removal dialogs, Escape and close focus, and Google replacement without losing an existing binding on conflict. Use synthetic addresses and never capture real mailbox values.

For session management test both /account and the reader profile at /login with synthetic sessions. Delay the foreground response, switch tabs and check that current rows remain mounted. Test F5, narrow layouts, cancel, one remote session and all others. Keep local logout separate. On Ubuntu replay the device migration and run tests/sql/session-devices.sql and scripts/check-admin.ts against the disposable stack. Reject expired and foreign sessions, current-session targeting, stale confirmation and cross-role access. Confirm unaffected sessions keep working. Do not use production identities for revocation tests.

### Authenticator code storage

Use a synthetic administrator with TOTP on isolated Ubuntu. Replay the migration, reject missing proof and direct access, deny revoked and unenrolled sessions, replace a batch and reject the previous code. Race the same verifier twice and expect one success and seven remaining. Do not print credentials or generated codes. Keep live authentication, recovery and physical-device checks separate.

Exercise lost Authenticator with the isolated Auth provider. Reject a replaced code, used code and wrong password. Confirm two sessions revoked, no automatic login, new enrollment with no inherited codes and normal disable. Check the password challenge and issuance dialog on desktop and narrow touch screens with delayed responses, tab return, reload and dismissal. Never run destructive recovery tests against hosted accounts.

### Operational readiness checks

Run the regular smoke suite on both systems. [Account checks](tests/support/account-readiness.ts) use synthetic responses at 320, 390, 768 and 1440 CSS px. Verify the address rows, current device, delayed code count, dialog dismissal, typed credentials and recovery mode switch. Keep provider tests separate. Check tab return and F5 on physical devices before acceptance.

After a separately authorized manual deployment, run `node scripts/check-hosted-readiness.ts FULL_SHA` with the tested commit. This manual check makes public GET requests only. Confirm private no-store account pages, security headers, matching source and license links, canonical www redirects and anonymous GitHub access. Local or unrecognized builds link to the fixed repository root. Treat a missing or incorrect hosted SHA as unresolved. The health route reports process liveness and the development stage only.

## Hosted recovery checks

Run `node --test tests/hosted-recovery.test.ts` for synthetic single and segmented revision round trips, secret separation, invalid inputs, tampering, missing parts and checkpoint mismatch. Ubuntu isolated Supabase check projects synthetic rows into fresh typed temporary tables, compares every projected row set and rolls back. Keep all real archives and credentials out of CI. Verify each authorized remote copy separately using the [operator procedure](docs/phases/12-release/phase-12-production-release.md#hosted-recovery-drill). An in-memory restore does not certify a live service cutover.


## Privacy notice comparison

On 2026-12-29 ICT the shared catalog footer gained a server-rendered privacy link. Windows Chrome compared the deployed footer with the candidate at 320, 390 and 1440 CSS pixels. Header height stayed at 119, 124 and 81 pixels. Links retained 44 pixel targets. Footer wrapping changed on narrow screens. Navigation, Back, Forward and reload passed after waiting for each route to settle. The first desktop probe raced history navigation and timed out. Physical Android and assistive technology checks remain open.

HTTP smoke includes the privacy route in the exact build inventory, validates its heading and footer link and checks public access without session cookies.

## Populated discovery and notifications

Use only generated Vietnamese stories and the isolated Ubuntu Supabase stack. In [the administrator exercise](scripts/check-admin.ts), verify the newest six IDs after fetching 121 publications across 64-row pages. Use an earlier two-genre match and two newer single-genre matches on different pages. Require the exact ranking, excluding the selected title. Check PUBLIC_DISCOVERY_RANKING_OK, CATALOG_121_STORIES_OK and CHAPTER_NOTICES_ISOLATION_OK together. Keep the private, withdrawn and retry cases.

In [the reader browser exercise](tests/support/personal-browser.ts), mark an unread favorite as seen. Reload, wait for the populated row and verify the action and badge stay absent while reading state remains unchanged. Require FAVORITE_NOTICES_OK. The browser uses a simulated account. No test story or real account belongs in CI.

## Chapter editor size

Compare the [shared editor](src/app/%28catalog%29/author.tsx) with the previous fixed-size field. Run the import browser suite with synthetic data. Verify the Nội dung label, a selector one label line high within a 44 px touch label, 19 px default, 14 and 40 px boundaries, no horizontal overflow, same size after reload and reopening Studio, unchanged text and selection, no reading preference or story write on size change. Check narrow portrait, landscape, desktop and tab return. Keep actual device checks separate from emulation.

## Build inventory and covers

Run the [inventory test](tests/build-inventory.test.ts), then pnpm build. Check direct and traced flags, native checksums, missing or malformed trace rejection, duplicate handling and omission of private paths and unrelated values. Compare the [build records](docs/third-party-notices.md#build-inventory) with the target platform and locked dependencies. Verify inventory counts and the digest before promotion. Retain the exact deployment and commit in the status report.

Require PLAIN_ROUNDED_COVERS_OK after home reload. Compare the same narrow and desktop viewport sizes before and after. Check the shared cover on detail navigation, Back and tab return. Preserve loading stability, crop, dimensions, keyboard focus and the existing hover outline.

### Runtime inventory

The source guard permits only three exact inventory log statements in the probe module. Preserve the ban on public environment variables and other runtime logging. Stage new files before running the tracked-file guard. Run [the synthetic probe tests](tests/runtime-inventory.test.ts). After separate deployment approval and successful CI, set NK_RUNTIME_PROBE for that deployment only to a Unix millisecond deadline within one hour, a dot and 16 random bytes encoded as lowercase hex. Keep the value out of Git, CI and browser code. Send the hex part only in x-nk-probe on operator GETs to /privacy and /api/health over HTTPS without cookies or redirects. Compare the returned public content and headers with ordinary traffic. Never send the value to a different origin.

Group private NK_RUNTIME and NK_MODULES records by deployment, request and scope. Check contiguous offsets, counts and SHA-256 of compact JSON in files, links, packages, native order. Compare identities and native hashes with the build and review any discrepancies. A missing scope, incomplete result or truncated log gives no proof of absence. Match probe routes to the actual output groups again after deployment and report uncovered groups.

## Catalog performance and public metadata

Run `node --test tests/new-publications.test.ts` and the standard build and smoke checks. Compare the six newest results with full sorting, retaining the publication date and ID tie break. Check saved IDs in catalog order and missing IDs in shelf order. For a local timing comparison use 10,000 visible rows with IDs starting at 10001, publication time (index × 7919) modulo 10000 and 2,000 selected IDs starting at 10001 with stride six. Use the median of 21 runs after three warmups. Do not treat CPU timings as network latency.

Compare [standing interface rules](docs/phases/12-release/phase-12-design-direction.md#standing-interface-rules) on home, catalog, library, detail, reader and account. Check metadata in initial HTML and after native history changes. Match the visible chapter before checking the tab title. Public canonical URLs omit queries. Personal views must clear canonical and Open Graph tags. Confirm pre-release noindex and the API crawler exclusion. Exercise the sitemap preview only with synthetic listings, including hidden, erasing, duplicate and invalid rows. No live submission.

## Release regression and integrity

Use the standard Windows and Ubuntu checks and synthetic fixtures only. Compare the [accepted interface](docs/phases/12-release/phase-12-design-direction.md#standing-interface-rules) with deployed source 192a710. No UI changes are intended.

- E — Run `pnpm test` and `pnpm smoke` after building. Check account readiness, session and factor tests, private draft, batch edit, export round trip, personal library, synchronized reading and notices. Require READER_FOREGROUND_FRAMES_OK alongside existing navigation and reload checks. Sample two simulated hide/show cycles on desktop after chapter navigation and at narrow width after restoring scroll and font size. Check paragraph continuity, geometry, URL, title and absence of a password form. These samples cannot certify every frame, device or external sign-in flow.
- F — Run `node --test tests/hosted-recovery.test.ts`. Compare the authenticated current edition with title, visibility and chapter count, including reassembled content. Require both optional cover fields together within their WebP data URL contracts. This validates shape, not image decoding. Compare the restored encrypted object set with two complete synthetic edition inventories. Exercise missing, extra, substituted and corrupt objects on either side. Never pass a whole bucket or an incomplete listing. The isolated Ubuntu job also exercises storage recovery and erasure reconciliation. No live inventory, plaintext export or automated repair.

## Daily backup checks

Run `node --test tests/security.test.ts tests/backup-review.test.ts tests/hosted-recovery.test.ts`. Cover weekly restore and save conditions, 1,024 projected rows, rejection at 1,025, more than 15 MiB of encrypted parts, both restore formats, a four-read peak, zero reads on oversized capture, large simulated Drive uploads and rejection of foreign session URLs. Check cache misses and saves in CI, then confirm reuse on a later compatible main push. Never force a push or delete caches to simulate reuse.

Run `node --test tests/backup-review.test.ts` for the [operator signals](docs/phases/12-release/operations.md#daily-review). Test ICT midnight, missing or ambiguous responses, a failed call, partial registration and capacity warnings. Ubuntu exercises the aggregate query with recovered synthetic data and simulated scheduler tables. Require BACKUP_REVIEW_PROJECTION_OK. No provider call, alert delivery or rotation is implied.

Run `node --test tests/security.test.ts` with Git available. Synthetic paths exercise repository exclusions for recovery archives, DPAPI files and Google OAuth downloads, including nested files. The tracked-file check also rejects restricted names added by force. Keep real operator files outside the checkout.

Simulate a new Drive upload whose metadata version moves from 1 to 2. Require two consecutive matching reads before enrollment. Reject unstable versions, different IDs, changed content revisions or checksums, incorrect sizes, wrong parents, renamed, shared, trashed or foreign files. A same-name manual copy and a later version change must never become deletion candidates.

Test Drive renewal with the original Desktop client and folder. Reject a changed client, folder override, empty credential or malformed renewal without falling back to the old grant. Verify access to the registered Drive object by ID and version without starting another backup.

Exercise Drive authorization using synthetic responses for rejection, provider failure, transport failure, malformed responses and scope mismatch. Only fixed stage names may reach the job response and logs. Compare the scheduled dispatch with its HTTP result and both provider copies before recording success.

Require the offline recovery checks to reject a revision or completion receipt that conflicts with an included edition. Reject malformed fingerprints and changed catalog rows, objects or receipts. Accept unrelated valid receipts. On Ubuntu require `HOSTED_ERASURE_RECONCILIATION_OK` after the private edition restore. Use the synthetic administrator to start erasure, reject the original snapshot during erasure, remove its private local Storage copy, acknowledge and check both SQL receipts independently. Deny readback, reject the old snapshot and accept the reconciled empty catalog. This drill does not contact R2.

On Ubuntu the existing Supabase integration gate also runs `hosted-check.ts isolated` inside the disposable `nkrestore` project. Require `HOSTED_AUTH_STORAGE_RESTORE_OK`. Use only a generated encrypted story and fresh local identities. Upload the ciphertext to private Storage, roll back the metadata transaction and verify the owner cannot read the orphan. Commit the retry, reject an unrelated signed-in user, anonymous access and the public route, then verify the owner's authenticated bytes through application recovery. Outside this CI target the isolated mode must reject before provisioning. Never supply an operator archive or hosted credentials.

Hosted recovery tests cover ICT rollover, invalid credentials, budget limits, conflicting inventory, missing objects, metadata drift, a lost PUT response, tampered ciphertext, replay, date binding and offline recovery. Ubuntu replays the extension migration with the isolated account schema. Activation requires separate provider checks, a successful manual invocation, independent downloads, offline decryption and repeat invocation without duplication. Synthetic rotation checks cover failed readback, an interrupted second delete, safe retry, missing retained copies, invalid old data and preservation of unrelated files, registry insertion failure and mismatched provider identities. Confirm the first scheduled execution and sixth-generation rotation separately. No real credentials in CI.
