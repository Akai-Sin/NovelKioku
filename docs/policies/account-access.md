# Reader and administrator access

Visitors can read public stories. Choose **Tạo tài khoản** on /login to register with a username and password. Reader identities never open administrator sessions or create Supabase Auth identities. Only the designated administrator can publish, manage stories and use the private admin shelf. Historical accounts and their data remain isolated.

See [publication](member-publication.md) for administrator operations and [security](security-overview.md) for archive boundaries. The [decision register](../DECISIONS.md) records the change from member publishing to reader-only enrollment.

## Reader lists

On story details, toggle **Yêu thích** or open **Bộ sưu tập** to create or select named lists. The three menu routes are /favorite, /collection and /history. Open /collection to see names and counts. Successful creation opens /collection/<name> with the name encoded as one path segment. Creating from a story includes that story. Rename replaces the current URL and deletion returns to /collection. Names are visible in browser history. A URL selects only the signed-in account’s own list and never grants access. Removing a list leaves stories and favorites intact. History includes the latest position per available story, including completed stories. Guests keep browser-only history. Reader accounts and the administrator synchronize history, position and font size independently. Clearing site storage does not erase cloud progress.

Apply 20261216210116_reader_collections.sql after the admin profile extension. Reader tables have RLS and no direct browser grants. The proof-gated account service uses per-name and per-source throttling, a server-secret based per-name salt and password input with scrypt, and separate random reader session handles with keyed digests and a fixed 400-day expiry. Sign out through the reader name. Email recovery requires separate opt-in and verification. Preserve the account secret. Personal lists use revision checks and authenticated account binding. Only IDs and collection names are submitted for list storage. A stale write returns current data. Keep the account extension when rolling the frontend back and preserve database backups. Never enable privileged self-enrollment.

## Enforcement and retention

- /login accepts a username and password, followed by an Authenticator code when enabled. The legacy administrator registration action stays closed. The server compares the canonical name to production-only NK_ADMIN_NAME on both sign-in and session opening. No administrator name or password belongs in the repository. Login accepts 14–128 Unicode characters to support the designated credential. Email recovery requires separate opt-in and verification.
- Supabase Auth receives a domain-separated HMAC credential and opaque alias. New sessions use a rolling 400-day Secure HttpOnly SameSite Strict host cookie. The server stores a keyed handle digest and AES-GCM sealed identity, access token and refresh token. Preserve the account secret. The existing per-source and per-name limits remain in effect for admitted attempts.
- A singleton UUID foreign key limits all administrator sessions, including those used by the story gateway. The migration removes non-admin application sessions and closes alias reservations. Auth insertion requires an unbound administrator row with the correct alias hash inside its five-minute window. Direct backup access also checks the pinned UUID. Completed enrollment closes the window immediately.
- Retain historical metadata, private shelves, encrypted editions and Auth records. No old identity is promoted. The private archive remains separate. See [publication and recovery](member-publication.md).

## Deployment order

Apply the account installer and member story migration only on fresh installations. Apply 20261214175447_single_admin.sql, followed by 20261214193046_persistent_admin_session.sql. Never re-run the legacy installers over the admin policy. For initial setup, a privileged operator inserts only the SHA-256 digest of the configured Auth alias into nk_accounts.administrator, then provisions the matching alias with the publishable Auth client using the existing server derivation. Verify one bound subject, denied signup, login, logout and guest reading. Keep secrets in the provider secret store. The old public registration endpoint cannot provision this account. If deployment fails, leave the database closed and fix forward. Never restore the multi-user installer as a rollback.

## Historical evidence before the single-admin decision

### Hosted member publication — 2026-12-15 ICT

