# NovelKioku — Codex Handoff

This root document is the durable entry point for resuming work. It complements [AGENTS.md](AGENTS.md), the canonical rules, and [PROJECT_STATUS.md](PROJECT_STATUS.md), the canonical live status log. Do not rely on a conversation, an old handoff, or this dated snapshot instead of the repository.

## Start or resume

1. Read AGENTS.md, PROJECT_STATUS.md (latest entries), ROADMAP.md, [ARCHITECTURE.md](ARCHITECTURE.md), [TESTING.md](TESTING.md) and the current phase documents.
2. Fetch the repository, inspect the current main HEAD and local working tree; preserve unrelated changes. Do not reset or force-push.
3. Check the actual latest GitHub Actions run(s) and reconcile all completed unrecorded runs before any implementation push. Stop if a CI run is active; never create overlapping runs.
4. Treat a task document sent to Codex as the user's instruction to begin that milestone immediately. Do not ask again to start. Work only within that scope. If the next step is CLI-dependent, the chat-side agent must stop and prepare a concrete handoff; the user chooses when Codex takes over. Do not bypass that boundary with remote terminal or new CI jobs.
5. Implement small, verifiable changes, follow the TypeScript-first rule, review necessary dependency/boundary exceptions and update corresponding documentation. Run the applicable checks, record evidence and stop at the agreed acceptance boundary.

## Resume snapshot — 2026-12-14 ICT

[CI 49204760399](https://github.com/Akai-Sin/NovelKioku/actions/runs/49204760399) on [ccf43c8](https://github.com/Akai-Sin/NovelKioku/commit/ccf43c8705dddfd0d04adae4559fa337eeeef4ce) verified Phase 09 for isolated development on 2026-12-14 ICT. Search, Sync & Offline reached 7/7, nine of twelve phases complete and 85% weighted progress. See [the evidence matrix](docs/phase-09-search-sync-offline.md) and latest [project status](PROJECT_STATUS.md) for measurements and closing regression. The source preview reflects acceptance. No deployment or hosted data changes. Persistent offline reading, background synchronization, manual assistive technology, physical devices and operational key custody remain open. Owner authorized continuation into [Phase 10 — Backup & Disaster Recovery](docs/phase-10-backup-disaster-recovery.md). Phase 10.1 design passed review and CI #136. Phase 10.2 covers operator-only staged ciphertext and independent generation checkpoints. See PROJECT_STATUS.md for the verified count and run evidence. Phase 10.3 adds the controlled disposable backup and staging drill. Phase 10.4 exercises retention, scoped historical reads and lost-key recovery in synthetic directories. Phase 10.5 integrates the isolated loss and recovery drill. Check PROJECT_STATUS.md for acceptance. Stop before Phase 11 pending separate direction. No hosted activation.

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
