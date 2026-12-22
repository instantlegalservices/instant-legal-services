# ILS-AES Anonymous RPC Audit — Production vs Hardened Source Contract

Status: READ-ONLY SOURCE / CATALOG AUDIT — NO RUNTIME CHANGES
Review date: 2026-12-22
Related PR: #472

## 1. Safety boundary

Reviewed current Production PostgreSQL function definitions, EXECUTE privileges, migration ledger metadata, repository migrations/tests, admin token-generation source and the Client Portal caller. No client, advocate, matter, message, document, token or profile rows were queried. No RPC was invoked. No secrets were read. No grant/revoke, SQL write, migration, deployment, source runtime or unrelated PR was changed.

## 2. Executive result

The five anonymous SECURITY DEFINER RPCs fall into two distinct groups:

- **Three private Client Portal RPCs:** Production is still running older function definitions. The repository contains a later hardening migration and a Production reconciliation migration, but neither appears in the Production migration ledger. The deployed functions lack important controls that exist in the later source.
- **Two public-photo helper RPCs:** Production definitions match the intended narrow approved/public-profile photo-path design and have a pinned `pg_catalog, public` search path.

This is a verified Production/source drift finding, not a reason to revoke anonymous access. The Client Portal is intentionally a public API authenticated by a 32-character random token plus the registered mobile number.

## 3. Exact Production vs source findings

### A. `get_client_assigned_advocate(text,text)`

Production definition:
- SECURITY DEFINER; EXECUTE available to anon and authenticated.
- Checks access token and registered mobile.
- Requires advocate contact release and an active/assigned advocate assignment with `client_can_see_contact=true`.
- Requires advocate `verification_status='Approved'`.
- **Allows `client_access_expires_at IS NULL`**, meaning a token with no expiry can be accepted.

Hardened source migration `20261209180000_harden_private_client_portal_rpcs.sql` and reconciliation `20261215130000_reconcile_private_client_portal_rpc_security.sql` require a non-null expiry timestamp and expiry strictly later than now.

Risk: stale/non-expiring client links may remain valid if an old record has a null expiry. No records were inspected, so the number of affected records is unknown.

### B. `get_client_portal(text,text)`

Production definition:
- SECURITY DEFINER; EXECUTE available to anon and authenticated.
- Checks token + mobile, but allows a null expiry timestamp.
- Filters progress and documents by `client_visible=true`.
- Returns the client matter, assigned advocate details, progress, chat messages and client-visible document metadata.
- Advocate mobile in both the assigned-advocates list and primary-advocate object is gated by `release_advocate_contact=true`.
- The deployed definition does not apply the per-assignment `aa.client_can_see_contact=true` condition to advocate mobile in the portal payload.
- The primary advocate query does not independently require the advocate's verification status to be Approved.

Hardened source adds:
- mandatory non-null, unexpired token;
- advocate approval predicate for the returned assignment entries;
- per-assignment contact release check: both global `release_advocate_contact` and `aa.client_can_see_contact` must be true.

Risk: if the global release flag is true but a particular assignment's contact-release flag is false, the current deployed portal definition may still return that advocate's mobile number. This is a potential privacy-control mismatch; no customer or advocate rows were queried, so actual exposure is not established.

The function also returns all chat messages for the lead and all client-visible progress/documents in one response, without an explicit pagination/row cap in the inspected definition. This is a scalability/data-minimization review item, not proof of a current leak.

### C. `send_client_portal_message(text,text,text)`

Production definition:
- SECURITY DEFINER; EXECUTE available to anon and authenticated.
- Checks token + mobile.
- Allows a null expiry timestamp.
- Rejects empty messages.
- **Does not enforce a server-side message length limit.**
- **Does not enforce the five-message-per-five-minute limit.**
- Does not lock the client lead row before counting/inserting.

Hardened source migration and disposable SQL test include:
- mandatory non-null, unexpired token;
- 3,000-character server-side message limit;
- `SELECT ... FOR UPDATE` on the client lead row;
- maximum five client messages in a rolling five-minute window;
- synthetic tests for over-limit and sixth-message rejection.

The current `portal.html` frontend also rejects messages over 3,000 characters, but a browser-side check is not a security boundary: a direct RPC caller can bypass it.

Risk: direct callers can submit oversized messages and send without the source-defined per-client rate cap. Actual abuse/volume is unknown because no message rows were inspected.

### D. `ils_is_public_profile_photo(text)`

Production definition:
- SECURITY DEFINER, stable; EXECUTE available to anon and authenticated.
- Search path pinned to `pg_catalog, public`.
- Returns true only when the exact path belongs to an approved advocate or an approved CA/CS/HR/GST practitioner with `public_profile=true`.

