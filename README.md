# NovelKioku

Private digital library and Vietnamese translation management platform. Only Vietnamese-translated chapter content is stored, edited, searched, exported and backed up. Japanese original chapter text is out of scope; optional source URLs or external identifiers are provenance metadata only.

Phase 01 — Foundation (in progress). This package is a source scaffold, not a released application. It contains no real novels or credentials. Do not upload real data.

## Windows setup

Install Node.js 24 LTS and Git from their official sites. Open PowerShell in this folder.

```powershell
npm install --global pnpm@11.29.0
powershell -NoProfile -File .\scripts\check-env.ps1
pnpm install --no-frozen-lockfile
pnpm audit --audit-level high
pnpm format
pnpm check
pnpm dev
```

Open http://localhost:3000 and http://localhost:3000/api/health. The health endpoint only verifies the app process, not cloud services. Stop with Ctrl+C. Commit the generated `pnpm-lock.yaml` before enabling CI. Subsequent installs use `pnpm install --frozen-lockfile`.

If PowerShell blocks the script, inspect it and run the checks manually (`node -v`, `npm -v`, `pnpm -v`, `git --version`). Do not change machine-wide policy.

## GitHub

Create a private, empty repository named NovelKioku (no README/license/gitignore). Then after local checks pass:

```powershell
git init -b main
git add .
git commit -m "Initialize NovelKioku foundation"
git remote add origin https://github.com/Akai-Sin/NovelKioku.git
git push -u origin main
```

Only do this for a new empty repository; if it already exists, clone and inspect it first. Never commit secret values. Enable branch checks after first green CI.

## Preview

Import the private repository into Vercel Hobby, choose Next.js, Node 24 and pnpm, use the committed lockfile. Deploy demo-only content. Test `/` and `/api/health`. Production data and credentials are prohibited until the security and recovery gates pass. A private repository and noindex do not secure a deployed URL.

See `ROADMAP.md`, `PROJECT_STATUS.md`, and `docs/phase-01-foundation.md`.
