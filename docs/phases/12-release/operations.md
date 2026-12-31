# Operations and release preparation

Use this guide with the [status log](../../../PROJECT_STATUS.md), [operator procedure](phase-12-production-release.md#scheduled-operator-procedure) and [recovery plan](../10-recovery/phase-10-backup-disaster-recovery.md). No new service, alert subscription or deployment is required.

## Daily review

After 00:03 ICT, while the HTTP evidence is still available, compare the scheduler, response and registration records. Use an authorized operator connection in read-only mode. Confirm the project and time zone before any live read. Never copy database rows, credentials, operator responses or provider IDs into public logs.

1. Run `node scripts/recovery/review.ts --sql` locally to print the single aggregate SELECT. Inspect it first. Only the bounded projection inside the database sees application rows. The result contains counts, flags, sizes and the ICT date.
2. After approval, use the selected project's read-only query tool. Pipe the single result row as JSON to `node scripts/recovery/review.ts`. For PowerShell with the Supabase CLI, use the following after checking the project reference. Do not print raw provider errors. Treat any query failure as missing evidence.

```powershell
$sql = node scripts/recovery/review.ts --sql | Out-String
$result = supabase db query --remote=$projectRef --read-only $sql | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or @($result.rows).Count -ne 1) { throw "Investigate daily evidence" }
$result.rows[0] | ConvertTo-Json -Compress | node scripts/recovery/review.ts
```

3. Interpret the local result. No background process sends notifications. An operator must run the check. The three-minute window covers the scheduled dispatch and its configured timeout. Timing alone cannot identify a request if other jobs overlap.

| Signal | Action |
| --- | --- |
| `reported` (exit 0) | One successful dispatch, one clean HTTP 200 with verified flag and matching day, and both registration keys. Confirm object identity and independent readback separately. Registry rows may survive rotation. |
| `investigate` (exit 1) | Missing, expired, ambiguous or failed evidence. Check the UTC boundary, Cron history, HTTP timeout, redacted failure stage and registry. A 503 calls for investigating the stage before any separately approved same-day retry. Never infer success from Cron alone. |
| `capacity` (exit 1) | The job reported success but at least one application measure reached the existing 60% background review threshold. Pause nonessential growth, measure remaining capacity and review free options. This threshold is advisory. |

## Capacity and growth

Use fresh account-wide readings in consistent units. [Quota checks](../../../src/modules/storage/quota.ts) include reservations and planned work. A missing or stale reading is unknown. Retain the [R2 exception](../../../AGENTS.md#r2-telemetry-and-phase-037-acceptance). Do not turn an alert into a spending guarantee. Do not upgrade automatically.

| Service | Review before growth |
| --- | --- |
| Vercel | Confirm Hobby, CPU, requests, invocations, memory and transfer. Separate a short benchmark from the billing window. |
| Supabase | Check database and file storage, egress, active users, function calls and scheduled failures. Compare current projected metadata and editions against the independent snapshot limits below. |
| R2 | Review Standard storage byte-days, Class A and B operations and existing reservations. Include inventory, readback, ownership checks, cleanup and retries. Treat delayed usage as unknown. |
| Google Drive | Check shared account space and the private Database folder. Reserve room for a new copy before pruning. Count manual uploads and trash against space when applicable. Keep Recovery and its password separate. |
| Resend | Compare daily and monthly sends with current plan allowances and application reservations of 80 and 2,200 respectively. Do not consume recovery mail capacity for test alerts. |

Check the [deployment record](../../../PROJECT_STATUS.md) first. Until the updated function is deployed, the original limits of 64 rows per relation, 1 MiB metadata, 8 MiB editions and 13 MiB per archive still govern scheduled work. Run the matching operator revision.

The [snapshot parser](../../../scripts/recovery/hosted-schema.ts) allows 1,024 rows **per relation** and 3 MiB of projected metadata. [Capture](../../../scripts/recovery/cloud-seal.ts) also limits total encrypted editions to 16 MiB and the sealed archive to 28 MiB. At 128 KiB per encrypted object, 128 objects exhaust 16 MiB. Revisions and split parts each count. A high-volume reader table can reach 1,024 rows even with few stories. These limits can stop backups well before provider storage fills. Do not drop rows, revisions or history to fit. Escalate a change to the backup design separately.

At five complete pairs, reserve the sixth before deletion. Six 28 MiB archives occupy 168 MiB per destination under the 1 GiB scheduled cap. This estimate excludes manual files, orphans and other account usage. At 16 MiB daily, 31 complete captures read 496 MiB of editions before retries and other traffic. Review actual shared egress and runtime before scaling. The local report cannot measure remaining provider space.

## Operator and recovery checklist

- Only the administrator manages publications. Confirm ownership and rights, use Vietnamese text only, preview a private draft and verify visibility before publishing. Use synthetic fixtures for tests. Never publish to test a notice.
- If copies differ, stop. Preserve both stores, receipts and keys. Never force rotation or delete an unfamiliar upload. Compare provider identities and bytes against a pre-rotation baseline. Only the oldest registered automatic pair may disappear once five newer pairs are verified.
- Follow [key retrieval](phase-12-production-release.md#recovery-key-retrieval) and the [hosted drill](phase-12-production-release.md#hosted-recovery-drill) in isolation. Reconcile deletions and changes after capture before any restore. Require separate approval for provider writes, recovery over production and cutover.
- Review the [privacy notice](https://novelkioku.com/privacy) against [account access](../../policies/account-access.md) and [publication policy](../../policies/member-publication.md). Site deletion does not immediately remove sealed archives. The approved automatic retention rule covers registered generations only. Clarify that distinction in the public notice before release review.
- Verify the deployed source link against the exact commit, [AGPL-3.0-only license](../../../LICENSE) and [third-party notices](../../third-party-notices.md). Exclude user data, stories, credentials and third-party artwork from software licensing claims. Repeat the package inventory on the final candidate.

## Draft release notes

Unpublished draft for owner review. No release date or cutover decision.

Readers can browse published Vietnamese stories, search chapters by name or number and resume reading. Guests keep their place on the current browser. Signed-in readers can sync progress and type size, organize favorites and collections, and receive in-site chapter notices. The administrator can import TXT or EPUB, save private drafts, organize volumes, preview changes and export stories.

Review [privacy](https://novelkioku.com/privacy) and [security reporting](../../../SECURITY.md) before sharing feedback. Keep private information out of GitHub issues.

Before publication, check the [remaining gates](phase-12-production-release.md#123--cutover-and-release), repeat affected checks and obtain owner approval. Keep discovery disabled until separately authorized.
