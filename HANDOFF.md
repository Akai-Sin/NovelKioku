# NovelKioku — Codex Handoff

This root document is the durable entry point for resuming work. It complements [AGENTS.md](AGENTS.md), the canonical rules, and [PROJECT_STATUS.md](PROJECT_STATUS.md), the canonical live status log. Do not rely on a conversation, an old handoff, or this dated snapshot instead of the repository.

## Start or resume

1. Read AGENTS.md, PROJECT_STATUS.md (latest entries), ROADMAP.md, [ARCHITECTURE.md](ARCHITECTURE.md), [TESTING.md](TESTING.md) and the current phase documents.
2. Fetch the repository, inspect the current main HEAD and local working tree; preserve unrelated changes. Do not reset or force-push.
3. Check the actual latest GitHub Actions run(s) and reconcile all completed unrecorded runs before any implementation push. Stop if a CI run is active; never create overlapping runs.
4. Treat a task document sent to Codex as the user's instruction to begin that milestone immediately. Do not ask again to start. Work only within that scope. If the next step is CLI-dependent, the chat-side agent must stop and prepare a concrete handoff; the user chooses when Codex takes over. Do not bypass that boundary with remote terminal or new CI jobs.
5. Implement small, verifiable changes, follow the TypeScript-first rule, review necessary dependency/boundary exceptions and update corresponding documentation. Run the applicable checks, record evidence and stop at the agreed acceptance boundary.

## Resume snapshot — 2026-12-12

- Baseline HEAD: [5756d11](https://github.com/Akai-Sin/NovelKioku/commit/5756d117b491d34daeb4ed7377301fe84bf61663).
- Latest verified CI: [48994296248](https://github.com/Akai-Sin/NovelKioku/actions/runs/48994296248) on 20e1c87, 99/99 tests both OSes, clean audit, full Ubuntu PostgreSQL/Supabase and all three recovery markers. Recheck the new documentation CI before work.
- Phase 03 accepted 8/8 (100%), 3/12 accepted development phases, weighted 22%. Phase 04 opened; initial threat-model draft and proposed execution checklist prepared, no checkpoint credited yet. R2 manual quota verification is not a prerequisite. Actual live billing usage is not established.
- Current milestone: **04.1 — Threat model and security design review**; see [Phase 04 plan](docs/phase-04-security-encryption.md). Review and reconcile the draft and source evidence; after verified 04.1 acceptance and appropriate scope, 04.2 is private admission and session lifecycle. Do not treat a valid Auth account as authorization for the private application.

## Next CLI milestone: Phase 04.2 (after 04.1 acceptance)

Read the Phase 04 plan, ADR-003 in docs/phase-02-system-architecture.md, docs/phase-03-providers.md, src/infrastructure/postgres/session.ts and src/infrastructure/server.ts, existing session tests and scripts/check-local-api.ts. Confirm private-owner admission, signup/session storage/expiry/revocation design and provider semantics before implementation. Use disposable local Auth and synthetic users. Establish explicit server-configured admission; deny valid but unapproved accounts, anonymous or malformed identities, provider failure and editable metadata impersonation before DB/R2 access. Add expiry/logout/revocation tests that distinguish access-token lifetime from refresh/session invalidation; do not claim immediate revocation unless demonstrated. No production login, private data route, hosted auth change or production credential. Review dependency/boundary changes before adopting them. Preserve strict TypeScript and existing narrow roles. Run TESTING.md checks; PostgreSQL/Supabase integration on Ubuntu only. Record results and stop at 04.2 acceptance; no encryption implementation or later milestone without review/scope. Follow AGENTS.md CLI handoff and no-overlapping-CI rules.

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
