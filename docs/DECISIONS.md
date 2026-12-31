# Architecture decision register

Use the stable ID when citing a decision. Dates denote the documented decision or scoped acceptance explicitly identified below. An unknown date, rationale or alternative remains unverified. Accepted means binding in the named scope only. Record new proposals separately and retain superseded records. Allowed states are Proposed, Accepted, Rejected, Superseded and Deprecated. See the [map](README.md) and [rules](../AGENTS.md).

## Original storage and architecture decisions

[Phase 02 acceptance](phases/02-architecture/phase-02-acceptance.md) establishes design and synthetic prototype scope on 2026-12-12. Original headings retain their IDs and detailed tradeoffs.

### ADR-001 — split metadata and immutable content

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (phase acceptance, individual date unverified) |
| Status | Accepted |
| Context | Object and index workloads differ |
| Decision | Split Supabase PostgreSQL metadata from immutable private Cloudflare R2 content |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Keep content outside the relational metadata budget |
| Consequences | Verify object identity and database references together |
| Scope | Phase 02 design and synthetic prototypes |
| Evidence | [Original ADR-001](phases/02-architecture/phase-02-system-architecture.md#adr-001-split-metadata-and-immutable-content) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### ADR-002 — recoverable publication request (prototype)

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (phase acceptance, individual date unverified) |
| Status | Accepted |
| Context | Writes span two providers |
| Decision | Use recoverable publication requests |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Retries must preserve the committed head |
| Consequences | Track pending and committed outcomes |
| Scope | Phase 02 design and synthetic prototypes |
| Evidence | [Original ADR-002](phases/02-architecture/phase-02-system-architecture.md#adr-002-recoverable-publication-request-prototype) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### ADR-003 — private chapter delivery

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (phase acceptance, individual date unverified) |
| Status | Accepted |
| Context | Chapter objects are private |
| Decision | Authenticate private delivery on the server |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Enforce authorization at delivery |
| Consequences | Keep provider access server-side |
| Scope | Phase 02 design and synthetic prototypes |
| Evidence | [Original ADR-003](phases/02-architecture/phase-02-system-architecture.md#adr-003-private-chapter-delivery) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### ADR-004 — recovery manifest prototype

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (phase acceptance, individual date unverified) |
| Status | Accepted |
| Context | Recovery crosses stores |
| Decision | Describe revisions in a recovery manifest |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Preserve object associations |
| Consequences | Validate references before recovery |
| Scope | Phase 02 design and synthetic prototypes |
| Evidence | [Original ADR-004](phases/02-architecture/phase-02-system-architecture.md#adr-004-recovery-manifest-prototype) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### ADR-005 — TypeScript-first and free-first long-term standard

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (phase acceptance, individual date unverified) |
| Status | Accepted |
| Context | Long-term maintenance within free quotas |
| Decision | Prefer strict TypeScript and free-tier operation |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Limit language and provider fragmentation |
| Consequences | Review exceptions and usage |
| Scope | Phase 02 design and synthetic prototypes |
| Evidence | [Original ADR-005](phases/02-architecture/phase-02-system-architecture.md#adr-005-typescript-first-and-free-first-long-term-standard) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### ADR-006 — incremental dependency boundary enforcement

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (phase acceptance, individual date unverified) |
| Status | Accepted |
| Context | Layers can drift |
| Decision | Check module boundaries incrementally |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Detect invalid dependencies early |
| Consequences | Retain runtime authorization checks |
| Scope | Phase 02 design and synthetic prototypes |
| Evidence | [Original ADR-006](phases/02-architecture/phase-02-system-architecture.md#adr-006-incremental-dependency-boundary-enforcement) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### ADR-007 — canonical revision metadata boundary

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (phase acceptance, individual date unverified) |
| Status | Accepted |
| Context | Revision identity must be stable |
| Decision | Validate canonical revision metadata |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Preserve consistent identities |
| Consequences | Reject malformed inputs |
| Scope | Phase 02 design and synthetic prototypes |
| Evidence | [Original ADR-007](phases/02-architecture/phase-02-system-architecture.md#adr-007-canonical-revision-metadata-boundary) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### ADR-008 — bounded recovery verification preflight

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (phase acceptance, individual date unverified) |
| Status | Accepted |
| Context | Recovery can exceed resource budgets |
| Decision | Preflight bounded verification |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Avoid unbounded work |
| Consequences | Track limits before object reads |
| Scope | Phase 02 design and synthetic prototypes |
| Evidence | [Original ADR-008](phases/02-architecture/phase-02-system-architecture.md#adr-008-bounded-recovery-verification-preflight) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### ADR-009 — bounded object read contract and provider acceptance handoff

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (phase acceptance, individual date unverified) |
| Status | Accepted |
| Context | Provider reads need enforced limits |
| Decision | Specify bounded object reads |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Prevent oversized transfers |
| Consequences | Test provider behavior independently |
| Scope | Phase 02 design and synthetic prototypes |
| Evidence | [Original ADR-009](phases/02-architecture/phase-02-system-architecture.md#adr-009-bounded-object-read-contract-and-provider-acceptance-handoff) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### ADR-010 — bounded stream reader prototype

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (phase acceptance, individual date unverified) |
| Status | Accepted |
| Context | Streams can violate declared sizes |
| Decision | Bound reads during consumption |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Enforce the actual byte budget |
| Consequences | Terminate oversized reads |
| Scope | Phase 02 design and synthetic prototypes |
| Evidence | [Original ADR-010](phases/02-architecture/phase-02-system-architecture.md#adr-010-bounded-stream-reader-prototype) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### ADR-011 — durable publication protocol prototype with on-disk metadata

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (phase acceptance, individual date unverified) |
| Status | Accepted |
| Context | Process interruption can leave partial publication |
| Decision | Model durable publication on disk |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Exercise restart behavior |
| Consequences | Keep the adapter test-only |
| Scope | Phase 02 design and synthetic prototypes |
| Evidence | [Original ADR-011](phases/02-architecture/phase-02-system-architecture.md#adr-011-durable-publication-protocol-prototype-with-on-disk-metadata) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### ADR-012 — consistent committed-only recovery snapshot prototype

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (phase acceptance, individual date unverified) |
| Status | Accepted |
| Context | A snapshot can observe partial writes |
| Decision | Capture committed data consistently |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Exclude pending operations |
| Consequences | Test recovery against a consistent head |
| Scope | Phase 02 design and synthetic prototypes |
| Evidence | [Original ADR-012](phases/02-architecture/phase-02-system-architecture.md#adr-012-consistent-committed-only-recovery-snapshot-prototype) |
| Supersedes | None recorded |
| Superseded by | None recorded |

## Project and operational decisions

### NK-013 — System boundaries

| Field | Record |
| --- | --- |
| Date | Decision date unverified |
| Status | Accepted |
| Context | Feature areas share storage |
| Decision | Use a modular monolith with provider-neutral ports |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Keep provider-specific operations outside core modules |
| Consequences | Enforce imports in CI |
| Scope | Architecture |
| Evidence | [Source](../ARCHITECTURE.md) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### NK-014 — Vietnamese content only

| Field | Record |
| --- | --- |
| Date | 2026-11-29 (scope record) |
| Status | Accepted |
| Context | The editor manages Vietnamese translations |
| Decision | Keep Vietnamese translations only, excluding Japanese text and bilingual sources across logs, backups and exports |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Limit stored material to approved content |
| Consequences | Provenance metadata must never trigger source ingestion |
| Scope | All persistence |
| Evidence | [Source](../ROADMAP.md#content-scope--vietnamese-translations-only-2026-11-29) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### NK-015 — Cloud cost and telemetry

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (telemetry revision) |
| Status | Accepted |
| Context | Quotas and telemetry vary |
| Decision | Target zero recurring service charges except domain fees. Permit bounded authorized R2 work when telemetry lags |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Missing billing readings do not establish exhaustion or zero use |
| Consequences | Maintain accounting and stop on known exhaustion or material cost risk |
| Scope | Operations |
| Evidence | [Source](../AGENTS.md#r2-telemetry-and-phase-037-acceptance) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### NK-016 — Envelope encryption

| Field | Record |
| --- | --- |
| Date | 2026-12-12 (design acceptance) |
| Status | Accepted |
| Context | Private objects require independent protection |
| Decision | Use server-side authenticated envelopes and versioned keys |
| Alternatives considered | Provider-only encryption and client-held keys. |
| Rationale | Protect object contents against storage-only exposure |
| Consequences | Verify key custody and restore separately |
| Scope | Isolated archive design |
| Evidence | [Source](phases/04-security/phase-04-encryption-design.md) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### NK-017 — Independent recovery

| Field | Record |
| --- | --- |
| Date | 2026-12-14 (isolated acceptance) |
| Status | Accepted |
| Context | Metadata and content are separate |
| Decision | Verify independent restoration with protected keys and matching objects |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Provider availability alone cannot demonstrate recoverability |
| Consequences | Production evidence remains required |
| Scope | Backup and restore |
| Evidence | [Source](phases/10-recovery/phase-10-backup-disaster-recovery.md) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### NK-018 — Private archive sync

| Field | Record |
| --- | --- |
| Date | 2026-12-14 (isolated acceptance) |
| Status | Accepted |
| Context | Search and session data are private |
| Decision | Keep private search online with explicit refresh |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Limit retention on the browser |
| Consequences | Separate hosted progress sync from archive refresh |
| Scope | Isolated archive |
| Evidence | [Source](phases/09-sync/phase-09-search-sync-offline.md) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### NK-019 — Midnight Memory

| Field | Record |
| --- | --- |
| Date | 2026-12-14 (owner acceptance) |
| Status | Accepted |
| Context | Cross-device navigation and reloads |
| Decision | Keep the approved responsive design and stable presentation |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Preserve the reviewed experience |
| Consequences | Compare shared screens before and after changes |
| Scope | Public UI |
| Evidence | [Source](phases/12-release/phase-12-design-direction.md) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### NK-020 — Member publication

| Field | Record |
| --- | --- |
| Date | Decision date unverified |
| Status | Superseded |
| Context | Multiple accounts could publish |
| Decision | Isolate each author's own works |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Protect ownership |
| Consequences | Keep historical identities and records isolated |
| Scope | Earlier hosted rollout |
| Evidence | [Source](history/CI_HISTORY.md#archived-handoff) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | NK-021 |

### NK-021 — Sole publisher

| Field | Record |
| --- | --- |
| Date | Decision date unverified |
| Status | Accepted |
| Context | Member publishing was retired |
| Decision | Restrict privileged sessions and publication to one administrator |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Owner instruction to restrict management |
| Consequences | Keep drafts private and public reads limited to visible works |
| Scope | Hosted stories |
| Evidence | [Source](policies/member-publication.md) · [Rules](../AGENTS.md) |
| Supersedes | NK-020 |
| Superseded by | None recorded |

### NK-022 — Reader identities and privacy

| Field | Record |
| --- | --- |
| Date | Decision date unverified |
| Status | Accepted |
| Context | Readers need private lists without publishing rights |
| Decision | Separate reader registration and sessions from administrator authentication and archive access |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Isolate personal data and privileges |
| Consequences | Readers cannot post or administer stories |
| Scope | Hosted accounts |
| Evidence | [Source](policies/account-access.md) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### NK-023 — Reading continuity

| Field | Record |
| --- | --- |
| Date | Decision date unverified |
| Status | Accepted |
| Context | Positions and preferences span devices |
| Decision | Use account-bound revision checks for history, position and size. Guests use browser storage |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Avoid stale writes across devices |
| Consequences | Do not import guest history into accounts |
| Scope | Hosted reader |
| Evidence | [Source](policies/account-access.md#reader-sync) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### NK-024 — Cross-platform CI

| Field | Record |
| --- | --- |
| Date | Decision date unverified |
| Status | Accepted |
| Context | Database and application checks differ |
| Decision | Run application jobs on Windows and Ubuntu, database integration only on Ubuntu |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Preserve environment-specific evidence |
| Consequences | Record failed, cancelled and skipped checks |
| Scope | Verification |
| Evidence | [Source](../TESTING.md) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### NK-025 — Vercel release authority

| Field | Record |
| --- | --- |
| Date | Decision date unverified |
| Status | Accepted |
| Context | Testing and deployment are separate actions |
| Decision | Keep Vercel deployments manual with explicit owner permission |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Prevent automatic production changes |
| Consequences | Keep Git deployment disabled and CI read-only |
| Scope | Hosting |
| Evidence | [Source](../AGENTS.md) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### NK-026 — Software license

| Field | Record |
| --- | --- |
| Date | Decision date unverified |
| Status | Accepted |
| Context | Network users need corresponding source |
| Decision | Preserve AGPL-3.0-only and source access |
| Alternatives considered | No alternatives verified beyond the linked record. |
| Rationale | Meet the adopted licensing obligations |
| Consequences | Exclude private content and independently licensed assets |
| Scope | Project-owned software |
| Evidence | [Source](../LICENSE) · [Rules](../AGENTS.md) |
| Supersedes | None recorded |
| Superseded by | None recorded |

### NK-027 — Feature scope before operational acceptance

| Field | Record |
| --- | --- |
| Date | 2026-12-27 ICT |
| Status | Accepted |
| Context | The owner selected 14 features before 12.2 acceptance. |
| Decision | Deliver A through F in order and measure the extension separately. |
| Alternatives considered | Reweight previously accepted phases. |
| Rationale | Preserve historical acceptance while making new prerequisites visible. |
| Consequences | Hold 12.2 acceptance until all six stages and operational checks pass. No implementation or provider changes are authorized by this record. |
| Scope | Release planning |
| Evidence | [Roadmap](../ROADMAP.md) · [Feature plan](phases/12-release/phase-12-feature-plan.md) |
| Supersedes | None |
| Superseded by | None |

### NK-028 — Optional story volumes

| Field | Record |
| --- | --- |
| Date | 2026-12-27 ICT |
| Status | Implemented for B1 review |
| Context | Reordering or renaming chapters can invalidate reading anchors. |
| Decision | Keep IDs within each encrypted edition. Seed legacy chapter IDs from the existing numeric mark, resolving duplicates within the edition. Keep volume UUIDs separate from chapter numbers. |
| Alternatives considered | Renumber bookmarks in a database migration. |
| Rationale | Preserve guest and account anchors without rewriting stored stories. |
| Consequences | Plain numbered URLs follow current order. History links carry a chapter key and return to details on missing identity. Historical ordinals can remain stale until reopened. Identical legacy anchors cannot always be distinguished. Keep a compatible decoder during rollback. |
| Scope | Public reader and administrator editor |
| Evidence | [Volume tests](../tests/volumes.test.ts) · [Publication](policies/member-publication.md) |
| Supersedes | None |
| Superseded by | None |

### NK-029 — Optional recovery without changing sign-in identities

| Field | Record |
| --- | --- |
| Date | 2026-12-28 ICT |
| Status | Owner approved design, activation subject to verification |
| Context | Readers use independent scrypt verifiers. The single administrator uses a synthetic Auth alias with optional TOTP. |
| Decision | Verify a recovery mailbox separately. Use Resend Free on a dedicated subdomain with tracking off and rolling reservations. Change only the bound administrator password through the server-only Auth Admin endpoint. |
| Alternatives considered | Replacing login aliases would change identity semantics. Hosted Auth delivery alone would exclude independent reader accounts. |
| Consequences | The mail processor handles addresses and short-lived secrets. A Supabase secret key has broad privileges. Restrict it to production server execution, rotate on exposure and keep the application closed on ambiguous reset results. |
| Evidence | [Account policy](policies/account-access.md#email-recovery), [Resend plans](https://resend.com/pricing), [Auth Admin](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid), [OWASP reset guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) |

### NK-030 — Explicit Google linking

| Field | Record |
| --- | --- |
| Date | 2026-12-28 ICT |
| Status | Owner approved for F1 alongside optional email |
| Context | Existing reader and administrator identities use different authentication stores. |
| Decision | Use a server-side Google authorization code exchange with PKCE and UserInfo. Keep a unique keyed subject mapping, the original account and the administrator factor check. |
| Alternatives considered | Automatic email matching could assign an existing library to the wrong identity. |
| Consequences | Requires Google OAuth setup, exact redirect and a server-only Supabase admin key. No mail, Drive or offline permissions. Live provider checks remain separate. |
| Evidence | [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [Supabase generateLink](https://supabase.com/docs/reference/javascript/auth-admin-generatelink), [account policy](policies/account-access.md#google-linking) |

### NK-031 — Private account address display

On 2026-12-29 ICT the owner approved showing both full addresses inside their own account controls. Extend NK-030 with the Google email scope for display only. Existing fingerprints cannot supply the labels. Use [encrypted display fields](policies/account-access.md#address-display) instead of plaintext or browser storage. The server can decrypt these fields, so keep the account secret separate from the database. No change to subject mapping, role separation or TOTP.

### NK-032 — Account change dialogs

On 2026-12-29 ICT the owner requested Thay đổi beside each address with separate small removal controls. Preserve password confirmation inside the dialogs. For Google changes keep the previous identity until the provider returns, then compare and replace the binding in one transaction. This avoids disconnecting an account on cancellation or conflict. See [Google linking](policies/account-access.md#google-linking).

### NK-033 — Role-scoped device sessions

On 2026-12-29 ICT the owner approved F2 session metadata and controls. Retain the two existing session stores and assign independent UUIDs rather than sending authentication handles to the browser. Browser and platform labels are approximate. Update on existing account checks to avoid a polling loop. Serialize device management per subject and reject stale current-session selectors. See [account access](policies/account-access.md#session-devices) for limits and rollback.

## 2026-12-29 ICT · Lost Authenticator

The owner chose [factor removal](policies/account-access.md#factor-code-storage) with password and a one-time recovery code. Keep the existing AAL2 checks and use the server-only [Auth Admin operation](https://supabase.com/docs/reference/javascript/auth-admin-deletefactor). Revoke application sessions, discard the batch and require a new sign-in. Re-enrollment is manual. Do not enroll or remove a real factor during deployment.

### NK-034 — Independent hosted application snapshots

Accepted 2026-12-29 ICT for a manual, bounded generation. The owner selected private R2 Standard and a private folder in the owner's primary Google Drive, with the recovery key and digest held separately. Read the hosted application projection and authenticated private Storage copies using existing operator access. Keep service credentials out of both archives. This separates recovery from a loss of either publishing provider without a new paid service. The two archive copies share one custody risk. Loss of the independent key prevents recovery. See [operating procedure](phases/12-release/phase-12-production-release.md#hosted-recovery-drill).

### NK-035 — Daily recovery schedule

Superseded by NK-036 before activation on 2026-12-29 ICT. Extend NK-034 with a private Windows operator task at 03:00 ICT and catch-up on sign-in. Use the existing Drive mount and a dedicated persistent R2 Object Read & Write credential scoped only to the private backup bucket. Protect configuration with current-user DPAPI. Permission includes destructive capabilities at the provider, so the runner only lists, conditionally creates and reads. Revoke it in Cloudflare when retiring or rotating the task. Never use publishing credentials for this purpose. Keep existing generations. Stop before exceeding 1 GiB of scheduled objects at either destination.

### NK-036 — Hosted daily recovery

Accepted 2026-12-29 ICT. Supersedes NK-035 before activation. Use Supabase Cron, an authenticated Edge Function, private R2 Standard and owner-authorized Google Drive access scoped to drive.file. No Windows task. The original app keys are sealed locally for recovery. The hosted operator receives a public encryption key and encrypted key material. Keep the private decryption key outside the providers. The owner approved separate Google OAuth setup and a privacy notice. Review the [operating procedure](phases/12-release/phase-12-production-release.md#scheduled-operator-procedure).

### NK-037 — Daily backup retention

Owner decision 2026-12-29 ICT. Amend NK-036 to keep the five newest automatic generations by ICT date on both providers. Exclude the manual archive, offline keys and all unrelated files. Never overwrite. Treat the scheduled namespace as single-writer.

| Data | Destination and actor | Retention and verification |
| --- | --- | --- |
| Encrypted daily copies | Locked Edge Function, private backup bucket and selected private Drive folder | Re-list after both readbacks. Require five matching pairs with valid date-bound tags before permanent deletion. Verify each older generation before removing its exact R2 key and listed Drive file ID, oldest first. |
| Manual archive and recovery keys | Original locations under owner control | Outside automatic deletion. Preserve for independent restoration. |

Only successful operator uploads are enrolled in a private Supabase registry. The single owner-approved bootstrap pair requires matching bytes, original creation times and date authentication. Match Drive ID and version or R2 ETag, last modification and (for new uploads) a random origin marker. Recheck before deletion. Preserve unmatched uploads, even with identical names or contents. If creation succeeds but enrollment fails, leave the object untouched for review. Registry metadata persists as an audit trail. The two providers cannot commit atomically. On failure stop and retry with fresh inventories. A lone expired copy is eligible only after authentication and verification of all five retained pairs. Do not replace the signing key without planning for validation of existing generations. At 13 MiB per archive, six generations use at most 78 MiB per destination before ordinary rotation. Keep the existing quota checks. Record synthetic and live evidence separately in [status](../PROJECT_STATUS.md).

### NK-038 — Recovery key custody

Owner decision 2026-12-29 ICT. The operator may store a passphrase-encrypted OpenPGP package containing the daily private key and manual checkpoint in owner-only Drive storage outside the archive directory. Keep plaintext keys and the independent passphrase outside sync roots, automation, CI and Git. The scheduled operator gets no additional permissions. Exclude this package from rotation. Losing the Drive account can also mean losing access to the keys for the R2 copy. Maintain an independently accessible encrypted copy to cover that failure.

### NK-039 — Bounded backup growth and CI cache reuse

2026-12-31 ICT. The owner requested more headroom under the existing free plans. GitHub reported 264 caches totaling 10.04 GB against a 10 GB limit. Recent Windows and Linux seeds together used about 87 MB. The proposed weekly seed remains local pending GitHub workflow access. Keep the [existing cache standard](architecture-standard.md#nextjs-ci-build-cache-approved-exception), without cache deletion permissions, retention increase or paid storage.

The [shared limits](../scripts/recovery/limits.ts) supersede the initial limits in NK-034 through NK-037 for the updated tools only. Inspect at most 1,025 rows per relation and reject overflow. Bound projected metadata to 3 MiB, total encrypted editions to 16 MiB and archives to 28 MiB including the daily authenticator. All limits apply together. Retain the 1 GiB scheduled budget per destination and five automatic generations. Keep the same formats and keys. Preserve the updated decoder even when reverting the producer, since old tools cannot open larger snapshots.

Validate the full declared edition budget before cloud reads. Use batches of up to four, recheck the projection, verify both copies and preserve the same ownership checks before any rotation. Above 5,000,000 bytes use a [Drive upload session](https://developers.google.com/workspace/drive/api/guides/manage-uploads) with one bounded PUT to the validated Google endpoint. Do not retain session URLs or retry ambiguous writes automatically. Leave unknown uploads untouched. The [Edge runtime](https://supabase.com/docs/guides/functions/limits) can still hit memory, CPU or time limits. Isolated tests establish format compatibility at sampled sizes, not provider throughput or guaranteed live capacity. No deployment or acceptance follows from these checks alone.
