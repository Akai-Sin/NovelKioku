# NovelKioku — Project status

## Current status

| Field | Evidence |
| --- | --- |
| Last verified update | 2026-12-27 ICT · Documentation and handoff review verified on the [review branch](https://github.com/Akai-Sin/NovelKioku/pull/1). |
| Current phase | 12.2 operational readiness. Phase 12.3 cutover and release remains pending. |
| Verified progress | 98% weighted. Phases 01–11 accepted at their documented scopes. Only 12.1 of the three release checkpoints has owner acceptance. |
| Current development baseline | [main](https://github.com/Akai-Sin/NovelKioku/tree/main), strict TypeScript and pnpm, PostgreSQL 17.12. See the runtime pins and [architecture](ARCHITECTURE.md). No official release. |
| Latest verified commit | [58724e2](https://github.com/Akai-Sin/NovelKioku/commit/58724e2e1e00a8be79967c9643ee276e4d43592f) on docs/standardize-agent-documentation, based on 30e4fdb. |
| Latest CI results | [PR run #209](https://github.com/Akai-Sin/NovelKioku/actions/runs/51989806725) and [branch #208](https://github.com/Akai-Sin/NovelKioku/actions/runs/51988510397) passed. See the job details below. |
| Deployment status | Last recorded [#206](https://github.com/Akai-Sin/NovelKioku/actions/runs/49965718313) build [ba8dc34](https://github.com/Akai-Sin/NovelKioku/commit/ba8dc340d8c6f1e5d5b93e5f10afec63f6edbec8) on novelkioku.com in Singapore. Chrome verified sample chapter markers on narrow and desktop layouts. No new production verification in this documentation review. |

## Review evidence

| Run | Windows | Ubuntu |
| --- | --- | --- |
| [#209 pull request](https://github.com/Akai-Sin/NovelKioku/actions/runs/51989806725) | [Passed](https://github.com/Akai-Sin/NovelKioku/actions/runs/51989806725/job/160745176413) | [Passed](https://github.com/Akai-Sin/NovelKioku/actions/runs/51989806725/job/160745176278), isolated Supabase not selected |
| [#208 push](https://github.com/Akai-Sin/NovelKioku/actions/runs/51988510397) | [Passed](https://github.com/Akai-Sin/NovelKioku/actions/runs/51988510397/job/160741065336) | [Passed](https://github.com/Akai-Sin/NovelKioku/actions/runs/51988510397/job/160741065494), isolated Supabase history, replay and access passed |

Both runs reported the same head above. Each OS passed the frozen install, lint, types, 179 tests including 51 documents and 777 local references, storage benchmarks, license inventory, audit with no known vulnerabilities, build and smoke. No failures. Ubuntu passed PostgreSQL baseline and rollback and skipped Windows setup. Windows skipped the three Linux database steps. Neither run used the main-only build cache.

The repository-only handoff exercise located the current scope, rules, architecture, role policies, phase dependencies, evidence limits, approvals and next action. The archive retains all 207 earlier run IDs. No new product acceptance or deployment.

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
