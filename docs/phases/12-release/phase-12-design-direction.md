# Midnight Memory — approved design direction

> **Approved interface.** Owner acceptance of 12.1 only. Operational readiness and release remain open. [Related scope](phase-12-production-release.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-121-accepted--2026-12-14-ict) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md)

The owner approved this direction on 2026-12-14 ICT for [Phase 12.1](phase-12-production-release.md). It supersedes the single-page sidebar design reviewed in CI #151. The owner accepted Phase 12.1 after [CI #153](https://github.com/Akai-Sin/NovelKioku/actions/runs/49328609799). The decisions below include subsequent refinements.

[Desktop concept at 1440 px](../../design/home-1440.png) · [Mobile concept at 390 px](../../design/home-390.png)

These synthetic mockups establish hierarchy and visual character. Sample titles, artwork and account states are illustrative.

## Standing interface rules

In the shared chapter editor, label the body Nội dung and pair it with a Cỡ chữ selector. Match the visible selector height to one line of its label while retaining the larger touch label. Keep the size local to the browser, independent of reading and preview preferences. Keep the text area height stable on size changes and preserve the Vietnamese-only validation.

Use plain 3:4 cover art with four equal 12 px rounded corners for the catalog, detail, recent items and editor previews. Preserve the reserved size and focus indicator. Do not overlay a spine or fold on either sample art or uploaded covers.

In both account views show only the full address (or a dash when unavailable) next to Thay đổi in each expanded email or Google row. Keep the small removal action below when applicable. Put changes, verification and password confirmation inside dialogs. Preserve typed input during tab switches and clear fields on dismissal.

On story details, mark the validated resume chapter with a small dot beside its number. Reserve space across reloads and show no dot for an unread story.

Show Đang đọc below the banner only for available books with unfinished positions. Use one compact card per book, latest read first, linking directly to its saved chapter. Keep legacy undated positions after dated ones. Reopening updates recency even without scrolling. Preserve existing anchors when only the screen geometry changes. Reserve the guest row before hydration and render the signed-in row from the private snapshot. Keep the strip horizontally navigable with touch, keyboard and arrow controls.

