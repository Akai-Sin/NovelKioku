# Administrator publication · Phase 12.2

## Using the editor

Only the [single administrator](account-access.md) may publish. Reader registration grants no publication access. Open Đăng truyện at /import-novel. Supply a title, optional introduction and at least one titled Vietnamese chapter. Confirm publication rights and the Vietnamese-only rule. Public is selected by default. The checkbox can also save a work privately. In Thư viện → Truyện của tôi, the original poster can edit, add chapters, withdraw or republish. Removing a shelf reference has no effect on the story. Withdrawn links no longer resolve for readers. Copies already read or saved outside the site cannot be recalled.

Keep an independent local copy. Unsent changes live in the tab only. After an ambiguous failure retry the same form unchanged. After a conflict copy your changes before reloading the newest edition. No collaborator access or author transfer. A declaration by the administrator does not verify language or legal rights automatically.

## Genres, status and search

Đăng truyện and Quản lý truyện accept an optional writer credit (independent of the account), custom genres separated by commas or Enter and one publication status. Old works stay unclassified until edited. The header searches sample and public titles or writer credits without requiring accents. Use the sliders button to combine a genre and status, sort by title or chapter count, or reset the filters. The genre list comes only from public works. Case and spacing variants are grouped. Private drafts never feed this search.

Apply the additive account extension 20261216201933_story_discovery.sql after v4 and before deploying this build. The v5 gateway delegates authorization and publication to v4 and attaches bounded discovery metadata to the same edition in the finish transaction. Catalog reads join the current head only. Preserve this metadata with database backups. The encrypted story also carries the optional fields. Older clients cannot read newly classified editions. If a release fails after a classified write, keep a compatible reader and suspend writes until repaired. Do not drop metadata or restore a stale database.

## Import and manual drafts

Choose **Nhập TXT/EPUB** on the new or existing editor. Select one or more files. Review chapters in browser file order and EPUB spine order, in groups of 25. In a multi-file selection, a headingless TXT uses its filename stem for the chapter title. Check the proposed story title when starting a new work. Choose a target volume or unassigned chapters and insert before an existing chapter or append within the group. Malformed input stops the entire selection. Cancel discards the preview. Only checked chapters enter the editor. TXT supports UTF-8 and BOM-marked UTF-16, Vietnamese numbered headings, Roman numerals and a single chapter fallback. EPUB uses the package spine and XHTML text headings. It excludes navigation, scripts and images. Encrypted books and invalid XML are unsupported. The browser loads [zip.js 2.27.0](../zip-js-LICENSE.txt) on demand with native decompression. Each file and the extracted XML budget are limited to 64 MiB with up to 20,000 file entries, independent of publication size. Review Vietnamese language, chapter boundaries and rights manually. Review all matching titles and bodies in **Chương cần kiểm tra**. Comparison ignores Unicode composition, case and whitespace differences and preserves the original Vietnamese text. Compare each candidate, skip unwanted items or explicitly confirm a single matching editor chapter. Resolve collisions within the batch by deselecting unwanted copies. Ambiguous targets remain blocked. Confirmed replacements change title and body in place, retaining chapter identity, volume and position. Destination and insertion choices apply only to new chapters. Cancel discards the review. Nothing is sent until explicit save.

**Lưu nháp** requires the rights declaration, story title and nonempty titled chapters. It saves privately even with the public checkbox selected. It creates a separate private story for a public work, leaving the original untouched. Publishing that copy creates a separate listing. Reopening an existing private work updates it with revision protection. Successful saves go to **/import-novel/draft**, including previously hidden stories. Use the existing visibility control to withdraw a public story.

| Data | Destination and access | Lifetime and removal |
| --- | --- | --- |
| File and extracted preview | Admin tab memory only | Cancel or leave the page |
| Unsaved edits | Admin tab memory only | Leave after the unsaved warning |
| Confirmed draft | Same owner-checked private publication and backup path as hidden works | Until changed or erased with Xóa truyện. Publishing makes the current edition public. |

## Reorder chapters

In **Quản lý truyện → Sắp xếp**, choose a new position by number or use the up/down buttons. The small chapter labels show the original numbers while the dialog is open. Cancel with **Hủy** or Escape. **Áp dụng** updates the draft and keeps the same chapter selected, including unsaved edits. Save the story to update readers. Positions change, while titles and body text remain paired. Existing numbered links may point to different content. A single chapter has no alternative position.

## Remove one chapter

Select a chapter in Quản lý truyện, choose **Xóa chương** and check the chapter number and title before confirming. Chapters are positional. Later chapters move up, so old numbered reader links can point to a different chapter. Keep at least one chapter. **Hoàn tác** restores removed chapters in reverse order before saving (up to 30 recent removals). Use the ordinary save action to publish the change. Unsent edits live only in the current document. Saving creates a new edition and retains historical encrypted editions. Permanent whole-story deletion is separate.

