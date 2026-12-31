<div align="center">
  <img src="public/icon.png" alt="NovelKioku logo" width="108">
  <h1>NovelKioku</h1>
  <hr>
  <p><strong>A quiet place to keep your favorite stories.</strong></p>
  <p>Published Vietnamese web novels and a private reading library.<br>
  Designed to keep chapters in order, pick up where you left off, and edit translations in one place.</p>
  <p>
    <a href="https://novelkioku.com"><img src="https://img.shields.io/badge/Website-novelkioku.com-6D588F?style=flat-square" alt="Official website"></a>
    <a href="PROJECT_STATUS.md"><img src="https://img.shields.io/badge/Status-Development%20Preview-42465E?style=flat-square" alt="Development preview status"></a>
    <img src="https://img.shields.io/badge/Stack-Next.js%20%C2%B7%20TypeScript-565377?style=flat-square" alt="Next.js and TypeScript">
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-AGPL--3.0-6D588F?style=flat-square" alt="GNU AGPL v3.0 license"></a>
  </p>
  <p>
    <a href="#the-novelkioku-workspace">Explore</a> ·
    <a href="#run-from-source">Run from source</a> ·
    <a href="ROADMAP.md">Roadmap</a> ·
    <a href="SECURITY.md">Security</a> ·
    <a href="#license">License</a>
  </p>
</div>

---

## The NovelKioku workspace

A deep blue-black palette, soft lavender accents, and a minimal layout set the tone for reading on desktop and mobile.

| Workspace | Planned features |
| --- | --- |
| **Novel Library** | Organize novels, manage chapter order, and keep track of where translations came from. |
| **Novel Reader** | Read on desktop or mobile, bookmark chapters, and resume from your saved position. |
| **Translation Studio** | Edit Vietnamese chapters, save drafts, adjust formatting, keep terminology consistent, and review revision history. |

## Development status

**98% of weighted development milestones verified** as of 2026-12-31. The [14-feature plan](docs/phases/12-release/phase-12-feature-plan.md) is accepted within its documented scope. Scheduled creation passed. Rotation, manual file preservation and owner acceptance remain open. See the [operations guide and draft release notes](docs/phases/12-release/operations.md). The Midnight Memory interface is accepted. Phase 12 has completed one of three checkpoints. Official release is pending.

[Read published stories](https://novelkioku.com/catalog) without signing in. Create a reader account at [Đăng nhập](https://novelkioku.com/login) to save [favorites](https://novelkioku.com/favorite) and [collections](https://novelkioku.com/collection). [Reading history](https://novelkioku.com/history) includes finished stories. Sign in on each device to synchronize history, reading position and font size. Guest progress stays on that browser. The [administrator](https://novelkioku.com/login) can [post a story](https://novelkioku.com/import-novel) and [manage works](https://novelkioku.com/library). Administrator sign-in persists across browser restarts and renews on use. Use [Tài khoản](https://novelkioku.com/account) to set an avatar, edit the display name, change the password or enable Authenticator. Sign out on shared devices.

[Access policy](docs/policies/account-access.md) · [Limits and recovery](docs/policies/member-publication.md) · [Project status](PROJECT_STATUS.md) · [Roadmap](ROADMAP.md)

## Run from source

You need **Git**, **Node.js 24 LTS**, and **pnpm 11.29.0**. Dependencies are installed from the committed lockfile.

```sh
git clone https://github.com/Akai-Sin/NovelKioku.git
cd NovelKioku
npm install --global pnpm@11.29.0
pnpm install --frozen-lockfile
pnpm dev
```

On Windows, you can run `powershell -NoProfile -File .\scripts\check-env.ps1` from the repository directory after installing pnpm to check your environment.

Open the [local landing page](http://localhost:3000). The [`/api/health`](http://localhost:3000/api/health) endpoint confirms that the application process is running. Press `Ctrl+C` to stop the server.

```sh
pnpm audit --audit-level low
pnpm check
```

`pnpm check` runs linting, type checks, tests, a production build, and HTTP smoke tests. Keep port `3100` free for the temporary local server used by the smoke tests. CI runs on Linux and Windows. [GitHub Actions](https://github.com/Akai-Sin/NovelKioku/actions)

## Developer documentation

[Documentation map](docs/README.md) · [Architecture](ARCHITECTURE.md) · [Testing](TESTING.md) · [Codex handoff](HANDOFF.md) · [Engineering rules](AGENTS.md) · [Security overview](docs/policies/security-overview.md)

These root guides link to the detailed architecture, test gates and current project status.

## Content and privacy

The source code is public on GitHub. Published stories are public. Drafts, personal libraries, account data and reading progress stay private. Chapter content is limited to Vietnamese translations. Source URLs and original chapter IDs can be kept as reference metadata.

**Vercel** hosts the application. **Supabase** stores catalog and account data. Encrypted story editions use private **Cloudflare R2** and Supabase Storage. The scheduled job writes encrypted archives to private R2 and Google Drive destinations. See the [privacy notice](https://novelkioku.com/privacy) and [recovery boundaries](docs/phases/12-release/phase-12-production-release.md#hosted-recovery-drill).

## Security

Please report suspected vulnerabilities privately using the process in [SECURITY.md](SECURITY.md). For the current security architecture, verification scope and production-readiness boundaries, see the [security overview](docs/policies/security-overview.md). Do not submit sensitive reports or private library contents through public issues.

## License

NovelKioku's project-owned software is licensed under the **GNU Affero General Public License, version 3 only (AGPL-3.0-only)**. See [LICENSE](LICENSE) for the complete terms. You may use, study, modify, and redistribute the software subject to the license, including its corresponding-source obligations for modified versions made available over a network.

See the [third-party notices](docs/third-party-notices.md) for component attribution and license texts.

This license applies to the software, not to private library data, novel translations, personal information, credentials, or third-party materials governed by their own licenses. The public [source repository](https://github.com/Akai-Sin/NovelKioku) does not make private library content public.
