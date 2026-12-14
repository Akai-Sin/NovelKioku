# Account access — Phase 12.2 scoped work

The owner accepted the 12.1 catalog, requested two-field registration and login, and authorized a private shelf per member and public reading of published stories after verification. This supersedes single-owner admission only for the new shelf. The original archive remains under its existing single-owner restriction. No legacy records move or become public.

## Application contract

- /login switches between Đăng nhập and Đăng ký without collecting a second contact identifier. Usernames are case-insensitive ASCII letters, digits and underscores, 3–32 characters. Passwords retain exact Unicode and spaces, 15–128 scalar values with no control characters. No email recovery. Losing the server secret loses the identity mapping. Preserve it securely before accepting real accounts.
- The server derives disjoint HMAC values for a non-deliverable Auth alias, password input, attempt buckets and RPC proof. Supabase Auth handles password verification. The provider stores an alias and the credential verifier. Registration reserves one alias for 30 seconds. The project's Auth insert trigger rejects all unreserved new identities, including direct registration. Use only on a dedicated project with no other sign-in flows. Disable anonymous access and email confirmation only for this dedicated alias scheme. Never store a real email in this flow.
- Only the opaque 15-minute Secure HttpOnly Strict host cookie reaches the client as a session credential. The database stores its keyed digest and an AES-GCM sealed access token and username bound to that digest. Expired rows are pruned on new attempts. No refresh token is retained. Every shelf operation verifies the live provider identity before checking the session subject. Logout deletes server custody before provider revocation. Sign in again after expiry.
- Only same-origin JSON POST with the application header and browser fetch metadata is accepted. Rate limits allow eight attempts per source and per name over ten minutes. Denials never echo credentials. Keep request bodies and cookies out of logs. The service uses a publishable key and a separate high-entropy account secret. No database administrator or Auth administrator key is used at runtime.
- Account shelf data consists of an Auth subject and sample or member story ID. Removing a reference does not delete a story. Deleting an Auth subject cascades to its shelf and session rows. Anonymous users see the public catalog. Publishing new Vietnamese works requires a separate reviewed public projection, rights confirmation, encrypted content and recovery gates. Never automatically publish drafts, Studio history, private library membership or archive content.

## Rollout

Use the dedicated account installer in supabase/accounts/install.sql separately from the twelve historical migrations. The isolated source applies it twice after historical checks. Configure the singleton fingerprint from SHA-256 of the lower-case hex HMAC-SHA256 of rpc, NUL and v1 with the 64-hex-character ASCII server secret. Use production-only NK_ACCOUNT_SECRET, NK_ACCOUNT_KEY (publishable), NK_ACCOUNT_ORIGIN and NK_ACCOUNT_SITE (https://novelkioku.com). Never commit values. Keep production protection until real hosted testing passes. Disable access by removing the server configuration and disabling provider signup first. Do not drop existing account data or rotate the mapping key as a routine rollback. Keep deployment manual.

Test hosted registration, logout, repeat login, separate browser sessions and cross-account shelf isolation before opening production. Review custody recovery, abuse monitoring, egress and identity lifecycle independently before admitting real content.

## Hosted status — 2026-12-15 ICT

Username accounts are live on https://novelkioku.com/login after CI #154 and #155. The owner authorized public reading and registration on production, while previews stay protected. Preserve the dedicated account secret, alias reservation gate and legacy archive separation. The private shelf now supports [member stories](member-publication.md) alongside sample titles. See PROJECT_STATUS.md for the hosted checks and remaining limits. No release or Phase 12.2 acceptance.

### Hosted member publication — 2026-12-15 ICT

[CI #157](https://github.com/Akai-Sin/NovelKioku/actions/runs/49347772672) verified [fef185b](https://github.com/Akai-Sin/NovelKioku/commit/fef185bed322b2f1c34e08ded18750436de43cce), now live on [novelkioku.com](https://novelkioku.com). The prior publication hold is lifted for [member stories](member-publication.md) only. Hosted testing confirmed guest reading, author-only edits and withdrawal. The legacy archive remains private. Full hosted disaster recovery and release are outstanding.