## Permanent story deletion

The owner approved permanent deletion on 2026-12-16. Only the verified administrator who owns a saved story can open **Quản lý truyện → Xóa truyện**. Verify its stored title, type **XÓA** and confirm. To keep an editable private work instead, clear the public checkbox and save. Deletion cannot be undone. It removes all application-managed editions and chapters, current artwork, shelf references, and the story record. Independent copies and provider-managed retention are outside this operation.

Apply 20261215170822_erase_story.sql after the covers extension. The signed v3 gateway locks the current version, rejects stale edits and waits out recent unfinished writes. It withdraws the head immediately. The server processes at most four database-selected objects per request, verifies R2 absence and checks Supabase Storage metadata after authenticated removal. Failures retain a private retry entry in **Thư viện → Truyện của tôi → Tiếp tục xóa**. Opaque replay and quota records retain no title, artwork, chapter or object key. Never restore erased content from an older snapshot. Keep deletion support available during rollback until outstanding removals finish.

## Story covers

Choose or replace a static JPEG, PNG or WebP up to **200 KB (200,000 bytes inclusive)** and 24 megapixels in the editor. Use 3:4 artwork for the centered crop. Preview changes remain in the tab until publication. Undo restores the stored cover. Reset restores the generated design. The administrator must hold rights to the image.

Apply the standalone 20261215024943_story_covers.sql extension after member stories. The v2 gateway delegates access and version checks to v1 and commits the current cover and thumbnail as story metadata in the same transaction as the head. The reservation binds the image digest or keep/remove intent. Only visible works return art to readers. Server-side Sharp (already in the Next.js lockfile) decodes the original and encodes metadata-free WebP data URLs limited to 64,000 and 9,600 bytes. The original is discarded. Cover metadata requires database backup and is outside the encrypted chapter copies and text transfer blocks. Keep source images independently.

## Access and storage

The account cookie identifies a live Auth subject. A matching name guards against tab switches. No client-selected owner. Only the author's session can reserve an edit, read editor state or finalize a version. The public catalog lists visible heads only. Public pages render plain text from the verified current edition. Private shelves contain IDs only. Neither object store is a public origin.

Apply supabase/accounts/install.sql first on a fresh account project, configure its proof fingerprint, then apply supabase/accounts/supabase/migrations/20261214170955_member_stories.sql. Apply 20261214175447_single_admin.sql last, before enabling access. This independent installer leaves the 12 archive migrations and their history untouched. Production-only configuration adds NK_STORY_WRAP and NK_STORY_MAC (independent random 32-byte lowercase hex secrets, version 1) alongside server-only account and private R2 settings. Preserve those keys and database metadata for recovery.

An author-scoped request UUID reserves a story and immutable edition. The server validates the authenticated encrypted NKCE envelope from private R2, then checks an identical private Supabase Storage copy by reading it back. Only then does a transaction compare the base version, check the live session and advance visibility. A lost response can be retried. A stale update cannot overwrite a newer edition. Keep uncommitted objects private pending reference review.

## Long stories and catalog paging

Apply 20261216012637_segmented_stories.sql after the erase extension before switching the server to nk_story_v4. Existing single-object editions need no rewrite. Keep the v4 reader available after any segmented publication. An older server cannot open a manifest.

The editor automatically splits larger UTF-8 documents into 192 KiB blocks before sending. Each block fits an existing 256 KiB plaintext slot after Base64 encoding. The original edition and its numbered parts share a story, with distinct authenticated object identifiers. PostgreSQL holds metadata. R2 and Supabase Storage hold encrypted immutable bytes. Replaying the same request reuses the same slots. A partial transfer leaves the prior edition visible. The server checks both copies, assembles the ordered blocks, validates the full SHA-256, parses the story and commits the encrypted manifest with the existing compare-and-swap rule. Private reads, recovery and deletion include the parts. Catalog and part metadata are fetched in groups of 64. The current reader assembles the entire edition in memory even for one chapter. Large books can therefore take longer to open and consume more traffic. The editor uses direct numeric entry for positions in lists above 50 chapters.

## Free-tier limits and rollback

The v4 publishing path has no fixed chapter count, chapter body size, total text per story or number of stories. The shared free-tier safeguards still apply across the site. Each store has a combined 256 MiB ciphertext budget including historical and incomplete writes. The public and private head lookup meter remains at 500,000 per UTC month. The cover limit remains 200,000 bytes. Browser memory, network throughput, provider timeouts and available storage constrain practical size. Keep independent originals. Failed reservations with allocated objects consume capacity. These are application limits. Provider traffic, retries, bandwidth, shared usage and billing require separate monitoring. Defer writes before provider exhaustion. Never enable automatic paid upgrades.

