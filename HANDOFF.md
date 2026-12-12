# NovelKioku — Codex Handoff

This root document is the durable entry point for resuming work. It complements [AGENTS.md](AGENTS.md), the canonical rules, and [PROJECT_STATUS.md](PROJECT_STATUS.md), the canonical live status log. Do not rely on a conversation, an old handoff, or this dated snapshot instead of the repository.

## Start or resume

1. Read AGENTS.md, PROJECT_STATUS.md (latest entries), ROADMAP.md, [ARCHITECTURE.md](ARCHITECTURE.md), [TESTING.md](TESTING.md) and the current phase documents.
2. Fetch the repository, inspect the current main HEAD and local working tree; preserve unrelated changes. Do not reset or force-push.
3. Check the actual latest GitHub Actions run(s) and reconcile all completed unrecorded runs before any implementation push. Stop if a CI run is active; never create overlapping runs.
4. Treat a task document sent to Codex as the user's instruction to begin that milestone immediately. Do not ask again to start. Work only within that scope. If the next step is CLI-dependent, the chat-side agent must stop and prepare a concrete handoff; the user chooses when Codex takes over. Do not bypass that boundary with remote terminal or new CI jobs.
5. Implement small, verifiable changes, follow the TypeScript-first rule, review necessary dependency/boundary exceptions and update corresponding documentation. Run the applicable checks, record evidence and stop at the agreed acceptance boundary.

## Resume snapshot — 2026-12-13 ICT

- Baseline HEAD and tested commit: [cbd5818](https://github.com/Akai-Sin/NovelKioku/commit/cbd58188cf4d20532cd3d0b8dbddde5f02d4c800).
- Latest verified CI: [49009156545](https://github.com/Akai-Sin/NovelKioku/actions/runs/49009156545), 104/104 tests each OS, full Ubuntu integration, Chrome Midnight Memory and security smoke. Previous raw HTML count error corrected. Check new CI before work.
- Phase 05.1 accepted; Phase 05 1/8 (12.5%), weighted development 35%, four phases accepted (34% weight). [Hosted readiness matrix](docs/phase-04-readiness.md) remains binding.
- Current milestone: **05.2 — Typography, spacing and responsive layout**. Review [Phase 05 plan](docs/phase-05-ui-design-system.md), CSS, synthetic Vietnamese typography and browser checks. No 05.2 credit until evidence is reviewed.

## Next milestone: Phase 05.3 after 05.2 acceptance

Develop accessible reusable components at presentation scope. Preserve semantic colors, typography, keyboard/focus and strict TypeScript. No new private routes, real data, provider access or pretend persistence. Review any new dependency first. Run TESTING.md and follow AGENTS.md CLI handoff for hands-on execution. Stop at scoped acceptance.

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
