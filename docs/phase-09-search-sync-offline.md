# Phase 09 — Search, Sync & Offline

Opened 2026-12-14 ICT on owner continuation after Phase 08 acceptance. Proposed seven equal checkpoints within the existing 7% roadmap weight (one overall percentage point each). Initial verified status 0/7, 78% weighted, eight completed phases. No change to release scope, privacy boundary or free-tier target. The public preview stays synthetic.

## Execution checkpoints

| Step | Scope | Acceptance evidence |
| --- | --- | --- |
| 09.1 | Search, sync and offline capability/threat design | Review current catalog, encrypted text, browser/session and recovery boundaries; document privacy, cost and deferred scope; normal CI |
| 09.2 | Typed search contracts and Vietnamese matching | Exact scoped queries/results, bounded literal matching and deterministic pagination, Unicode/relevance tests |
| 09.3 | Admitted catalog metadata search | Restricted Supabase SQL capability, indexed plan evaluation, owner isolation, relevance, limits and restore evidence |
| 09.4 | Bounded verified chapter search evaluation | Separate adapter over authenticated current Vietnamese chapter text; privacy/storage/traffic comparison and synthetic tests; no durable plaintext index |
| 09.5 | Private search presentation and refresh | Accessible isolated search UI, scoped handles, stale-result protection, explicit refresh/reopen; no unauthorized prefetch |
| 09.6 | Sync and offline policy evaluation | Verify current cross-session refresh/conflict behavior, online-only private-data failure and teardown, evaluate supported offline runtime and threat model; keep unsupported durable offline/SQLite deferred |
| 09.7 | Integration and acceptance | End-to-end relevance, authorization, bounded operations, current revision consistency, offline/privacy and independent recovery evidence; record actual supported and deferred capabilities |

## 09.1 proposed capability and threat design

### Baseline and data classification

Follow ROADMAP.md: catalog metadata search in Supabase first; evaluate diacritic-aware Vietnamese chapter search separately with documented privacy and storage budget. Searchable encryption, CRDT/collaboration, offline SQLite and vector databases are not release prerequisites. Do not introduce them merely to close this phase. Search, sync and offline evaluation must not bypass existing production/readiness gates.

Current catalog tables contain owner-scoped novel/volume/chapter titles, stable IDs, positions and optional provenance. Existing catalog read RPC uses restricted roles, forced owner RLS, exact ancestry and bounded keyset pagination. It does not provide title search. Existing indexes primarily support identity, provenance and order. Do not mutate accepted migrations; use a reviewed new CLI-generated migration only for required search SQL/indexes. Catalog metadata and queries are private, even though titles are not chapter ciphertext. Never fetch source URLs or persist original Japanese text. Do not include provenance in ordinary results by default. Avoid private search queries in URLs, analytics, logs, build caches, public pages and test artifacts.

### Metadata search

Propose literal Vietnamese title search with case-insensitive, diacritic-aware matching as an explicitly reviewed comparison projection, never a rewrite of stored title. Define NFC/NFD equivalence, accent folding including đ/Đ, literal punctuation, whitespace, empty/oversized queries, stable ranking and exact original title output. Evaluate exact/diacritic-preserving matches before folded matches, then deterministic ID tie breaks. Define prefix versus substring scope and test Vietnamese relevance (e.g. distinguish exact accented matches and broader accent-folded alternatives). No arbitrary regex, wildcard injection, arbitrary SQL sort or unbounded offset. Proposed initial query budget 1–128 Unicode scalars and 512 UTF-8 bytes; page 1–20 results with bounded lookahead. Review actual encoded response cap and stable scoped keyset cursor before implementation. These are design proposals, not tested limits.

