# Midnight Memory — approved design direction

The owner approved this direction on 2026-12-14 ICT for [Phase 12.1](phase-12-production-release.md). It supersedes the single-page sidebar design reviewed in CI #151. The implementation still needs separate visual acceptance.

[Desktop concept at 1440 px](design/home-1440.png) · [Mobile concept at 390 px](design/home-390.png)

These synthetic mockups establish hierarchy and visual character. Sample titles, artwork and account states are illustrative.

## Home and navigation

- Keep the official NovelKioku icon and Midnight Memory colors. Use deep navy surfaces, restrained violet accents, legible Vietnamese typography and prominent covers. Keep development progress, scenarios and component tests outside the reading experience.
- Start the header with **Menu** opening **Thư viện** and **Đăng truyện**. The brand returns home. Give title search the center and **Đăng nhập** the right edge when signed out. On phones place full-width search below the compact header. Match titles with or without Vietnamese diacritics while preserving the original spelling.
- Center a wide, replaceable banner below the header. Use the supplied sky artwork on the home page. Serve local WebP variants at 800, 1280 and 2304 pixels wide. Keep both faces visible to the right and place the text near the bottom on narrow screens. The night lake remains available to previews. Keep banner changes independent of navigation and catalog layout.
- Show **Đọc tiếp** only for a signed-in reader with verified saved progress. Present newly added titles as a cover grid, then recent chapter updates. Aim for six columns on desktop, three on tablets and two on phones. Allow reflow for zoom and long titles.

## Destination contract

Each destination has a real URL with working reload, back and forward navigation. Prototype hashes are temporary. Numeric examples illustrate stable links without prescribing a database schema.

| Path | Reader experience |
| --- | --- |
| `/` | Home with search, banner and permitted shelves |
| `/library` | Thư viện with the reader’s own searchable catalog |
| `/import-novel` | Đăng truyện adds Vietnamese translations to the private library without publishing them |
| `/novel/1001` | Both cover and title open the same detail page with cover, title, synopsis, start or resume action and chapter list |
| `/novel/1001/chapter/1` | Dedicated reading view with comfortable line length, reading preferences and chapter navigation |
| `/novel/1001/studio` | Contextual editing for an authorized title with draft, conflict and recovery safeguards |
| `/login` | Sign-in destination with honest availability and session feedback |

## Delivery boundaries

Use local synthetic fixtures in isolated review. Keep the demo separate. A URL never grants access. Before returning any private title, cover, chapter, search result or progress, verify the session and ownership on the server. Keep signed-out and unauthorized views free of private data. Preserve existing provenance and license metadata. Never import Japanese originals or bilingual content.

This decision grants no new backend, authentication, cover storage, remote fetch, production route or deployment authority. Defer unsupported operations and show their actual availability. Preserve the existing architecture and recovery guarantees.

Start with the home page and navigation, then verify the cover-to-detail-to-reader journey and secondary destinations. Follow [TESTING.md](../TESTING.md) and obtain owner approval of the revised implementation before closing 12.1.
