# NovelKioku — Project status

## Current status

The [hosted recovery drill](docs/phases/12-release/phase-12-production-release.md#hosted-recovery-drill) is in progress. No UI, runtime deployment or production schema changes.

| Field | Evidence |
| --- | --- |
| Last verified update | 2026-12-29 ICT · Owner accepted F3 and completed the feature extension. Operational review started. |
| Current phase | [12.2 production readiness](docs/phases/12-release/phase-12-production-release.md#122--production-readiness) in progress. No cutover or release. |
| Verified progress | 98% weighted. Phases 01–11 accepted at their documented scopes. Only 12.1 of the three release checkpoints has owner acceptance. |
| Current development baseline | [main](https://github.com/Akai-Sin/NovelKioku/tree/main), strict TypeScript and pnpm, PostgreSQL 17.12. See the runtime pins and [architecture](ARCHITECTURE.md). No official release. |
| Latest verified commit | [6b4f7d3](https://github.com/Akai-Sin/NovelKioku/commit/6b4f7d393126f5c7ae30fea13d9867d597a3d577) on main. |
| Latest CI results | [#245](https://github.com/Akai-Sin/NovelKioku/actions/runs/52407674669) passed on Windows and Ubuntu. |
| Deployment status | Manual deployment of 133640e to novelkioku.com and www in Singapore. No database changes. |

## Operational readiness

On 2026-12-29 ICT, CI [#245](https://github.com/Akai-Sin/NovelKioku/actions/runs/52407674669) tested [6b4f7d3](https://github.com/Akai-Sin/NovelKioku/commit/6b4f7d393126f5c7ae30fea13d9867d597a3d577). Both systems passed lint, typecheck, 214 tests each, storage benchmark, audit with no known vulnerabilities, license inventory, build, HTTP and browser checks. Ubuntu passed PostgreSQL baseline and rollback, Supabase history, replay, access, synthetic typed staging and rollback, and isolated recovery. Ubuntu skipped Windows setup. Windows skipped the three database steps. No failures. Local Windows passed all application checks.

The authorized capture passed the stable metadata check and authenticated every edition. The encrypted generation was written to the selected Drive mount and recovered in a fresh in-memory stage with network access disabled. Windows locked before remote readback and private R2 upload. Next resume the operator session, verify both remote copies independently and secure offline custody. Full provider reconstruction, identity and policy validation and cutover rehearsal remain open. Overall progress stays at 98%.

### Earlier provider review

[CI #244](https://github.com/Akai-Sin/NovelKioku/actions/runs/52400511631) tested [133640e](https://github.com/Akai-Sin/NovelKioku/commit/133640e250c3a65d720b80cdb73fe6f9067dc481). Both systems passed lint, typecheck, 213 tests each, storage benchmark, audit with no known vulnerabilities, license inventory, build, HTTP checks, account geometry at all four widths, navigation, long content and browser measurements. No failures. Ubuntu passed PostgreSQL baseline and rollback, skipped Windows setup and conditionally skipped isolated Supabase for the UI-only fix. Windows skipped the three database steps. The database and account integration checks passed in #243. Local Windows used Node 24.22.3 and pnpm 11.25.0, CI uses the pinned pnpm. The pre-fix Windows synthetic shelf and studio run reported no long tasks in 120 samples. Shelf load p95 was 28.6 ms desktop and 33.6 ms emulated mobile, compared with 27.6 and 30.2 ms in the earlier F3 run. These are local samples only.

The owner authorized a manual Vercel update and read-only provider review. Deployment dpl_8EV9Et3qyAtw4SiaCqZw9dvX2HqT matched the tested commit on both aliases. Public checks passed development liveness, canonical redirects, no-store and security headers, pinned source links and anonymous GitHub commit and license access. Chrome repeated the account checks on deployed assets with simulated API responses at 320, 390, 768 and 1440 px. The reserved recovery label fixed the #243 geometry failure without changing the assertion.

The read-only provider review found headroom in the observed hosting and mail counters and no current billable object usage. These are point-in-time readings only. No independent hosted restore was demonstrated. Keep provider details private. Next verify custody and restore an authorized encrypted generation in isolated staging, rehearse rollback, review remaining resource limits and complete physical-device, assistive technology, live access and redistribution checks. Phase 12.2 remains open at 98%.

[CI #243](https://github.com/Akai-Sin/NovelKioku/actions/runs/52398329183) tested [1cddb72](https://github.com/Akai-Sin/NovelKioku/commit/1cddb725465e4607152b4dfa27d2f8d1247248f8). Both systems passed lint, types, 213 tests, benchmark, audit with no known vulnerabilities, license inventory and build. Windows passed smoke and skipped the three Ubuntu database steps. Ubuntu passed PostgreSQL and isolated Supabase replay, access and recovery. Its 320 px smoke failed when the recovery count wrapped, changing button height from 44.8 to 69.6 px. Later smoke and browser measurements did not finish. Windows setup and Ubuntu cache and Node post steps were skipped on Ubuntu. No deployment. Reserve the full label with the same font metrics and rerun the unchanged geometry assertion on both systems.

The completed [feature plan](docs/phases/12-release/phase-12-feature-plan.md) earns no additional release point. The owner authorized the 12.2 review. See the [gate matrix](docs/phases/12-release/phase-12-production-release.md#122--production-readiness).

Public checks on 2026-12-29 ICT found the running F3 deployment reported foundation and linked to the repository root on /login, /account and /preview. The corresponding GitHub commit and license were accessible. The www host redirected each path to the apex. Two regression assertions failed before correcting the stale health metadata. The revision link now uses a validated deployment SHA on the server. No client-side label or layout change.

Windows Chrome 159 on Ryzen 7 3700X passed the account composition check at 320, 390, 768 and 1440 CSS px with synthetic data. Before the change the count could arrive after the button rendered. No button size or position change was observed on Windows. Ubuntu caught a wrap as recorded above. Guest, reader and administrator views retained selected controls during simulated visibility changes. No Android device detected. The Windows production dependency scan reported 88 entries in eight license categories. The zip.js notice matches the installed text. Review the [notices](docs/third-party-notices.md) and unresolved native distribution checks before release.

## Authenticator recovery codes

F2 accepted for development on 2026-12-29 ICT. F3 first checkpoint covers isolated server-side issue, count, replacement and one-time consumption. No live migration, code generation, login change or deployment at that checkpoint.

The owner approved password plus one recovery code to remove the lost Authenticator, then fresh login and manual re-enrollment. Supabase and Vercel updates are authorized after verification. Previously the password login required the six-digit code and the profile only supported normal enable and disable. The new alternative appears only at the second step. Windows Chrome with mocked account responses at 320, 390 and 1280 px passed reload, tab switches with retained input and code list, dismissal, password clearing after success and overflow checks. No live factor mutation. [CI #242](https://github.com/Akai-Sin/NovelKioku/actions/runs/52383635156) tested [8dce290](https://github.com/Akai-Sin/NovelKioku/commit/8dce290ed723f5b683d83ec41c43eed448f7b988). Windows and Ubuntu passed lint, typecheck, 212 tests each, storage benchmark, audit with no known vulnerabilities, licenses, build and HTTP/browser smoke. Ubuntu passed PostgreSQL baseline and rollback, isolated Supabase history, replay, permissions, single-use race, rejection of old codes and invalid password, lost-factor removal, revocation of both sessions, fresh enrollment, zero inherited codes and normal disable. Windows skipped the three database steps and Ubuntu skipped Windows setup. No failures.

Production SQL bodies and grants matched. RLS enabled and direct client table access denied. Manual deployment dpl_6VwMkUHuAVMsi3R8W6M5F4KbcvaR matched CI on both aliases. Recovery availability returned 200 and guest count returned 401 with private no-store responses. All six Chrome scenarios passed again with hosted assets and intercepted account responses. No real codes issued, sessions revoked or factors removed. The owner accepted F3 for development on 2026-12-29 ICT. Physical Android, assistive technology and live signed-in recovery remain unverified.

[CI #241](https://github.com/Akai-Sin/NovelKioku/actions/runs/52368947132) tested [6c58b5e](https://github.com/Akai-Sin/NovelKioku/commit/6c58b5eb087eccdb99fe54ed605508d79f048c0b). Windows and Ubuntu passed lint, typecheck, 212 tests each, storage benchmark, audit with no known vulnerabilities, build and HTTP/browser smoke. Ubuntu passed PostgreSQL baseline and rollback, isolated Supabase history, replay, permissions, recovery and simulated Google flows with administrator TOTP. Windows skipped the three database steps and Ubuntu skipped Windows setup. No failures. The isolated factor test rejected the previous batch and consumed a new verifier exactly once across two simultaneous requests. Seven codes remained. Separate local-only Windows Chrome prototype with simulated responses passed at 320, 390 and 1280 px including reload, retaining typed password and visible codes on tab return, dismissal and overflow checks. This prototype is outside the tested commit. No physical device or live recovery test.

## Session and device management

2026-12-29 ICT · Owner accepted F1 for development and authorized F2. This leaves live reader, factor, reset and physical device checks open. Stage F earns its weight only when complete. Previously both account views offered local logout only. Added a private expandable session list with current-session marking, approximate activity, separate single and bulk revocation confirmations and a retained local logout path.

Windows Chrome with synthetic responses at 320, 390 and 1280 px passed both roles, F5, visibility refresh with delayed responses, retained row identity, no horizontal overflow, cancellation, individual revocation and all other sessions. Local typecheck caught a missing return in the server adapter, corrected before the successful build. [CI #240](https://github.com/Akai-Sin/NovelKioku/actions/runs/52362757160) tested [4520b6d](https://github.com/Akai-Sin/NovelKioku/commit/4520b6dd592e84e01957ec26f1dec1dd9e49b429). Windows and Ubuntu passed lint, typecheck, 211 tests each, storage benchmark, audit with no known vulnerabilities, build and HTTP/browser smoke. Ubuntu passed PostgreSQL baseline and rollback, isolated Supabase history, replay, permissions, recovery and simulated Google flows with administrator TOTP. Windows skipped the three database steps and Ubuntu skipped Windows setup. No failures. Isolated checks passed reader and administrator revocation and cross-account denial.

Production checks confirmed six new columns, matching RPC body, restricted table access and expected execute grants. Vercel deployment dpl_3Tv3sFB7UrAy8rxgPAbdpc5Z18y8 matched the tested commit and both aliases. Recovery availability returned 200 and unauthenticated device listing returned 401, both private and no-store. Repeated all six Chrome scenarios against deployed assets with intercepted account responses. No real sessions revoked for testing. Owner accepted F2 for development on 2026-12-29 ICT. Physical Android and live revocation remain unverified.

## Private address display

[CI #239](https://github.com/Akai-Sin/NovelKioku/actions/runs/52354032944) tested 69d0c57. Windows and Ubuntu passed lint, typecheck, 208 tests each, storage benchmark, audit with no known vulnerabilities, build and HTTP/browser smoke. Ubuntu passed PostgreSQL baseline and rollback, isolated Supabase history, replay, permissions, recovery and simulated Google flows with administrator TOTP. Windows skipped the three database steps and Ubuntu skipped Windows setup. No failures. The reader scenario also exercised duplicate refusal, replacement, login with the new identity and unlink.

2026-12-29 ICT · Applied both reviewed account SQL files together in one transaction after comparing live function bodies. Verified the four additional columns, both updated functions, RLS and denied direct reads. Deployment dpl_8MwsDmdrGFycVqi6umk9T4hKhih3 serves both aliases. Recovery availability returned 200 private/no-store and Google start requested openid email. Hosted Chrome with mock account responses passed both roles at 320, 390 and 1280 px including reload, legacy fallback, wrapping, tab return, Escape and separate removal dialogs. The personal browser session was unavailable.

2026-12-29 ICT · The owner confirmed signing in again with Google and re-verifying recovery email. A read-only production check confirmed both encrypted display fields are populated, with a verified recovery binding and no pending replacement. Unauthenticated status requests for a synthetic name returned 400 for recovery and 403 for Google, both private and no-store with no address. No address values were retrieved. Live visual confirmation, physical Android and owner acceptance remain open.

[CI #238](https://github.com/Akai-Sin/NovelKioku/actions/runs/52351805352) tested b0a1c85. Windows and Ubuntu passed lint, typecheck, 208 tests each, storage benchmark, audit with no known vulnerabilities, build and HTTP/browser smoke. Ubuntu passed PostgreSQL baseline and rollback, isolated Supabase history, replay, permissions, recovery and simulated Google flows with administrator TOTP. Windows skipped the three database steps and Ubuntu skipped Windows setup. No failures.

The owner subsequently requested compact rows with separate change and removal dialogs. Windows Chrome at 320, 390 and 1280 px with simulated responses verified both roles, long addresses, legacy fallback, tab return, password clearing on close, pending email replacement and removal. Fixed a duplicate test variable before rerunning typecheck and build.

2026-12-29 ICT · Previously both panels showed status only. The owner requested full addresses in expanded settings and the Tài khoản Google heading. The migration adds nullable encrypted fields for both roles. Existing fingerprints and Google links still work.

## Feature extension tracker

**14 of 14 features accepted · 100% of extension weight.** Stages A through F are complete. The existing 98% baseline is unchanged. Planning approval and partial implementations carry no acceptance credit.

| Stage | Features accepted | Weight | State |
| --- | ---: | ---: | --- |
| A · History and discovery | 3/3 | 10% | Accepted |
| B · Volumes and search | 2/2 | 20% | Accepted |
| C · Editing and publication | 4/4 | 25% | Accepted |
| D · Notifications | 1/1 | 10% | Accepted |
| E · Export | 1/1 | 15% | Accepted |
| F · Account protection | 3/3 | 20% | Owner accepted F3 on 2026-12-29 ICT |

## Google linking and optional recovery email

On 2026-12-29 ICT both account migrations were applied on Supabase after CI #237. Verified RLS and sampled grants on the three private tables, RPC access and factor lookup privileges. Initial production deployment dpl_UYprBv3Ymw2yeLdZE5k8oTwnnAL6 served 49aa4b5 in Singapore. Chrome guest checks at 320, 390 and 1280 px verified login control positions after reload and tab return, no horizontal overflow and the disabled email notice. A canceled callback returned an error safely. Google initiation returned 200 with a Secure HttpOnly Strict cookie, S256 PKCE and only openid, reaching Google sign-in. OAuth remains External / Testing. The owner completed Google linking on 2026-12-29 ICT. The live account panel reported Đã liên kết on return and after reload and reopening. The expanded control retained its position and linked state across a tab switch. No logout or unlink was performed. The owner subsequently confirmed successful Google sign-in on the live site. Separate reader and live TOTP checks remain unverified. Email was disabled during that first deployment.

On 2026-12-29 ICT Resend verified mail.novelkioku.com in Tokyo after one TXT and two DNS-only CNAME additions. Receiving and tracking remain off. Free usage before testing was 0 of 100 daily and 0 of 3,000 monthly with paid overages disabled. Reviewed 30-day retention. Resend marked one non-sensitive test email Delivered using the domain-scoped sending key. The manual production rebuild dpl_DN3vRcBfXkMtQpM5nyq2jukBT5YB of 49aa4b5 in Singapore uses production-only secrets. The root alias initially remained on the prior deployment (availability 503). After assigning the new build, availability returned 200 with private no-store caching. Both root and www now use the new build. Signed-in Chrome showed the unverified address form and send-code button. No live password reset or email binding was performed.

The owner retained email settings and approved explicit Google linking for both roles with existing TOTP. Delivery was disabled until sender verification above. [CI #236](https://github.com/Akai-Sin/NovelKioku/actions/runs/52251486830) verified email recovery on 1eb9a565351c7ecea3e133ac505eee94762b1a2a. Windows and Ubuntu passed lint, typecheck, 207 tests each, storage benchmark, low audit with no known vulnerabilities, build and smoke. Ubuntu passed PostgreSQL baseline and rollback, Supabase migration history, replay, permissions, independent recovery and the administrator and reader reset drills. Windows skipped the three Linux database steps and Ubuntu skipped Windows setup. No failures. Delivery was simulated.

[CI #237](https://github.com/Akai-Sin/NovelKioku/actions/runs/52253327644) verified 49aa4b55fe3529bc39b6d8fca4b268921872bf65 on Windows and Ubuntu. Both passed lint, typecheck, 207 tests each, storage benchmark, low audit with no known vulnerabilities, build and smoke. Ubuntu passed PostgreSQL baseline, rollback, isolated Supabase history, replay, permissions, recovery and both simulated Google flows including administrator TOTP. Windows skipped the three database steps and Ubuntu skipped Windows setup. No failures. Local Windows checks caught an incomplete return, an effect lint violation and static callback rendering without the required CSP nonce. Corrected all three. The dynamic callback passed synthetic cancellation and TOTP checks in Chrome at 320, 390 and 1280 px. Both role panels retained input values and positions on tab return after reload. The previous password and signup paths remain. The subsequent live linking check is recorded above.

Owner accepted E on 2026-12-28 ICT. F1 adds optional recovery in both existing account panels, a guest request on /login and a dedicated reset form. Previously, neither account type had email recovery. Windows lint, typecheck, 207 tests, audit and build passed. Local Chrome with synthetic responses at 320, 390 and 1280 px exercised reload, tab return, reader verification, administrator settings and password reset. Input positions stayed stable on tab return. Physical Android, real delivery, production roles and end-to-end recovery remain open. See [access and rollback](docs/policies/account-access.md#email-recovery).

## Owner TXT and EPUB export

The owner accepted D on 2026-12-28 ICT. Previously the editor only imported files. Xuất truyện now offers a whole saved story, one populated volume or selected chapters in reading order. The live server checks administrator ownership and the current edition before generation and again before completing the download. The export is a readable local file. It creates no public URL or provider object.

Local Windows lint, typecheck, 205 tests, storage benchmark, audit, build and HTTP smoke passed after correcting TypeScript errors in the file writer and tests. Chrome used simulated account responses and synthetic chapters. After reload, the download control retained its coordinates on tab return at 320, 390 and 1280 px. Volume EPUB and full TXT downloads passed with 1,000, 10,000 and 1,000 chapters respectively. Denied checks yielded no download. A simulated writable file aborted on a denied final check and closed once on retry. Actual Android, native save pickers, third-party reading applications and authenticated hosted downloads remain unverified.

[CI #234](https://github.com/Akai-Sin/NovelKioku/actions/runs/52235834080) tested df97c9cac74f8978dbaccbd0a20ec4f0b8c52522. Windows and Ubuntu passed lint, typecheck, 205 tests, storage benchmark, low audit with no known vulnerabilities and build. Ubuntu skipped Windows setup and passed PostgreSQL baseline, rollback, Supabase history, replay, access, recovery and both owner export checks. Windows skipped the three database steps. Both browser runs stopped during re-import when the chapter selector also matched five checkboxes in a closing dialog. Later smoke checks and cache uploads were skipped. Wait for dialog unmount and match the exact editor label before comparing each imported chapter. No deployment or acceptance.

[CI #235](https://github.com/Akai-Sin/NovelKioku/actions/runs/52237235749) verified 4d86206d7b321fddbac9c10318b1f44c0cc8033c. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52237235749/job/161538259216) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52237235749/job/161538259497) passed lint, typecheck, 205 tests, storage benchmark, low audit with no known vulnerabilities, build and smoke including EPUB and TXT export and re-import. No failures. Windows skipped three Ubuntu database steps. Ubuntu skipped Windows setup and passed PostgreSQL baseline, rollback, isolated Supabase history, replay, access and recovery including owner checks for current published and draft editions. The corrected browser test also passed twice locally. No database changes required.

On 2026-12-28 ICT, verified novelkioku.com at dpl_K6shWV5mC5D4LM6VaagBgFNQWUeV in Singapore for the tested commit. Guests saw no export controls after reload at 320, 390 and 1280 px. Hosted Chrome checks with simulated administrator responses at the same widths passed volume EPUB and whole TXT downloads with synthetic stories up to 10,000 chapters. The download button stayed in place on tab return and denied checks produced no downloads. No real content was exported.

## Favorite chapter notifications

The owner accepted C4 on 2026-12-28 ICT. Previously Yêu thích listed stories with no chapter alerts. D adds the unread chapter total to the menu, per-story counts and explicit acknowledgment on /favorite, plus Mới markers in details and both chapter pickers. Existing account bootstrap and background refresh supply the private state. Reading positions remain independent. No email, push service or new polling.

Windows passed lint, typecheck, 200 tests, storage benchmark, audit, build and HTTP smoke. Preflight found zero public stories on the account project. Chrome at 320, 390 and 1280 px with simulated responses retained the same controls and coordinates across tab return after reload. Acknowledgment cleared the badge and survived another reload. Real multi-device operation, a populated public edition on the site, physical Android and assistive devices remain unverified.

[CI #232](https://github.com/Akai-Sin/NovelKioku/actions/runs/52230844761) tested 04285acd0478682b4bdf8a3ca1f9da6d45bcc6f0. Both platforms passed lint, typecheck, 200 tests, storage benchmark and low audit with no known vulnerabilities. Windows passed build and smoke including favorite notices, skipping three database steps. Ubuntu skipped Windows setup and passed PostgreSQL baseline, rollback, isolated history, replay and access. Its legacy account isolation drill attempted story finalization before the new gateway was installed. Ubuntu stopped before later administrator and recovery checks, build cache, build and smoke. Install the list and notice functions ahead of that drill and retain the post-administrator replay. No hosted changes or acceptance.

[CI #233](https://github.com/Akai-Sin/NovelKioku/actions/runs/52231545295) verified c00fe431aad13f8f2ee1999bcf28fd991d86c7e1. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52231545295/job/161520300521) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52231545295/job/161520300965) passed lint, typecheck, 200 tests, storage benchmark, low audit with no known vulnerabilities, build and smoke including favorite notifications. No failures. Windows skipped three Ubuntu database steps. Ubuntu skipped Windows setup and passed baseline, rollback, isolated Supabase history, replay, access, notification isolation and recovery. Two reader sessions observed the same acknowledgment. A stale edition, unrelated reader, edits, retries, draft saves, withdrawals and restored chapters were checked separately from reading progress.

Applied the approved account extension on 2026-12-28 ICT. Verified two empty RLS tables, restricted direct privileges, callable gateways, unchanged story and personal row counts and unchanged archive history head. Production alias verified at dpl_Ce9f6DTJig1PLsPWM6kefxyE4Doj in Singapore. On the deployed site, guest checks and mocked reader responses at 320, 390 and 1280 px passed reload, stable tab return and badge removal. No hosted test stories or personal writes.

## Batch editing

The owner accepted C3 on 2026-12-28 ICT. The editor previously supported individual title edits, volume changes and reordering. Sửa hàng loạt adds selection across search results, title numbering, affix changes, literal replacement and volume moves. The comparison includes indirect position changes and preserves the current chapter by identity. Undo stays in memory until manual save or leaving the editor. No new storage or publication path.

Local Windows typecheck, lint, 198 tests, benchmark, audit, build and HTTP smoke passed. Chrome exercised 1,000 chapters at 320 and 1280 px and 10,000 at 390 px with simulated administrator responses. After reload, selection across pages, unchanged comparison coordinates on tab return, apply and undo passed without publication requests. Cancel and accept paths for undo after later edits preserved and restored text respectively. Physical Android and authenticated hosted saves remain unverified.

[CI #231](https://github.com/Akai-Sin/NovelKioku/actions/runs/52227095796) verified 23cccd7ce12e781f8890e77bd9d45d5ace8a88a0 on the first attempt. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52227095796/job/161506136419) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52227095796/job/161506136102) passed lint, typecheck, 198 tests, storage benchmark, low audit with no known vulnerabilities, build and smoke including batch edits and private draft retry. No failures. Windows skipped three Ubuntu database steps. Ubuntu skipped Windows setup and passed PostgreSQL baseline and rollback plus isolated Supabase history, replay and access. Verified the production alias in Singapore at dpl_DVvWdPjdQfTeA1pmaUubu5a5YNTS. Chrome on the site repeated guest exclusion and simulated administrator checks at the same three widths after reload and tab return. No publication or progress writes.

## Story contents dialog

The owner requested Mục lục in the sample Studio link position. Sample and published details now open a searchable volume and chapter dialog after the collection control. The inline index keeps the original numbering, saved marker and volume toggles without the search field. The sample Studio route remains available directly. Local Windows lint, typecheck, 194 tests, storage benchmark, audit, build and smoke passed. Chrome at 320, 390 and 1280 px verified search by unaccented title and padded number, stable tab return after reload, focus restoration and chapter navigation on a sample. Separate deployment approval used. No change to C3 acceptance or overall progress.

[CI #230](https://github.com/Akai-Sin/NovelKioku/actions/runs/52222764565) verified f251c853942f86c67bd2bb663b95657c96b0440c. [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52222764565/job/161492321794) skipped Windows setup and passed PostgreSQL baseline, rollback, isolated Supabase history, replay and access. Windows initially failed the accessibility contrast check at alpha 0.99 after the contents check passed. Remaining smoke and post-job caches were skipped. [Windows retry](https://github.com/Akai-Sin/NovelKioku/actions/runs/52222764565/job/161497292413) passed unchanged, skipping three Ubuntu database steps. Both platforms passed lint, typecheck, 194 tests, storage benchmark, low audit with no known vulnerabilities, build and smoke. Monitor intermittent Windows accessibility checks.

Verified production alias at dpl_Hm9GwAZ2jp5ZvCbfZtGDcjXLPCJc in Singapore. Repeated sample contents and simulated administrator preview checks on novelkioku.com at all three widths. Physical Android and live populated multi-volume details remain unverified. Await owner review.

## Private story preview

The owner accepted C2 on 2026-12-28 ICT. Previously the editor offered only draft and publication actions near the end of the form. Xem trước opens a private reader dialog over the mounted editor, starting at the selected chapter. It uses unsaved content, the existing cover and synopsis presentation, volume filters and chapter search. Chapter and font changes stay in the dialog. No new route, persistence, publication or database operation is required.

Local Windows lint, typecheck, 194 tests, benchmark, audit, build and HTTP smoke passed after correcting duplicate test variable names and a documentation link. Chrome used simulated administrator responses at 320, 390 and 1280 px after reload with 1,000, 10,000 and 1,000 synthetic chapters respectively. Last-chapter navigation, unchanged coordinates on tab return and exact restoration of editor scroll passed. Browser tests checked the unsaved cover, summary, metadata, volume navigation, Escape, focus, unchanged storage and no progress or publication writes. Physical Android and real account verification remain open.

[CI #228](https://github.com/Akai-Sin/NovelKioku/actions/runs/52218984829) tested 878b98b1f6a580189d4a36c99f9b5a4e94169e6f. Windows passed with the three Ubuntu database steps skipped. Both jobs passed lint, typecheck, 194 tests, storage benchmark, low audit with no known vulnerabilities and build. Ubuntu passed baseline, rollback, isolated Supabase history, replay and access, skipping Windows setup. Ubuntu smoke failed on an 8 px preview position change after chapter navigation and tab return. Remaining browser checks and post-job caches did not run on Ubuntu. No deployment or acceptance. Move scrolling from the next animation frame to the chapter layout effect before paint, then repeat the same exact bounds check on both platforms.

[CI #229](https://github.com/Akai-Sin/NovelKioku/actions/runs/52220690698) verified 41ffdf9b506c7a32dedd58eb45f03e4dea681ef3. [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52220690698/job/161485675254) passed including baseline and rollback, skipping Windows setup and unchanged Supabase checks. Windows passed preview but failed a forced-colors accessibility assertion on the first attempt, skipping remaining smoke and post-job cache steps. The [Windows retry](https://github.com/Akai-Sin/NovelKioku/actions/runs/52220690698/job/161487414782) passed unchanged with three database steps skipped. Both platforms passed lint, typecheck, 194 tests, storage benchmark, low audit with no known vulnerabilities, build and smoke. Production alias verified in Singapore at dpl_CL7g6DTz2axS1Nyk72MvJoc3AmgL. Guest exclusion and simulated administrator preview checks passed on the site at all three widths after reload and tab return with no publication or reading writes.

## Duplicate review

[CI #227](https://github.com/Akai-Sin/NovelKioku/actions/runs/52212412739) verified cb54207d79f00c0c15f090c48ed879599216c7a4. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52212412739/job/161459152958) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52212412739/job/161459153285) each passed lint, typecheck, 194 tests, storage benchmark, low audit with no known vulnerabilities, build and smoke including duplicate review and private draft retry. No failures. Windows skipped three Ubuntu database steps. Ubuntu skipped Windows setup and passed PostgreSQL baseline and rollback plus isolated Supabase history, replay and access.

Local Chrome with simulated administrator responses exercised 1,000 conflicting chapters at 320 and 1280 px and 10,000 at 390 px. After a page reload, a fresh review retained its comparison selection and field coordinates on tab return. Cancellation caused no writes. Separate tests checked skip, explicit replacement, blocked ambiguity, unchanged target ID and volume and draft retry. On 2026-12-28 ICT the production alias was verified against the tested commit in Singapore. Guest checks after reload and tab return confirmed that the import controls stayed private. Chrome on the deployed site with simulated administrator responses repeated the 1,000 and 10,000 chapter checks at the same widths. The comparison field and selection stayed stable on tab return. Skip, cancel and explicit replacement passed. No publication requests were made. Physical Android and authenticated production saves remain unverified.

The owner accepted C1 on 2026-12-28 ICT. C2 replaces the first blocking warning with a list of all affected selections and a comparison against matching file items or editor chapters. Replacement requires confirmation for each unique target. The editor retains the original ID and volume. Changes remain local until manual save. Stage C has one of four features accepted.

## Batch addition

[CI #226](https://github.com/Akai-Sin/NovelKioku/actions/runs/52208865166) verified 7ec6a9b932c1e7b5a7d1b379d56a56e2511c6f5c. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52208865166/job/161447716367) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52208865166/job/161447716723) each passed lint, typecheck, 191 tests, storage benchmark, low audit with no known vulnerabilities, build and browser smoke including batch import and private draft saves. No failures. Windows skipped three Ubuntu database steps. Ubuntu skipped Windows setup and passed PostgreSQL baseline and rollback plus isolated Supabase history, replay and access.

Local tests caught and corrected duplicate React keys in the chapter list and excerpt. Synthetic mixed files, malformed input, partial selection, cancellation, volume placement, chapter anchors and interrupted draft retry with the same request ID passed. Verified the production alias against the tested commit. Live guest checks confirmed the editor stayed private after reload and tab return. Chrome with simulated administrator responses on the deployed site exercised 1,000 chapters at 320 and 1280 px and 10,000 at 390 px. Preview coordinates and selection stayed stable on tab return. No production content writes. Physical Android and actual hosted administrator saves remain unverified.

C1 extends the single-file, append-only import review. The administrator can now inspect multiple TXT and EPUB files, select chapters and insert them within a volume or the ungrouped list. Changes stay in the editor until manual save. No storage changes or automatic replacements. See [batch tests](TESTING.md) and [publication policy](docs/policies/member-publication.md).

## Chapter search

[CI #225](https://github.com/Akai-Sin/NovelKioku/actions/runs/52148602147) verified 9fdd38929bc430369f239bf750ff03c2301756d6. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52148602147/job/161254012622) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52148602147/job/161254013005) each passed lint, typecheck, 188 tests, storage benchmark, low audit with no known vulnerabilities, build and browser smoke including chapter search, current dot and draft editing. No failures. Windows skipped three Ubuntu database steps. Ubuntu skipped Windows environment setup and passed PostgreSQL baseline and rollback plus isolated Supabase history, replay and access.

Local Chrome with a synthetic 121-chapter work at 320, 390 and 1280 px verified combined volume and accent-insensitive search, current chapter 88, unassigned chapter 121, reload, stable filter and marker coordinates on tab return, and restoration of collapsed groups after clearing. Both reader triggers kept the original numbering. Mock editor checks verified explicit selection and no accidental save on Enter. On 2026-12-28 ICT the production alias was verified against the tested commit in sin1. Guest Chrome on the live sample at 320, 390 and 1280 px passed number and accent-insensitive title search, both picker triggers, empty results, reload and tab return. The current marker stayed in place on tab return and the search field stayed in place on empty results. Physical Android, live volume filtering and authenticated editing remain unverified.

B2 replaces the reader-only search for works over eight chapters with a shared number, title and volume filter in both reader pickers, story details and management. Use only chapter metadata already available to that view. Filtering neither fetches additional text nor saves a query. Preserve continuous numbering and the current chapter marker. The owner accepted B2 on 2026-12-28 ICT, completing Stage B.

## Story detail layout

[CI #224](https://github.com/Akai-Sin/NovelKioku/actions/runs/52135878515) verified 5a04eafb707e63420c9d45152bf0896a2883896f. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52135878515/job/161213238490) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52135878515/job/161213238180) each passed lint, typecheck, 188 tests, storage benchmark, low audit with no known vulnerabilities, build and browser smoke including mobile detail placement and current chapter dot. No failed checks. Windows skipped three Ubuntu database steps. Ubuntu skipped Windows setup and passed PostgreSQL rollback and isolated Supabase history, replay and access.

The owner requested a layout for longer summaries. Previously the synopsis shared a narrow column with the title and pushed reading actions down. Sample and published stories now place actions above a full-width synopsis. Phones center the cover above metadata. Desktops keep the cover beside metadata. Long previews use up to four source lines and 280 code points with an explicit toggle. No new metadata fields or provider changes. The owner accepted B1 on 2026-12-28 ICT.

Local synthetic stories at 320, 384, 740 and 1280 px verified omission of blank text and expansion, tab return and collapse for long text with stable action coordinates. Live sample details with simulated account responses at 320, 384, 390, 740 and 1280 px verified the short summary below controls on reload, with stable action coordinates on tab return and paired buttons on phones. Physical Android and live long-form stories remain unverified.

## Story volumes and mobile actions

[CI #223](https://github.com/Akai-Sin/NovelKioku/actions/runs/52133345541) verified ff2e39de47cb5debc617a1918af4500d75dd9236. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52133345541/job/161205125576) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52133345541/job/161205125795) passed lint, typecheck, 188 tests each, storage benchmark, audit with no known vulnerabilities, build and smoke including draft import and current chapter marker. No failures. Windows skipped three Linux database steps. Ubuntu skipped Windows setup and passed PostgreSQL baseline, rollback and isolated Supabase migration history, replay and access.

Isolated Chrome checks with synthetic stories at 320, 390 and 1280 px verified reload, independent collapse, tab stability, quick picker labels, resume after a move and return to details for a missing key. A 320 px mock administrator saved and reopened a draft after renaming and reordering volumes and chapters. Removing a volume retained all four chapter IDs. Only sample details with simulated account responses were checked live at 320, 384, 390, 740 and 1280 px. Phone actions paired across three rows and held their coordinates on tab return after reload. No production story writes. Physical Android and live volume editing remain unverified.

Previously the chapter list was flat and six actions wrapped to five rows beside the cover at 384 px. B1 introduced optional volumes and a two-column action grid on phones. Existing editions remain untouched. See [B1 checks](TESTING.md) and [storage compatibility](docs/policies/member-publication.md).

## Related stories

[CI #222](https://github.com/Akai-Sin/NovelKioku/actions/runs/52128803566) verified 693fe74eb161c0886abf9dfdbef417503ff194e8. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52128803566/job/161190530192) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52128803566/job/161190529862) passed lint, typecheck, 186 tests, storage benchmark, audit with no known vulnerabilities, build and smoke. No failures. Windows skipped the three Linux database steps. Ubuntu skipped Windows setup and passed PostgreSQL rollback and isolated Supabase history, replay and access.

At A3 deployment the production alias served the tested commit. Live Chrome verified the unclassified sample at 320, 390 and 1280 px on reload, tab return and chapter round trip. No transient related heading appeared. There were no public works for populated live checks. Physical Android remains unverified.

On 2026-12-27 ICT the owner accepted 12.1A.2. A3 extends story details below the last chapter link. Previously details ended with the chapter list. Reuse the same public catalog snapshot, cover cards and first-publication tie ordering as the home page. No additional API call, migration or access grant. An isolated local build with a synthetic publication provider showed the same six ordered links after reload, tab return and Back at 320, 390 and 1280 px. The shelf stayed mounted at the same coordinates on tab return and was absent for an unmatched title and chapter view. The owner accepted A3 on 2026-12-27 ICT.

## First publication ordering

[CI #221](https://github.com/Akai-Sin/NovelKioku/actions/runs/52073635190) verified 3e2200aa1e4d5267a10794d3fcc82e8205471fee. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52073635190/job/161013896213) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52073635190/job/161013896015) passed lint, typecheck, 183 tests, storage benchmark, audit with no known vulnerabilities, build and smoke including NEW_PUBLICATIONS_HOME_OK. No failures. Windows skipped three Linux database steps. Ubuntu skipped Windows setup and passed PostgreSQL rollback and isolated Supabase history, replay and access including FIRST_PUBLICATION_STABLE_OK.

After owner authorization, applied the account migration and verified the trigger, catalog function bodies and grants. The production alias serves the tested SHA in Singapore. Chrome at 320, 390 and 1280 px showed a single empty shelf state on reload, retained the heading and position on tab return, and navigated to /catalog and back. No public works were available. Populated ordering was verified with synthetic fixtures only. No test stories were published.

The owner accepted A1 on 2026-12-27 ICT based on the deployed history controls. Earlier physical-device and live-session evidence gaps remain tracked for operational readiness.

A2 replaces the home page's last-edited shelf with Truyện mới đăng. The full catalog keeps its previous order. At 320, 390 and 1280 px local Chrome showed a single stable content state on reload for both empty and synthetic populated shelves. Switching tabs retained the same heading element and position. The catalog link and return navigation worked. Synthetic tests do not establish real-device behavior.

## A1 verification

[CI #220](https://github.com/Akai-Sin/NovelKioku/actions/runs/52068968364) verified 656bdc1e417ca071fea527afddfc415916ad9e02. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52068968364/job/160999142093) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52068968364/job/160999142554) passed lint, typecheck, 181 tests, storage benchmark, audit with no known vulnerabilities, build and smoke. No failures. Windows skipped three Linux database steps. Ubuntu skipped Windows setup and passed PostgreSQL rollback, isolated Supabase history, replay and access including HISTORY_REMOVAL_ISOLATION_OK.

Verified the deployed account function body and role grants without calling it on real user data. Verified the production alias and SHA. Fresh Chrome sessions on the live site exercised guest sample history and mocked two-device administrator and reader responses, cancellation, retry, deletion, reload and selected-row stability at 320, 390 and 1280 px. No real account history was deleted. See [account rollback guidance](docs/policies/account-access.md#history-management).

[CI #219](https://github.com/Akai-Sin/NovelKioku/actions/runs/52068116248) failed on b26af9eaee13ce3c1a2f353ef5524e2487097e5f. Both jobs passed lint, typecheck, 181 tests, storage benchmark and audit with no known vulnerabilities. [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52068116248/job/160996387602) passed PostgreSQL and reached the isolated administrator check, which indexed an unrelated variable when comparing the untouched story. Windows setup, cache, build, smoke and setup cleanup skipped. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52068116248/job/160996387924) built and passed the new history browser checks but smoke rejected an opaque rgba color. Database steps and post-cache and setup cleanup skipped. Local Windows quality checks passed. Hold deployment for corrected assertion and opaque-color parsing with unchanged contrast thresholds. No progress credit.

## Product naming verification

[CI #218](https://github.com/Akai-Sin/NovelKioku/actions/runs/52065345198) verified 06ed0ccd4250ce69740cb484ff83591f792bcc69. Both platforms passed lint, typecheck, 179 tests including 52 documents and 806 references, benchmark, audit with no known vulnerabilities and build. [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52065345198/job/160987557366) passed PostgreSQL rollback, isolated Supabase history, replay, access and smoke, skipping Windows setup. [Windows first attempt](https://github.com/Akai-Sin/NovelKioku/actions/runs/52065345198/job/160987557153) failed smoke when the contrast helper rejected an opaque rgba color. The Linux database steps and post-build cache and setup cleanup were skipped. [Windows retry](https://github.com/Akai-Sin/NovelKioku/actions/runs/52065345198/job/160991590131) passed unchanged with Linux database steps excluded. Watch for recurrence. No deployment or progress change. A1 remains next when authorized.

## Roadmap verification

[CI #217](https://github.com/Akai-Sin/NovelKioku/actions/runs/52064673244) verified 35945c616629145559d3fb1c2b98c21a51278856. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52064673244/job/160985424377) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52064673244/job/160985424068) passed 179 tests each, including 52 documents and 805 internal references, plus lint, typecheck, storage benchmark, audit with no known vulnerabilities, build and smoke. No failures. Windows skipped the three Linux database steps. Ubuntu passed PostgreSQL baseline and rollback and skipped Windows setup and conditional isolated Supabase checks. No feature acceptance or deployment. Next is A1 when authorized.

## Desktop wordmark spacing

[CI #216](https://github.com/Akai-Sin/NovelKioku/actions/runs/52043915759) verified 58f69c1794c606e4b2952e9d254b17d8222d5b75. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52043915759/job/160918872061) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52043915759/job/160918872189) passed 179 tests each, lint, types, storage benchmarks, audit with no known vulnerabilities, build and smoke. No failures. Windows skipped the three Linux database steps. Ubuntu passed PostgreSQL rollback and skipped Windows setup and conditional Supabase.

Local and production Chrome checks at nine widths from 320 to 1280 px confirmed a 4 px increase above 740 px (1.9 to 5.9 px), unchanged mobile geometry, stable reloads and working Menu controls for guests and a simulated administrator. Physical Android and real signed-in sessions remain unverified. Next is owner visual review. Phase 12.2 remains open.

## Mobile brand spacing

[CI #215](https://github.com/Akai-Sin/NovelKioku/actions/runs/52041585677) verified 650b34b39f4f294b204cfe384712aa7a141fe0db. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52041585677/job/160911305153) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52041585677/job/160911304989) passed 179 tests each, lint, types, storage benchmarks, audit with no known vulnerabilities, build and smoke. No failures. Windows skipped the three Linux database steps. Ubuntu passed PostgreSQL rollback and skipped Windows setup and conditional Supabase.

Local and hosted Chrome verified guest and simulated administrator views before and after reload at 320, 360, 384, 390, 740, 741 and 1280 px. At 384 px the logo moved left 17.5 px and the wordmark 13.5 px, increasing the gap by 4 px. The menu retained a 44 px touch target and opened on tap. The menu glyph, search, account area, banner and desktop layout stayed in place. Physical Android and real signed-in sessions remain unverified.

## Header wordmark spacing

[CI #214](https://github.com/Akai-Sin/NovelKioku/actions/runs/52040120579) verified f1b9f44a099783fff6afec3b0b6f5c3ef4013791. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52040120579/job/160906634840) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52040120579/job/160906635017) passed 179 tests each, lint, types, storage benchmarks, audit with no known vulnerabilities, build and smoke. No failures. Windows skipped the three Linux database steps. Ubuntu passed PostgreSQL rollback and skipped Windows setup and conditional Supabase.

The final request moved the wordmark closer after centering the enlarged image. Local and hosted Chrome measured 1.9–2.75 CSS px between image and text at widths 320, 360, 390, 768 and 1280 px. The logo retains its vertical offset and 10% enlargement. Menu, search, guest button and banner geometry matched the previous deployment before and after reload. Physical Android remains unverified.

## Header logo sizing

[CI #213](https://github.com/Akai-Sin/NovelKioku/actions/runs/52039551204) verified [79d1d55](https://github.com/Akai-Sin/NovelKioku/commit/79d1d55982b2f3b3e9fca94ce62b239fcab248b1). [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52039551204/job/160904811627) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52039551204/job/160904811433) passed 179 tests each, lint, types, storage benchmarks, audit with no known vulnerabilities, build and smoke. No failures. Ubuntu passed PostgreSQL rollback and skipped Windows setup and conditional Supabase. Windows skipped the three Linux database steps. Local Chrome verified 10% enlargement and equal spacing across five widths. Deployment deferred to include the requested tighter wordmark spacing. Phase 12.2 remains open.

## Header logo alignment

[CI #212](https://github.com/Akai-Sin/NovelKioku/actions/runs/52004032852) verified 6f7a00bf25cad7e585d3ec410673796cc8c00240. [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52004032852/job/160790728026) and [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52004032852/job/160790728444) passed lint, type checks, 179 tests each, storage benchmarks, audit with no known vulnerabilities, build and smoke including cached logo reload. No failures. Windows skipped three Linux database steps. Ubuntu passed PostgreSQL baseline and rollback, skipped Windows setup and did not select isolated Supabase.

Compared with the live b356cd0 baseline, the local Chrome build moved only the catalog header image up 3 CSS pixels at 360, 390 and 1280 px. Text, menu and banner geometry remained stable after reload. After owner approval, Vercel served 6f7a00b on novelkioku.com in sin1. Chrome confirmed the same 3 px offset and unchanged text, menu and banner geometry on the live domain at all three widths before and after reload. Physical Android remains unverified.

## Pixel Midnight Memory

[CI #211](https://github.com/Akai-Sin/NovelKioku/actions/runs/52001245139) verified [b356cd0](https://github.com/Akai-Sin/NovelKioku/commit/b356cd0b4badeb6fb34e22c81613c615aa1f83ef).

[Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/52001245139/job/160781760095) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/52001245139/job/160781760667) passed lint, types, 179 tests each, storage benchmarks, audit with no known vulnerabilities, license inventory, build and smoke including logo and art reload checks. No failures. Ubuntu skipped Windows setup and passed PostgreSQL rollback and isolated Supabase history, replay and access. Windows skipped the three Linux database steps.

Chrome at 360 and 1280 px verified the catalog and preview logo, unchanged header geometry on reload, versioned PNG, Apple and ICO links. Both domains served matching PNG and ICO bytes. The README uses the same PNG. Hosted banner captures differed at a few pixels, but all three delivered sky assets matched the original files byte for byte, with unchanged banner styles, text and dimensions. Physical devices and third-party icon caches remain unverified. No phase credit.

## Merge verification

Owner approved [PR #1](https://github.com/Akai-Sin/NovelKioku/pull/1), merged as [8ff3488](https://github.com/Akai-Sin/NovelKioku/commit/8ff3488981c354309ece14854bd14b5e2d7e60ee).

[CI #210](https://github.com/Akai-Sin/NovelKioku/actions/runs/51993551857) verified the approved merge on main. [Windows](https://github.com/Akai-Sin/NovelKioku/actions/runs/51993551857/job/160757132990) and [Ubuntu](https://github.com/Akai-Sin/NovelKioku/actions/runs/51993551857/job/160757133308) passed lint, types, 179 tests each including 51 documents and 777 internal references, storage benchmark, license inventory, audit with no known vulnerabilities, build and smoke. No failures. Windows skipped the three Linux database steps. Ubuntu passed PostgreSQL baseline and rollback, skipped Windows setup and did not select isolated Supabase. No deployment or phase credit.

## Review evidence

| Run | Windows | Ubuntu |
| --- | --- | --- |
| [#209 pull request](https://github.com/Akai-Sin/NovelKioku/actions/runs/51989806725) | [Passed](https://github.com/Akai-Sin/NovelKioku/actions/runs/51989806725/job/160745176413) | [Passed](https://github.com/Akai-Sin/NovelKioku/actions/runs/51989806725/job/160745176278), isolated Supabase not selected |
| [#208 push](https://github.com/Akai-Sin/NovelKioku/actions/runs/51988510397) | [Passed](https://github.com/Akai-Sin/NovelKioku/actions/runs/51988510397/job/160741065336) | [Passed](https://github.com/Akai-Sin/NovelKioku/actions/runs/51988510397/job/160741065494), isolated Supabase history, replay and access passed |

Runs #208 and #209 tested [58724e2](https://github.com/Akai-Sin/NovelKioku/commit/58724e2e1e00a8be79967c9643ee276e4d43592f) before the status-only update. Each OS passed the frozen install, lint, types, 179 tests including 51 documents and 777 local references, storage benchmarks, license inventory, audit with no known vulnerabilities, build and smoke. No failures. Ubuntu passed PostgreSQL baseline and rollback and skipped Windows setup. Windows skipped the three Linux database steps. Neither run used the main-only build cache.

The repository-only handoff exercise located the current scope, rules, architecture, role policies, phase dependencies, evidence limits, approvals and next action. The archive retains all 207 earlier run IDs. No new product acceptance or deployment.

## Completed work

The owner accepted [Midnight Memory](docs/phases/12-release/phase-12-design-direction.md) after CI #153. Public reading, administrator publishing, reader accounts, private lists and synchronized reading are implemented. Automated tests and scoped hosted checks do not establish full operational acceptance.

## Historical A1 review

[12.1A.1](docs/phases/12-release/phase-12-feature-plan.md) adds confirmed single, selected and full history removal. Before this change /history linked to chapters without management. Chrome with synthetic guest and simulated account data exercised cancellation, retry, deletion, reload and two-device refresh. At 320, 390 and 1280 px, guest tab returns kept the selected row mounted at the same coordinates. No published story or real account was modified. Physical Android and live signed-in device pairs remain open. The owner accepted A1 on 2026-12-27 ICT.

## Pending work

- **Known issues.** Treat [health](src/lib/project.ts) as process liveness only. Repeat the hosted stage and pinned source checks after each authorized deployment. Emulation does not establish physical-device behavior. Account simulations do not verify live cross-device writes.
- **Blockers.** Hosted recovery, key custody and quota monitoring evidence remain necessary for release. Retain all earlier [security and recovery gates](docs/policies/security-overview.md).
- **Outstanding verification.** Physical Android, manual screen readers, real-device signed-in behavior and independent restoration of hosted metadata, keys and private objects.
- **Pending approvals.** B1 and the subsequent story layout deployment approvals were used. C1 deployment approval was used. C2 deployment approval was used. C3 deployment approval was used. C4 deployment approval was used. D account SQL and deployment approvals were used. E deployment approval was used. E accepted. F1 Google, account SQL and Vercel approvals used. Email delivery enabled and F2 and F3 deployment approvals used. No release or Phase 12.2 acceptance authorized.

## Next action

Complete outstanding reader, factor and live recovery checks without disrupting active accounts. Use a dedicated test account for any authorized live password reset. Keep those operational checks open after F1 owner acceptance. Verify the remaining 12.2 gates before seeking acceptance. Keep populated live checks open until matching public stories exist. Retain earlier device checks.

Verify the saved chapter indicator on published details on physical Android with authorized test data. Record device, browser, reload, navigation and accessibility evidence against the [UI checklist](TESTING.md#ui-comparison-before-and-after-a-change).

## Relevant documents

[Rules](AGENTS.md) · [Handoff](HANDOFF.md) · [Plan](ROADMAP.md) · [Release criteria](docs/phases/12-release/phase-12-production-release.md) · [Documentation map](docs/README.md)

## Historical records

[CI history and acceptance evidence through #207](docs/history/CI_HISTORY.md) includes original results, blockers, deployment records and the archived handoff. Consult [Actions](https://github.com/Akai-Sin/NovelKioku/actions) for run status and Git for current source.
