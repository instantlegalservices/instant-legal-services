# ILS-AES Client Document Upload Compatibility Audit

Status: SOURCE AUDIT COMPLETE — RUNTIME COMPATIBILITY HOLD
Date: 2026-12-22
Related PR: #472
Scope: read-only inspection of `portal.html`, `supabase/functions/client-matter-documents/index.ts`, and storage-policy source. No runtime source was changed.

## 1. Executive result

The Client Matter Documents Edge Function contains a service-role upload/list/download implementation and a 15 MiB file-size check. The portal's client-side list/download request construction does not provide the private access token and registered mobile number required by the Edge Function to recognize a token-authenticated client.

**Finding D1 — client document list/download authentication mismatch (P1 compatibility blocker).**

- The client portal invokes `loadMatterDocuments(targetId, true)` after validating the private token + mobile through `get_client_portal`.
- `loadMatterDocuments` calls `invokeMatterDocuments({action:"list", client_id:Number(targetId)})`.
- The Edge Function then resolves the client by numeric ID, but `clientAccess` is false because neither `access_token` nor `mobile` was sent. It only accepts the request if the caller is also an authenticated owner, assigned approved advocate, or admin.
- The client document download handler likewise sends only `client_id` and `document_id`.
- The client upload handler does send `access_token` and `mobile` in multipart FormData. Therefore upload authorization and subsequent client list/download authorization use different credential contracts.
- Expected impact: a token-only client can pass the matter portal gate and upload a file, but the subsequent list/refresh and download requests are rejected as unauthorized. This is a source-level compatibility finding; no live upload was attempted.

**Finding D2 — null expiry fails open in Edge Function client-token lookup (P1 security blocker).**

`getClientByAccess` rejects a token only when `client_access_expires_at` is truthy and already expired. A NULL expiry value bypasses that check. The hardened SQL portal RPCs explicitly require non-NULL future expiry, but the document Edge Function uses a separate service-role query and does not enforce the same condition. The document endpoint therefore has a divergent token-expiry contract.

**Finding D3 — server-side file-type allowlist is absent (P2 hardening).**

The browser input has an `accept` attribute, but this is client-side guidance and is not a security boundary. The Edge Function enforces non-empty and 15 MiB maximum size but does not enforce an allowlist or inspect file signatures. Do not assume the client-side accept list protects the storage bucket.

**Finding D4 — upload visibility defaults to client-visible.**

Every successful upload inserts `client_visible: true`, regardless of whether the uploader is client, advocate, or admin. This may be intentional product behavior, but it is a disclosure policy decision and must be confirmed before changing it. The audit does not infer that all advocate/admin documents should be hidden.

## 2. Existing controls observed

- Storage bucket constant: `client-matter-documents`.
- Edge Function uses service-role Supabase client; storage RLS policies are not the authorization boundary for these service-role operations. The Edge Function's own identity and matter checks are therefore critical.
- Upload path is matter-scoped and uses `crypto.randomUUID()` plus a sanitized filename.
- `upsert: false` prevents overwriting an existing object at the generated path.
- File size is capped at 15 MiB and empty files are rejected.
- Database insert failure attempts to remove the just-uploaded object.
- List/download create short-lived signed URLs (300 seconds).
- Client-facing list filters to `client_visible = true`; download also checks client visibility and verifies the document belongs to the resolved matter.
- Assigned advocate identity checks require both status and verification_status to be Approved, and active/assigned matter linkage.
- Admin identity is checked via `ils_admin_users`.
- Existing storage migration `20261206180000_harden_admin_storage_identity.sql` limits direct authenticated storage object management to configured admins; service-role Edge Function operations are separate.

## 3. Required isolated E2E matrix

Use only a disposable local Supabase-compatible stack with synthetic users, matter rows and generated test files. Do not use Production or shared TEST.

| Scenario | Expected result |
|---|---|
| Token + correct mobile, upload allowed PDF under 15 MiB | Upload succeeds; one DB metadata row and one private object |
| Same client lists documents using token + mobile | Only client-visible docs returned |
| Same client downloads own visible document | Signed URL succeeds |
| Wrong token or wrong mobile | Upload/list/download rejected |
| Expired token | All document actions rejected |
| NULL token expiry | Rejected |
| Client attempts another matter's document ID | Rejected |
| Client attempts non-visible document | Rejected |
| Assigned approved advocate uploads to assigned matter | Allowed under approved contract |
| Unassigned or unapproved advocate uploads | Rejected |
| Admin uploads | Allowed only for configured admin |
| Empty file | Rejected |
| File >15 MiB | Rejected |
| Spoofed MIME / disallowed extension / invalid file signature | Rejected under server-side policy |
| DB metadata insert failure after object upload | Object cleanup attempted; no orphan left |
| Client upload then immediate list and download | Full round-trip succeeds |
| Signed URL expiry | Old URL stops working after expiry |

## 4. Safe remediation sequence — not executed

1. Reconcile client list/download request credentials with the already-established token + mobile session. Do not put the token into URLs, logs, analytics, or persistent browser storage. Keep it in the in-memory portal flow and send it only in the authenticated request body.
2. Make the document Edge Function expiry predicate fail closed: expiry must be present and strictly in the future, matching the hardened SQL RPC contract.
3. Add a server-side MIME/extension/signature policy appropriate to allowed legal documents. Decide whether DOC/DOCX parsing or malware scanning is required before object availability.
4. Confirm whether advocate/admin uploads should always be client-visible or require an explicit visibility selection / review step.
5. Add isolated tests for wrong credentials, null/expired expiry, cross-matter IDs, role authorization, upload rollback, and client upload-list-download round-trip.
6. Run Deno/Edge Function tests and browser E2E against a disposable stack; capture synthetic-only evidence.
7. Only after review, consider a separate narrowly scoped runtime PR. Keep this architecture PR and all production services unchanged until separately approved.

## 5. Gate decision

**Document Upload Compatibility: HOLD.** The current source has a concrete client list/download credential mismatch and a NULL-expiry fail-open path in the Edge Function. A test-only assertion that simply expects the current behavior would normalize a defect, so no such false-positive test was added. No runtime source, migration, bucket policy, Edge Function deployment, Supabase configuration, customer file, or Production/TEST data was changed.

CI evidence for the isolated concurrent message-rate-limit test is recorded separately in the Client Portal rehearsal gate. Passing that test does not clear these document-upload blockers.
