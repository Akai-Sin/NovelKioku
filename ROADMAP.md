# NovelKioku Development Plan

Plan and weights only. For current progress and approvals use [project status](PROJECT_STATUS.md). Dated checkpoints below retain their historical scope.

| Phase | Scope | Weight |
| --- | --- | ---: |
| [01](docs/phases/01-foundation/phase-01-foundation.md) | Foundation | 5% |
| [02](docs/phases/02-architecture/phase-02-system-architecture.md) | System Architecture | 7% |
| [03](docs/phases/03-storage/phase-03-database-storage.md) | Database & Storage | 10% |
| [04](docs/phases/04-security/phase-04-security-encryption.md) | Security & Encryption | 12% |
| [05](docs/phases/05-design/phase-05-ui-design-system.md) | UI/UX & Design System | 8% |
| [06](docs/phases/06-library/phase-06-novel-library.md) | Novel Library | 12% |
| [07](docs/phases/07-reader/phase-07-novel-reader.md) | Novel Reader | 12% |
| [08](docs/phases/08-translation/phase-08-translation-studio.md) | Translation Studio | 12% |
| [09](docs/phases/09-sync/phase-09-search-sync-offline.md) | Search, Sync & Offline | 7% |
| [10](docs/phases/10-recovery/phase-10-backup-disaster-recovery.md) | Backup & Disaster Recovery | 5% |
| [11](docs/phases/11-audit/phase-11-performance-testing-audit.md) | Performance, Testing & Audit | 7% |
| [12](docs/phases/12-release/phase-12-production-release.md) | Production & Release | 3% |

Target: stable release. Proposed stack: Next.js, TypeScript, Tailwind, Vercel, Supabase, Cloudflare R2. Confirm quota, architecture and threat model before creating persistent resources. No real content until security and recovery gates pass.

## Long-term architecture standard — 2026-12-12

TypeScript is the primary development language across all 12 phases. Maximize practical TypeScript coverage throughout the entire future roadmap: evaluate a TypeScript-first implementation for every new feature, integration, test and internal tool; use another language only for a technical requirement or demonstrated material benefit, without compromising security, maintainability or the zero-recurring-cloud-cost target. This is a continuing engineering rule, not a one-time migration or a file-count target. Adopt TypeScript-first strict typing, modular monolith with selective ports and adapters, runtime validation, provider-independent domain logic, security by design, data portability, minimal dependencies and measured performance. SQL, CSS, configuration and other languages are allowed when technically required or justified by measured benefit and maintainability. Maintain zero recurring cloud service cost as a long-term requirement (domain registration/renewal excluded), not merely a development preference. Respect free-plan eligibility and quotas; stop/defer work or evaluate compliant free alternatives if the limits cannot be met. No automatic paid upgrade. See [Architecture Standard](docs/architecture-standard.md).

Phase 02 includes staged TypeScript migration and strict type safety. Convert application helpers, unit tests and Node scripts first; retain necessary tool configurations. Add CI enforcement, then strengthen indexed access/optional property/unused-code checks in separate verified increments. Do not change phase weights or mark a phase accepted solely because files were renamed.

## Parallel development and infrastructure — 2026-12-12

Continue Phase 02 software architecture after successful Foundation software CI while Phase 01 cloud readiness remains open in a separate track. The 12 phase weights, formal acceptance criteria and release target stay unchanged. Do not credit a deferred gate as passed. Work on later software deliverables only within explicitly selected scope; use synthetic Vietnamese content, test-only adapters and no cloud credentials. No mock authentication or mock storage may become a deployed production fallback. Live provider integration, authorization, encryption, recovery and cost controls remain mandatory before real data or release. Keep the infrastructure blockers visible in PROJECT_STATUS.md.

## Official domain — 2026-12-12

Use `novelkioku.com` as the official domain with Cloudflare DNS and Vercel hosting. Foundation verifies the demo deployment, DNS and HTTPS; application-level authentication remains a later security gate. No real content before security and recovery verification. Do not activate paid services automatically.

## Repository visibility — 2026-12-12

The source repository is public; the deployed personal library, user metadata, chapter content, credentials and backups remain private. Keep public CI secret-free and read-only for untrusted contributions. Public source does not imply a public app or an open-source license.

## Content scope — Vietnamese translations only (2026-11-29)

