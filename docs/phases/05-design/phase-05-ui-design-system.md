# Phase 05 — UI/UX & Design System

> **Accepted for development.** Synthetic presentation and accessibility. [Prior phase](../04-security/phase-04-security-encryption.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-05-closure-and-phase-061-opening--2026-12-13-ict) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md) Earlier runtime descriptions apply only to this isolated scope.

Opened 2026-12-13 ICT following Phase 04 isolated development acceptance. This phase is presentation-only using synthetic Vietnamese content. It does not authorize hosted private delivery, real data, provider changes, session activation, library CRUD or encryption redesign. Preserve the [security readiness matrix](../04-security/phase-04-readiness.md), AGENTS.md and all existing regression gates. Canonical progress is PROJECT_STATUS.md.

## Proposed execution checkpoints

Eight equally weighted checkpoints inside the existing 8% Phase 05 roadmap weight (1 percentage point each); credit only on verified acceptance.

| Step | Scope | Acceptance evidence |
| --- | --- | --- |
| 05.1 | Visual direction and semantic tokens | Owner-selected Midnight Memory palette, CSS token baseline on preview, contrast checks, both OS quality gates |
| 05.2 | Typography, spacing, responsive layout | Vietnamese diacritics and long text, 320 CSS px reflow, desktop/tablet/mobile layout and reading-width review |
| 05.3 | Reusable accessible components | Buttons, links, inputs, dialogs, badges, cards, navigation primitives; keyboard, focus and screen reader names, no new dependency without review |
| 05.4 | Application shell and navigation | Responsive library/reader/studio navigation prototypes; clear private/demo separation, keyboard and touch navigation |
| 05.5 | Library and reader presentation | Synthetic catalog, chapter list and reader layouts, empty/loading/error states and reading controls; no actual provider wiring |
| 05.6 | Translation Studio presentation | Vietnamese-only synthetic editor, revision/conflict/save states and recovery prompts; no actual persistence |
| 05.7 | Accessibility and UI regression | WCAG 2.2 AA target, keyboard, zoom/reflow, reduced motion, contrast, focus, responsive actual Chrome checks and manual assistive-technology review; no claim of compliance without evidence |
| 05.8 | Design system integration and final review | Document component usage, visual consistency, performance and tested states; both OS CI green, preserve security boundary; identify open implementation and release gates |

## Midnight Memory

Retain the originally selected identity, not a muted alternative. Dark, calm, reading-first, minimal visual noise. The approved core palette is applied via semantic CSS custom properties in globals.css; avoid scattered one-off hex values in components. Supporting control and status colors are proposed accessibility extensions rather than replacements for core identity.

| Token | Hex | Purpose |
| --- | --- | --- |
| background | #0F172A | Page |
| surface | #1E293B | Cards and elevated regions |
| border | #334155 | Decorative separators |
| primary | #818CF8 | Main action, links, focus |
| secondary | #A78BFA | Secondary accent |
| text | #E2E8F0 | Main text |
| muted | #94A3B8 | Supporting text |
| control-border | #64748B | Visible control outlines |
| success | #86EFAC | Success text |
| warning | #FCD34D | Warning text |
| danger | #FCA5A5 | Error text |
| gradient | #6366F1 → #A78BFA | Brand decoration, not essential text |

Computed WCAG relative-luminance ratios on background/surface respectively: text 14.48/11.87, muted 6.96/5.71, primary 5.98/4.90, secondary 6.56/5.38, control-border 3.75/3.07. Use #0F172A text on solid primary (5.98:1), not white. Decorative border is not the only focus or interactive boundary. Do not use hue alone to indicate locked, saving, conflict, error or success. Recheck actual contrast on composited/translucent states. [WCAG 2.2](https://www.w3.org/TR/WCAG22/) is the target; these ratios are calculations, not full accessibility certification.

## Presentation constraints

Use CSS/Tailwind and strict TSX, existing system-font fallback with Vietnamese support; no remote fonts, UI framework, analytics or animation package by default. Use a 4 px spacing foundation, minimum 44 px preferred touch targets, visible focus and semantic headings/landmarks. Plan reader line length around 60–75 characters, adjustable font size and line spacing, generous mobile margins, responsive content rather than desktop shrinkage. Preserve UTF-8 display and inert text rendering; no unsafe markup. Respect reduced motion, forced colors, zoom, touch and keyboard. Prefer CSS for visual styling; do not introduce inline scripts/styles requiring broader CSP exceptions. No private data in client fixtures, static assets, caches or build artifacts. No new public private-data routes.

Required synthetic states: locked, unlocking, unavailable, empty, loading, ready, saving, saved, conflict, stale session, failed and recovery-required. Label state honestly, preserve unsaved text only within approved future session/offline policy, never imply a fake action persisted. Library/Reader/Studio prototypes are presentation-only; functional capabilities remain in their roadmap phases.

## Immediate scope

05.1 adds token baseline, applies it to existing public preview, replaces stale preview progress with Phase 01–04 accepted at development scope and Phase 05 opened, and updates existing smoke assertions. Keep health endpoint contract, icon, route inventory, CSP and no-store unchanged. Add actual browser checks for applied colors and reflow at narrow/desktop sizes. Run normal CI; review 05.1 before acceptance. Do not start 05.2 until 05.1 evidence is reconciled. Follow AGENTS.md CLI handoff if hands-on browser or design validation is required.

## Phase 05.1 accepted; Phase 05.2 implementation