For both reader and administrator sessions, use the private account snapshot for chapter size and one anchor per public or sample book, with no copying to or from guest storage. Apply it in the initial document and on foreground refresh. Preserve the mounted reader, scroll and controls on unchanged responses. See [account sync](../../policies/account-access.md#reader-sync).

For guests, keep one reading position per public or sample book in this browser. Show Đọc tiếp with the saved chapter beside Đọc từ đầu. The latter restarts at the top of chapter one. Save only numeric location and layout metadata plus a chapter fingerprint in local storage. Retain the visible text anchor across reflow, restore before showing a saved chapter and never reset on a tab switch. Match unchanged chapters after reordering and omit ambiguous or obsolete resume links. This device-local feature is separate from private account progress.

Show each collection name and count at /collection. Open its own /collection/<name> page after confirmed creation from either the list or a story. Keep management and all saved stories for that collection together on its page. Preserve account isolation on direct loads and history navigation.

For public and sample chapters, use one Cỡ chữ selector from 14 to 40 px in 1 px steps. Start at 21 px with proportional line height. For guests, remember an explicit selection across all books in the same browser with a 400-day first-party cookie containing only the size. Apply it in the initial HTML and on local navigation. Use URL sizes as a fallback when there is no saved preference. At viewport widths up to 580 CSS px, use a 20 px chapter number and 28 px title. Above 580 px, use a 24 px number and 32 px title. Keep the same typeface and weight for both. Center Chương N without a total above the centered chapter title, between Chương trước and Chương sau. Reserve both side columns even when a link is absent. Make the centered number a button opening a chapter list with the current chapter marked, plus a number or title filter for longer lists. Center a Danh sách chương button between the previous and next links at the end of each chapter. Keep its position when either link is absent and open the same dialog as the chapter number. Preserve the reading position on dismissal and keep the font size when navigating. Keep the back link, size controls and chapter body left-aligned. Keep the selector compact beside its label, with a 44 px label target. Accept legacy large links at 26 px and ignore legacy spacing.

Show the actual chapter count without a fixed ceiling. Split large transfers transparently and avoid a quadratic option list when ordering long works. Keep chapter ordering in a dialog that preserves the active chapter, tentative order and unsaved text on tab return. Keep chapter removal beside the chapter selector. Confirm the number and title, preserve the editor and allow undo before saving. Keep permanent deletion separate from saving in the saved story editor. Show the stored title, explicit typed confirmation and a cancel button. Resume interrupted removals from the owner library.

Use the saved story cover in a fixed 3:4 frame on shelves, detail and editor views. Include artwork with the initial data, keep previews mounted across tab changes and use generated art only for stories without a custom cover.

For each new or changed view, identify the closest existing NovelKioku flow. Compare its initial frame, transitions and settled state before and after the change. Follow the latest explicit owner decision where an older mockup or historical note differs. Use the [regression checklist](../../../TESTING.md#ui-comparison-before-and-after-a-change).

| Area | Behavior to preserve |
| --- | --- |
| Shared layout | Reuse the Midnight Memory palette, typography, spacing, controls and mobile reflow. Keep the header, content and footer stable during reloads. |
| Navigation | Show locally available content immediately. Preserve real URLs, Back, Forward and unsaved draft protection. Never flash a login form, a loading line, guest content or a false empty state during a transition. Keep genuine errors and save feedback visible. |
| Account | Use **Đăng nhập** for the guest action and the login heading. Keep the two labelled fields, password toggle, submit and home link. Offer **Tạo tài khoản** for readers. Omit the three removed notes about session persistence, username format and password length. Preserve validation and persistent sign-in under the [account policy](../../policies/account-access.md). |
| Menu | Order links as **Thư viện**, **Đăng truyện** (administrator only), **Yêu thích** (/favorite), **Bộ sưu tập** (/collection), **Lịch sử đọc** (/history). Use **Đang tiến hành** in place of the legacy ongoing label. Show the saved circular avatar on return and update it on save. Keep the profile form and drafts mounted on tab return while rechecking access. Show keyboard focus on the round portrait without a rectangular outline after tapping. Show the saved display name to the left of the avatar, truncate long names on narrow screens and retain the full accessible name. Use the display initial without an image. Its menu opens **Tài khoản** followed by **Cài đặt**. Only a verified administrator sees **Đăng truyện**, including on Android. A display hint alone cannot enable private controls. |
| Library | Render the verified saved count, matching books or genuine empty state, and **Truyện của tôi** together on direct reload. Avoid a heading-only intermediate frame for a valid session. Never display private content before verification or after denial. |
| Images | Reserve dimensions, use versioned local assets for public artwork and prioritize the visible logo. On ordinary warm reloads the logo, banner and visible covers must stay in place without blinking. Keep private data out of public caches. |

## Home and navigation

- Use the owner-supplied Pixel Midnight Memory artwork for the [NovelKioku icon](../../../public/icon.png), header, preview and favicon. Keep the sky banner and Midnight Memory colors unchanged. Earlier concept screenshots retain the previous logo. Use deep navy surfaces, restrained violet accents, legible Vietnamese typography and prominent covers. Keep development progress, scenarios and component tests outside the reading experience.
- Start the header with **Menu** and follow the access rules above. The brand returns home. Give title and writer search with optional genre, status and sorting controls the center and **Đăng nhập** the right edge when signed out. On phones place full-width search below the compact header. Match titles with or without Vietnamese diacritics while preserving the original spelling.
- Center a wide, replaceable banner below the header. Use the supplied sky artwork on the home page. Set **NovelKioku** in an ice-blue to lavender gradient (#cef3ff, #bbcaff, #e5ceff) with a readable solid fallback. Set **Novel for memories.** in solid peach (#ffe3d6). Serve local WebP variants at 800, 1280 and 2304 pixels wide. Keep both faces visible to the right and place the text near the bottom on narrow screens. The night lake remains available to previews. Keep banner changes independent of navigation and catalog layout.
- Show **Đọc tiếp** only for a signed-in reader with verified saved progress. Present newly added titles as a cover grid, then recent chapter updates. Aim for six columns on desktop, three on tablets and two on phones. Allow reflow for zoom and long titles.

## Destination contract

Each destination has a real URL with working reload, back and forward navigation. Prototype hashes are temporary. Numeric examples illustrate stable links without prescribing a database schema.

| Path | Reader experience |
| --- | --- |
| `/` | Home with search, banner and permitted shelves |
| `/library` | Public samples for guests and the verified administrator’s saved shelf and managed stories after sign-in |
| `/import-novel` | Only the administrator can classify a story, preview TXT/EPUB, publish Vietnamese translations or manually save a private draft |
| `/import-novel/draft` | Show only verified owned private stories, including hidden works, after a successful draft save or direct visit |
| `/novel/1001` | Both cover and title open the same detail page with cover, title, synopsis, start or resume action and chapter list |
| `/novel/1001/chapter/1` | Dedicated reading view with comfortable line length, reading preferences and chapter navigation |
| `/novel/1001/studio` | Contextual editing for an authorized title with draft, conflict and recovery safeguards |
| `/login` | Require Authenticator when enabled and return home on successful sign-in |
| `/account` | Circular avatar, immutable login identifier, editable display name, change password, Authenticator, library link and logout |
| `/setting` | Reserved for future settings |

## Delivery boundaries

Use local synthetic fixtures in isolated review. Keep the demo separate. A URL never grants access. Before returning any private title, cover, chapter, search result or progress, verify the session and ownership on the server. Keep signed-out and unauthorized views free of private data. Preserve existing provenance and license metadata. Never import Japanese originals or bilingual content.

This decision grants no new backend, authentication, cover storage, remote fetch, production route or deployment authority. Defer unsupported operations and show their actual availability. Preserve the existing architecture and recovery guarantees.

Preserve the accepted cover-to-detail-to-reader journey and verify affected secondary destinations on every revision.

## History controls

Keep the /history title and existing chapter links stable. Quản lý reveals selection controls. Confirm destructive actions in a modal with Hủy first. Retain the list and selection while waiting for a response, on error and across tab switches. Apply [history checks](../../../TESTING.md#history-management).

## Newly published stories

Use Truyện mới đăng between Đang đọc and Truyện mẫu on the home page. Show up to six public works and keep Xem tất cả linked to /catalog. Render from the same server catalog as the other shelves. Keep the list mounted on focus and tab return. Distinguish an empty catalog from a failed request and never show an intermediate loading message.

## Related stories

Place Truyện cùng thể loại after the chapter list on story details only. Reuse the home shelf grid, public thumbnails and story links. Rank up to six other public works by count of distinct shared genres, then by first publication and descending story ID. Use existing genre normalization and preserve Vietnamese diacritics. Render directly from the catalog snapshot. Omit the heading and grid when no matches exist, including unclassified samples. No loading placeholder or focus-triggered refetch.

## Story detail actions and volumes

On phones, center the cover above the full-width title, genre chips, available author and status. Pair controls in reading order with touch targets of at least 44 px. Keep the desktop cover beside the metadata and actions. For both layouts, place a full-width Tóm tắt section after actions and before chapters. Omit blank summaries and offer Xem thêm and Thu gọn only for long summaries. Render the same preview before and after hydration. Render populated volume sections expanded on initial load, preserve toggles on tab return and retain continuous numbering, the current chapter dot and quick navigation. Ungrouped works retain the flat list. Place Mục lục after Bộ sưu tập on sample and published detail pages, replacing the sample Studio link. Show chapter search and volume filters inside the dialog only. Keep the inline list, its open volumes and saved chapter marker independent of dialog filtering.

Inside the administrator editor, keep the form mounted behind Xem trước riêng tư. Reuse the story layout and reader controls with local chapter navigation. Preserve the selected preview chapter and scroll position on tab return. Closing restores focus to Xem trước.

### Batch chapter editing

Keep Sửa hàng loạt beside the chapter controls. Keep the editor mounted while selecting or comparing changes. Preserve filters, selection and comparison position on tab return. Page through all affected chapters, including moves of unselected rows. Return to the same chapter on apply and restore the original selection on undo.

### Favorite notifications

Show a count beside Yêu thích in the menu only when new chapters exist. Keep per-story Đánh dấu đã xem controls separate from the reading link and removal action. Show Mới beside matching titles in the inline index, Mục lục and the reader dialog. Preserve the reading dot, focus, search and scroll on unchanged tab returns. Use private server state at first render and refresh in place without an intermediate empty or loading state.

### Owner export

Show Xuất truyện only in an owned, saved story editor. Disable export during import, pending saves and unsaved edits. Offer format, scope, metadata, contents and an optional EPUB cover when available. Keep the editor mounted behind the dialog. Preserve chapter selection across filters, pages and tab returns. Keep the action label stable during generation. Restore focus on dismissal.
