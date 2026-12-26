# Phase 04 — Security & Encryption

> **Accepted for development.** Isolated archive security and recovery. [Prior phase](../03-storage/phase-03-database-storage.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-048--final-regression-results) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md) Earlier runtime descriptions apply only to this isolated scope.

Current evidence is in the [04.8 readiness matrix](phase-04-readiness.md) and [verified status](../../../PROJECT_STATUS.md). Remaining sections preserve the original planning context.

Historical status: opened 2026-12-12 after Phase 03 synthetic development acceptance. This is a proposed execution breakdown and initial threat-model review, not a claim that security gates have passed. See [roadmap](../../../ROADMAP.md), [rules](../../../AGENTS.md), [architecture](../../architecture-standard.md), [provider integration](../03-storage/phase-03-providers.md), [recovery](../03-storage/phase-03-recovery.md), and [verified status](../../../PROJECT_STATUS.md). No real content before security and independent encrypted recovery readiness. The owner-approved R2 telemetry exception remains in force.

## Execution checklist (proposed equal checkpoints within the existing 12% phase weight)

| Step | Deliverable | Evidence required |
| --- | --- | --- |
| 04.1 | Threat model, data classification and security design review | Trace current trust boundaries, assets, abuse cases, residual risks, planned tests and decisions; review design and pass normal CI |
| 04.2 | Private admission, authentication and session lifecycle | Explicit single-owner/approved-user policy, verified server sessions, controlled signup, expiry/revocation/logout and failure handling; negative tests against disposable Auth; no reliance on demo deployment protection |
| 04.3 | Authorization and least privilege | Cross-owner and cross-chapter denial across read/publish/catalog boundaries, DB role and RLS review, credential/secret isolation, no browser private provider access; disposable integration evidence |
| 04.4 | Browser and HTTP protection | Reviewed Next.js route/composition boundary, CSRF/origin policy for mutations, bounded requests, safe error mapping, XSS-safe rendering, CSP strategy, no-store and no shared private caching; actual HTTP/browser negative tests |
| 04.5 | Encryption and key custody design | Compare reviewed AEAD and key-wrapping approaches, choose threat model and key custody, versioned envelope and AAD, nonce/key lifecycle, lost-key/recovery, retry compatibility, overhead and metadata exposure review; approved ADR before implementation |
| 04.6 | Authenticated encryption implementation | Strict TS orchestration with reviewed crypto APIs, bounded parsing/decryption, unique nonce strategy, key/version validation, tamper/wrong-key rejection, no plaintext fallback; durable reservation/retry compatibility, reviewed new migrations if needed |
| 04.7 | Independent minimal encrypted recovery | Complete synthetic backup inventory and authenticated owner binding, independent backup/key recovery path, clean isolated restore, wrong key/missing/tampered/interrupted restore and rollback; measure and record evidence |
| 04.8 | Security regression and readiness review | Both OS CI green, full Ubuntu integration and negative checks; review actual hosted configuration/credentials and protected end-to-end path only with explicit scoped authorization; no real data until all readiness requirements are verified |

No phase weight or release scope change. Update the checklist only from evidence. Later Phase 10 automates/hardens recovery; 04.7 is the minimal pre-real-data requirement, not completion of Phase 10.

## Initial threat model and trust boundaries

Private single-owner archive is the product goal; an arbitrary valid Supabase account is not necessarily an admitted NovelKioku user. Public GitHub and a demo domain are not the private app boundary. Assets: Vietnamese text and revision history, titles/provenance/reading activity, ownership IDs, session tokens, restricted DB and R2 credentials, encryption and recovery keys, encrypted backup inventory and integrity state. Never store source-language chapter bodies. Treat metadata as private even if not all fields are encrypted. Treat all client inputs and retrieved provider data as untrusted; trust server configuration only after validation.

