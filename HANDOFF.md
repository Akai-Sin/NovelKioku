# NovelKioku — Codex Handoff

This root document is the durable entry point for resuming work. It complements [AGENTS.md](AGENTS.md), the canonical rules, and [PROJECT_STATUS.md](PROJECT_STATUS.md), the canonical live status log. Do not rely on a conversation, an old handoff, or this dated snapshot instead of the repository.

## Start or resume

1. Read AGENTS.md, PROJECT_STATUS.md (latest entries), ROADMAP.md, [ARCHITECTURE.md](ARCHITECTURE.md), [TESTING.md](TESTING.md) and the current phase documents.
2. Fetch the repository, inspect the current main HEAD and local working tree; preserve unrelated changes. Do not reset or force-push.
3. Check the actual latest GitHub Actions run(s) and reconcile all completed unrecorded runs before any implementation push. Stop if a CI run is active; never create overlapping runs.
4. Treat a task document sent to Codex as the user's instruction to begin that milestone immediately. Do not ask again to start. Work only within that scope. If the next step is CLI-dependent, the chat-side agent must stop and prepare a concrete handoff; the user chooses when Codex takes over. Do not bypass that boundary with remote terminal or new CI jobs.
5. Implement small, verifiable changes, follow the TypeScript-first rule, review necessary dependency/boundary exceptions and update corresponding documentation. Run the applicable checks, record evidence and stop at the agreed acceptance boundary.

## Resume snapshot — 2026-12-12

- Baseline HEAD: [30f1e98](https://github.com/Akai-Sin/NovelKioku/commit/30f1e98dc4cde859b2fef322b44c75614541472e).
- Latest verified CI: [48999891603](https://github.com/Akai-Sin/NovelKioku/actions/runs/48999891603) on 8a77acb, 100/100 tests per OS, clean audit, full Ubuntu integration and actual Chrome security smoke on both OSes. Previous Windows icon smoke failure resolved. Recheck new documentation CI before work.
- Phase 04 is 4/8 (50%), weighted development 28%, fully accepted phases 3/12 (22% weight). R2 billing verification not required. Hosted custody, live integration, encryption and independent restore remain open.
- Current milestone: **04.5 — Encryption & key custody design**. Review [proposed ADR](docs/phase-04-encryption-design.md), current contracts, migration limits and provider adapter. No design acceptance or code yet.

## Next CLI milestone: Phase 04.6 (after 04.5 acceptance)

Implement only the reviewed encryption ADR after design acceptance. Use strict TypeScript and built-in reviewed Node 24 crypto, exact bounded envelope, owner-bound AAD, pinned key versions, separate request fingerprint, durable conditional-create/readback/finalize protocol. Preserve accepted migration bytes, owner isolation, browser and recovery regression evidence. Review new CLI-generated migrations and typed contracts, prove exact Unicode, authenticated failures, concurrent retry/restart/key rotation and immutable history in disposable Supabase and signed loopback. No real keys, real content, hosted writes or plaintext production fallback. Run existing TESTING.md checks and stop at 04.6 acceptance. Independent recovery remains 04.7. Follow AGENTS.md CLI boundary; no overlapping CI.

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
