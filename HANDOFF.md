# NovelKioku — Codex Handoff

Current access policy supersedes earlier registration and member workflows. Readers can register for favorites, collections, synchronized history, reading positions and font size. Only [one administrator](docs/account-access.md) may publish. Visitors read public stories without accounts. Preserve retired records, revoke old application sessions and keep both stores private.


This root document is the durable entry point for resuming work. It complements [AGENTS.md](AGENTS.md), the canonical rules, and [PROJECT_STATUS.md](PROJECT_STATUS.md), the canonical live status log. Do not rely on a conversation, an old handoff, or this dated snapshot instead of the repository.

## Start or resume

Follow the [engineering workflow](AGENTS.md#engineering-workflow) when resuming. Identify assumptions and unresolved decisions, pair planned steps with checks and carry any unverified criteria into the handoff.

1. Read AGENTS.md, PROJECT_STATUS.md (latest entries), ROADMAP.md, [ARCHITECTURE.md](ARCHITECTURE.md), [TESTING.md](TESTING.md) and the current phase documents.
2. Fetch the repository, inspect the current main HEAD and local working tree; preserve unrelated changes. Do not reset or force-push.
3. Check the actual latest GitHub Actions run(s) and reconcile all completed unrecorded runs before any implementation push. Stop if a CI run is active; never create overlapping runs.
4. Treat a task document sent to Codex as the user's instruction to begin that milestone immediately. Do not ask again to start. Work only within that scope. If the next step is CLI-dependent, the chat-side agent must stop and prepare a concrete handoff; the user chooses when Codex takes over. Do not bypass that boundary with remote terminal or new CI jobs.
5. Implement small, verifiable changes, follow the TypeScript-first rule, review necessary dependency/boundary exceptions and update corresponding documentation. Run the applicable checks, record evidence and stop at the agreed acceptance boundary.
6. For every interface change, follow the [standing comparison rules](docs/phase-12-design-direction.md#standing-interface-rules) and [before/after checks](TESTING.md#ui-comparison-before-and-after-a-change). Report any remaining device or signed-in checks.

## Resume snapshot — 2026-12-15 ICT

Use [PROJECT_STATUS.md](PROJECT_STATUS.md) for the latest deployment and outstanding checks. The owner accepted the [Midnight Memory design](docs/phase-12-design-direction.md). Phase 12.1 is complete. Development progress is **98%**, with 11/12 full phases and 1/3 Phase 12 checkpoints accepted.

[CI #159](https://github.com/Akai-Sin/NovelKioku/actions/runs/49363077890) verified [4c32069](https://github.com/Akai-Sin/NovelKioku/commit/4c32069fb05cfbfb59237d9f963d57609364363d), previously deployed on [novelkioku.com](https://novelkioku.com) in Singapore. Login reuses the current document. Keep both private reads independently authorized.

[CI #158](https://github.com/Akai-Sin/NovelKioku/actions/runs/49354205646) verified [c4d8802](https://github.com/Akai-Sin/NovelKioku/commit/c4d8802294f37ad166735fdfbae654e4b6283225), previously deployed on [novelkioku.com](https://novelkioku.com). Registration is closed. The hosted administrator login and logout checks passed. The previously hidden test work remains under its retired identity.

[CI #157](https://github.com/Akai-Sin/NovelKioku/actions/runs/49347772672) verified [fef185b](https://github.com/Akai-Sin/NovelKioku/commit/fef185bed322b2f1c34e08ded18750436de43cce), previously deployed on [novelkioku.com](https://novelkioku.com). Use [Truyện của tôi](https://novelkioku.com/library) to manage publications. Hosted smoke left one hidden synthetic work. Keep all recovery material private.

Before member publication the hosted application ran [3fe80f2](https://github.com/Akai-Sin/NovelKioku/commit/3fe80f23af5b8979752e922cb57775bbed1c19b0) from [CI #155](https://github.com/Akai-Sin/NovelKioku/actions/runs/49340543354). [CI #154](https://github.com/Akai-Sin/NovelKioku/actions/runs/49338397682) verified isolated account separation. The [public catalog](https://novelkioku.com) contains six sample titles. The [single-admin policy](docs/account-access.md) supersedes the previous account rollout. Preview deployments remain protected. The legacy archive is separate.

Phase 12.2 remains open. Check [member publication](docs/member-publication.md) and the latest status before deployment or recovery. Preserve both private copies and versioned keys. Physical devices and manual screen-reader checks are outstanding. No release authorization follows from this status update.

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

## Persistent administrator sessions

The hosted single administrator uses persistent sign-in with rolling cookie and database deadlines. Keep short-lived Auth tokens, server-side rotation, live verification and logout revocation. See [account access](docs/account-access.md). Earlier isolated Phase 04 session limits remain scoped to those fixtures.