| Boundary / threat | Existing evidence or limitation | Planned response and negative evidence |
| --- | --- | --- |
| Browser → Auth/server: forged token, editable owner metadata, unapproved account, stolen session | verifyOwner checks configured /auth/v1/user endpoint, authenticated non-anonymous UUID; ignores editable metadata; no app admission or browser session lifecycle implemented | 04.2: reject unapproved, anonymous, invalid, expired or revoked identities according to verified provider semantics; fail closed on network/errors; define revocation latency, session storage and logout tests |
| Server → SQL: IDOR, injection, role leakage, exposed RPC | parameterized narrow publication function, transaction-local owner/role, isolated pool tests; hosted restricted login not proven | 04.3: verify each capability and owner binding, least privilege, direct API denial, malicious IDs and rollback/connection reuse. Never expose SQL connection or owner setting as auth |
| Server → R2: guessed keys, wrong objects, tamper, overwrite | private adapter, conditional writes, bounded reads and SHA-256; current chapter bytes are plaintext in synthetic scope | 04.3/04.6: authorize before object access, verify authenticated envelope and AAD, no public links or plaintext fallback; reject cross-scope substitution |
| Browser/HTTP: CSRF, XSS, private cache leakage, oversized requests | baseline next.config.ts security headers; no private app routes or script/style nonce policy | 04.4: use server-only composition, reviewed cookie/CSRF strategy, safe text rendering, restrictive CSP compatible with framework, no-store, generic errors, bounded input and abuse controls |
| Deployment/CI: credential leakage, untrusted code, compromised runtime | server-only import guards, secret-free read-only CI, dependency audit; no complete runtime security audit | 04.3/04.8: verify environment separation, minimal scopes, no secret logging, private build/runtime separation, credential rotation and response plan; never use privileged PR code |
| Storage/backup: disclosure, rollback, malicious manifest, lost keys | V1 manifest is plaintext metadata-only; consistency checks are synthetic, not a complete archive | 04.5–04.7: authenticated versioned envelope and inventory, explicit key custody, independent recovery copy, clean staged restore; reject missing/wrong keys, substitution and unsupported versions |
| Availability/cost: request amplification, replay, quota exhaustion | bounded adapters and advisory quota assessment; no distributed cap | Keep bounded request sizes, retries and reservations, test admission limits, record telemetry limitations; R2 manual billing verification not required, known material cost risk still matters |

A compromised trusted application runtime with access to decryption keys can read server-decrypted content. Server-side encryption is not E2EE; disk/provider encryption alone does not protect against all storage/operator threats. Decide explicitly whether the owner requires protection against runtime/operator compromise and whether a client-held key model is compatible with reader, editing, search, recovery and usability. Do not promise protection not afforded by the selected design.

## Original encryption design review requirements

Compare server-side application envelope encryption versus client-held keys using the roadmap references ([OWASP Cryptographic Storage](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html), [Key Management](https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet.html), [RFC 9106](https://www.rfc-editor.org/rfc/rfc9106)). Review current official Node crypto documentation before selecting APIs. AES-256-GCM and random per-object DEKs with a separate KEK are candidates, not approved implementation. Argon2id is a candidate only for passphrase-derived keys; separate user login from encryption key recovery. Avoid custom cryptography and do not put master keys or production secrets in Git, DB or browser bundles. Key material must not be lost with the primary provider account; document backup/rotation/revocation and disaster recovery. A password reset must not silently destroy access to historical content.

Review versioned envelope fields (algorithm, key version/wrapped DEK, nonce, tag, ciphertext length, authenticated immutable context including owner/chapter/object/format). Authenticate before rendering or committing; bound plaintext and ciphertext separately. Do not leak plaintext hashes as an accidental content-equality oracle; review whether a separate protected request fingerprint is needed. Existing SQL format/size constraints, RevisionRef and deterministic idempotency assumptions are plaintext-specific. Randomized encryption must not turn a same-request replay into a new ciphertext collision: preserve a durable reservation and reconcile exact original encrypted content or choose a reviewed equivalent protocol before changing the schema. Never reuse a nonce with different plaintext or AAD. Do not edit accepted migration bytes. No plaintext fallback; any compatibility path must be explicitly synthetic or authorized migration. Verify exact Vietnamese Unicode, tampering and retry semantics; do not implement until design review.

## Phase 04.2 implementation

04.1 was accepted at design scope. The [admission decision](phase-04-admission.md) supersedes the initial session gap above. See [status](../../../PROJECT_STATUS.md) for actual CI evidence. Browser controls, encryption and real-data readiness remain separate.

## Phase 04.3 implementation

See the [effective privilege matrix, trust limitations and credential plan](phase-04-authorization.md) and actual CI evidence in PROJECT_STATUS.md. No new catalog operations or hosted privileges.

## Phase 04.4 acceptance and Phase 04.5 design

Browser and HTTP checks accepted at isolated scope; see [browser protocol](phase-04-browser.md) and PROJECT_STATUS.md. The [encryption ADR](phase-04-encryption-design.md) was accepted for isolated server-side implementation. See [04.6 publication](phase-04-encrypted-publication.md) and [04.7 independent recovery](phase-04-independent-recovery.md). Hosted session custody and owner-controlled backup remain open.

## Phase 04 acceptance — 2026-12-13 ICT

04.1–04.8 accepted for isolated development based on [CI 49007081185](https://github.com/Akai-Sin/NovelKioku/actions/runs/49007081185) and [readiness matrix](phase-04-readiness.md). No hosted readiness or real-data authorization. Phase 05 opens only at presentation scope; all live gates remain binding.
