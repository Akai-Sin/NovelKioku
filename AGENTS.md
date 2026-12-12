# NovelKioku engineering instructions

- Follow NovelKioku Development Plan. Work on the current phase only; do not silently expand scope.
- Store Vietnamese translations only. Do not persist Japanese original chapter text, bilingual documents or source revisions in any storage, cache, search index, backup, log or export. Translation Studio edits Vietnamese text only. Optional source URLs or external identifiers may be retained as provenance metadata; never fetch or retain source text as part of this workflow.
- Privacy, security, data portability, and performance are requirements. Prefer free cloud quotas; no paid resource activation without explicit approval.
- Never put real translations, private data, access tokens or credentials in Git, previews, logs or test fixtures.
- Use strict TypeScript; validate external input; keep server-only secrets out of browser code.
- Use pnpm and commit the lockfile. Review dependencies and security advisories before installation or updates.
- Use fake fixtures until authentication, authorization, encryption and recovery are verified.
- Run lint, typecheck, tests, audit, build and HTTP smoke checks; report actual results. Do not mark unrun checks as passed.
- Develop on main before the official release. Check that prior CI is complete before pushing another change; do not cancel or overlap active CI runs.
- Consult the selected research findings in ROADMAP.md and docs/research/foundation-baseline.md; distinguish decisions from hypotheses and record evidence before adoption.
- Update PROJECT_STATUS.md after each verified milestone. Do not advance phases until acceptance criteria pass.
- Do not change production resources or deploy real data without explicit approval.
