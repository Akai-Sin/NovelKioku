# Foundation research baseline

Status: planning and decision record, not a security audit or implemented architecture. Source: selected findings already integrated in ROADMAP.md. No new research results or provider entitlement checks are asserted.

Consult the [decision register](../DECISIONS.md) and [current architecture](../../ARCHITECTURE.md) before applying any research proposal.

## Architecture and scope

- Public source repository, private application/data. CI and fixtures contain no secrets or real translations; untrusted PRs receive no privileged tokens.
- One personal web application (Next.js on Vercel proposed); separate catalog, content, reader, editor, auth and recovery module boundaries.
- Adopt Supabase PostgreSQL for metadata and transactional revision pointers; private R2 for every Vietnamese chapter body, draft, committed revision and cover. A DB-only content store is excluded by the recorded storage decision.
- No original-language chapter text, bilingual content, full-text copies or chapter excerpts in PostgreSQL. Optional provenance URL/ID is metadata only.
- Evaluate authorized server streaming versus short-lived signed URLs in Phase 02; choose using privacy, authorization, latency and free-tier request budgets. No cloud resources provisioned by this document.

## Data classification

| Class | Examples | Expected handling |
| --- | --- | --- |
| Public demo | Synthetic UI and health status | No real content, no credentials |
| Private metadata | Catalog, provenance, object references, progress | Auth and least privilege; DB RLS planned |
| Private content | Vietnamese chapter bodies, drafts, revisions, covers | Private object storage; authorization per request, encryption design pending |
| Restricted secrets | Credentials, key material, recovery data | Never commit or log; scoped secrets; separate backup/key custody |

## Threat model outline

| Threat | Planned control and verification |
| --- | --- |
| Unauthorized access / IDOR | Deny-by-default auth and RLS plus object-level authorization; negative cross-account tests |
| Leaked signed URLs / cached content | Short expiry or authenticated delivery; no shared plaintext cache; verify cache isolation |
| XSS / malicious import | Validate formats, sanitize rendered content, CSP design and tests; no custom crypto |
| Stale saves / DB-object partial failure | Immutable keys, verified upload then transactional pointer change, optimistic concurrency, idempotent retries |
| Credential or key loss | Scoped secret storage, key recovery and independent encrypted backups; clean restore drill |
| Quota exhaustion / provider downtime | Monitor measured metadata and object growth, request counts, hard application budgets; portable export |
| Supply-chain compromise | Frozen lockfile, CI audit and reviewed dependency changes; never expose secrets in CI |

Trust boundaries: browser to app; app to database; app/browser to authorized object delivery; app and storage to independent encrypted backup. No authorization, encryption or recovery guarantee follows merely from documenting these boundaries.

## Research decisions and gates

| Item | Decision / status | Next evidence |
| --- | --- | --- |
| Vietnamese-only content | Adopted | Import/export tests with synthetic Vietnamese Unicode |
| Metadata/content separation | Adopted | Phase 02 interface prototype and Phase 03 storage integrity tests |
| Immutable revisions and optimistic concurrency | Adopted as design | Concurrent save and failure-injection tests |
| Envelope encryption / AES-GCM / Argon2id | Evaluate, not implemented | Threat model, key custody, nonce and recovery design in Phase 04 |
| Compression gzip / Zstandard | Evaluate | Representative Vietnamese text and runtime benchmarks |
| Independent encrypted backup | Required design gate | Demonstrated restore before real content |
| Search / offline | Defer advanced options | Vietnamese relevance and privacy tests in Phase 09 |
| Cost | Free-tier-first | Confirm actual account entitlements and billing before provisioning |

Use synthetic content only until security and recovery gates pass. Do not create paid resources or claim verified quotas without account-specific evidence.