This is consistent with the storage policy's approved-public-photo predicate. No profile rows or storage objects were read.

### E. `ils_public_profile_photo_paths(bigint[])`

Production definition:
- SECURITY DEFINER, stable; EXECUTE available to anon and authenticated.
- Search path pinned to `pg_catalog, public`.
- Returns only non-empty photo storage paths for approved/public profiles.
- Limits the requested ID array to at most 100 entries.
- Uses negative IDs for professional records, matching the unified directory source.

The website calls this RPC after reading the public directory and uses returned paths to create short-lived signed photo URLs. This is an intentional public directory dependency; revoking it would break profile photos.

## 4. Token generation and migration evidence

Repository `admin.html` generates the private access token using `crypto.randomUUID()`, removes hyphens (32 hex characters), and sets expiry to 30 days. It stores the token, created timestamp and expiry timestamp on the selected client requirement.

Production migration ledger query found only older client-portal/directory entries and did **not** list:
- `20261209180000_harden_private_client_portal_rpcs`
- `20261215130000_reconcile_private_client_portal_rpc_security)

The repository contains a dedicated synthetic PostgreSQL test `scripts/test-private-client-portal-rpcs.sql` that checks:
- valid and expired token behavior;
- contact release blocked until both release conditions are true;
- 3,000-character message cap;
- five-message rolling-window cap and sixth-message rejection.

The existence of source tests does not mean these tests were executed against Production. They must be run only in a disposable database with synthetic records.

## 5. Priority assessment

| Priority | RPC | Verified gap / state | Safe next action |
|---|---|---|---|
| P1 | get_client_portal | Expiry-null acceptance; assignment contact flag not checked; approval predicate absent in primary advocate query | Rehearse exact source migration in disposable DB; add privacy-negative tests |
| P1 | send_client_portal_message | No server-side length cap/rate limit/row lock in deployed definition | Run synthetic concurrency and abuse tests against hardened source |
| P2 | get_client_assigned_advocate | Expiry-null acceptance | Include in same disposable hardening rehearsal |
| P3 | ils_is_public_profile_photo | Narrow approved/public path predicate verified | Preserve; add malformed/path edge-case tests |
| P3 | ils_public_profile_photo_paths | Approved/public filter and 100-ID cap verified | Preserve; test negative IDs, duplicates, oversized arrays, private profiles |

## 6. Required no-regression plan before any Production decision

1. Reconstruct the exact Production baseline from the current deployed function definitions and migration ledger.
2. Create a disposable PostgreSQL fixture; do not use TEST/Production as the execution target for synthetic data.
3. Execute both hardening migration files in the disposable fixture.
4. Run the existing `scripts/test-private-client-portal-rpcs.sql` plus additional negative cases:
   - null expiry rejected;
   - expired token rejected;
   - global contact release true but per-assignment flag false returns no mobile;
   - unapproved advocate not exposed;
   - direct RPC message >3,000 characters rejected;
   - six rapid messages rejected;
   - concurrent sends cannot exceed the cap;
   - wrong mobile/token pair returns no matter data;
   - public photo helpers never return unapproved/private paths.
5. Verify all existing callers, document-upload endpoint compatibility, and the portal response shape.
6. Independently review the diff, rollback path and release gate.
7. Only then request separate, explicit Production approval. No autonomous migration/deployment.



## 8. EXECUTE ACL recheck

A further read-only inspection of the Production function ACLs found:
- `get_client_assigned_advocate`: explicit EXECUTE grants to anon, authenticated and service_role; no PUBLIC EXECUTE entry.
- `get_client_portal`: PUBLIC EXECUTE is present, in addition to explicit anon/authenticated/service_role grants.
- `send_client_portal_message`: PUBLIC EXECUTE is present, in addition to explicit anon/authenticated/service_role grants.
- Both photo helper functions: PUBLIC EXECUTE revoked; explicit anon/authenticated/service_role grants only.

The portal and message RPCs are intentionally anonymous-client endpoints, but PUBLIC EXECUTE is broader than the named-role contract. The source hardening migration currently does not explicitly revoke PUBLIC for these two functions. This is a least-privilege review item: do not revoke it in Production without confirming PostgREST role behavior, all callers and a disposable test. A future migration could explicitly revoke PUBLIC while retaining the required anon/authenticated/service_role grants, but that remains a design proposal only.

## 9. Gate and non-actions

**Gate: P1 Production Client Portal RPC drift confirmed; remediation HOLD pending disposable E2E and owner approval.**

No customer/advocate rows, tokens, messages, documents, profile records, storage objects or secrets were read. No RPC was called. No SQL write, permission change, migration, deployment, source runtime change, price/payment change or unrelated PR modification was performed.