NovelKioku is a private archive for Vietnamese-translated novel chapters. Store, edit, version, search, read, export and back up only the Vietnamese chapter text. Do not store Japanese original chapter text, parallel bilingual documents, source-text revisions, or source-text search indexes in PostgreSQL, R2, browser/offline storage, backups, logs or exports. No Japanese-text import or side-by-side original/translation editor is in scope. Optional provenance metadata (source URL or stable external chapter identifier) may be retained for attribution and duplicate detection; this is not original chapter content. Vietnamese titles are the default; author names and other essential metadata are separate from chapter text. No automatic fetching of source text is required.

Translation Studio is a Vietnamese-only editor for existing translations, drafts, formatting, terminology and revision history. Use immutable committed Vietnamese revisions and optimistic concurrency. Preserve Vietnamese text and Unicode during import/export. Benchmarks and capacity estimates must use representative Vietnamese text, actual revision counts, compression, media and backup overhead. This scope revision supersedes any earlier bilingual-content proposal; phase count, weights, target release, privacy/security and free-tier priorities are unchanged.

## Storage decision — private R2 for content, Supabase for metadata

Cloudflare R2 is the primary store for every Vietnamese chapter body from the first import. Use a private bucket for current translations, draft bodies, committed revision bodies and covers. Supabase PostgreSQL holds the catalog, chapter order, encrypted commit sequences, reserved request identities and planned draft references, object keys, byte lengths, integrity metadata, bookmarks and reading progress. A source URL or episode ID is optional provenance metadata. Chapter bodies, rendered copies, excerpts and normalized full text do not belong in PostgreSQL.

- **Read a chapter.** Authorize the owner and select the greatest committed sequence in nk_cipher.commits for that chapter. The trusted server must verify the exact NKCE bytes, authenticate and decrypt with the pinned keys, and check the request HMAC before delivering text. R2 links expose ciphertext only. A library or contents page reads metadata only.
- **Save and publish.** Skip unchanged draft autosaves. Write changed content under a new opaque object key and verify the upload before updating the pointer in a database transaction. Check the expected base revision or draft version to prevent stale saves from replacing newer work. Preserve conflicting drafts. Make retries idempotent and clean up unreferenced objects only after a grace period and a reference check. A future restore-as-new operation needs reviewed re-encryption because NKCE binds the revision and object UUIDs. Independent recovery preserves both original identities.
- **Measure and recover.** Track Supabase bytes per chapter and revision (including indexes) separately from R2 bytes, object counts and monthly read/write requests. Test Vietnamese Unicode round trips, failed uploads, failed pointer updates, concurrent saves and clean restores of metadata and referenced objects. Measure opening a chapter on mobile before setting the Reader latency target.

## Research integration — 2026-11-29

These additions preserve the existing 12 phases, phase weights, release target and acceptance status. They translate selected Data & Security Research findings into deliverables and validation gates. Recommendations below are planned work, not completed implementation. Keep the deployment cloud-first and free-tier-first; verify actual quotas, billing controls and portability before provisioning.

