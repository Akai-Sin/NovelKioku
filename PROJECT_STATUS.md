# NovelKioku — Project status

## Current status

| Field | Evidence |
| --- | --- |
| Last verified update | 2026-12-27 ICT · Documentation workflow verified. |
| Current phase | 12.2 operational readiness. Phase 12.3 cutover and release remains pending. |
| Verified progress | 98% weighted. Phases 01–11 accepted at their documented scopes. Only 12.1 of the three release checkpoints has owner acceptance. |
| Current development baseline | [main](https://github.com/Akai-Sin/NovelKioku/tree/main), strict TypeScript and pnpm, PostgreSQL 17.12. See the runtime pins and [architecture](ARCHITECTURE.md). No official release. |
| Latest verified commit | [d54fbd3](https://github.com/Akai-Sin/NovelKioku/commit/d54fbd38670ec46047f9df8bdb388581b0eb4cdb) · engineering workflow. Verify branch HEAD separately. |
| Latest CI results | [#207](https://github.com/Akai-Sin/NovelKioku/actions/runs/51982007084) · Windows and Ubuntu each passed 178 tests, lint, types, benchmark, audit, build and smoke. No known audit findings. Ubuntu passed PostgreSQL rollback and skipped Windows setup and conditional Supabase. Windows skipped three Linux database steps. |
| Deployment status | Last recorded [#206](https://github.com/Akai-Sin/NovelKioku/actions/runs/49965718313) build [ba8dc34](https://github.com/Akai-Sin/NovelKioku/commit/ba8dc340d8c6f1e5d5b93e5f10afec63f6edbec8) on novelkioku.com in Singapore. Chrome verified sample chapter markers on narrow and desktop layouts. No new production verification in this documentation review. |

## Completed work

The owner accepted [Midnight Memory](docs/phases/12-release/phase-12-design-direction.md) after CI #153. Public reading, administrator publishing, reader accounts, private lists and synchronized reading are implemented. Automated tests and scoped hosted checks do not establish full operational acceptance.

## Active work

Phase 12.2 remains open. The documentation review branch targets main and requires owner review before merge. It carries no phase credit.

## Pending work

- **Known issues.** The [health helper](src/lib/project.ts) still reports the foundation stage and demo flag in source. Treat health as process liveness only. Product behavior was outside this review. Emulation does not establish physical-device behavior. Account simulations do not verify live cross-device writes.
- **Blockers.** Hosted recovery, key custody and quota monitoring evidence remain necessary for release. Retain all earlier [security and recovery gates](docs/policies/security-overview.md).
- **Outstanding verification.** Physical Android, manual screen readers, real-device signed-in behavior and independent restoration of hosted metadata, keys and private objects.
- **Pending approvals.** No new production operation, release, Phase 12.2 acceptance or merge authorized.

## Next action

Review the documentation diff and CI before merge. For the product track, verify the saved chapter indicator on published details on physical Android with authorized test data. Record device, browser, reload, navigation and accessibility evidence against the [UI checklist](TESTING.md#ui-comparison-before-and-after-a-change).

## Relevant documents

[Rules](AGENTS.md) · [Handoff](HANDOFF.md) · [Plan](ROADMAP.md) · [Release criteria](docs/phases/12-release/phase-12-production-release.md) · [Documentation map](docs/README.md)

## Historical records

[CI history and acceptance evidence through #207](docs/history/CI_HISTORY.md) includes original results, blockers, deployment records and the archived handoff. Consult [Actions](https://github.com/Akai-Sin/NovelKioku/actions) for run status and Git for current source.
