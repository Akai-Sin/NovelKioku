# NovelKioku — Codex Handoff

This root document is the durable entry point for resuming work. It complements [AGENTS.md](AGENTS.md), the canonical rules, and [PROJECT_STATUS.md](PROJECT_STATUS.md), the canonical live status log. Do not rely on a conversation, an old handoff, or this dated snapshot instead of the repository.

## Start or resume

1. Read AGENTS.md, PROJECT_STATUS.md (latest entries), ROADMAP.md, [ARCHITECTURE.md](ARCHITECTURE.md), [TESTING.md](TESTING.md) and the current phase documents.
2. Fetch the repository, inspect the current main HEAD and local working tree; preserve unrelated changes. Do not reset or force-push.
3. Check the actual latest GitHub Actions run(s) and reconcile all completed unrecorded runs before any implementation push. Stop if a CI run is active; never create overlapping runs.
4. Treat a task document sent to Codex as the user's instruction to begin that milestone immediately. Do not ask again to start. Work only within that scope. If the next step is CLI-dependent, the chat-side agent must stop and prepare a concrete handoff; the user chooses when Codex takes over. Do not bypass that boundary with remote terminal or new CI jobs.
5. Implement small, verifiable changes, follow the TypeScript-first rule, review necessary dependency/boundary exceptions and update corresponding documentation. Run the applicable checks, record evidence and stop at the agreed acceptance boundary.

## Resume snapshot — 2026-12-13 ICT

- Baseline HEAD: [97f4384](https://github.com/Akai-Sin/NovelKioku/commit/97f4384d29abdd8a3efb0e23f467680faedebe99).
- Latest verified CI: [49007081185](https://github.com/Akai-Sin/NovelKioku/actions/runs/49007081185) on 5d8c3a2, 104/104 tests per OS, clean audit, full Ubuntu integration and independent recovery, actual Chrome security smoke both OSes. Check new CI for Phase 05.1 changes.
- Phases 01–04 accepted for development only (Phase 04 isolated scope), 4/12 and 34% weighted. [Hosted readiness matrix](docs/phase-04-readiness.md) remains binding; no real data or hosted private delivery.
- Current milestone: **05.1 — Visual direction and semantic tokens**. Review [Phase 05 plan](docs/phase-05-ui-design-system.md), Midnight Memory variables, preview and browser assertions. No 05.1 acceptance until actual CI and design review.

## Next milestone: Phase 05.2 after 05.1 acceptance

Typography, spacing and responsive layout for synthetic Vietnamese UI. Preserve Midnight Memory, semantic landmarks, accessible contrast/focus, CSP and no-store. Test Vietnamese diacritics and long content, reflow, mobile/tablet/desktop, keyboard and zoom. No real data, production provider changes, private routes or fake persistence. Follow AGENTS.md CLI handoff if hands-on browser testing is required. Run TESTING.md and stop at scoped acceptance.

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