Validate decoded shape before private I/O; live configured-owner admission before SQL. Derive owner from trusted Auth; scope by actual catalog ancestry. Prefer dedicated least-privilege search login/call/definer, forced RLS, fixed search path, minimal column SELECT, static parameterized SQL. No admin/service-role fallback, browser SQL or arbitrary owner IDs. Use bounded execution, queue/connection/statement and cancellation limits consistent with current catalog. Avoid broad scanning/expensive wildcard queries: compare owner-filtered index strategies and extension availability using actual disposable PostgreSQL/Supabase, measure EXPLAIN and storage overhead on representative and separate scale fixtures. Do not assume installed unaccent/trigram or immutable collation behavior. Choose only supported tested implementation; derived title comparison index remains private metadata and is rebuilt from restored canonical rows. No new persistent derived state unless independently reviewed and recovered. Document concurrent edit behavior (page snapshots, stale cursors, refresh; no global snapshot guarantee).

### Chapter search evaluation

Chapter bodies are NKCE1 ciphertext in private R2; current reader verifies digest, context, key version, AEAD, strict UTF-8 and keyed proof for exact committed revision. PostgreSQL must not receive chapter plaintext, excerpts or normalized full text. Do not add plaintext inverted index, embeddings, deterministic token hashes, external AI/search provider, or decrypt entire library on each query. Start with narrowly bounded opt-in search of an admitted selected current chapter already verified in memory; evaluate a separate adapter for a small explicit candidate set only if privacy, latency, memory and R2 read budget justify it. Reuse trusted admitted reader, enforce byte and candidate caps, no prefetch, no draft/pending/history search by default, exact revision-bound results and scalar-safe offsets, inert snippets only if necessary and within private session. Preserve exact Vietnamese text and explain folded match mapping, no stale offsets after revision change. Compare metadata-only search, in-memory find and any proposed broader adapter with measured synthetic counts/bytes and limitations. Do not claim global full-text search if only selected chapter evaluation is accepted.

### Sync and offline

Current private browser policy is no-store with live admission, isolated opaque handles and transient text. Existing immutable publication, optimistic expected-base/version, exact retry and revision-bound locator protocols are the source of truth. Define explicit refresh/reopen across independently admitted sessions: stale state must not overwrite newer content, uncertain receipts must reconcile exact intent, old search results and offsets require revision verification. No polling storm, automatic conflict merging, background sync or claim of multi-device offline editing. Test disconnected/expired/revoked sessions, pending work and teardown. Preserve no-store/private route and public bundle isolation.

Private durable offline plaintext, Cache Storage, IndexedDB, localStorage and service worker caches remain disabled. Evaluate actual supported browser/SQLite runtime, device key custody, revocation/expiry, shared-device risk, logout cleanup limits, recovery, conflict semantics, capacity and security before any future opt-in persistent offline design. For current roadmap, explicitly document offline limitations and safe online-only failure, not a completed offline reader. No memory-erasure guarantee; no durable offline feature without separately reviewed authorization and evidence. Public static assets remain distinct from private data. Never weaken live admission to make offline demo work.

### Recovery, performance and acceptance

Preserve eleven accepted migrations, authenticated archive v4 (older formats 1–3), exact canonical catalog/committed/draft/locator projection, independent operator fence and clean restore. If new restricted login is needed, extend ledger/replay/rollback/generated types and fence; verify search against restored original titles and selected exact bodies. Keep combined 64 object reservations, 8 MiB declared ciphertext, 64 draft receipts and existing recovery budgets. Scale/search fixtures separate from bounded archive. No hosted schema/index, live R2, paid service or deployment. Record actual query plan, Auth/SQL/GET/PUT attempts, byte counts, response/storage size, latency and RSS with synthetic data. Report relevance cases, privacy and accessibility including keyboard/focus, reflow, forced colors, 200% text and inert snippets. Physical mobile, manual AT, hosted readiness, key custody and operational retention remain separate.

## Review and next action

09.1 is design-only and pending review/normal CI. Next 09.2 may proceed as pure typed repository-only contracts after verification. Stop before CLI-dependent SQL/provider/browser work under AGENTS.md. CodeQL remains disabled; do not change settings or deploy Vercel. The checkpoint plan deliberately separates implemented search from evaluated/deferred offline and broader search scope; do not claim unsupported capabilities or change roadmap weights.
