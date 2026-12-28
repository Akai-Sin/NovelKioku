# NovelKioku engineering instructions

## Context and authority

1. **Core context, every start and resume.** Read AGENTS.md, [current status](PROJECT_STATUS.md), [handoff](HANDOFF.md), [plan](ROADMAP.md), [architecture](ARCHITECTURE.md) and [testing](TESTING.md) in order. Prioritize current evidence and applicable sections without skipping mandatory rules.
2. **Standards and policies.** Use the [map](docs/README.md), [decisions](docs/DECISIONS.md), technical standard, account, publication and security policies according to scope.
3. **Technical and phase context.** Read the current phase and directly affected phases through the map. Keep earlier unresolved gates in force.
4. **Reference and history.** Consult the repository and module READMEs, research and [CI history](docs/history/CI_HISTORY.md) for relevant evidence. Memory, chats and archived instructions cannot replace repository verification.

AGENTS.md alone governs development. Follow the [handoff checks](HANDOFF.md#verify-before-resuming) before continuing. Verify identity, branch, HEAD, changes, current Actions results and ownership. Avoid concurrent conflicting work and never overwrite another contributor's changes. Recheck before pushing. Record differences between observed behavior and approved requirements. Follow the latest verified decision in scope, preserve unresolved conflicts and ask before proceeding on them. Proposals, historical exceptions and previous approvals cannot authorize a new operation.

## Scope and completion

Work only on the authorized task. An explicitly requested review branch takes precedence over the default main workflow. Obtain owner approval for changes to scope, architecture or accepted decisions, for merging review-only work, for production changes and for release. Preserve all more specific approval gates below. Before completion inspect the diff, verify acceptance criteria and applicable gates, record failures, skips, blockers, outstanding permissions and the next action. Distinguish implementation, build, automated checks, device verification, deployment and owner acceptance. Never infer one from another.

## Project constraints

- Follow NovelKioku Development Plan. Work on the current software phase and its documented parallel infrastructure track only; do not silently expand scope.
- Store Vietnamese translations only. Do not persist Japanese original chapter text, bilingual documents or source revisions in any storage, cache, search index, backup, log or export. Translation Studio edits Vietnamese text only. Optional source URLs or external identifiers may be retained as provenance metadata; never fetch or retain source text as part of this workflow.
- Privacy, security, data portability, and performance are requirements. Cloud infrastructure must target zero recurring service charges throughout development and long-term operation (registered domain fees excluded). Design within legitimate free quotas; monitor usage, reserve headroom, and stop or defer nonessential work before exhaustion. Do not activate paid services or automatic upgrades. If a free plan becomes inadequate, report the blocker and evaluate compliant free alternatives before proceeding.
- The GitHub source repository is public. Public reading is allowed for explicitly published works. Only the single designated administrator can post and manage their own works. Reader registration at /login grants access to personal favorites with in-site chapter notifications, collections, synchronized history, reading positions and font size only. Keep reader identities and sessions separate from administrator and archive access. Preserve retired identities, their data and original ownership. All unpublished content, drafts, history, progress, account and archive data remain private. Never expose a private bucket or archive to implement publication. Never put real translations, private data, access tokens or credentials in Git, issues, PRs, previews, CI logs, artifacts or test fixtures. Keep CI read-only and secret-free for untrusted contributions; never execute untrusted PR code with privileged tokens.
- Maximize practical TypeScript adoption across all current and future phases of NovelKioku Development Plan. For each new feature, tool, integration or refactor, choose a maintainable TypeScript implementation whenever technically feasible and compatible with security, performance and free-tier requirements. Do not introduce another language merely for preference; document necessary or measurably beneficial exceptions. Never rewrite SQL, CSS or platform-required configuration solely to inflate the TypeScript percentage.
- TypeScript is NovelKioku's primary development language. Use strict TypeScript (.ts/.tsx) for all new application code, API, business logic, provider adapters, tests and Node scripts by default. Use another language only when required by a platform/tool or a measured, documented material improvement warrants it; preserve maintainability and zero-cost operation. SQL migrations, CSS, YAML/JSON, shell tooling and required JavaScript tool configuration are legitimate exceptions. See docs/architecture-standard.md.
- Validate external input at runtime, share contracts rather than duplicate types, keep server-only secrets out of browser code, and preserve module/provider boundaries. Do not use any, non-null assertions, or type suppressions as migration shortcuts.
- Use pnpm and commit the lockfile. Review dependencies and security advisories before installation or updates.
- Use fake fixtures until authentication, authorization, encryption and recovery are verified.
- Run PostgreSQL and Supabase integration tests on Ubuntu only. Keep application checks on Windows and Ubuntu.
- Run lint, typecheck, tests, storage benchmark, audit, build and HTTP smoke checks; report actual results. Report progress for every CI run (commit, run link, OS results, failures/skipped steps, phase progress and next action). Do not mark unrun checks as passed.
- Develop on main before the official release. Check that prior CI is complete before pushing another change; do not cancel or overlap active CI runs.
- Consult the selected research findings in ROADMAP.md and docs/research/foundation-baseline.md; distinguish decisions from hypotheses and record evidence before adoption.
- Update PROJECT_STATUS.md after each verified milestone. Phases 01–11 are accepted for development (Phases 04, 06–11 isolated scope and Phase 05 synthetic presentation only). See [Phase 11 acceptance](docs/phases/11-audit/phase-11-acceptance.md). Phase 12.1 is accepted at 98% overall. The owner superseded multi-member registration with a single administrator under docs/policies/account-access.md and docs/policies/member-publication.md. Production activation requires successful CI, access and recovery checks within free plans. See docs/phases/10-recovery/phase-10-backup-disaster-recovery.md. Preserve the online-only private search and explicit refresh boundary in docs/phases/09-sync/phase-09-search-sync-offline.md. See docs/phases/08-translation/phase-08-translation-studio.md for the accepted Studio boundary. See docs/phases/07-reader/phase-07-novel-reader.md for the accepted reader boundary. Phase 06 closure remains recorded in docs/phases/06-library/phase-06-novel-library.md. Preserve all outstanding live-provider, security and recovery gates in the Phase 02 acceptance and Phase 03 execution documents. Do not mark any phase accepted without all its acceptance evidence. Test adapters must never be production fallback implementations.
- Phase 12 must include the owner-approved mandatory [12.1 — Final UI/UX Polish](docs/phases/12-release/phase-12-production-release.md#121--final-uiux-polish) before production release. Follow the [approved Midnight Memory direction](docs/phases/12-release/phase-12-design-direction.md) and preserve the existing functional/security boundaries; require owner visual review and actual cross-OS regression evidence. Do not treat concept images as production evidence or enable unsupported features to match them. Keep hosted changes and deployment subject to separate owner authorization. Each of the three Phase 12 checkpoints carries one overall percentage point.
- Before Phase 12.2 acceptance, complete the [approved feature extension](docs/phases/12-release/phase-12-feature-plan.md) in order. Track its six stages separately from overall progress. Obtain owner approval for scope changes and preserve all operational gates.
- Deploy to Vercel manually only, after explicit owner authorization for the deployment. Keep `git.deploymentEnabled` set to `false` in `vercel.json` for all branches. Keep GitHub Actions for verification and do not add deployment triggers for commits, pull requests, CI runs or source changes.
- Do not change production resources or deploy real data without explicit approval.

- Keep dependency boundaries enforced by tests/architecture-boundaries.test.ts. Core feature modules cannot import UI, infrastructure, unreviewed external packages or other feature internals; shared code must not depend on higher layers. No source imports from test or script directories. Keep the Phase 02 storage prototype isolated from application composition. See the architecture standard for subsequent reviewed provider integrations. Review and document any necessary policy extension before changing the checks; use explicit literal imports. This test is a static architectural guard, not a replacement for runtime authorization or secret protection.

## Engineering workflow

Apply these four rules to every task alongside the project requirements above. Favor caution when the consequences matter. Keep the process proportionate for trivial changes.

### 1. Think before coding

State assumptions and explain relevant tradeoffs before implementation. When several interpretations are plausible, present them. If a decision is unclear, name the uncertainty, pause the affected work and ask before choosing. Point out simpler approaches and challenge unnecessary complexity. Begin clear handoff tasks immediately without asking for a separate start confirmation.

### 2. Simplicity first

Implement the smallest maintainable solution that meets the request. Avoid speculative features, single-use abstractions, unrequested configuration and handling for impossible cases. Keep required validation and safety checks. If a substantially shorter solution is equally clear and correct, simplify before submitting.

### 3. Surgical changes

Trace every changed line to the request or a mandatory project check or documentation update. Match the surrounding style. Leave unrelated code, comments, formatting and working designs alone. Remove imports, variables and functions made unused by this change. Report pre-existing dead code separately and leave it in place unless removal was requested.

### 4. Goal-driven execution

Define observable success criteria before editing. For multi-step work, share a short plan pairing each step with its verification. Reproduce bugs with a failing test first, exercise invalid inputs before adding validation, and run the same checks before and after a refactor. Iterate until the criteria are verified or a concrete blocker remains. Review the final diff for scope and report evidence and any unverified outcomes.

## Required UI comparison for every change

Before adding or changing any screen, component or behavior that affects the interface, compare the affected flow with the [approved NovelKioku interface](docs/phases/12-release/phase-12-design-direction.md#standing-interface-rules) and the current implementation on main. Apply the same behavior to new and existing views, including shared components, desktop and Android. Preserve the owner's latest decisions unless explicitly changed. Record the comparison, relevant regression tests and any unverified states using the [UI checklist](TESTING.md#ui-comparison-before-and-after-a-change). Update these references in the same change when the owner revises a rule. This requirement continues after Phase 12.

## Security documentation

See [SECURITY.md](SECURITY.md) for private vulnerability reporting and [docs/policies/security-overview.md](docs/policies/security-overview.md) for the security architecture and readiness index. Keep these documents consistent with verified evidence and existing phase-level contracts; they do not authorize hosted changes or waive security gates.

## Product naming

Use NovelKioku without a product version number in the interface, documentation, package metadata, commit messages, tags and release titles. Identify work by phase or feature and use dates, commit SHAs and CI runs for traceability. Preserve technical identifiers such as dependency and runtime versions, schema and format versions, content revisions and license designations.

## Documentation maintenance

Update the responsible file in the same change. Use relative links and ISO dates with timezone where relevant. Keep an English GitHub Markdown index and preserve evidence when moving records.

| Change | Update |
| --- | --- |
| Rules or handoff | AGENTS.md or HANDOFF.md and affected guides |
| Architecture or technical decision | ARCHITECTURE.md and relevant standards, record the decision and evidence in docs/DECISIONS.md |
| Approved plan or feature | ROADMAP.md for plan changes, affected phase documents for features |
| Access, publication or security | Matching docs/policies guide and SECURITY.md if reporting changes |
| Checks | TESTING.md and applicable phase criteria |
| Every completed CI | PROJECT_STATUS.md first, preserve older evidence in docs/history/CI_HISTORY.md with a backlink |
| Document added, renamed or moved | docs/README.md, inbound links and documentation checks |

## Repository synchronization (mandatory, cross-project policy)

- After every completed CI run, including failures and cancellations, inspect its actual result and update the repository's canonical PROJECT_STATUS.md with the run link, tested commit, job/test/audit results, failed or skipped checks, verified progress, blockers and next action before the next implementation push. Reconcile any completed runs not yet recorded. Do not increase progress without evidence. If the next change is ready, combine the status update with it; otherwise use a strictly status-only documentation commit with [skip ci] to avoid an endless CI/reporting loop. Never skip CI for source, dependency, workflow, rule or other substantive changes. Keep CI read-only and never expose secrets in public reports.
- Whenever the user adds, changes or removes a project rule, update the canonical rule file in that project's GitHub repository in the same change, including removal or replacement of obsolete instructions and synchronization of affected documents. Conversation or memory alone is not the source of truth. These two requirements apply to every current and future project; use each project's existing canonical files rather than duplicating contradictory rules.

- Keep the root package explicitly ESM (type: module) and use explicit CommonJS interop only where needed. Use reviewed official GitHub Actions pinned to full commit SHAs, compatible with the supported Node runtime; retain read-only CI, no persisted checkout credentials, and no unnecessary automatic caching. Diagnose runtime deprecations rather than suppressing warnings. See docs/architecture-standard.md.

- Approved CI caching exception: use only the synthetic, secret-free Next.js .next/cache build cache on trusted main push runs, with keys scoped by OS, architecture, actual Node version and dependency/configuration/source inputs. Do not persist node_modules, pnpm store, complete build outputs, credentials or private runtime data. Keep PR/non-main builds cold, all quality gates mandatory and cache misses non-fatal. The owner selected all actions with repository-wide SHA enforcement disabled on 2026-12-13. Keep reviewed full commit pins in project workflows, including actions/checkout, actions/setup-node and actions/cache in .github/workflows/ci.yml. Review pins in code because the repository setting does not enforce them. Reassess cache contents before real-data integration; never increase cache storage or enable billable capacity without approval. See docs/architecture-standard.md.

- NovelKioku project-owned software is licensed under GNU AGPL v3.0 only (SPDX AGPL-3.0-only). Preserve the full LICENSE, copyright and applicable third-party notices, and compatible dependency licensing; comply with corresponding-source requirements, including section 13 for modified network-served versions. Maintain a visible source link and verify access to the corresponding deployed version's source before production release. Do not treat private library content, translations, secrets, personal data or third-party materials as licensed by the project software license. Do not change the license without the user's approval.

- Preserve the checksum-verified initial metadata migration under supabase/migrations/20261212100105_initial_metadata.sql. Do not edit the accepted baseline; use new CLI-generated reviewed migrations for schema changes, updating the isolated SQL verification sequence and documenting compatibility/rollback. Never link or apply to production without explicit approval. The historical draft files/generator are not production migration sources.

## Document handoffs

When the user sends a project task document to Codex, start the described work immediately without a separate start confirmation. Verify the current repository and CI, respect the document's scope and stopping point, and retain all separate permissions for sensitive operations. A reference document alone does not authorize unrelated actions.

## CLI handoff policy

- For the chat-side agent before transfer to Codex, when the next development step requires hands-on CLI execution (including local PostgreSQL/Supabase migration work, environment setup, provider tooling or local integration tests), stop before performing that step, inform the user and prepare a concrete Codex handoff with current HEAD/CI, verified progress, required commands or checks, constraints and acceptance evidence. The user decides when to transfer the session to Codex. Do not substitute remote terminal operations or newly constructed CI jobs to bypass this boundary. Normal existing automatic CI for repository-only updates remains allowed. Synchronize status/rules before handoff; do not credit unverified work. Resume from actual Codex commits and CI results when the user returns.

## R2 telemetry and Phase 03.7 acceptance

Owner decision, 2026-12-12: manual verification of actual R2 billing-period usage or remaining quota is no longer a prerequisite for development, milestone acceptance, or otherwise authorized R2 writes. Delayed or unavailable R2 billing telemetry alone must not block such work. Phase 03.7 is accepted under this revised scope on the verified measurement evidence. Keep usage accounting, conservative bounded batches and retries, local reservations, budget alerts and the advisory quota calculator; do not invent a zero usage reading or describe alerts as hard spending caps. Unknown R2 billing telemetry may be handled by a documented operator-authorized bounded operation, not by fabricating meter inputs or disabling security checks. Stop/defer on known exhaustion or material cost risk; retain the zero-recurring-cloud-cost target, no automatic paid upgrades, and other providers' existing controls. Actual R2 writes can incur charges even with alerts. This decision does not waive identity, authorization, private storage, encryption, independent verified recovery, data integrity, or production change approvals. Real Vietnamese content may be imported only once those separate readiness requirements are met and the actual data and destination are identified.

## Persistent administrator sessions

The hosted single administrator uses persistent sign-in with rolling cookie and database deadlines. Keep short-lived Auth tokens, server-side rotation, live verification and logout revocation. See [account access](docs/policies/account-access.md). Earlier isolated Phase 04 session limits remain scoped to those fixtures.
