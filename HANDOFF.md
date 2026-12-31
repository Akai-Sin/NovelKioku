# NovelKioku — Codex Handoff


This root document is the durable entry point for resuming work. It complements [AGENTS.md](AGENTS.md), the canonical rules, and [PROJECT_STATUS.md](PROJECT_STATUS.md), the canonical live status log. Do not rely on a conversation, an old handoff, instead of the repository.

## Start or resume

Follow the [engineering workflow](AGENTS.md#engineering-workflow) when resuming. Identify assumptions and unresolved decisions, pair planned steps with checks and carry any unverified criteria into the handoff.

1. Follow the [core reading order](AGENTS.md#context-and-authority). Use the [map](docs/README.md) for task-specific dependencies and [current status](PROJECT_STATUS.md) for open work.
2. Fetch the repository, inspect the current main HEAD and local working tree; preserve unrelated changes. Do not reset or force-push.
3. Check the actual latest GitHub Actions run(s) and reconcile all completed unrecorded runs before any implementation push. Stop if a CI run is active; never create overlapping runs.
4. Treat a task document sent to Codex as the user's instruction to begin that milestone immediately. Do not ask again to start. Work only within that scope. If the next step is CLI-dependent, the chat-side agent must stop and prepare a concrete handoff; the user chooses when Codex takes over. Do not bypass that boundary with remote terminal or new CI jobs.
5. Implement small, verifiable changes, follow the TypeScript-first rule, review necessary dependency/boundary exceptions and update corresponding documentation. Run the applicable checks, record evidence and stop at the agreed acceptance boundary.
6. For every interface change, follow the [standing comparison rules](docs/phases/12-release/phase-12-design-direction.md#standing-interface-rules) and [before/after checks](TESTING.md#ui-comparison-before-and-after-a-change). Report any remaining device or signed-in checks.

Use the [approved extension](docs/phases/12-release/phase-12-feature-plan.md) and [acceptance tracker](PROJECT_STATUS.md#feature-extension-tracker) to identify the next authorized stage. Preserve unresolved device and recovery gates. Plan approval alone does not start implementation.

## Verify before resuming

Run these read-only inspections after fetching the configured remote. Check the project identity before using results.

```sh
git remote -v
git fetch origin
git status --short --branch
git branch -vv
git rev-parse HEAD origin/main
git log -1 --oneline
git diff --stat
git diff --cached --stat
gh run list --limit 10
gh run view RUN_ID --json headSha,conclusion,jobs
```

Compare the tested SHA with the requested branch, working tree and status entry. Resolve branch drift and ownership before editing. Identify the authorized deliverable, exclusions, evidence needed for acceptance and any missing approval. The [archive](docs/history/CI_HISTORY.md#archived-handoff) preserves previous snapshots. Never replay their commands as current instructions.

## Operations handoff

Read the [daily review](docs/phases/12-release/operations.md#daily-review) and [current rotation evidence](PROJECT_STATUS.md#scheduled-backup-investigation). Separate scheduler reports from independent provider readback. Carry forward unknown meters, manual preservation evidence and owner approval gates. Never retry a write as a status check.

## Switching agents or environments

Transfer by reviewed commit and branch. Identify uncommitted files and their owner separately. Coordinate safe transfer before switching machines. Never send secrets or private data in a handoff. The receiving agent repeats the Git and CI checks and verifies the local toolchain against TESTING.md. Transfer database checks to Ubuntu. Follow the CLI handoff boundary in AGENTS.md when terminal access is unavailable.

For interrupted work, record the last successful step, failing command or unrun check, exact resume action, prerequisites and stop condition in the report. Update PROJECT_STATUS.md for verified milestones and CI. If documents disagree with code, record both observations with paths and SHAs. Correct stale descriptions when evidence resolves the difference. Preserve approved requirements and pause the disputed action for owner resolution otherwise.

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

Never include passwords, tokens, connection strings, private content or other secrets in this public repository. When a new rule is added, changed or removed, update AGENTS.md and affected documents. After each completed CI, synchronize PROJECT_STATUS.md. Historical handoffs for [03.3](docs/phases/03-storage/phase-03-03-codex-handoff.md) and [03.4](docs/phases/03-storage/phase-03-04-codex-handoff.md) are evidence of earlier scope, not instructions to repeat accepted work.

## Suggested Codex resume instruction

> Follow the reading order in AGENTS.md, then verify the working branch, remote main and latest CI. Resume the authorized milestone from PROJECT_STATUS.md and document unresolved evidence before stopping. Follow the account policy for sessions and retain separate approvals for hosted changes.