| Phase | Research-backed additions | Acceptance evidence |
| --- | --- | --- |
| 01 — Foundation | Record architecture candidates, data classification, threat-model outline, secret hygiene, and research decision log. | Existing Phase 01 verification gates remain unchanged; no real content or persistent cloud resources. |
| 02 — System Architecture | Adopt a modular storage interface and portable content format; define trust boundaries, metadata exposure, and backup/recovery requirements. Design the metadata API and private R2 content interface, including authorization, publication and recovery. | Architecture decision records (ADRs); prototype the selected layout using synthetic Vietnamese content and record latency, request counts and quota estimates. |
| 03 — Database & Storage | PostgreSQL schema for catalog and revision metadata, R2 object references, reading progress and bookmarks. Store Vietnamese chapter, draft and revision bodies in private R2. Enforce PK/FK, uniqueness, NOT NULL/CHECK and transactions. Define stable IDs, revision lineage and current-revision pointers. | Migration and rollback tests; duplicate prevention; integrity and concurrent-write tests; storage benchmark using representative Vietnamese text. |
| 04 — Security & Encryption | Private-by-default authentication, deny-by-default RLS/authorization, least-privilege roles, private buckets, TLS and secret management. Evaluate envelope encryption using reviewed libraries, AES-256-GCM, random DEKs, protected KEKs and Argon2id where password-derived keys are appropriate. | Negative authorization tests; documented key custody, recovery, rotation, nonce uniqueness, authenticated metadata, XSS defenses and lost-key tests; select crypto design only after review. |
| 05 — UI/UX & Design System | Design clear locked/unlocked, saving, conflict and recovery states where applicable; preserve accessibility. | Responsive/accessibility checks and usable error states. |
| 06 — Novel Library | Use stable source identifiers to prevent duplicate imports; preserve imported Vietnamese text and support portable export; retain only optional source identifiers, not source text. | Import/export round trip and duplicate-import tests. |
| 07 — Novel Reader | Fetch only needed chapter content; enforce access checks and avoid unsafe plaintext caching. | Mobile/desktop latency, memory and privacy tests against agreed budgets. |
| 08 — Translation Studio | Vietnamese-only editor and immutable committed Vietnamese revisions, explicit restore as a new revision, separate draft autosave, optimistic concurrency using base revision IDs. | Concurrent edits preserve both drafts; rollback preserves Vietnamese revision history; no Japanese content or source revisions are stored. |
| 09 — Search, Sync & Offline | Start with catalog metadata search in Supabase. Evaluate diacritic-aware Vietnamese chapter search through a separate adapter with a documented privacy and storage budget. | Search relevance and privacy tests; offline SQLite deferred until needed and supported runtime verified. |
| 10 — Backup & Disaster Recovery | Independent encrypted backups of DB, content objects and required recovery metadata; portable export, documented key recovery and restore drills. Start a minimal tested recovery path before any real data; automate and harden it here. | Restore on a clean environment, check revision/content consistency, test deletion and lost-key scenarios; document measured RPO/RTO and retention. |
| 11 — Performance, Testing & Audit | Measure Supabase metadata growth, private R2 read/write latency and request volume, gzip vs Zstandard, and encryption/decryption on representative mobile devices. Test quota usage, consistency, authorization, dependencies and recovery. | Recorded p50/p95 latency, compression ratio, resource use, storage/request estimates and security regression results. |
| 12 — Production & Release | Enforce security, recoverability, quota/cost and portability gates; document migration and operational procedures. | All release gates pass; no real content until security and recovery gates pass. |

### Adopt as baseline

- Use Supabase PostgreSQL for relational metadata and transactional commit history, and private Cloudflare R2 for all chapter content and covers.
- Private authentication and least-privilege access control; RLS where PostgreSQL policies are used, with independent object-level authorization.
- Immutable committed content revisions and optimistic concurrency; drafts must not generate permanent history on every keystroke.
- Portable exports, independently encrypted backups and demonstrated restore capability.

### Validate before committing to implementation

- **Storage validation:** exercise the R2 upload and Supabase publication sequence with retries and injected failures. Verify every object referenced by a backup manifest during a clean restore. Record measured DB growth and R2 usage before importing real content.
- **Envelope encryption:** determine whether the threat model requires client-side encryption or server-side application encryption; do not describe server-accessible keys as E2EE. Use reviewed cryptographic APIs, versioned ciphertext and key metadata; test recovery before importing real data. Avoid custom cryptography.
- **Compression:** benchmark gzip and Zstandard on representative Vietnamese text. If justified, compress before encrypting; evaluate size leakage, decompression limits and runtime compatibility.
- **Backup implementation:** evaluate pg_dump and Restic or compatible tooling, separate backup credentials from app credentials, and keep an independent recovery copy. Provider snapshots alone are insufficient.

### Deferred unless justified by requirements

Searchable encryption, CRDT/collaborative editing, offline SQLite synchronization, vector databases, microservices and post-quantum migration are not current release prerequisites. Advanced search and offline capabilities remain within Phase 09 subject to scope and privacy requirements.

### Research references

