# NovelKioku — Codex Handoff

This root document is the durable entry point for resuming work. It complements [AGENTS.md](AGENTS.md), the canonical rules, and [PROJECT_STATUS.md](PROJECT_STATUS.md), the canonical live status log. Do not rely on a conversation, an old handoff, or this dated snapshot instead of the repository.

## Start or resume

1. Read AGENTS.md, PROJECT_STATUS.md (latest entries), ROADMAP.md, [ARCHITECTURE.md](ARCHITECTURE.md), [TESTING.md](TESTING.md) and the current phase documents.
2. Fetch the repository, inspect the current main HEAD and local working tree; preserve unrelated changes. Do not reset or force-push.
3. Check the actual latest GitHub Actions run(s) and reconcile all completed unrecorded runs before any implementation push. Stop if a CI run is active; never create overlapping runs.
4. Treat a task document sent to Codex as the user's instruction to begin that milestone immediately. Do not ask again to start. Work only within that scope. If the next step is CLI-dependent, the chat-side agent must stop and prepare a concrete handoff; the user chooses when Codex takes over. Do not bypass that boundary with remote terminal or new CI jobs.
5. Implement small, verifiable changes, follow the TypeScript-first rule, review necessary dependency/boundary exceptions and update corresponding documentation. Run the applicable checks, record evidence and stop at the agreed acceptance boundary.

## Resume snapshot — 2026-12-12

- Baseline HEAD before this documentation update: [4acc044](https://github.com/Akai-Sin/NovelKioku/commit/4acc044788e50e0830f91305987955b71b815c32).
- Last verified source CI: [48991036125](https://github.com/Akai-Sin/NovelKioku/actions/runs/48991036125) on 79a0288, both OSes 97/97 tests, clean low audit, full isolated Supabase measurement gate on Ubuntu. Recheck the new documentation CI and current HEAD before work.
- Phase 03.7 accepted for software development by owner decision with an unresolved live R2 quota exception. Development checklist 7/8 (87.5%), weighted development 20.75% including the conditional step, fully evidenced 19.5%, formal phase acceptance 2/12 (12%).
- Next milestone: **03.8 — Recovery compatibility and final verification**. No actual cloud write, real-data import, or production change is authorized. The deferred operational gate in AGENTS.md remains binding.

## Next milestone: Phase 03.8

Read [Phase 03 checklist](docs/phase-03-database-storage.md), [measurement and quota](docs/phase-03-measurement.md), [server integration](docs/phase-03-providers.md), [publication](docs/phase-03-publication.md), and existing src/modules/storage/recovery-manifest.ts plus tests/recovery-snapshot.test.ts, tests/recovery-budget.test.ts and tests/recovery-manifest.test.ts. Existing snapshots use a SQLite test fixture, not actual PostgreSQL snapshot evidence.

- In a disposable PostgreSQL/Supabase 17.12 environment with synthetic Vietnamese fixtures, verify owner-scoped consistent snapshot extraction against the actual accepted schema; use one coherent transaction snapshot, including empty chapters, current pointers and ordered committed revision references. Test concurrent publication from a second connection; a captured snapshot must not mix old/new pointers and history. Exclude pending/conflict objects from the committed manifest while documenting the separate need to preserve/reconcile request state for full backup.
- Validate portable format fields, version, stable IDs, object keys, exact lengths, hashes, UTF-8, lineage and metadata/reference completeness. Check against independent database assertions and actual adapter bytes over signed loopback. Test missing/corrupt/foreign references, duplicate IDs, oversized manifests, read/byte budgets and owner isolation before content reads. Preserve immutable objects and do not delete history. No administrative runtime export or public endpoint.
- Document isolated staging, compatibility and rollback plan for a future restore; distinguish the existing plaintext metadata-only prototype from a full authenticated encrypted backup. No real import, encryption design implementation, cloud write, hosted credentials, or production schema changes. Keep both accepted migration bytes unchanged; review narrowly needed boundaries and add tests if changed.
- Run all applicable TESTING.md checks with pinned Node 24/pnpm 11.29.0 and the existing isolated integration gate. Do not start overlapping CI. Record actual evidence and limitations, update PROJECT_STATUS.md, and stop at 03.8 acceptance. Full Phase 03 software closure must explicitly retain the deferred quota gate; formal release/real-data gates and later Phase 04/10 work are separate. No advance without a separate request.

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
