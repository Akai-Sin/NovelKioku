# NovelKioku — Codex Handoff

This root document is the durable entry point for resuming work. It complements [AGENTS.md](AGENTS.md), the canonical rules, and [PROJECT_STATUS.md](PROJECT_STATUS.md), the canonical live status log. Do not rely on a conversation, an old handoff, or this dated snapshot instead of the repository.

## Start or resume

1. Read AGENTS.md, PROJECT_STATUS.md (latest entries), ROADMAP.md, [ARCHITECTURE.md](ARCHITECTURE.md), [TESTING.md](TESTING.md) and the current phase documents.
2. Fetch the repository, inspect the current main HEAD and local working tree; preserve unrelated changes. Do not reset or force-push.
3. Check the actual latest GitHub Actions run(s) and reconcile all completed unrecorded runs before any implementation push. Stop if a CI run is active; never create overlapping runs.
4. Treat a task document sent to Codex as the user's instruction to begin that milestone immediately. Do not ask again to start. Work only within that scope. If the next step is CLI-dependent, the chat-side agent must stop and prepare a concrete handoff; the user chooses when Codex takes over. Do not bypass that boundary with remote terminal or new CI jobs.
5. Implement small, verifiable changes, follow the TypeScript-first rule, review necessary dependency/boundary exceptions and update corresponding documentation. Run the applicable checks, record evidence and stop at the agreed acceptance boundary.

## Resume snapshot — 2026-12-13 ICT

- Baseline tested commit: [935b05b](https://github.com/Akai-Sin/NovelKioku/commit/935b05b03c6349bd3ad8032ba0fb86584dc125ff).
- Latest verified CI: [49012436266](https://github.com/Akai-Sin/NovelKioku/actions/runs/49012436266), 104/104 tests each OS, full Ubuntu integration and Chrome component/typography/security smoke. Check new CI.
- Phase 05.3 accepted, Phase 05 3/8 (37.5%), weighted 37%, four development phases accepted (34% weight). Hosted readiness remains blocked.
- Current milestone: **05.4 — Application shell and navigation**. Review src/app/_ui/workspace-preview.tsx, CSS, [Phase 05 plan](docs/phase-05-ui-design-system.md), and existing browser regression. No 05.4 credit until reviewed CI.

## Next milestone: Phase 05.5 after 05.4 acceptance

Develop synthetic Library and Reader presentation (catalog, chapter list, empty/loading/error states and reading controls). Preserve reviewed primitives, keyboard and responsive layout, no provider wiring or real content, no fake persistence. Follow AGENTS.md CLI handoff if hands-on validation required. Run TESTING.md and stop at scoped acceptance.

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
