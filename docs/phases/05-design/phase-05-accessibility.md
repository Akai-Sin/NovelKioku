# Phase 05.7 — Midnight Memory accessibility and UI evidence

> **Accepted for development.** Synthetic presentation and accessibility. [Related scope](phase-05-ui-design-system.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-05-closure-and-phase-061-opening--2026-12-13-ict) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md) Earlier runtime descriptions apply only to this isolated scope.

Scope is the synthetic Vietnamese development preview at / on 2026-12-13 ICT. Target [WCAG 2.2 A and AA](https://www.w3.org/TR/WCAG22/). This is a scoped review. It does not certify the full product, other assistive technologies or any hosted release. See [CI evidence](../../history/CI_HISTORY.md#phase-057--accessibility-results).

## Criterion and observation matrix

| Area | Relevant criteria | Method and result |
| --- | --- | --- |
| Header, navigation and footer | 1.1.1, 1.3.1–2, 2.4.1–4, 2.4.6–7, 2.4.11, 3.1.1–2 | Decorative icon has empty alt. Vietnamese document and named main, English preview label and feature subtitles. First Tab exposes a skip link to the library. Named workspace navigation leads to three focusable regions. Section links focus their headings. The source and license stay reachable. NVDA reported the main, workspace, navigation with three items and H1–H4 order. |
| Library | 1.3.1, 2.1.1, 2.4.3, 3.2.2, 4.1.2–3 | Named state selector, search label and description. NVDA announced zero and two results as the query changed. Selection updates a named chapter group. Empty, loading and error simulations share a persistent status. Reset returns focus to the selector rather than a removed button. |
| Reader | 1.4.4, 1.4.10, 2.4.3, 4.1.2 | Large type and relaxed leading toggles, both chapter boundaries and empty/loading/error return checked. NVDA identified unavailable previous control and announced the new chapter heading after Next. Focus moves to the new heading. No saved reading progress. |
| Translation Studio | 2.1.1, 2.4.3, 3.3.1–3, 4.1.2–3 | Unchanged, edited, blank, saving, completed, locked, unlocking, unavailable, conflict, expired, failed and recovery states. Read-only and disabled semantics, retained draft, revision replacement, immutable history, long combining text and inert markup. Save moves focus to completion, then back to the editor. Resume and replacement focus the editor. Whitespace prevents save and sets invalid with a corrective message. NVDA exposed repeated live messages and changing count descriptions. A single status and stable description produced one blank, saving and saved message each on retest. |
| Progress and reading sample | 1.3.1–2, 1.4.3–4, 1.4.10, 1.4.12 | Visible definition list and headings checked, including the 6/8 snapshot at build time. Reader text, Vietnamese diacritics, combining marks and unbroken text reflow. No horizontal document scroll at 320, 768 or 1440 CSS px. |
| Component sample and dialog | 2.1.1–2, 2.4.3, 2.4.7, 2.4.11, 2.5.8, 4.1.2 | Labels, help, disabled and clear behavior. Clear focuses the input. Native modal with title, description, two closing actions and Escape. Chrome previously moved focus to browser chrome at the ends. Explicit wrapping verified in both directions with NVDA and automated checks. Escape returned to opener. [WAI modal pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). |
| Visual controls and states | 1.4.1, 1.4.3, 1.4.11, 2.4.7, 2.5.8 | Minimum computed foreground ratio 4.904:1 across sampled normal and hovered views, control border 3.074:1 against surrounding fill, sampled focus outlines 5.985:1 and 4.904:1. Opaque ancestor backgrounds resolved in Chrome. Text badges supplement color. Tab traversal checks visible outline, hit-testing, height at least 44 px and width at least 24 px. Forced colors and reduced motion emulated in Chrome, visible focus and no running animations. No claim of physical touchscreen or system-wide high contrast testing. |
| Privacy and regression | Demo boundaries | No interaction traffic beyond the exact local icon GET in the keyboard drill. No page cookies, local/session storage, IndexedDB databases or Cache Storage entries observed. Reload restored the sample. Existing CSP, icon, public route, source link, provider and chunk tests retained. |

## Local browser and assistive technology procedure

Windows 10 Pro 22H2 build 19045, Chrome 159.0.8154.59, NVDA 2026.3.2 portable from [NV Access](https://www.nvaccess.org/download/), valid NV Access Limited Authenticode signature. Isolated Chrome against the local production build. No browser extension or new project dependency. The machine had no active audio output. The manual review used actual NVDA [Speech Viewer](https://download.nvaccess.org/releases/stable/documentation/en/userGuide.html#SpeechViewer) with the silent synthesizer. It verified generated speech text and navigation. Audio, Vietnamese pronunciation and voice switching remain untested.

1. Run pnpm build and pnpm start. Open / in a clean profile. With NVDA in browse mode use Ctrl+Home, D, 2, 3, 4, E, C and B for landmarks, headings, edits, combos and buttons. Compare reading order with the screen. Tab through controls and verify skip destination, chapter switch, unavailable boundaries, search counts and reset.
2. In Studio choose the last scenario with End. Listen or inspect Speech Viewer for the recovery instruction, read-only edit and resume button. Resume, select all in the editor, erase text, then type one synthetic character. Tab and Enter to save and complete. Verify the same draft and status once per action. Test all blocked states using the [existing smoke](../../../tests/support/browser-security.ts).
3. From the title input Tab to the modal opener. Enter, Shift+Tab from the first button, Tab from the last and Escape. Check names, description and return. Repeat in the narrow layout.
4. Actual Chrome page zoom was set in disposable profiles using the native partition.default_zoom_level preference with x equal to log(factor)/log(1.2). Playwright viewport was null and the outer window stayed 1296 by 960. No device scale override, pinch emulation or CSS zoom. Confirmed effective viewport, DPR, visual viewport scale and document width below. Reproduce interactively via Chrome zoom menu from a 1280 px content width. Toggle Reader controls, edit combining Vietnamese text, apply [text spacing](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html) and open the dialog. [Reflow guidance](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html).

| Zoom | CSS viewport | DPR | Visual scale | Document width |
| --- | --- | --- | --- | --- |
| 100% | 1280 × 865 | 1 | 1 | 1280 |
| 200% | 640 × 432 | 2 | 1 | 640 |
| 400% | 320 × 216 | 4 | 1 | 320 |

At 400% the 270 px dialog content scrolled vertically within 182 px and the second action stayed reachable. Spacing overrides were 1.5 line height, 2em paragraph spacing, 0.12em letter spacing and 0.16em word spacing. [Automated regression](../../../tests/support/accessibility.ts) checks responsive widths and media emulation separately from manual AT and native zoom. Repeat manual checks after relevant changes. No real translations, live provider interaction or automatic translation integration.

## Phase 12.1 review

See the [current browser checks](../../../TESTING.md) and [evidence](../../../PROJECT_STATUS.md). Recheck Vietnamese diacritics, chapter focus, mobile anchor clearance, text enlargement, exact conflict retention and read-only comparison. Historical manual results do not certify the refined interface.