- [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html), [transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html), [RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html), [backup](https://www.postgresql.org/docs/current/backup.html)
- [OWASP Cryptographic Storage](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html), [Key Management](https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet.html), [RFC 9106 (Argon2)](https://www.rfc-editor.org/rfc/rfc9106)
- [Cloudflare R2 documentation](https://developers.cloudflare.com/r2/), [Restic documentation](https://restic.readthedocs.io/)

Research basis: NovelKioku Data & Security Research, latest recorded completed run 2026-11-29; supplementary architecture prioritization from the Research project. Earlier reports were not fully retrievable. No benchmarks or provider quota verification are implied by this roadmap update.

## Phase 02 acceptance and Phase 03 execution — 2026-12-12

Phase 01 (5%) and Phase 02 (7%) are accepted; total accepted roadmap progress is 12%. Phase 02 acceptance is design/prototype evidence, not implementation of later provider, security or recovery gates. See [Phase 02 acceptance](docs/phases/02-architecture/phase-02-acceptance.md) and the [Phase 03 implementation checklist](docs/phases/03-storage/phase-03-database-storage.md). Phase 03 opens at 0/8; no phase weights, release scope or real-data gates change.

## Phase 03.7 acceptance and R2 telemetry policy — 2026-12-12

Owner decision, 2026-12-12: manual verification of actual R2 billing-period usage or remaining quota is no longer a prerequisite for development, milestone acceptance, or otherwise authorized R2 writes. Delayed or unavailable R2 billing telemetry alone must not block such work. Phase 03.7 is accepted under this revised scope on the verified measurement evidence. Keep usage accounting, conservative bounded batches and retries, local reservations, budget alerts and the advisory quota calculator; do not invent a zero usage reading or describe alerts as hard spending caps. Unknown R2 billing telemetry may be handled by a documented operator-authorized bounded operation, not by fabricating meter inputs or disabling security checks. Stop/defer on known exhaustion or material cost risk; retain the zero-recurring-cloud-cost target, no automatic paid upgrades, and other providers' existing controls. Actual R2 writes can incur charges even with alerts. This decision does not waive identity, authorization, private storage, encryption, independent verified recovery, data integrity, or production change approvals. Real Vietnamese content may be imported only once those separate readiness requirements are met and the actual data and destination are identified.

Phase weights remain unchanged. Phase 03 development checklist is 7/8 (87.5%), weighted development progress 20.75%; formal phase acceptance remains 2/12 (12% weight). Actual account-wide R2 billing-period usage remains unverified but is not an acceptance prerequisite. See PROJECT_STATUS.md. Phase 03.8 can proceed after the current documentation CI completes successfully and Codex receives the handoff. Security and independent recovery requirements remain mandatory before real content.

## Phase 03 closure and Phase 04 opening — 2026-12-12

Phase 03 accepted at synthetic development scope, 8/8, based on [CI 48994296248](https://github.com/Akai-Sin/NovelKioku/actions/runs/48994296248). Accepted development phases 3/12, weighted progress 22%. Open Phase 04 with [security and encryption execution plan](docs/phases/04-security/phase-04-security-encryption.md) and initial threat-model review. Proposed eight checkpoints retain the existing 12% weight. No Phase 04 checklist credit yet. Live authorization, hosted integration, authenticated encryption and independent clean restore remain open. The R2 telemetry exception remains binding; no manual billing verification prerequisite.

## Phase 04.4 acceptance and 04.5 opening — 2026-12-12

Phase 04.1–04.4 accepted within design/isolated scope; 4/8, weighted development 28%, fully accepted phases 3/12 (22% weight). [CI 48999891603](https://github.com/Akai-Sin/NovelKioku/actions/runs/48999891603) passed. [Proposed 04.5 encryption ADR](docs/phases/04-security/phase-04-encryption-design.md) recommends server-side application envelope encryption using reviewed built-in cryptography, not E2EE. No 04.5 credit until review and CI; no real content or hosted implementation yet. Phase weights unchanged.

## Phase 04.8 security review — 2026-12-13

The [current readiness matrix](docs/phases/04-security/phase-04-readiness.md) and [verified results](PROJECT_STATUS.md) supersede dated snapshots above. The server-side envelope ADR was accepted for isolated implementation. Encrypted publication and clean recovery are exercised with synthetic data. Hosted admission, private delivery, key custody and provider readiness remain separately gated.

## Phase 04 closure and Phase 05 opening — 2026-12-13 ICT

Phase 04 accepted at isolated development scope, 8/8, on [CI 49007081185](https://github.com/Akai-Sin/NovelKioku/actions/runs/49007081185). Four of twelve phases accepted, weighted development 34%. Hosted security and real-data readiness remain blocked per [readiness matrix](docs/phases/04-security/phase-04-readiness.md). Open Phase 05 with [UI/UX and Design System plan](docs/phases/05-design/phase-05-ui-design-system.md), proposed eight equal checkpoints within the existing 8% weight. Midnight Memory token and preview update pending CI; no Phase 05 credit yet. Phase count, weights and release requirements unchanged.

## Phase 05 closure and Phase 06 opening — 2026-12-13 ICT

Phase 05 accepted 8/8 at synthetic presentation scope on [CI 49020206833](https://github.com/Akai-Sin/NovelKioku/actions/runs/49020206833). Five of twelve phases accepted, weighted development 42%. Open [Phase 06 Novel Library](docs/phases/06-library/phase-06-novel-library.md) with eight proposed equal checkpoints in its existing 12% weight, starting with catalog capability and threat design. No 06.1 credit before review and CI. Preserve hosted security/recovery gates; UI continues evolving in functional phases. No real data or private production routes authorized.

## Phase 06 closure — 2026-12-13 ICT

[Full CI 49057710144](https://github.com/Akai-Sin/NovelKioku/actions/runs/49057710144) on e21d12b verified all eight checkpoints at isolated development scope. Six of twelve phases accepted, 54% weighted development. See [acceptance evidence](docs/history/CI_HISTORY.md#phase-068-integration-and-phase-06-acceptance--2026-12-13-ict). Stored covers remain disabled. Hosted readiness, real translations and manual accessibility validation remain open. The synthetic public snapshot reflects 7/8 at implementation time. Phase 07 has not started.

## Phase 07 opening — 2026-12-13 ICT

Phase 06 remains accepted (six phases, 54% weighted). Owner requested continuation. Open [Phase 07 Novel Reader](docs/phases/07-reader/phase-07-novel-reader.md) at 0/8 with eight proposed equal checkpoints in its existing 12% weight. Design review and normal CI pending; no 07.1 credit yet. Keep hosted, real-data and recovery gates separate. No change to phase weights or release scope.

## Phase 07 closure — 2026-12-13 ICT

[Full CI 49073761694](https://github.com/Akai-Sin/NovelKioku/actions/runs/49073761694) verified all eight [reader checkpoints](docs/phases/07-reader/phase-07-novel-reader.md) on 2283e90 for isolated development. Seven of twelve phases accepted, 66% by roadmap weight. Production, physical device measurements and manual assistive technology checks remain separate. Phase 08 has not started.

## Phase 08 opening — 2026-12-13 ICT

Phase 07 remains accepted (seven phases, 66% weighted). Owner requested continuation. Open [Phase 08 Translation Studio](docs/phases/08-translation/phase-08-translation-studio.md) at 0/8 with eight proposed equal checkpoints in its existing 12% weight. Design review and normal CI pending; no 08.1 credit yet. Vietnamese-only content, independently recovered draft/committed history, optimistic concurrency and immutable restore-as-new remain required. Hosted/real-data readiness is separate. Phase weights and release scope unchanged.

## Phase 08 closure — 2026-12-14 ICT

[CI 49161005860](https://github.com/Akai-Sin/NovelKioku/actions/runs/49161005860) on [b60014f](https://github.com/Akai-Sin/NovelKioku/commit/b60014fff8bb2400563fac731ddbc73104012fca) verified Phase 08 for isolated development on 2026-12-14 ICT. Translation Studio reached 8/8, eight of twelve phases complete and 78% weighted progress. Stop before Phase 09 pending separate owner direction. The eight [Studio checkpoints](docs/phases/08-translation/phase-08-translation-studio.md) account for the planned 12 percentage points. Hosted activation and release remain separate.

## Phase 09 opening — 2026-12-14 ICT

Phase 08 remains accepted for isolated development (8/12 phases, 78% weighted). Owner requested continuation. Open [Phase 09 Search, Sync & Offline](docs/phases/09-sync/phase-09-search-sync-offline.md) with seven proposed equal checkpoints within the existing 7% weight. Start with metadata search; evaluate bounded Vietnamese chapter search and sync/offline policy without introducing unsupported durable offline storage. No credit until evidence. Design review and CI pending, 0/7. Release scope and separate hosted readiness gates unchanged.

## Phase 09 closure — 2026-12-14 ICT

[CI 49204760399](https://github.com/Akai-Sin/NovelKioku/actions/runs/49204760399) on [ccf43c8](https://github.com/Akai-Sin/NovelKioku/commit/ccf43c8705dddfd0d04adae4559fa337eeeef4ce) verified Phase 09 for isolated development on 2026-12-14 ICT. Search, Sync & Offline reached 7/7, nine of twelve phases complete and 85% weighted progress. [Accepted scope](docs/phases/09-sync/phase-09-search-sync-offline.md) covers scoped metadata search, bounded find within a verified chapter, manual online refresh and the offline policy evaluation. Durable offline storage and background sync remain deferred. Stop before Phase 10 pending owner direction.

## Phase 10 opening — 2026-12-14 ICT

Phase 09 remains accepted for isolated development (9/12 phases, 85% weighted). Owner requested continuation. [Phase 10 Backup & Disaster Recovery](docs/phases/10-recovery/phase-10-backup-disaster-recovery.md) opened with five equal checkpoints within its existing 5% weight. Harden the already verified independent encrypted archive, generation custody, bounded orchestration, retention/lost-key and restore drills; measure RPO/RTO without inventing production guarantees. Design review passed CI #136. Track implementation evidence and verified weights in PROJECT_STATUS.md. No change to release scope, manual deployment policy or separate hosted readiness and key custody gates.

## Phase 10 acceptance — 2026-12-14 ICT

[CI #140](https://github.com/Akai-Sin/NovelKioku/actions/runs/49237702520) verified [Backup & Disaster Recovery](docs/phases/10-recovery/phase-10-backup-disaster-recovery.md) in isolated development. All five checkpoints passed. Ten of twelve phases are complete, 90% by roadmap weight. Independent hosted custody, recovery activation and operational rollback remain open. See Phase 11 below for subsequent work.

## Phase 11 acceptance — 2026-12-14 ICT

The owner authorized [11.1 baseline, 11.2 PostgreSQL growth, 11.3 object performance, 11.4 compression experiments, 11.5 browser performance and 11.6 security, license and resource audit](docs/phases/11-audit/phase-11-performance-testing-audit.md). Seven independently verified checkpoints each carry one overall percentage point within the existing 7% allocation. [11.7 final regression](docs/phases/11-audit/phase-11-acceptance.md) includes source preview verification. All seven checkpoints passed in isolation, bringing progress to 11/12 phases and 97% weighted. See PROJECT_STATUS.md for evidence. See Phase 12 below.


## Phase 12 — Production and release

Each checkpoint carries one percentage point. Follow the [release criteria](docs/phases/12-release/phase-12-production-release.md) for 12.1 interface polish, 12.2 operational readiness and 12.3 cutover and release. See [recorded milestones](docs/history/CI_HISTORY.md#phase-121-accepted--2026-12-14-ict) for the original review and subsequent deployments.

While 12.2 awaits scheduled backup evidence, the owner approved [12.3A–D source, security, performance and SEO work](docs/phases/12-release/phase-12-production-release.md#123--cutover-and-release) as preparation only. On 2026-12-31 ICT the owner approved the [remaining sequence](docs/phases/12-release/phase-12-production-release.md#123--cutover-and-release) and started E regression and F integrity. E and F passed in isolation. [G operations and H documentation](docs/phases/12-release/operations.md) are in preparation. I rollback and J final review follow separately. These tasks do not add progress credit or authorize cutover.

### Approved feature scope before 12.2 acceptance — 2026-12-27 ICT

Complete the [14-feature plan](docs/phases/12-release/phase-12-feature-plan.md) in order. A covers history and discovery (10%), B volumes and search (20%), C editing (25%), D notifications (10%), E export (15%) and F account protection (20%). These weights total 100% of the extension only. Keep 12.1 accepted at 98% overall. Require all six stages and the existing operational evidence for 12.2 (99%), followed by separately approved 12.3 (100%).

## Maintenance transition proposal

Only after all twelve phases, formal operation and explicit owner approval, consider organizing active documentation around functions and system boundaries. Aim for roughly 25–35 maintained documents and 4–6 onboarding essentials. These are planning targets. Merge duplicate guidance while preserving historical phase evidence, decision IDs, acceptance records and traceable links. Introduce CHANGELOG.md when formal release management starts. Until then retain the complete phase set.
