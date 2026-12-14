# NovelKioku — Codex Handoff

This root document is the durable entry point for resuming work. It complements [AGENTS.md](AGENTS.md), the canonical rules, and [PROJECT_STATUS.md](PROJECT_STATUS.md), the canonical live status log. Do not rely on a conversation, an old handoff, or this dated snapshot instead of the repository.

## Start or resume

1. Read AGENTS.md, PROJECT_STATUS.md (latest entries), ROADMAP.md, [ARCHITECTURE.md](ARCHITECTURE.md), [TESTING.md](TESTING.md) and the current phase documents.
2. Fetch the repository, inspect the current main HEAD and local working tree; preserve unrelated changes. Do not reset or force-push.
3. Check the actual latest GitHub Actions run(s) and reconcile all completed unrecorded runs before any implementation push. Stop if a CI run is active; never create overlapping runs.
4. Treat a task document sent to Codex as the user's instruction to begin that milestone immediately. Do not ask again to start. Work only within that scope. If the next step is CLI-dependent, the chat-side agent must stop and prepare a concrete handoff; the user chooses when Codex takes over. Do not bypass that boundary with remote terminal or new CI jobs.
5. Implement small, verifiable changes, follow the TypeScript-first rule, review necessary dependency/boundary exceptions and update corresponding documentation. Run the applicable checks, record evidence and stop at the agreed acceptance boundary.

## Resume snapshot — 2026-12-14 ICT

[CI #140](https://github.com/Akai-Sin/NovelKioku/actions/runs/49237702520) verified [Phase 10 — Backup & Disaster Recovery](docs/phase-10-backup-disaster-recovery.md) in isolation on 0bd1e1a. All five checkpoints passed, bringing development progress to 10/12 phases and 90% weighted. See [project status](PROJECT_STATUS.md) for the latest preview regression. No deployment or hosted writes. Independent durable custody, operational recovery, persistent offline reading, background synchronization, manual assistive technology and physical devices remain open. Phase 11.1 opens the [performance baseline](docs/phase-11-performance-testing-audit.md). Phase 11.2 measures isolated PostgreSQL growth. Phase 11.3 measures authenticated object operations on loopback. Phase 11.4 compares codecs in an experimental envelope only. Phase 11.5 measures isolated Chromium interactions and reader reflow. Phase 11.6 covers the [isolated security and resource audit](docs/phase-11-security-audit.md). [CI #150](https://github.com/Akai-Sin/NovelKioku/actions/runs/49274612318) verified Phase 11.7 and the source preview, completing [Phase 11](docs/phase-11-acceptance.md) at 7/7 in isolation, 11/12 phases and 97% weighted. No deployment. Check PROJECT_STATUS.md for evidence and stop before Phase 12.2.

## Handoff report template

- Authorized milestone and scope:
- Current main HEAD and last tested commit:
- Latest CI link, status and per-OS/gate results:
- Changed files and reasons:
- Local checks and provider evidence (separate actual, synthetic, skipped and unverified):
- Remaining blockers, risks, approvals and exact next action:
- Verified checklist and weighted progress:
- PROJECT_STATUS.md update and any AGENTS.md/rule synchronization:
- Stop condition:

Never include passwords, tokens, connection strings, private content or other secrets in this public repository. When a new rule is added, changed or removed, update AGENTS.md and affected documents. After each completed CI, synchronize PROJECT_STATUS.md. Historical handoffs for [03.3](docs/phase-03-03-codex-handoff.md) and [03.4](docs/phase-03-04-codex-handoff.md) are evidence of earlier scope, not instructions to repeat accepted work.

## Suggested Codex resume instruction

> Read AGENTS.md, HANDOFF.md, ARCHITECTURE.md, TESTING.md, ROADMAP.md and the latest PROJECT_STATUS.md. Check actual main HEAD and CI before making changes. Continue only the authorized current milestone using the canonical rules and acceptance evidence. Run applicable checks, synchronize the repository status, and stop at the next handoff or acceptance boundary. Do not overlap CI or change production resources without approval.


## Current design review

Follow the [approved Midnight Memory direction](docs/phase-12-design-direction.md) for Phase 12.1. The responsive catalog, reader and Studio sample are implemented for isolated review. Use the catalog- screenshots from scripts/review-ui.ts for visual acceptance. CI #151 and the /preview workspace cover the earlier layout. Keep authentication, private progress and import disconnected. Keep 97% until the revised UI passes regression checks and receives visual acceptance. Stop before 12.2. No deployment or production changes.

## Phase 12.1 accepted — 2026-12-14 ICT

The owner explicitly accepted the deployed Midnight Memory interface at 51f6207 after [CI #153](https://github.com/Akai-Sin/NovelKioku/actions/runs/49328609799). This supersedes earlier pending review instructions. Phase 12 is 1/3, overall progress is 98%, and 11/12 full phases are complete. Physical device, manual screen reader and operational readiness checks remain open. The next requested work is username and password login and registration on /login. No release credit for this work.

### Multi-account update — 2026-12-14 ICT

The owner authorized [username accounts and private shelves](docs/account-access.md) and public reading of published works. Only the separate account surface supersedes prior invite-only planning. Existing archive admission stays unchanged. The new /login has sign-in and registration modes and fails closed without server configuration. Test against isolated Supabase before configuring real accounts. Keep uploads disabled until publication and recovery are verified. No 12.2 acceptance or release.

## Hosted status — 2026-12-15 ICT

Username accounts are live on https://novelkioku.com/login after CI #154 and #155. The owner authorized public reading and registration on production, while previews stay protected. Preserve the dedicated account secret, alias reservation gate and legacy archive separation. The private shelf currently references sample titles. New uploads remain closed pending the separate publishing and recovery work. See PROJECT_STATUS.md for the hosted checks and remaining limits. No release or Phase 12.2 acceptance.
