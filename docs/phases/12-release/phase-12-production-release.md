# Phase 12 — Production & Release

> **In progress.** Owner acceptance of 12.1 only. Operational readiness and release remain open. [Prior phase](../11-audit/phase-11-performance-testing-audit.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-121-accepted--2026-12-14-ict) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md)

See [account access](../../policies/account-access.md) for reader registration and the sole administrator, and [publication](../../policies/member-publication.md) for public visibility. Earlier member privileges are superseded. Preserve retired ownership and private records.


Use [current status](../../../PROJECT_STATUS.md) for progress. Earlier candidate checklists retain review evidence. The recorded 12.1 acceptance supersedes pending visual review for that candidate only.

The [standing interface rules](phase-12-design-direction.md#standing-interface-rules) apply to all later additions and revisions, including work after release.

## 12.1 — Final UI/UX Polish

Follow the [approved multi-page Midnight Memory direction](phase-12-design-direction.md) for public Vietnamese reading and a private administrator library. Preserve the existing official icon and approved semantic tokens from [Phase 05](../05-design/phase-05-ui-design-system.md). If cover art, bookmarking, layout options, profile/settings or other concepts lack an admitted implementation, use safe synthetic presentation only or defer them; do not enable unapproved features, stored covers, remote image fetches or production routes merely to match a concept. Any design asset used in the project must be owner-approved or appropriately licensed, local, optimized and free of private data.

### Scope

| Area | Required review |
| --- | --- |
| App shell | Cohesive brand, top menu, prominent search and responsive page navigation, clear active state, semantic landmarks, desktop/tablet/mobile layouts. |
| Novel Library | Catalog cards/list, continue reading, search/filter and progress presentation for capabilities already supported. Honest empty/loading/error/locked states. |
| Novel Reader | Comfortable reading width, Vietnamese typography, text size/spacing controls, chapter navigation, scroll and search match reflow, keyboard and touch operation. |
| Translation Studio | Editor, preview, save/conflict/recovery and revision history clarity; preserve exact text, unsaved edits and existing bounds. |
| Visual consistency | Semantic colors, spacing, typography, iconography, focus, accessible controls and restrained CSS motion; honor reduced motion and forced colors. |
| Feedback | Clear status, disabled controls, loading, error, session expiry and recovery-required messages; never simulate successful persistence or authentication. |
| Release presentation | Keep public development preview synthetic and separate from the authenticated app. Remove demo-only elements from the actual private release interface only when the corresponding production path is separately authorized and verified. |

### Acceptance criteria

1. Document the proposed final design and review representative desktop, tablet and mobile screenshots with synthetic content; obtain owner design acceptance before marking 12.1 complete. Compare with the approved concept direction, not pixel-for-pixel invented functionality.
2. Check 320, 390, 768 and 1440 CSS px, portrait/landscape, enlarged text and zoom, keyboard navigation and visible focus, touch targets, accessible names, contrast, reduced motion, and long Vietnamese content. Retain WCAG 2.2 AA as a target, not an unverified compliance claim. Record actual manual assistive-technology/physical-device evidence or explicit outstanding gaps.
3. Preserve functional, security and data integrity regressions: no unsafe markup, remote content, plaintext persistence, unauthorized private routes, expanded CSP, session weakening, lost drafts, changed reader progress semantics or speculative storage/schema changes. Keep all 12 migration hashes, raw encrypted envelopes and recovery formats v1–v4. No new dependency by default; justify any exception under AGENTS.md.
4. Compare like browser workloads against Phase 11.5 baseline; investigate repeatable regressions, avoid noisy absolute timing gates, measure asset size and actual response behavior. Keep existing benchmark, browser, accessibility, security, PostgreSQL/Supabase and recovery checks.
5. Run Node 24/pnpm 11.29.0 frozen install, lint, strict typecheck, test, benchmark:storage, audit --audit-level low, production build, smoke and applicable existing isolated Ubuntu integration. Verify Windows and Ubuntu CI, record screenshots or visual review evidence, findings/fixes, scope and remaining gaps in PROJECT_STATUS.md and TESTING.md. Do not mark acceptance from a concept image or a successful build alone.

Follow the CLI handoff policy for hands-on browser/design verification. This is a planning requirement, not permission to change production, deploy, provision resources, use real data or incur costs. No automatic Vercel deployment.

## Remaining production and release gates

After Final UI/UX Polish, enforce all existing security, recoverability, private delivery, key/checkpoint custody, operational cutover/rollback, quota/cost, portability, licensing/source notices and release verification gates in ROADMAP.md and the readiness and security audit documents. Independently review hosted and physical-device limitations. Keep the zero-recurring-cloud-cost target and R2 telemetry policy. Production and deployment each require explicit owner authorization; do not import real content before the security and recovery gates pass.

### 12.2 — Production readiness

The owner accepted all 14 features of [12.1A–F](phase-12-feature-plan.md) through F3 on 2026-12-29 ICT. Review them together against the [test matrix](../../../TESTING.md) before accepting 12.2. Keep the accepted 12.1 interface baseline. Extension credit is tracked separately. Include email delivery in free capacity and account recovery checks.

Require separate direction and evidence for operational security, custody, rollback and recovery, resource headroom, supported devices and assistive technology, third-party notices and corresponding source.

| Gate | Evidence to review | Remaining condition |
| --- | --- | --- |
| A–C discovery, volumes and editing | History isolation, publication ordering, related stories, grouped search, batch import, duplicates, preview and bulk edits in the unit and browser suites | Review populated authorized examples and retained drafts on supported devices |
| D–F reader and account data | Notice isolation, export round trips, authentication and device revocation, recovery races and enrollment in isolated CI. Exercise the shared account screen with simulated data | Verify real device pairs, mail capacity and recovery on a dedicated authorized test account |
| Interface and performance | [Comparison procedure](../../../TESTING.md#ui-comparison-before-and-after-a-change), reload, tab return, touch, keyboard and browser benchmarks | Physical Android, manual assistive technology, orientation, zoom and reading anchor continuity |
| Security and recovery | [Security review](../../policies/security-overview.md), [isolated recovery](../10-recovery/phase-10-backup-disaster-recovery.md), migration replay and rollback | Verify independent key and checkpoint access, recover metadata and private objects into isolated staging, record age and restore duration, verify permissions and rehearse rollback before live cutover |
| Free capacity | Review current provider limits, measured usage and reservations for Supabase, Vercel, R2 and email | Record evidence without secrets. Preserve the R2 telemetry exception. Defer nonessential operations on exhaustion |
| Source and notices | [Component notices](../../third-party-notices.md), [security audit](../11-audit/phase-11-security-audit.md) and manual deployed-source check | Source inputs matched and artwork rights were confirmed. [Runtime samples](../../../PROJECT_STATUS.md#runtime-measurement) matched the native build hashes in the page and API groups. Retain the documented coverage limits and separate binary redistribution review |

The owner reported passing the [manual checklist](../../../PROJECT_STATUS.md#owner-checklist-and-chapter-editor) for the earlier interface, including physical devices, accounts, recovery and switchover. Keep the historical scope of each report. Review new UI changes, populated publication and notice evidence and the scheduled rotation separately. Keep this checkpoint open until the owner reviews the evidence. A passing health response alone cannot establish any of these gates.

### 12.3 — Cutover and release

Require explicit approval for cutover, deployment verification and official release. No automatic provider writes or import.

The owner authorized these preparatory reviews on 2026-12-30 ICT while the 12.2 backup checklist remains open. Preserve the accepted interface, architecture and free plans.

| Review | Evidence before release |
| --- | --- |
| 12.3A source | Compare the candidate with the deployed source. Review unused symbols, debug output, fixture boundaries, public assets and build inventory. Preserve intentional synthetic examples and gated operational diagnostics. |
| 12.3B security | Review account and publication boundaries, session revocation, cookie and cache policy, recovery custody, repository hygiene, workflow privileges and dependency audit. Use isolated tests and record limits separately from live evidence. |
| 12.3C performance | Measure shelf selection and newest-story ranking on synthetic catalogs. Preserve visible order, missing items, cover geometry and reading continuity. Check browser and build regressions separately. |
| 12.3D SEO | Check public titles, descriptions, canonical URLs and Open Graph on direct and local navigation. Keep pre-release noindex and private metadata isolation. Review sitemap candidates offline only. |

The owner approved the remaining preparation sequence on 2026-12-31 ICT. E and F passed their automated scope. [G operations and H documentation](operations.md) are in preparation. I and J remain planned. Keep the accepted interface, architecture, manual deployment and free plans. These reviews do not authorize provider access, live writes, cutover or release.

| Stage | Evidence to prepare |
| --- | --- |
| 12.3E regression | [Run the regression matrix](../../../TESTING.md#release-regression-and-integrity) for account protection, authoring, import and export, reader state, personal library and notifications. Compare desktop and narrow layouts on reload, navigation and foreground return. Distinguish simulated events from real device checks. |
| 12.3F integrity | Verify authenticated editions against the current catalog and two complete scoped inventories in isolation. Reject missing or orphaned objects, damaged parts, chapter count drift and incomplete artwork. Separate any later authorized read-only provider reconciliation from fixtures. Never repair or delete automatically. |
| 12.3G operations | Review provider quotas, growth, free headroom and backup failure alerts. Record unknown meters and defer work before exhaustion. |
| 12.3H documentation | Reconcile README, roadmap, handoff, status, operator and recovery instructions, privacy, licensing and draft release notes. |
| 12.3I rollback | Identify a known good deployment, rehearse isolated rollback and single-provider loss, and verify restored application state and erasure receipts. |
| 12.3J final review | Match the candidate, deployment and runtime package inventory. Consolidate evidence, limitations and outstanding owner decisions. |

Before enabling discovery, obtain release approval and coordinate HTTP and HTML robot directives. Review the sitemap preview against a current public projection, exclude private, erasing and sample rows, and verify the final public URLs before publishing a sitemap. The crawler policy does not provide access control.

Repeat affected checks if the candidate changes. Reconfirm live revocation, deletion reconciliation, rollback, quota headroom and deployment inventory before promotion. See the [review record](../../../PROJECT_STATUS.md#release-preparation).

## 12.1 review candidate

Historical baseline from CI #151. The approved multi-page direction supersedes this layout. Capture new evidence after implementation.

The public development page keeps synthetic data and scenario controls. The sidebar follows the current section. Compact navigation stays above content and releases sticky positioning on short or very narrow screens. Original local SVG illustrations belong to the two demo titles only. Reading resumes the displayed chapter within the same page lifetime. No tracking, remote font or persistent reading record.

The isolated Library keeps initial-based jackets and uses compact rows for volumes and chapters. Reader retains theme, measure, search and location contracts. Studio shows comparison beside editing on wide screens and stacks it on narrow ones. Status distinguishes unsaved edits, successful operations and blocked changes. No private route is exposed. See [local capture procedure](../../../TESTING.md) and [current evidence](../../../PROJECT_STATUS.md).

This earlier candidate remained at 97% pending owner review. The owner subsequently accepted the revised catalog after CI #153.

## Technical review evidence

[CI #151](https://github.com/Akai-Sin/NovelKioku/actions/runs/49279193533) on 070fb27 passed on both platforms. Compare [Phase 11.5 and #150](../11-audit/phase-11-acceptance.md) against like samples, 30 observations per profile after three warmups. Times below are p95 ms, Ubuntu / Windows. All runs used Node 24 and Chromium 158 in CI.

| Check | #146 | #150 | #151 |
| --- | --- | --- | --- |
| Warm preview load | 65.333 / 72.485 | 70.922 / 78.721 | 75.898 / 86.444 |
| Desktop chapter open | 31.893 / 41.558 | 40.796 / 38.348 | 38.686 / 39.758 |
| Emulated touch open | 73.101 / 97.956 | 75.578 / 92.463 | 74.393 / 84.580 |
| Emulated touch first save | 19.071 / 15.272 | 21.966 / 14.283 | 20.589 / 15.375 |

Across 240 measured contexts, all returned FCP and zero long tasks were observed. Warm load rose 7.0% / 9.8% against #150, below the 200 ms review trigger. The change to a client workspace and shared chapter state added 3,270 raw JS bytes per OS. Raw CSS grew from 19,204 to 25,287 bytes for responsive navigation, typography, covers and status styles. File counts remained ten JS and one CSS. Local SVGs are separate assets. Decoded HTML fell from 31,562 to 28,569 B per navigation. These observations do not isolate latency causes or predict hosted transfer. Monitor CSS growth. No private provider or selector in the public bundle matched the smoke guard.

Windows Chrome 159 rendered 37 synthetic PNGs using the [local review procedure](../../../TESTING.md). Nine public screenshots and 21 isolated screenshots span desktop, tablet and mobile sizes. Seven tablet cases show empty, loading, load failure, locked, expired, save failure and recovery-required states. Isolated conflict captures verify unchanged unsaved text, and historical comparison remains read-only. Review the heading and navigation clearance, Vietnamese text, chapter controls, history and conflict hierarchy. The owner receives the images separately from Git. Automated browser checks included 320 px, 390 px, tablet, desktop, landscape, 200% text, pinch, reduced motion, forced colors, keyboard and focus checks. No physical device or manual screen-reader acceptance. The later review covered the revised multi-page catalog.

## Phase 12.1 accepted — 2026-12-14 ICT

The owner explicitly accepted the deployed Midnight Memory interface at 51f6207 after [CI #153](https://github.com/Akai-Sin/NovelKioku/actions/runs/49328609799). This supersedes earlier pending review instructions. Phase 12 is 1/3, overall progress is 98%, and 11/12 full phases are complete. Physical device, manual screen reader and operational readiness checks remain open. The later account rollout carries no additional release credit.

Earlier account rollouts below document historical behavior. Reader registration now uses separate sessions and grants no publication rights.

### Historical multi-account update — 2026-12-14 ICT

The owner authorized [username accounts and private shelves](../../policies/account-access.md) and public reading of published works. Only the separate account surface supersedes prior invite-only planning. Existing archive admission stays unchanged. The new /login has sign-in and registration modes and fails closed without server configuration. CI #154 verified isolated Supabase before deployment. CI #155 verified the deployed build. Keep uploads disabled until publication and recovery are verified. No 12.2 acceptance or release.

### Historical member publication — 2026-12-15 ICT

[CI #157](https://github.com/Akai-Sin/NovelKioku/actions/runs/49347772672) verified [fef185b](https://github.com/Akai-Sin/NovelKioku/commit/fef185bed322b2f1c34e08ded18750436de43cce), previously deployed on [novelkioku.com](https://novelkioku.com). The prior publication hold is lifted for [member stories](../../policies/member-publication.md) only. Hosted testing confirmed guest reading, author-only edits and withdrawal. The legacy archive remains private. Full hosted disaster recovery and release are outstanding.

### Single administrator live — 2026-12-15 ICT

[CI #158](https://github.com/Akai-Sin/NovelKioku/actions/runs/49354205646) verified [c4d8802](https://github.com/Akai-Sin/NovelKioku/commit/c4d8802294f37ad166735fdfbae654e4b6283225), previously deployed on [novelkioku.com](https://novelkioku.com). Production checks verified guest reading, denied registration, administrator sign-in, private history isolation and logout. Previous application sessions were revoked. No prior data was reassigned or deleted.

## Hosted recovery drill

The [isolated service test](../../../TESTING.md#daily-backup-checks) complements the offline archive exercise. It covers a synthetic private edition through local Auth, migrated account tables and Storage, including a rolled-back metadata import. Keep real-data verification separate. This test cannot establish recovery of a live identity, MFA re-enrollment, reconciliation of post-backup changes or rollback of production routing.

1. Obtain owner approval, verify the target, free headroom, private destinations and [owner-only key custody](../../DECISIONS.md#nk-038--recovery-key-custody) with plaintext outside the repository and sync roots. Use a quiet window. Reject active erasure, unfinished revisions, busy recovery or a changed projection. Apply [current limits](operations.md#capacity-and-growth) for new tools. The original drill bounded the first generation to 64 rows per relation, 1 MiB metadata, 64 authenticated object reads totaling at most 8 MiB, a 13 MiB sealed file and one new R2 Standard object. Stop on overflow or failure. Never replace or delete an earlier generation.
2. From the reviewed checkout run `node --conditions=react-server scripts/recovery/hosted-cli.ts capture <private-drive-folder> <separate-custody-directory>` with an authenticated Supabase CLI. Pipe a protected in-memory JSON object containing the verified project ref in `ref` and the current account, wrapping and fingerprint secrets in `account`, `wrap` and `mac`. Never use command arguments, shell history or logs for values. The CLI reads the server credential transiently. No provider writes occur through that credential.
3. Confirm the sealed file reached Drive. Upload only the new .nkb to the private backup bucket. Independently read back each copy and run `node --conditions=react-server scripts/recovery/hosted-cli.ts verify <archive> <checkpoint>` without network access to either source. Record age and duration privately. Discard the in-memory stage to roll back. Protect the .key checkpoint using the custody procedure below. A successful local write alone does not establish remote durability.
4. Coverage includes application identities by ID, reader verifiers, profile, library, progress, notices, confirmed account bindings, quota records, deletion markers, sequence state, catalog, artwork and revision chains. Exclude hosted Auth secrets, sessions, pending challenges, factor codes, provider configuration and unrelated schemas. This is a logical application recovery point. Rebuild reviewed schema and policies separately. Identity re-provisioning, secure factor re-enrollment, revocation and deletion reconciliation, private object rehydration and access tests in a fenced target remain mandatory before any separately approved promotion. Keep production untouched. No scheduled retention or release approval follows from this drill.

### Reconcile deleted stories

While writes are frozen, obtain a trusted current projection using the [allowlisted query](../../../scripts/recovery/hosted-sql.ts). Keep it in operator memory. Before promotion, call `reconcileStories(recovered.snapshot, currentSnapshot)` from [hosted recovery](../../../scripts/recovery/hosted.ts). Compare the authenticated candidate with independently verified current evidence. Reject missing evidence, pending erasure or differences in stories, editions or erasure receipts. Investigate differences on the fenced target and repeat the check. Never clear a receipt to make an older archive pass. Opening an archive alone can detect internal contradictions but cannot establish what happened after capture. Account revocations, session invalidation and provider object checks remain separate gates.

## Recovery key retrieval

Use a trusted private workstation. Download the owner-only encrypted package separately from the archives. Use GnuPG with a fresh passphrase prompt and no symmetric passphrase cache. Consume the decrypted JSON in memory without printing it. Its two entries are the original daily private key and the manual checkpoint, indexed by their key filenames. Pass the daily archive, its ICT date and private key to `openCloud`. Pass the manual archive and checkpoint to `restore`. Require authenticated application and object recovery from both. Before removing originals, compare the downloaded package with the encrypted export and both recovered keys with their originals. On failure preserve originals and investigate. Never place decrypted output in a synced directory. Test a separate copy for loss of Drive access.

## Scheduled operator procedure

[NK-036](../../DECISIONS.md#nk-036--hosted-daily-recovery) replaces the Windows proposal. Require successful CI, authenticated owner, approval, correct project, restricted Drive folder and private R2 Standard bucket. Stay on existing free allowances. No GitHub or website deployment hooks.

For a fresh Drive upload only, compare the returned binary revision and ID against up to three metadata reads one second apart. Require two consecutive matching versions, the generated SHA-256 and size, private ownership, exact folder and name before recording the stamp. Keep the full download comparison and strict ID/version checks for listing and removal. A later mismatch requires operator review. Never infer ownership from a matching name or digest.

For renewal, set the protected Edge secret `NK_DAILY_DRIVE` to base64 JSON containing only client_id, client_secret and refresh_token for the same Desktop client. Keep the original folder and all other settings in `NK_DAILY_CONFIG`. An absent override uses the original grant. Invalid overrides stop the job. Restore a known working grant for rollback. Never print credentials or pass them as command arguments.

1. Review and apply the additive daily recovery extension migration. Replay provisions pg_cron and pg_net only. Do not remove shared extensions on rollback. Prepare dedicated R2 Object Read & Write limited to the backup bucket. Authorize only drive.file with a separate desktop OAuth client and owner-selected folder. Keep the secret values out of command arguments and logs.
2. Keep the plaintext RSA private key accessible only to the offline operator. Seal the three application key inputs locally with the matching public key and refresh the sealed inputs on rotation. Configure the Edge Function with its base64 JSON configuration and random job credential via protected secrets. Store only the function URL, anonymous gateway JWT and dedicated job credential in the named Vault entries. Preserve gateway verification. The HTTP queue can be readable by other database roles. Send only a timestamp and HMAC valid within 60 seconds of server time, never the job credential. Use the same signed request for a manual invocation. Concurrent or repeated requests are subject to the transaction lock and same-day object verification.
3. Run the authenticated function manually before scheduling. Verify both downloads independently with `node --conditions=react-server scripts/recovery/cloud-open.ts <archive> <ICT-date> <private-key-file>`. Restore is in memory. Keep deletion, identity and promotion checks above. Retry the same day after an ambiguous result. Existing copies must authenticate and match before repair. Never overwrite. Confirm the second invocation creates no duplicate.
4. Enable [the operator job](../../../scripts/recovery/enable-daily.sql) separately after verification. UTC 17:00 is 00:00 ICT the following day. Check Cron history, the HTTP response status and the two daily objects. A queued request alone does not establish success. On failure, inspect redacted stage names and manually retry after remediation. Missed days during provider downtime cannot be reconstructed.
5. Stop at a truncated inventory, a scheduled total over 1 GiB per destination or an oversized snapshot. Apply the private registry migration before deploying the operator. The registry is operational metadata outside the restored application projection. Preserve it on rollback and suspend scheduling before reverting the operator. Never auto-enroll pre-existing uploads. After registry loss, suspend rotation until ownership is independently reconciled. Allow two single-page inventories per destination and one new object with readback per day. After success, apply [five-generation retention](../../DECISIONS.md#nk-037--daily-backup-retention). In steady state this adds six content reads, ownership metadata checks and one deletion per destination. Retry interrupted cleanup through the same signed job. Stop and investigate on invalid signatures, missing retained copies or mismatches. Monitor shared quotas and Drive space separately. No paid fallback. To suspend, unschedule only nk-daily-backup, disable its function and revoke dedicated credentials. Keep archived generations and decryption keys.
