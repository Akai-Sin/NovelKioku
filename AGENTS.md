# NovelKioku engineering instructions

- Follow NovelKioku Development Plan. Work on the current software phase and its documented parallel infrastructure track only; do not silently expand scope.
- Store Vietnamese translations only. Do not persist Japanese original chapter text, bilingual documents or source revisions in any storage, cache, search index, backup, log or export. Translation Studio edits Vietnamese text only. Optional source URLs or external identifiers may be retained as provenance metadata; never fetch or retain source text as part of this workflow.
- Privacy, security, data portability, and performance are requirements. Prefer free cloud quotas; no paid resource activation without explicit approval.
- The GitHub source repository is public. The application and user data remain private. Never put real translations, private data, access tokens or credentials in Git, issues, PRs, previews, CI logs, artifacts or test fixtures. Keep CI read-only and secret-free for untrusted contributions; never execute untrusted PR code with privileged tokens.
- Use strict TypeScript; validate external input; keep server-only secrets out of browser code.
- Use pnpm and commit the lockfile. Review dependencies and security advisories before installation or updates.
- Use fake fixtures until authentication, authorization, encryption and recovery are verified.
- Run lint, typecheck, tests, audit, build and HTTP smoke checks; report actual results. Do not mark unrun checks as passed.
- Develop on main before the official release. Check that prior CI is complete before pushing another change; do not cancel or overlap active CI runs.
- Consult the selected research findings in ROADMAP.md and docs/research/foundation-baseline.md; distinguish decisions from hypotheses and record evidence before adoption.
- Update PROJECT_STATUS.md after each verified milestone. Phase 02 software work may proceed with Phase 01 infrastructure gates still open, as documented in ROADMAP.md. Do not mark any phase accepted without all its acceptance evidence. Test adapters must never be production fallback implementations.
- Do not change production resources or deploy real data without explicit approval.
