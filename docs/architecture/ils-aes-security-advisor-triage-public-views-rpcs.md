# ILS-AES Security Advisor Triage — Public Directory Views and SECURITY DEFINER RPCs

Status: READ-ONLY TRIAGE — NO SECURITY OR RUNTIME CHANGES
Review date: 2026-12-22
Related PR: #472

## 1. Safety boundary

Reviewed current Supabase security issue summaries, PostgreSQL view definitions/options, view/table SELECT privileges, RLS policy expressions, and selected SECURITY DEFINER function definitions. No business rows, advocate records, client records, messages, photos, or secrets were read. No endpoint was called. No SQL write, grant/revoke, view alteration, migration, deployment, or source runtime modification was performed.

## 2. Current advisor snapshot

### Production
- 2 critical `SECURITY DEFINER VIEW` findings.
- 5 anon-executable SECURITY DEFINER RPC findings.
- 30 authenticated-executable SECURITY DEFINER RPC findings.
- Leaked-password protection disabled warning.

### TEST
- 3 anon-executable SECURITY DEFINER RPC findings.
- 100 authenticated-executable SECURITY DEFINER RPC findings.
- Leaked-password protection disabled warning.
- The current advisor response did not report the two Production critical view findings for TEST.

These are advisor findings, not proof that every listed function is exploitable. Each needs caller-contract and authorization review.

## 3. Critical Production public-directory views

Production views:
- `public.approved_advocates_public`
- `public.public_advocate_directory`

Both are SELECT-accessible to `anon` and `authenticated`. Both currently have `security_invoker=false` (view-owner permissions/RLS context).

The approved advocate view returns:
- id, advocate name, enrollment number, state bar council, practice state, district court, primary practice area, years of practice, profile photo URL, verification status.

The public directory view returns:
- id, advocate name, practice state, district court, primary practice area, years of practice, photo URL and profile photo URL.

Both definitions filter to approved rows with `public_profile=true`. This is a deliberate public-directory shape, but SECURITY DEFINER view execution bypasses the querying caller's base-table RLS context and is correctly flagged for review.

### Important compatibility finding

The base tables `advocate_registrations` and `professional_join_requests` do not grant effective SELECT to anon or authenticated in the privilege check. Their RLS policies include an approved/public-profile SELECT predicate for anon/authenticated, but the roles still lack effective base-table SELECT privilege.

TEST has the same base-table privilege result, but both corresponding views are set to `security_invoker=true` while the view itself remains SELECT-accessible to anon.

**Do not blindly change Production to SECURITY INVOKER.** With no effective base-table SELECT privilege, anonymous view access may fail even though the RLS policy predicate exists. This is a likely compatibility risk for the public profile/directory rendering chain. No live request or anonymous role simulation was run to prove the failure.

The correct remediation, if any, must preserve the public directory contract while avoiding broad base-table grants. Candidate designs require isolated testing, such as a carefully narrowed public projection with explicitly granted columns or a security-reviewed SECURITY DEFINER function/view with a strict output contract and explicit predicates. Do not implement either design in Production without separate approval and tests.

## 4. Five Production anon SECURITY DEFINER RPCs

The advisor lists:
1. `get_client_assigned_advocate(p_access_token, p_mobile)`
2. `get_client_portal(p_access_token, p_mobile)`
3. `ils_is_public_profile_photo(p_path)`
4. `ils_public_profile_photo_paths(p_profile_ids)`
5. `send_client_portal_message(p_access_token, p_mobile, p_message)`

Source review observed:
- Client portal functions require access token + mobile and check token expiry.
- Assigned advocate lookup additionally checks contact-release state, active assignment and advocate approval.
- Client portal response filters work progress/documents to client-visible entries; advocate contact is conditional on release.
- Client message function validates private token/mobile/expiry and non-empty message before inserting.
- Public-photo helpers restrict results to approved, public profiles and professional types.

These checks are relevant controls, but they do not eliminate the need to review token entropy, rate limiting, enumeration resistance, logging/PII exposure, message abuse controls, and exact field-level response behavior. No tokens or user rows were accessed and no function was invoked.

## 5. Authenticated SECURITY DEFINER RPC findings

Production advisor count: 30. TEST advisor count: 100.

The list includes administrative operations, payment-proof verification, client/advocate portal reads, professional work actions and other workflows. A SECURITY DEFINER function being executable by authenticated users is not automatically a vulnerability if it performs correct role/ownership checks. Conversely, the advisor count must not be cleared by blanket revokes: some functions are part of existing admin, advocate, client, payment and professional workflows.

Required process:
- inventory exact frontend/backend callers;
- inspect each function's authorization checks and search_path;
- test owner/admin/advocate/client/anonymous positive and negative cases with synthetic identities;
- preserve only required EXECUTE grants;
- verify no function can mutate payment or professional records through an unintended caller path;
- change one narrowly scoped object at a time in an isolated disposable environment.

## 6. Priority and release gates

| Priority | Finding | Safe next action |
|---|---|---|
| P0 | Production SECURITY DEFINER public directory views | Preserve directory behavior; design invoker-safe/public-projection alternative and test anonymously in disposable environment |
| P1 | Five anon SECURITY DEFINER RPCs | Review token security, rate limits, field exposure and abuse controls |
| P1 | 30 Production authenticated SECURITY DEFINER RPCs | Caller-contract/authorization matrix, not blanket revocation |
| P1 | 100 TEST authenticated SECURITY DEFINER RPCs | Classify test-only vs production candidate; do not copy grants wholesale |
| P2 | Leaked password protection disabled | Owner review in Auth settings; no setting changed |

Supabase reference for the critical view lint:
https://supabase.com/docs/guides/database/database-linter?lint=0010_security_definer_view

## 7. Non-actions and gate

No view, function, policy, grant, role, auth setting, Edge Function, source code, migration, or runtime was changed. No customer, advocate, client, message, document, profile or token rows were read.

**Gate: HOLD.** Security findings are classified, but remediation is not authorized. Do not blanket change SECURITY DEFINER to SECURITY INVOKER or revoke authenticated/anon EXECUTE privileges: this could break existing directory, portal, messaging, payment, admin and professional workflows.
