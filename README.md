# NovelKioku

Private digital library and Vietnamese translation management platform. Only Vietnamese-translated chapter content is stored, edited, searched, exported and backed up. Japanese original chapter text is out of scope; optional source URLs or external identifiers are provenance metadata only.

Phase 01 — Foundation (in progress). This package is a source scaffold, not a released application. It contains no real novels or credentials. Do not upload real data.

## Windows setup

Install Node.js 24 LTS and Git from their official sites. Open PowerShell in this folder.

```powershell
npm install --global pnpm@11.29.0
powershell -NoProfile -File .\scripts\check-env.ps1
pnpm install --frozen-lockfile
pnpm audit --audit-level high
pnpm check
pnpm dev
```

Open http://localhost:3000 and http://localhost:3000/api/health. The health endpoint only verifies the app process, not cloud services. Stop with Ctrl+C. The committed `pnpm-lock.yaml` is required for reproducible installation. `pnpm check` builds the app and starts a temporary local production server on port 3100 for HTTP smoke checks; leave this port free. The smoke script stops its server after testing.

If PowerShell blocks the script, inspect it and run the checks manually (`node -v`, `npm -v`, `pnpm -v`, `git --version`). Do not change machine-wide policy.

## GitHub

The public source repository already exists. The deployed library and its data remain private. The npm package remains non-publishable (`private: true`). Clone it with `git clone https://github.com/Akai-Sin/NovelKioku.git`. Develop on `main` while there is no official release, and verify the previous CI run has finished before pushing another change. GitHub Actions checks Linux and Windows. Never commit secret values.

## Preview

Import the public repository into Vercel Hobby, choose Next.js, Node 24 and pnpm, use the committed lockfile. Deploy demo-only content. Test `/` and `/api/health`. Production data and credentials are prohibited until the security and recovery gates pass. Repository visibility and noindex do not secure a deployed URL. Do not expose real data, credentials or private metadata in source, issues, CI logs or artifacts.

See `ROADMAP.md`, `PROJECT_STATUS.md`, and `docs/phase-01-foundation.md`.

## Official domain

`novelkioku.com` is the official domain, managed through Cloudflare DNS and attached to the Vercel project `novelkioku`. Only the Foundation demo may be exposed until application authentication and recovery gates pass. Do not publish private content on any deployment. Verify DNS and HTTPS independently before declaring the custom domain operational.
