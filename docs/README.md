# NovelKioku documentation map

## 1. Core context

Read in order on each start or resume. Each guide owns the subject in the second column. Follow its mandatory rules and load detailed evidence only for the work in scope.

| Guide | Authority | Dependency |
| --- | --- | --- |
| [AGENTS.md](../AGENTS.md) | Development rules and approval boundaries | Applies throughout |
| [PROJECT_STATUS.md](../PROJECT_STATUS.md) | Current progress, gates and next action | Git, Actions and recorded acceptance |
| [HANDOFF.md](../HANDOFF.md) | Resuming and transferring work | Rules and verified status |
| [ROADMAP.md](../ROADMAP.md) | Approved scope and weights | Owner decisions |
| [ARCHITECTURE.md](../ARCHITECTURE.md) | System boundaries and implementation map | Decisions and standards |
| [TESTING.md](../TESTING.md) | Verification procedures | Phase criteria and [CI workflow](../.github/workflows/ci.yml) |

## 2. Standards and policies

| Guide | Authority and use |
| --- | --- |
| [Third-party notices](third-party-notices.md) | Component attribution and redistribution review |
| [This map](README.md) | Navigation, dependencies and document ownership |
| [Decision register](DECISIONS.md) | Technical decisions with evidence and replacement links |
| [Architecture standard](architecture-standard.md) | Technical constraints for architecture and code review |
| [Account access](policies/account-access.md) | Roles, sessions, reading data and identity separation |
| [Publication](policies/member-publication.md) | Administrator operations, public projection and recovery. Requires account checks |
| [Security overview](policies/security-overview.md) | Threat boundaries and readiness across both stores |
| [Security policy](../SECURITY.md) | Private vulnerability reporting |

## 3. Technical and phase context

Read the current phase and the affected contracts. The phase guides own their scoped requirements. Acceptance within a phase carries only its documented limits. Follow milestone links for exact evidence and open gates. Historical handoffs document former work only.

| Task | Phases to consult |
| --- | --- |
| Reader UI | 05, 07, 12 |
| Translation management | 06, 08 |
| Reading synchronization | 03, 04, 07, 09 and account policy |
| Storage | 02, 03, 04, 10 |
| Security review | 03, 04, 10, 11 and security policy |
| Release | 11, 12 and all unresolved earlier gates |


### Phase 01

- [phase-01-foundation.md](phases/01-foundation/phase-01-foundation.md) — Development baseline and rollback.
- [phase-01-verification.md](phases/01-foundation/phase-01-verification.md) — Foundation verification evidence.

### Phase 02

- [phase-02-acceptance.md](phases/02-architecture/phase-02-acceptance.md) — Design acceptance and open provider gates.
- [phase-02-system-architecture.md](phases/02-architecture/phase-02-system-architecture.md) — Storage contracts and original ADRs 001–012.

### Phase 03

- [phase-03-03-codex-handoff.md](phases/03-storage/phase-03-03-codex-handoff.md) — Historical transaction handoff.
- [phase-03-04-codex-handoff.md](phases/03-storage/phase-03-04-codex-handoff.md) — Historical adapter handoff.
- [phase-03-database-storage.md](phases/03-storage/phase-03-database-storage.md) — Storage execution and acceptance checklist.
- [phase-03-measurement.md](phases/03-storage/phase-03-measurement.md) — Measurement, quotas and admission.
- [phase-03-metadata-model.md](phases/03-storage/phase-03-metadata-model.md) — Metadata schema and identity constraints.
- [phase-03-providers.md](phases/03-storage/phase-03-providers.md) — Server-side adapter contracts.
- [phase-03-publication.md](phases/03-storage/phase-03-publication.md) — Idempotent publication and finalization.
- [phase-03-r2.md](phases/03-storage/phase-03-r2.md) — Private object operations and provider evidence.
- [phase-03-recovery.md](phases/03-storage/phase-03-recovery.md) — Recovery compatibility checks.

### Phase 04

