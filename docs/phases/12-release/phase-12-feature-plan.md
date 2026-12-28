# NovelKioku feature plan before Phase 12.2 acceptance

The owner approved these 14 features on 2026-12-27 ICT. Work proceeds from A through F. The [roadmap](../../../ROADMAP.md) retains its original weights. [Project status](../../../PROJECT_STATUS.md) records delivery and outstanding checks. Approval covers planning only. Implementation, production operations, manual deployments and release have separate authorization boundaries.

| Stage | Deliverables | Extension weight |
| --- | --- | ---: |
| 12.1A | History controls, newly published stories, related stories | 10% |
| 12.1B | Volume structure, chapter search | 20% |
| 12.1C | Batch import, duplicate review, publication preview, batch edits | 25% |
| 12.1D | New chapter notifications | 10% |
| 12.1E | TXT and EPUB export | 15% |
| 12.1F | Verified recovery email, device sessions, 2FA recovery codes | 20% |

Record evidence for each numbered feature. Count each stage once after its checks and owner acceptance. Existing partial behavior is a baseline for regression tests. Finish all six stages before accepting [12.2](phase-12-production-release.md). Freeze the release scope here unless the owner explicitly revises it.

## 12.1A — History and discovery

1. **A1 · Manage reading history.** Add management inside the existing Lịch sử đọc menu destination at /history. Confirm removal of one, selected or all stories. Clear their saved positions and Đang đọc entries while preserving favorites, collections and font size. Keep guest changes local and synchronize account changes across devices.
2. **A2 · Newly published stories.** Show Truyện mới đăng on the home page by first public publication time. Editing, reordering or republishing an existing work must not promote it as new. Place unverified historical entries after dated stories in descending story ID order. See the [publication policy](../../policies/member-publication.md#first-publication-order).
3. **A3 · Related stories.** At the end of story details, rank other public stories by shared administrator-entered genres. Preserve free-text genres. Hide the section if no matches exist.

**Acceptance.** Verify deletion after reload, stale-tab writes, reconnect and a second device. Preserve unrelated account and guest data. Test empty, hidden, withdrawn, edited and newly published works. No private title or cover may appear.

## 12.1B — Volumes and chapter search

1. **B1 · Volumes.** Support optional named groups such as Tập, Quyển, Volume, Arc or Phần. Create, rename, reorder and remove groups, move chapters across them and collapse or expand each group. Preserve chapters when removing a grouping. Keep existing ungrouped works readable.
2. **B2 · Find chapters.** Support chapter number, title, Vietnamese search without diacritics and volume filters in management and both reader chapter pickers. Keep the current chapter dot visible on its matching entry. On story details, show these filters only in the Mục lục dialog. Keep the full inline list below the synopsis. Use the existing title and volume list in memory, retain original numbers and require explicit selection before switching the chapter being edited.

**Acceptance.** Establish stable chapter and volume identity before batch edits. Legacy chapterKey uses title and content. B1 retains the numeric key as a stable ID on save. Verify compatibility with saved positions and numbered URLs when renaming, inserting or moving chapters. Test missing chapters without jumping to unrelated text. Review migration, rollback and legacy fixtures before changing storage.

## 12.1C — Editing and publication

1. **C1 · Batch addition.** Extend the existing TXT/EPUB append flow to multiple files, destination volume, insertion point and selective inclusion. Preserve existing chapters and manual private draft saving. [Batch addition](../../policies/member-publication.md#import-and-manual-drafts) preserves file order and keeps all imported content in the editor until an explicit save.
2. **C2 · Duplicate review.** Extend the [import check](../../../src/lib/split-chapters.ts) to report all title and body collisions within the selection and against existing chapters. Compare, skip or explicitly confirm replacement. Never overwrite automatically. Keep ambiguous replacements blocked and preserve the target chapter ID, order and volume.
3. **C3 · Preview before publishing.** Give only the owning administrator a reader-style preview of unsaved cover, metadata, genres, status, volumes, chapters and text. Keep preview out of public pages, searches, caches and notifications. The editor dialog in `story-preview.tsx` uses in-memory chapter selection and font size so previewing cannot advance reading history.
4. **C4 · Batch editing.** Select chapters, renumber, change title prefixes or suffixes, find and replace in titles and move across volumes. Show the complete change set and allow undo before saving. Number selected titles in story order from the chosen start. Preserve chapter IDs, body text and relative order within each destination volume. Review indirect position changes too. Keep changes in the authorized editor until manual save.

**Acceptance.** Exercise 1,000 and 10,000 synthetic chapters, partial selections, malformed files, conflicts, cancellation and interrupted saves. Verify exact chapter order, unchanged published content until confirmation, private drafts, recovery and saved reading positions. Follow the [publication policy](../../policies/member-publication.md).

## 12.1D — New chapter notifications

1. **D1 · In-site updates.** Follow favorites by default. Show a badge in Yêu thích, per-story new chapter counts and markers in chapter lists. Allow marking as seen and synchronize across devices. Use stable chapter identity and confirmed publication from B and C. No push or email delivery in this scope. Following starts with the current publication marked seen. Marking one story seen requires the same edition and list revision. See [account controls](../../policies/account-access.md#favorite-notifications).

**Acceptance.** Count each newly published chapter once. Exercise retries, edits, renames, moves, draft saves and withdrawals. Exclude private data. Keep seen state separate from reading position and verify account isolation.

## 12.1E — Portable exports

1. **E1 · TXT and EPUB.** Allow only the owning administrator to export an entire work, one volume or selected chapters. Offer metadata and a contents list where applicable. Preserve UTF-8 Vietnamese, chapter titles and volume order. EPUB supports embedded cover, formatting and navigable contents. TXT uses plain text. The [export control](../../policies/member-publication.md#owner-file-export) operates on the current saved edition, including private drafts.

**Acceptance.** Export large books in bounded chunks. Round-trip synthetic files through import and compare text, order, counts and supported metadata. Check denied access, interruption and cleanup. Exclude original-language text, private operational records, secrets and public download links.

## 12.1F — Account protection

1. **F1 · Email recovery and Google linking.** Keep username/password signup. Add optional email and verification status under Tài khoản, verify by code or link and reauthenticate before changes. Add Quên mật khẩu? at /login. Allow only a verified address for recovery, expire single-use links, revoke old sessions after reset and preserve any active second factor. Use the [approved recovery design](../../policies/account-access.md#email-recovery). Verify delivery, privacy and free capacity before activation. The owner also approved optional Google linking for readers and the administrator. Require reauthentication, unique binding, unlinking and existing TOTP. Never auto-register or merge accounts on an email match. Allow independent activation while the mail sender is unavailable. Show full addresses beside Thay đổi inside Email khôi phục and Tài khoản Google for both roles. Keep small removal controls below and put credentials and legacy guidance inside dialogs.
2. **F2 · Session management.** List device/browser, approximate last activity and current session. Revoke one session or all others. Preserve persistent sign-in for unaffected sessions. Both account panels use [private session selectors](../../policies/account-access.md#session-devices), a separate confirmation for remote sign-out and the existing local logout. Verify legacy labels, stale selections, isolation across users and roles, and revocation on the next request.
3. **F3 · 2FA recovery codes.** Start with accounts supporting Authenticator. Display or download codes at creation, show remaining count, protect stored verifiers without plaintext, consume each code once and invalidate the old set on regeneration. See [factor code storage](../../policies/account-access.md#factor-code-storage). The owner chose password and one code to remove a lost Authenticator, revoke sessions and retire the whole batch. Require fresh login, then manual enrollment and new codes.

**Acceptance.** Test reader and administrator paths separately in isolation. Cover unverified or replaced email, expired links, enumeration resistance, throttling, simultaneous redemption, second-factor enforcement and immediate revocation. Preserve existing identities, ownership and data. Follow [account access](../../policies/account-access.md). Unresolved free delivery or recovery constraints keep F open.

## Evidence and release

Apply the [UI rules](phase-12-design-direction.md#standing-interface-rules) and [test matrix](../../../TESTING.md) throughout. Record the tested commit, CI jobs, actual devices, skipped checks, open risks and next action per milestone. Use synthetic Vietnamese fixtures. No production writes follow from this plan.

After F, complete the [operational review](phase-12-production-release.md) including full regression, real devices, assistive technology, performance, authorization, independent recovery, rollback, custody, free capacity including email, licenses and corresponding source. Owner acceptance of 12.2 brings overall progress to 99%. Separately approved cutover, verification and official release under 12.3 bring it to 100%.