[CI 49009156545](https://github.com/Akai-Sin/NovelKioku/actions/runs/49009156545) confirms the visual token foundation and DOM smoke correction on both OSes. See PROJECT_STATUS.md for scope. Proposed responsive defaults: system UI font stack, rem-based 14/16/18/20 px equivalents, fluid 2–3.75rem title, 1.6 UI and 1.8 reading line heights, 4px-equivalent spacing scale, max 48rem shell and 65ch reading measure. The current public preview contains only a synthetic Vietnamese typography specimen, not a private reader route. Preserve user font preferences and wrap unbroken strings, use visible link focus and minimum 44px preferred touch height. Validate at 320/768/1440 CSS px and simulate doubled root font size with a long token. Actual browser zoom and screen-reader checks remain later review items. No remote fonts, inline production style, new dependencies or provider access. Await normal CI and review before 05.2 credit.

## Phase 05.2 accepted; Phase 05.3 implementation

[CI 49011734979](https://github.com/Akai-Sin/NovelKioku/actions/runs/49011734979) passes the responsive typography and security regression gates. 05.3 introduces presentation-only primitives in src/app/_ui: semantic sections, labeled text fields, native buttons, explicit text badges and links. A synthetic client specimen exercises a native modal dialog and local-only text clearing. Prefer the native modal for browser-managed inert background and focus behavior; provide a visible close action and Escape, check focus return. These are reusable building blocks, not actual library, authentication or persistence. Only fixed trusted link destinations in the preview; later dynamic URL handling needs validation. No dependency additions. Review actual Chrome keyboard, input, contrast and reflow evidence before accepting; manual assistive technology testing remains 05.7.

## Phase 05.3 accepted; Phase 05.4 implementation

[CI 49012436266](https://github.com/Akai-Sin/NovelKioku/actions/runs/49012436266) passes the reusable component checks and earlier regression gates. 05.4 adds a presentation-only workspace with one native navigation landmark and named, focusable in-document destinations for Library, Reader and Translation Studio. Proposed desktop breakpoint 64rem, outer shell 76rem, details 48rem and reading width 65ch; narrow navigation stays above content, desktop navigation sits beside content. The three areas are labeled placeholders, not private routes or a functioning archive. Preserve explicit demo/locked-real-data label; no login, provider fetch, persistence or unapproved routes. Review keyboard navigation, target focus, touch links and actual browser layout before acceptance. Actual browser zoom and AT review remain 05.7.

## Phase 05.4 accepted; Phase 05.5 implementation

[CI 49013001843](https://github.com/Akai-Sin/NovelKioku/actions/runs/49013001843) confirms the workspace layout and navigation. 05.5 adds synthetic Vietnamese catalog search, chapter lists, local reader chapter navigation, text size and line spacing and selectable ready/empty/loading/error specimens. All text is original dummy text; local state is ephemeral. No real storage or imports, no remote calls. Keep existing demo lock notice and UI regression. Validate before 05.5 acceptance. Production demo may be updated only for the verified commit within the user's authorized scope; do not infer permission for private data. See PROJECT_STATUS.md for actual Vercel deployment and staging evidence.

## Phase 05.5 accepted; Phase 05.6 implementation

CI 49013849472 verified the synthetic Library/Reader interface and full isolated backend regression; subsequent CI 49014487715 verified the favicon fix and presentation regression (full Supabase gate skipped by change selection). The new Vietnamese-only Studio specimen uses a bounded in-memory draft, fixed sample revisions, local save simulation, explicit draft replacement and blocked-state/recovery prompts. No backend, storage, actual login, automatic translation, or original Japanese content. User actions do not publish revisions. 12000 UTF-16 code units is a specimen limit only. Desktop history/editor layout at 80rem and stacked narrow layout are proposed defaults. Require actual Chrome state, text safety and reflow evidence before 05.6 credit. Manual assistive-technology review and actual zoom remain 05.7.

## Phase 05.7

Require ACCESSIBILITY_UI_OK alongside existing Chrome markers. Follow the [accessibility matrix and manual steps](phase-05-accessibility.md) for actual browser zoom and screen-reader review. Media emulation and DOM assertions alone cannot establish assistive technology results or full WCAG conformance.

## Phase 05.7 accepted; Phase 05.8 final integration

[CI 49019152281](https://github.com/Akai-Sin/NovelKioku/actions/runs/49019152281) and [manual review](phase-05-accessibility.md) establish scoped accessibility evidence. [Component usage and integration guide](phase-05-component-guide.md) describes the implemented system, tested states, reproducible static asset measurement and remaining gates. 05.8 pending normal full CI review; 7/8 accepted, 41% weighted overall. No new real feature or production readiness claim.

## Phase 05 acceptance

[CI 49020206833](https://github.com/Akai-Sin/NovelKioku/actions/runs/49020206833) passed both OS quality gates and full isolated integration, including DESIGN_SYSTEM_INTEGRATION_OK. The component guide records the raw asset baseline and limitations. Accept 8/8 at synthetic presentation scope; 42% overall. Continue [Phase 06](../06-library/phase-06-novel-library.md); visual design remains iterative and actual features/hosted readiness remain gated.


## Final UI/UX Polish before release

The owner approved a dedicated [Phase 12.1 checkpoint](../12-release/phase-12-production-release.md#121--final-uiux-polish) for cohesive final visual refinement. Follow the [approved page layouts and navigation](../12-release/phase-12-design-direction.md) for 12.1. Keep the original Midnight Memory tokens, official icon, privacy and functional boundaries. Require owner visual review and actual responsive, accessibility, performance and security regression evidence; do not reopen Phase 05 acceptance, change phase weights or authorize production. Phase 12.1 is now open for implementation and isolated review. See the [earlier review candidate](../12-release/phase-12-production-release.md#121-review-candidate).
