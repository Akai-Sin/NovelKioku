# Phase 03.4 private object adapter

> **Accepted for development.** Development storage gates with separate provider evidence. [Related scope](phase-03-database-storage.md) · [Milestone evidence](../../history/CI_HISTORY.md#phase-038-acceptance-and-phase-03-development-closure--2026-12-12) · [Current gates](../../../PROJECT_STATUS.md) · [Map](../../README.md)

## Scope and trust

[PrivateContent](../../../src/infrastructure/r2/client.ts) implements ChapterContentPort for Node 24. A trusted server supplies the account ID, private bucket and explicit credentials. The adapter constructs the standard HTTPS R2 endpoint and uses path-style addressing with region auto. There is no endpoint parameter, default credential fallback, public route, signed download URL or plaintext cache. Only canonical V1 revision keys and exact byte budgets up to 2 MiB are valid. Restrict credentials to the intended private bucket. A key or digest alone never proves ownership. Resolve the verified session and owner-scoped chapter and reservation before accessing content. Routing, provider session binding and real data are out of scope.

The pinned [AWS SDK v3 S3 client](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/) 3.1189.0 and Smithy Node handler 4.14.2 are Apache-2.0. The lockfile adds 25 packages, with the new dependency families under Apache-2.0 or MIT. Preserve applicable third-party licensing notices when distributing. SDK retries and region redirects are disabled. The HTTP handler limits non-object responses to 16 KiB before SDK parsing. The Node reader uses a single fixed-size output buffer and destroys the stream on failure. Abort remains attached to the actual response body after headers. Only a modeled NoSuchKey with HTTP 404 yields null. See [R2 errors](https://developers.cloudflare.com/r2/api/error-codes/) and [S3 compatibility](https://developers.cloudflare.com/r2/api/s3/api/).

## Consistency and limits

- Every write snapshots the bytes and uses [conditional PutObject](https://developers.cloudflare.com/r2/api/s3/conditional-operations/) with If-None-Match set to *. Never check existence before writing. On 412, read the original object under the same total deadline and require byte-for-byte equality. A negative read cannot settle an earlier ambiguous write, as described in [R2 consistency](https://developers.cloudflare.com/r2/reference/consistency/). Keep the reservation and retry with identical input. ChapterService independently verifies exact length and SHA-256 before requesting a database commit.
- A shared instance admits four concurrent operations. Excess callers fail immediately. Defaults are 4 seconds per attempt, 10 seconds total per port operation including collision checks, three attempts per verb and 50/100 ms backoff. Retry only transient transport and timeout failures or HTTP 408, 429, 500, 502, 503 and 504. Authorization, invalid requests and confirmed conflicts never trigger a rewrite. Cancellation closes in-flight requests and interrupts backoff.
- Budget conservatively using usage() deltas. Count every PUT attempt including failed conditions, every GET attempt, payload bytes offered and object bytes consumed. These are process-local estimates excluding protocol overhead, not provider billing or a global quota controller. A single publication can consume up to three PUTs and six GETs including collision and service verification. Do not grant live test access on these estimates alone.

## Automated evidence and live test safeguards

[Loopback tests](../../../tests/r2-content.test.ts) rewrite the signed transport only in a synthetic test process. They cover UTF-8, zero and maximum lengths, races, retries, secret-safe failures, stalls, size checks, cancellation and admission. The [PostgreSQL integration probe](../../../scripts/check-publication.ts) verifies that corrupt readback preserves the pending reservation and that a retry commits exactly once. This proves local behavior only. [Cloudflare local development](https://developers.cloudflare.com/r2/local-development/) does not substitute for remote evidence.

Before any live operation, obtain explicit permission for an isolated private Standard test bucket and cleanup of only objects successfully created by this test. Never use production or backup storage. Verify privacy, scoped credentials through a secret channel and bounded test budgets against [current pricing](https://developers.cloudflare.com/r2/pricing/) and the [announced pricing change](https://developers.cloudflare.com/changelog/post/2026-12-08-r2-pricing-update/). Follow the current R2 telemetry exception in AGENTS.md: unavailable billing usage alone is not a stop condition for an explicitly authorized bounded test. Stop on known exhaustion, material cost risk, required billing changes or unverified isolation.

The approved ceiling was four random keys, synthetic payloads up to 1 KiB each, 32 PUT attempts, 64 GET attempts and four cleanup deletes. Reserve budget before each operation including retries and reconciliation. Never delete preexisting objects or objects with ambiguous ownership. Future live runs require separate approval.

## Live evidence — 2026-12-12

The operator authorized a new private Standard test bucket and a temporary Object Read & Write credential restricted to that bucket. Account analytics and storage metrics showed sufficient free headroom before the test. The bucket was initially empty with managed public access disabled and no custom domains. Neither production nor backup credentials were used.

The one-off Node probe ran the adapter at 6f74e2f outside CI. The first preflight GET returned 403 and stopped before any write. A later independent check with the same scope succeeded. The initial denial's cause was not established.

| Check | Observed result |
| --- | --- |
| Absent and empty | Four fresh keys returned missing. A zero-byte object round-tripped as empty bytes. |
| Equal concurrent writes | Both callers succeeded and readback matched the Vietnamese UTF-8 fixture exactly. |
| Different concurrent writes | One caller won. The other and its repeated attempt returned OBJECT_EXISTS. Both readbacks preserved the winner. |
| Lost response | The probe discarded one real HTTP 200 before the adapter saw it and injected a connection reset. Conditional retry and later replay verified the original bytes. |
| Cleanup | The probe recorded successful creates, compared stored bytes before deletion and verified absence after each of four deletes. A separate bucket listing showed zero objects. The temporary credential was revoked and its absence verified. |

The successful run recorded 9 PUTs, 23 GETs, 4 DELETEs and 5 expected HTTP 412 responses. It offered 328 object bytes and consumed 533 object bytes including repeated reads. Including the initial denied GET, the probe attempted 24 GETs in total. Counts exclude control-plane checks and protocol overhead. No production route, account plan or billing configuration changed. The isolated test bucket was verified empty and subsequently deleted with permission. Real-provider evidence complements the [local fault and database checks](https://github.com/Akai-Sin/NovelKioku/actions/runs/48967821348). No real content or end-to-end production integration was tested.
