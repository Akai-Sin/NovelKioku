# NovelKioku engineering instructions

- Follow NovelKioku Development Plan. Work on the current phase only; do not silently expand scope.
- Privacy, security, data portability, and performance are requirements. Prefer free cloud quotas; no paid resource activation without explicit approval.
- Never put real translations, private data, access tokens or credentials in Git, previews, logs or test fixtures.
- Use strict TypeScript; validate external input; keep server-only secrets out of browser code.
- Use pnpm and commit the lockfile. Review dependencies and security advisories before installation or updates.
- Use fake fixtures until authentication, authorization, encryption and recovery are verified.
- Run lint, typecheck, tests and build; report actual results. Do not mark unrun checks as passed.
- Update PROJECT_STATUS.md after each verified milestone. Do not advance phases until acceptance criteria pass.
- Do not change production resources or deploy real data without explicit approval.