[CI #157](https://github.com/Akai-Sin/NovelKioku/actions/runs/49347772672) verified [fef185b](https://github.com/Akai-Sin/NovelKioku/commit/fef185bed322b2f1c34e08ded18750436de43cce), previously deployed on [novelkioku.com](https://novelkioku.com). The prior publication hold is lifted for [member stories](member-publication.md) only. Hosted testing confirmed guest reading, author-only edits and withdrawal. The legacy archive remains private. Full hosted disaster recovery and release are outstanding.

### Single administrator live — 2026-12-15 ICT

[CI #158](https://github.com/Akai-Sin/NovelKioku/actions/runs/49354205646) verified [c4d8802](https://github.com/Akai-Sin/NovelKioku/commit/c4d8802294f37ad166735fdfbae654e4b6283225), previously deployed on [novelkioku.com](https://novelkioku.com). Production checks verified guest reading, denied registration, administrator sign-in, private history isolation and logout. Previous application sessions were revoked. No prior data was reassigned or deleted.

## Login latency

The login form waits for a successful same-origin server response before switching to the home page without another document request. The session cookie stays HttpOnly. Shelf and story requests run in parallel and independently check the live session. Neither response is needed to display the posting link. A reload stays on the chosen route. Vercel uses one function region, sin1, near Supabase. Keep Git deployments disabled.

[CI #159](https://github.com/Akai-Sin/NovelKioku/actions/runs/49363077890) verified [4c32069](https://github.com/Akai-Sin/NovelKioku/commit/4c32069fb05cfbfb59237d9f963d57609364363d), previously live on [novelkioku.com](https://novelkioku.com) in Singapore. All three hosted Chrome samples opened the library within 17 ms after the login response. See PROJECT_STATUS.md for measured click-to-link timings and limits.

## Header during reload

Until server verification succeeds, the dynamic, private, no-store layout can use only a boolean display hint based on the presence of a correctly formatted session cookie. The header keeps its signed-in label while the browser checks the session, including on tab return. Returning sessions without a verified initial view stay pending. Only a successful live check unlocks private data and management controls. An expired or rejected session returns the header to the login label. No local storage or extra authentication call is required.

## Persistent administrator sign-in

The owner requested persistent sign-in for the hosted administrator. This supersedes the fixed 15-minute limit for that account only. Existing sessions lack refresh credentials and require one fresh login after expiration. A successful account list request renews both browser and server deadlines for 400 days. The 15-minute visibility timer is a recheck. Browsers can shorten retention or clear cookies. See [Chrome cookie limits](https://developer.chrome.com/blog/cookie-max-age-expires) and [Supabase sessions](https://supabase.com/docs/guides/auth/sessions).

The server refreshes short-lived Auth tokens on demand. A bounded database lease serializes concurrent rotations. The replacement must match the original verified subject and alias. Logout deletes the application session before provider sign-out. An outstanding refresh cannot restore a deleted session. Provider refusal, administrative revocation, cleared cookies or prolonged inactivity can require another login. Use trusted devices. If one is lost, an authorized operator should revoke affected application sessions and provider sessions. Clearing browser data alone does not revoke a server session. Expired rows are pruned on login attempts. No password or provider tokens are stored in browser JavaScript.

## Account and library navigation

Home, the public catalog, search results, book details, chapter navigation, account and library links reuse the catalog layout. Successful shelf changes update the in-memory book list without reloading the document. Switching between /account, /setting and /library keeps the verified in-memory session and shelf. History navigation switches views without a document reload. On a direct production /library document navigation, the server verifies the session and renders the saved shelf and owned story listings together in the private, non-cacheable response. The session handle stays on the server. The client still rechecks access and renews the cookie. If verification is unavailable, only the heading appears until the client resolves access, as on /login. The display hint cannot unlock private content. The password form is available for guests. Opening and leaving an editor uses document navigation so browser Back and link exits retain unsaved-change protection. The editor displays its heading during verification. A pending returning session never renders the login form or a temporary loading message. Save feedback, access errors and deliberate preview simulations remain visible.

## Local navigation and reloads

After initial render, the home page, public list, account and library screens and built-in sample details and chapters share a client view. Normal same-origin navigation between them updates browser history without fetching the page again. Refresh is a fresh server request. Public member works retain live visibility checks. Editor document boundaries preserve the unsaved-draft warning. No private data is persisted in the browser by this optimization.

## First render and repeat navigation

On ordinary same-site and address-bar document loads, a visitor with no session cookie can see the guest layout immediately. Sign-in fields remain disabled until the account check confirms guest access. A returning session uses a live server check before any private view is returned. The proxy only identifies the requested document. Prefetch and route-data requests do not qualify.

On the production host, account, publication and detail pages can render verified account controls immediately. The editor reads the specific edition through the existing owner-checked service. An unavailable or denied check cannot seed a private editor. Responses remain private and non-cacheable. The browser still renews and revalidates the session. Verified management listings remain in memory across local navigation for that account while live reads refresh them. Hiding the tab clears the verified member state. No private shelf or draft is saved in browser storage.

## Administrator profile and Authenticator

After persistent sessions, apply only the administrator profile extension (20261215012251) to the account schema. It adds a private RLS table and a server-proven RPC scoped to the current administrator session. Never rerun the legacy installers on production. Keep the native Supabase TOTP enrollment and verification options available. No factor is enrolled during deployment.

Successful login returns to /. The header avatar opens Tài khoản (/account) and Cài đặt (/setting) in that order. The settings route is intentionally reserved. The administrator can save a circular portrait and display name. The login identifier is read-only. The picker accepts JPEG, PNG and WebP files up to 5 MB and produces a centered 192 px square JPEG. The circular header button follows the saved portrait, falling back to the first letter of the display name. Its accessible name includes the display name. Signing out remains available on the account page.

Password changes require the current password and a different 14–128 character password entered twice. To enable 2FA, confirm the password, scan the QR or enter the key in an Authenticator app, keep a secure backup of the setup key, then enter a six-digit code. Never share the QR, key or codes. Login requires the second step once activated. Disabling requires the current password and a fresh code. Password or factor changes invalidate application sessions and require sign-in again. Losing the device without a backup requires controlled provider recovery. There is no public reset endpoint.

See [Supabase Auth TOTP](https://supabase.com/docs/guides/auth/auth-mfa/totp) and [password updates](https://supabase.com/docs/reference/javascript/auth-updateuser). The server checks current factor status and requires a verified elevated session when a factor is active. Keep provider tokens out of the UI. Profile and enrollment responses must remain private and uncached.

## Reader sync

Apply 20261216212628_reader_progress.sql after reader collections. Reader accounts use nk_accounts.reader_progress with their own session and name check. On opening a previously used browser, import only numeric positions in the verified reader scope for available books with no cloud row. Preserve the original reading time up to server time. Never import a guest cookie or guest history. Include reader_progress in private backups.

The administrator uses one size and one position per book in nk_accounts.reader_sync. The numeric anchor includes chapter number, a change fingerprint, text offset and layout measurements. No text, title, URL, device identifier or guest history is uploaded. A live session with the verified sole administrator and any required second factor is required. Only the server calls the proof-protected gateway. RLS and revoked table grants block direct client access. The private, uncached document initializes the reader. The account list refreshes on login, tab return and the normal foreground interval.

Each row has a separate revision. A stale write returns the current server value. Reading backwards is supported. Scroll updates are coalesced with a final keepalive attempt on page hide. Pending changes are memory-only and can be lost on network or browser failure. Guest cookie and local positions stay on the browser, separate from the account. There is no automatic guest history import. Story deletion cascades to its position and removing the administrator deletes all rows. Include the table in private metadata backups. Roll back the app first and retain the additive table for recovery. The archive reader and offline fixtures are separate.

The v2 reader gateway timestamps accepted position saves on the server, under the same administrator lock as the revision check. Size changes and stale writes do not advance recency. The additive columns leave existing rows undated until the next read and preserve v1 compatibility for rollback. Guests use the browser clock. Scrolling to the bottom of the final chapter hides the home card without deleting the resume position. A new chapter or reading earlier in the story makes it eligible again.

## Planned feature checks

D uses synchronized favorite notifications. F adds optional verified email recovery, session revocation and one-time recovery codes for supported factors. Preserve username signup, second-factor enforcement and role separation. See the [approved plan](../phases/12-release/phase-12-feature-plan.md) for acceptance criteria. See project status for the remaining approvals.

## History management

On /history choose Quản lý, select one or more stories and choose Xóa đã chọn, or choose Xóa tất cả. Confirmation removes matching reading positions, timestamps, home entries and chapter indicators. Font size, favorites and collections remain. Guest removal stays in the current browser. Account removal follows live administrator or reader session checks and syncs on foreground refresh. Reading a story again can start new progress.

Apply the [history function](../../supabase/accounts/supabase/migrations/20261227061422_clear_reading_history.sql) after reader progress in the separate account installation. It makes no data changes on installation. An explicit removal keeps a private book ID and revision with a removed marker to reject stale writes and legacy imports. A full clear covers withdrawn stories too. Book zero is excluded. Roll back the operation by disabling the control and revoking execution of public.nk_clear_history(text,text,jsonb) from anon. Keep marker-aware reads in place. Older clients cannot parse removed markers. Never restore deleted positions as part of rollback.

## Favorite notifications

For both account types, adding a favorite starts after the current release. Removing it deletes its seen cursor. Re-adding starts afresh. The signed personal gateway derives the subject from the verified session. It returns counts and compressed chapter ranges only for visible favorites. The current published edition identifies the list to mark. Account refresh on return to a visible tab, reload and the existing periodic refresh synchronize devices. Đánh dấu đã xem checks the list revision and public edition under lock. A stale request returns fresh state so it cannot clear newer chapters.

| Data | Access and lifetime | Check |
| --- | --- | --- |
| Story, stable numeric chapter key, current ordinal and first release sequence | Private database metadata. Retain withdrawn chapter keys for deduplication until permanent story removal. No body or title. | Synthetic publish, retry, edit, withdrawal and restore |
| Subject, favorite and seen cursor | Session owner via the proof-checked gateway. Cascade on story or personal row deletion. Remove on unfollow. | Two reader sessions, another account, stale edition and history comparison |
| Counts and markers | Private initial render and no-store account responses. No browser persistence, public cache or external delivery. | Guest exclusion, tab return and reload |

Apply the [account extension](../../supabase/accounts/supabase/migrations/20261228051344_chapter_notices.sql) after reader lists and the publication gateway. Deployment assumes an empty public catalog at installation. For populated installations establish a verified identity baseline first. Monitor database size, with one release row per distinct published chapter and at most one cursor per followed story per account. Retain the response size guard and avoid per-reader delivery jobs. For rollback stop new publication, return to the previous client, revoke anon execution of both new gateways and retain metadata. Reconcile any intervening publications before resuming. The archive migration history stays separate.

## Email recovery

Keep signup unchanged. Install 20261228074703_recovery_email.sql in the account extension after chapter notices, before deploying the application. The earlier isolated account fixture installs the function before the admin drill. It does not use admin recovery until the single subject exists.

| Data | Handling and expiry |
| --- | --- |
| Email | Same-origin POST to the account server. Match by keyed fingerprint in private RLS tables. Store the display address separately as authenticated ciphertext. The user must supply the same mailbox and username. Preserve local-part case. Remove or replace with current credentials. |
| Verification | Current password, live session and existing administrator assurance required. A session-bound eight-digit code expires in ten minutes. Replacement invalidates old reset links when confirmed. |
| Reset | Uniform asynchronous response. Single-use random link in the URL fragment, removed after opening. Reopen the original email after reload. Only the keyed digest reaches storage. Expires after fifteen minutes. Concurrent attempts serialize. Expired fields are inert and overwritten on renewal or removal. |
| Sender | Resend receives the mailbox and message. Disable tracking, verify DKIM and SPF on mail.novelkioku.com and review provider retention (listed as 30 days) and remaining free quota before activation. Reserve at most four deliveries per address per hour, 80 per rolling day and 2,200 per 31 days, including failed deliveries. Prune old reservations on subsequent sends. No automatic upgrades. |
| Privileges | Use production-only NK_RESEND_KEY scoped to sending on the verified domain and NK_RECOVERY_ADMIN for Supabase Auth Admin. Do not expose them to previews, logs or browser code. Reader resets atomically replace the verifier and delete reader sessions. Administrator reset revokes app sessions, blocks logins across the provider write and retains TOTP. No automatic sign-in. |

An interrupted administrator update leaves the account locked. Reconcile the bound subject and Auth result under operator control, invalidate outstanding sessions and complete the pending operation before reopening. Never clear a lock solely on timeout. Disable recovery by removing its production settings and redeploying. Keep the additive migration and login guard during rollback. Do not restore stale credentials or an application that bypasses a pending lock.

### Address display

After both account migrations, apply 20261228175042_account_display_addresses.sql. The server derives separate AES-256-GCM keys from the existing account secret per recovery principal or Google subject and purpose. Use a fresh random nonce per write. Status requires the matching live session and returns the full address only to its own expanded account panel. Never expose the box, digest or subject to the browser. Pending replacement stays private until confirmation, is overwritten on rebind and cleared on confirmation, removal or reset. Expiry prevents confirmation but does not itself erase stored ciphertext. Unlink deletes the Google row. Never use display data to authenticate or merge users.

Existing bindings remain valid. Verify the recovery address again or sign in again with Google to populate missing labels. A missing or unreadable label does not change authentication. Roll back to the prior app with the additive columns intact. If reverting the RPCs too, clear stale display boxes before reactivation and require fresh labels.

## Google linking

The reader profile at /login and the administrator profile at /account offer separate Google and email controls. Password login stays available. A fresh password check and live session precede linking, changing and unlinking. Apply 20261228175745_google_change.sql after the display fields migration. Changing Google uses the signed flow to bind a random binding UUID to the session. A successful provider return replaces the matching row and invalidates old challenges atomically. Cancellation, a duplicate identity or a stale callback cannot replace the active link. For rollback restore the display migration's Google function with the matching server. The extra UUID column can remain. Never accept a client-supplied subject or infer ownership from email. The Google account chooser requests openid and email. Only a verified UserInfo email is eligible for display. A server-created flow binds the current session, intent and five-minute PKCE verifier to the OAuth state. The /google callback strips the query and posts the code to the same-origin account route. Keep the callback private and exclude query strings from logs and analytics.

The server exchanges the code at Google, requests UserInfo with the returned access token and discards the tokens. Only a keyed digest of Google's stable subject maps to one existing role and account. Unlinking deletes the mapping and its pending challenge. Existing sessions remain subject to ordinary logout. An unlinked identity cannot log in. The reader path creates only a reader session. For the administrator, the server generates and consumes an internal Supabase Auth grant for the exact bound alias, with no outgoing mail. A verified factor requires a three-minute single-use challenge and successful TOTP before the server mints a session. Recheck binding and the recovery lock during creation.

Apply 20261228075851_google_link.sql after the recovery migration. Configure the web client redirect URI https://novelkioku.com/google exactly. Store NK_GOOGLE_CLIENT, NK_GOOGLE_SECRET and the server-only Supabase secret NK_RECOVERY_ADMIN in production only. Do not configure Google as a new Supabase registration path. Without NK_RESEND_KEY, email recovery stays unavailable independently. For rollback, disable Google credentials and redeploy the compatible password path, keeping the private tables. Rotate the affected provider credential if exposed.

## Session devices

Apply 20261228184824_session_devices.sql after the existing account migrations. Keep both RLS tables private. Existing rows gain random device IDs without changing cookies, subjects, sealed tokens or expiry. Labels and activity start unknown. The private account endpoint accepts a same-origin request, uses the HttpOnly cookie and checks the live role, name and session. Administrator management also requires live Auth verification and existing factor assurance. The proof-gated function exposes only an independent UUID selector, a coarse browser and platform label, an approximate time and a current flag. No IP, raw user-agent, location, session digest or token is stored as device metadata or included in the list.

Login and successful foreground account checks schedule best-effort activity writes after the response. The list also updates its own session. Unchanged labels are written at most once per five minutes. Labels are hints, never identity evidence. Revocation requires the current selector from the displayed list and excludes that session. Deleting a NovelKioku session blocks subsequent authenticated operations and renewal. It does not sign the user out of Google, remove a binding or erase content already on screen. The ordinary logout button still ends the current session. For rollback restore the previous application first and keep the additive fields. If necessary revoke execution on public.nk_devices(text,text,text,jsonb) from anon. Do not restore revoked rows.

## Factor code storage

The isolated account migration adds a private RLS table and server-proven RPC. Only the designated administrator with one verified Authenticator, an elevated live session and a fresh password check can issue eight random 128-bit codes. Count uses the same session without a password prompt. Only the issue result contains plaintext. Never log it, persist it in browser storage or expose verifiers to clients. Regeneration replaces all rows transactionally. The server derives each HMAC from the account key under a distinct purpose and the factor UUID. A locked delete consumes a verifier once. Normal disable clears the set before removing the factor. External factor changes make older rows unusable. A lost response requires regeneration. No new provider or paid tier.

Apply the factor codes migration followed by lost authenticator. The elevated admin opens 2FA Authenticator to issue a batch with password confirmation. Display it once in a private dialog and clear it on dismissal. The login fallback requires a fresh password grant plus one code. Google login still requires TOTP. No code grants a session or substitutes for AAL2.

The server throttles by source and account, verifies the exact live subject and factor, then consumes one verifier under the recovery lock, invalidates pending challenges and revokes application sessions. Only the server uses the existing Auth Admin key to remove that exact factor. Finalization rechecks removal, deletes remaining verifiers on success and releases the lock. If removal fails, the submitted code is spent and previous sessions stay revoked. Check login before attempting another code. An interrupted lock requires private operator reconciliation of factor state and sessions before unlocking. Never replay an uncertain write automatically. Sign in again and immediately enroll a new Authenticator and issue new codes. Until re-enrollment, the account has no TOTP protection. No reader enrollment or new service.

For rollback restore the previous application first, deny RPC execution and retain protected rows pending an approved disposal decision. No changes to existing sessions or Auth factors on migration.

## Public privacy notice

The catalog footer links to the Vietnamese notice at `/privacy`. The operator Drive client is separate from account linking. Reader sign-in never requests file access.
