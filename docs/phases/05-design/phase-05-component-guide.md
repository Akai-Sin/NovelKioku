# Midnight Memory — component usage and final integration review

> **Accepted for development.** Synthetic presentation and accessibility. [Related scope](phase-05-ui-design-system.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-05-closure-and-phase-061-opening--2026-12-13-ict) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md) Earlier runtime descriptions apply only to this isolated scope.

Phase 05.8, development scope only. Canonical evidence: PROJECT_STATUS.md; [design tokens and phase plan](phase-05-ui-design-system.md); [accessibility observations and reproduction](phase-05-accessibility.md). This guide describes the existing implementation, not a private library or a full WCAG certification.

## Reuse contracts

| Building block | Location | Usage and constraints |
| --- | --- | --- |
| Semantic tokens, typography, shell | src/app/globals.css | Use nk-* semantic classes and variables. Keep approved core colors, rem type scale, 65ch reader measure, flexible layouts and visible focus. Prefer 44px controls. Decorative borders alone do not identify controls. |
| Panel | src/app/_ui/primitives.tsx | Unique stable id, named section and focusable h2; use for top-level preview detail sections. Module areas use their own h3 hierarchy. |
| Badge | same | neutral/success/warning/danger, pair color with explicit text; static badge is not a live announcement. |
| Button | same | Native type=button, primary/secondary, disabled, optional unique id for deliberate focus. Do not add submit semantics to this primitive. |
| TextField | same | Explicit id, label, stable description, controlled value and maxLength 120; this is a short-text specimen, not a generic production validation rule. |
| UiLink | same | Native anchors with approved static destinations; validate dynamic URLs before future use. |
| Native modal specimen | component-preview.tsx | showModal/close, named dialog and description, two enabled closing actions, Escape and focus return. Current focus wrapping is specific to the two-button specimen; generalize and retest if adding controls. |
| Workspace | workspace-preview.tsx | Three named focusable areas, native anchor navigation, skip link in page.tsx; top navigation on narrow screens, side navigation from 64rem. |
| Library and Reader | library-reader-preview.tsx | Local synthetic search/catalog, chapter selection, reader typography and chapter controls; preserve labels and intentional focus on chapter changes/state reset. |
| Studio | studio-preview.tsx | Vietnamese-only in-memory draft, preview, fixed revision specimens, explicit replacement, save simulation and error/status announcements. Keep stable descriptions and focus transitions. No translation API or Japanese source persistence. |

Keep a single H1, unique DOM IDs, valid label/description targets, text labels for statuses and native keyboard semantics. Only the interactive specimens are client components; do not import server adapters or credentials into UI. Avoid new frameworks, remote fonts, inline HTML or relaxed CSP. Use actual HTML text, not unsafe markup. Reuse styles before extending them; review contrast and reflow after any change.

## States and evidence

| State family | Current evidence | Future responsibility |
| --- | --- | --- |
| Library/Reader ready, empty, loading, error | LIBRARY_READER_PREVIEW_OK | Real catalog, authorization, bounded metadata query, actual reader data and progress belong to Phases 06–07. |
| Studio ready, dirty, blank, saving, saved, locked, unlocking, unavailable, conflict, stale, failed, recovery | TRANSLATION_STUDIO_PREVIEW_OK; ACCESSIBILITY_UI_OK | Phase 08 implements authorized draft/version/publish workflow. Demo save only updates memory; never treat these states as security or recovery implementations. |
| Typography, shell, primitives | Prior named markers and ACCESSIBILITY_UI_OK | Retest actual UI when moving from synthetic preview to private routes. |
| Contrast, keyboard, zoom and assistive technology | CI 49019152281, manual review in phase-05-accessibility.md | Speech Viewer verified generated speech text, not audio/pronunciation. Real device/other AT and full product conformance not established. |

## Final integration checks

Record DESIGN_SYSTEM_INTEGRATION_OK in Chrome on both OSes: approved semantic palette, Vietnamese document language, unique IDs, exactly one H1, expected workspace destinations and valid ID references. Preserve all earlier UI and security regression, actual manual evidence at 7ffddc9, and existing full disposable Supabase gate at closure. New implementation changes affecting the manual review must be retested. Current finalization changes only update the verified progress snapshot and add documentation/regression checks, not the component interaction design.

Record DESIGN_SYSTEM_ASSET_BASELINE from the production build on both OSes: total raw JavaScript/CSS files and bytes in .next/static. This includes all public static JS/CSS artifacts, not necessarily the assets requested by one visit. No compressed transfer, LCP/INP/CLS or device latency claim. Compare future changes with the recorded baseline, investigate growth, set measured performance budgets in Phase 11; do not invent a pass threshold now. Existing benchmark concerns storage/encryption, not frontend speed.

Review the named checkpoints against actual CI and manual evidence; keep 05.8 pending until successful normal CI, including full Ubuntu integration. Then Phase 05 is complete at synthetic presentation scope (42% weighted overall, five of twelve phases), not a production release. Phase 06 must begin with a scoped catalog/authorization design and the existing readiness matrix. No actual private route, database/credential change, real data, automatic translation or paid upgrade authorized here. Maintain corresponding source availability, existing favicon and demo labels. A separate deployed commit is recorded in PROJECT_STATUS.md, even if main later advances.

## Verified baseline — CI 49020206833

| OS | JS files | JS bytes | CSS files | CSS bytes | Total bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Windows | 10 | 599895 | 1 | 18888 | 618783 |
| Ubuntu | 10 | 599961 | 1 | 18888 | 618849 |

Both passed DESIGN_SYSTEM_INTEGRATION_OK and all prior gates, including full isolated Ubuntu integration. Accept 05.8 at synthetic presentation scope. These raw bytes are not page transfer or frontend latency. No actual UI change since the manual accessibility review except progress text. See PROJECT_STATUS.md.

## Phase 12.1 presentation

Use semantic anchors for same-page workspace navigation and aria-current for the active location. Preserve visible keyboard focus. Only synthetic cards use the two local night scenes. Private covers remain CSS initials. Express Studio states through text as well as color. Keep private selectors in isolated stylesheets and honor reduced motion.
