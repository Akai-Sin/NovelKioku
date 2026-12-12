# NovelKioku — Codex Handoff

This root document is the durable entry point for resuming work. It complements [AGENTS.md](AGENTS.md), the canonical rules, and [PROJECT_STATUS.md](PROJECT_STATUS.md), the canonical live status log. Do not rely on a conversation, an old handoff, or this dated snapshot instead of the repository.

## Start or resume

1. Read AGENTS.md, PROJECT_STATUS.md (latest entries), ROADMAP.md, [ARCHITECTURE.md](ARCHITECTURE.md), [TESTING.md](TESTING.md) and the current phase documents.
2. Fetch the repository, inspect the current main HEAD and local working tree; preserve unrelated changes. Do not reset or force-push.
3. Check the actual latest GitHub Actions run(s) and reconcile all completed unrecorded runs before any implementation push. Stop if a CI run is active; never create overlapping runs.
4. Treat a task document sent to Codex as the user's instruction to begin that milestone immediately. Do not ask again to start. Work only within that scope. If the next step is CLI-dependent, the chat-side agent must stop and prepare a concrete handoff; the user chooses when Codex takes over. Do not bypass that boundary with remote terminal or new CI jobs.
5. Implement small, verifiable changes, follow the TypeScript-first rule, review necessary dependency/boundary exceptions and update corresponding documentation. Run the applicable checks, record evidence and stop at the agreed acceptance boundary.

## Resume snapshot — 2026-12-12

This snapshot records the state before the root documentation addition. Refresh from PROJECT_STATUS.md and Actions on every resumption.

- Previous HEAD: [0c9366a](https://github.com/Akai-Sin/NovelKioku/commit/0c9366acbd2be2944b935dd2901b0f52de92ba58), a status-only commit after the tested source.
- Latest verified CI at preparation: [48986603472](https://github.com/Akai-Sin/NovelKioku/actions/runs/48986603472) on 9cf3468. Windows and Ubuntu passed 94/94 tests each, quality gates, build and smoke; Ubuntu passed the full isolated Supabase stack. OS-specific skips are documented in PROJECT_STATUS.md.
- Phase 01 and Phase 02 accepted. Phase 03 is 5/8 (62.5%); weighted checklist 18.25%; formally accepted roadmap weight 12% (2/12 phases). Phase 03.5 accepted for synthetic data.
- Next milestone, only when requested: **03.6 — End-to-end synthetic storage workflow**. No additional acceptance credit from this documentation change.

## Next milestone: Phase 03.6

Read [Phase 03 execution checklist](docs/phase-03-database-storage.md), [server integration](docs/phase-03-providers.md), [publication protocol](docs/phase-03-publication.md) and [R2 adapter](docs/phase-03-r2.md). Review the existing server composition and tests first; do not assume a new public route or hosted migration is required.

- Exercise an authorized synthetic identity through the actual metadata and private content ports, verifying publish/read and exact Vietnamese UTF-8 round trip.
- Demonstrate stale updates/conflicts, same-key retries, failure recovery, unchanged history/head on failed verification and cross-owner rejection. Distinguish real isolated provider behavior from synthetic fault injection.
- Use disposable local resources and synthetic data. If actual cloud operations are required for acceptance, stop before writes until explicit authorization, isolated private resources and quota headroom are verified. No production credential access, hosted schema changes, paid services, real data or public route without approval.
- Keep provider contracts, accepted migrations, server-only boundary, generated types, scoped login and pool isolation intact. No production mock fallback. Run the applicable checks in TESTING.md, record actual evidence and stop after 03.6 acceptance. Quota measurement (03.7), recovery compatibility (03.8), later security and encrypted restore remain separate gates.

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