Suspend publication by disabling the server-side administrator setting and redeploying. Keep single-admin enforcement in place. Keep the schema, both stores and all keys. With intact metadata and keys, an authorized operator with the owner's live session can use storyService.read(id, handle, true) in a controlled server environment for a missing primary. It authenticates the independent copy, creates only if absent and checks the result. There is no public restore endpoint. Quarantine corruption for investigation. A second object copy alone cannot recover a lost database or lost keys. Full hosted disaster recovery remains open.

See [testing](../../TESTING.md) and [status](../../PROJECT_STATUS.md) for actual gate results and deployment state.

## Planned feature checks

A through E cover first-publication ordering, volumes, batch editing, private preview, public chapter updates and owner-only exports. Keep unpublished work private and preserve original ownership and verified recovery. See the [approved plan](../phases/12-release/phase-12-feature-plan.md) for acceptance criteria. The administrator can inspect unsaved work inside the authorized editor. Preview has no shareable URL and never sends work to the catalog, reading history or storage. Saving and publishing remain explicit actions. See [current progress](../../PROJECT_STATUS.md) for acceptance by feature.

## First publication order

Apply the [account extension](../../supabase/accounts/supabase/migrations/20261227071101_first_publication.sql) after story discovery. The database stamps the first visible committed head within the publishing transaction. Draft creation, editing, reordering, hiding and republishing cannot advance this timestamp. Historical rows without reliable evidence retain an unknown marker, returned as null. Empty reservations and unambiguously private first revisions can still receive their first timestamp. Never infer it from the latest edit. No content is read from R2 for ranking.

The public catalog wrapper reuses the proof-checked, paginated projection, excludes hidden and erasing works and adds only the first publication time in milliseconds. Full catalog order remains unchanged. Home ranks verified times first, descending, then descending ID for ties or unknown dates. Roll back the application to the prior catalog gateway before revoking access to the wrapper. Preserve the column and trigger to avoid losing chronology during rollback.

## Story volumes

The administrator can name, reorder or remove groups and assign chapters before explicitly saving. Removing a group retains all its chapters after named volumes. Public readers see only populated groups of visible works. Keep volume UUIDs, titles and chapter IDs inside the existing encrypted edition, including segmented transfers and recovery copies. No catalog columns, new grants, bulk rewrite or database migration. Old works remain readable. Roll back UI changes with a compatible edition decoder retained. A pre-volume decoder rejects the extended format, so do not revert it or strip metadata from saved works.

## Confirmed chapter notifications

The server derives stable chapter keys from the validated final story, including assembled imports. The [notification gateway](account-access.md#favorite-notifications) delegates authorization and finalization to the existing story gateway within the same transaction. Only the visible committed head updates release positions. Failed transfers, private drafts and previews never release a chapter. Withdrawing a story hides its alerts. Restoring a known chapter retains its original release sequence. Permanent removal cascades to release and seen records.

## Owner file export

Open a saved draft or published work in Quản lý truyện, choose Xuất truyện and select EPUB or UTF-8 TXT. Export the entire work, one populated volume, ungrouped chapters or an explicit selection. Selection follows the original order. Save any changes first. Metadata includes available author, genres, status and synopsis. EPUB embeds the saved WebP cover on request and always includes navigation, even when the separate contents page is disabled.

| Data | Authorization and retention | Verification |
| --- | --- | --- |
| Story ID and expected head | Same-origin no-store account POST verifies the live owner and sealed head before generation and completion. No new stored record. | Guest, reader, different owner and stale revision denial |
| Selected Vietnamese text and optional artwork | Use only already authorized editor data. No upload, remote assets or public link. Omit source keys, account details, history and revision identifiers. | Synthetic round trip, cover bytes, order and escaped markup |
| Download | Readable, unencrypted user file. Store privately and delete from the device when no longer needed. Abort unfinished streams and revoke temporary browser URLs. | Interrupted generation, denied final check and retry |

Large selections above eight million UTF-16 units use a writable file when available. Other browsers assemble the output from bounded chunks in a Blob and need space for the completed file. The browser may leave an empty file after canceling a new save. Existing import limits still apply. Re-import restores the title and ordered chapters through the import review. Additional metadata, artwork and volume headings are for reading, not an automatic replacement of editor settings. These downloads are separate from encrypted backup and recovery procedures.

## Independent recovery generations

The owner-authorized snapshot is a confidential point-in-time recovery artifact. Only the operator may access it. Never publish it or its key. Direct story deletion does not rewrite historical operator snapshots. Before any recovery, reconcile later deletions, revocations, retired identities and ownership with independent evidence. Block promotion on uncertainty. Inventory affected generations for separately authorized retirement. Never silently reintroduce a removed work. See [recovery procedure](../phases/12-release/phase-12-production-release.md#hosted-recovery-drill).