- [phase-04-admission.md](phases/04-security/phase-04-admission.md) — Owner admission and session bounds.
- [phase-04-authorization.md](phases/04-security/phase-04-authorization.md) — Database privileges and authorization.
- [phase-04-browser.md](phases/04-security/phase-04-browser.md) — Browser isolation and HTTP tests.
- [phase-04-encrypted-publication.md](phases/04-security/phase-04-encrypted-publication.md) — Encrypted write and read protocol.
- [phase-04-encryption-design.md](phases/04-security/phase-04-encryption-design.md) — Key custody and envelope design record.
- [phase-04-independent-recovery.md](phases/04-security/phase-04-independent-recovery.md) — Independent synthetic restore drill.
- [phase-04-readiness.md](phases/04-security/phase-04-readiness.md) — Security regression and remaining gates.
- [phase-04-security-encryption.md](phases/04-security/phase-04-security-encryption.md) — Security checkpoint dependencies.

### Phase 05

- [phase-05-accessibility.md](phases/05-design/phase-05-accessibility.md) — Accessibility review evidence.
- [phase-05-component-guide.md](phases/05-design/phase-05-component-guide.md) — Component usage and integration review.
- [phase-05-ui-design-system.md](phases/05-design/phase-05-ui-design-system.md) — Synthetic UI system and tokens.

### Phase 06

- [phase-06-novel-library.md](phases/06-library/phase-06-novel-library.md) — Private shelf and library lifecycle.

### Phase 07

- [phase-07-novel-reader.md](phases/07-reader/phase-07-novel-reader.md) — Isolated reader, navigation and positions.

### Phase 08

- [phase-08-translation-studio.md](phases/08-translation/phase-08-translation-studio.md) — Vietnamese editing and revision history.

### Phase 09

- [phase-09-search-sync-offline.md](phases/09-sync/phase-09-search-sync-offline.md) — Private search, explicit refresh and offline limits.

### Phase 10

- [phase-10-backup-disaster-recovery.md](phases/10-recovery/phase-10-backup-disaster-recovery.md) — Restore, retention and recovery evidence.

### Phase 11

- [phase-11-acceptance.md](phases/11-audit/phase-11-acceptance.md) — Integrated acceptance and exclusions.
- [phase-11-performance-testing-audit.md](phases/11-audit/phase-11-performance-testing-audit.md) — Benchmarks and performance gates.
- [phase-11-security-audit.md](phases/11-audit/phase-11-security-audit.md) — Dependency and resource review.

### Phase 12

- [phase-12-design-direction.md](phases/12-release/phase-12-design-direction.md) — Standing Midnight Memory rules and interaction design.
- [phase-12-feature-plan.md](phases/12-release/phase-12-feature-plan.md) — Approved feature scope, dependencies, weights and acceptance checks for 12.1A–F.
- [Operations and draft release notes](phases/12-release/operations.md) — Daily signals, headroom and recovery checks.
- [phase-12-production-release.md](phases/12-release/phase-12-production-release.md) — Visual acceptance, readiness and release gates.

## 4. Reference and historical context

- [Project README](../README.md) — public introduction and contributor links.
- [Research baseline](research/foundation-baseline.md) — proposals and research inputs. Require decision evidence before adoption.
- [CI history](history/CI_HISTORY.md) — past runs, failure evidence, deployments and earlier handoffs.
- [Module guide](../src/modules/README.md) — local module orientation under the architecture standard.

## Resolving differences and updating records

Git and the checked-out files establish source behavior. [Actions](https://github.com/Akai-Sin/NovelKioku/actions) establishes job results. Use the current status for accepted progress and the authority tables above for intent. Preserve discrepancies with paths and commits. When evidence cannot resolve them, keep the latest verified decision and ask the owner. Never turn a proposal or defect into policy through documentation.

**Proposed** awaits a decision. **Approved** defines authorized intent. **In progress** is unfinished. **Implemented** identifies code. **Verified** requires a recorded check. **Accepted** requires the scoped acceptance evidence. **Superseded** points to a replacement. **Historical** retains earlier context only.

Follow [maintenance rules](../AGENTS.md#documentation-maintenance) in the same change. Update this index with any move or addition and run the [documentation checks](../TESTING.md#verification-matrix). Archive older records only after preserving the evidence and links.
