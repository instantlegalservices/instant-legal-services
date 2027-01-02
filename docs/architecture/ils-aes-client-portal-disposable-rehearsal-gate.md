# ILS-AES Client Portal Disposable Rehearsal Gate

Status: TEST DESIGN COMPLETE — EXECUTION BLOCKED ON ISOLATED DATABASE
Date: 2026-12-22
Related PR: #472

## 1. Decision

Do not execute the Client Portal hardening SQL against Production or the shared ILS TEST project.

A read-only branch inventory returned no existing Supabase development branches for either project. The available local execution environment has no PostgreSQL server/client or container runtime. Therefore there is currently no verified disposable PostgreSQL target.

Creating a Supabase development branch may incur hourly compute charges and replays Production migrations into a new database. It requires an owner-selected organization and cost review/approval. No branch or project was created.

## 2. Existing synthetic test assets

Repository contains:
- `supabase/migrations/20261209180000_harden_private_client_portal_rpcs.sql`
- `supabase/migrations/20261215130000_reconcile_private_client_portal_rpc_security.sql`
- `scripts/test-private-client-portal-rpcs.sql`
- `scripts/test-client-portal-security-contract.js`

The Node contract test is a static source check. It is not a PostgreSQL execution test. The SQL test seeds synthetic rows and runs both migrations, but it has not been executed in this review.

The existing SQL test covers valid/expired access, advocate contact release, message length and sequential rate-limit behavior. It does not currently demonstrate every negative/concurrency case listed below.

## 3. Required disposable database setup

Before running any SQL:
1. Create a disposable PostgreSQL 16 database or isolated Supabase development branch with a documented teardown.
2. Confirm it contains only synthetic data and no Production customer, advocate, matter, message, document, token or payment records.
3. Verify exact PostgreSQL version, required extensions, roles and schema dependencies.
4. Load only the minimal schema fixture required by the portal RPCs; do not replay unrelated production business data.
5. Capture the pre-test schema hash and fixture inventory.
6. Apply the original hardening migration, then the Production reconciliation migration, in sequence.
7. Run positive, negative, concurrency and compatibility tests.
8. Capture logs/results with synthetic identifiers only.
9. Destroy/reset the disposable database after evidence is preserved.

A Supabase branch created from Production replays the migration history and may contain a broader schema than a minimal PostgreSQL fixture. It does not carry Production data, but still requires schema and migration compatibility review before use.

## 4. Required test matrix

| Test | Expected result | Existing SQL test coverage |
|---|---|---|
| Valid token + correct mobile | Portal opens | Yes |
| Wrong mobile | No matter data | Missing |
| Wrong token | No matter data | Missing |
| Null expiry | Rejected | Missing |
| Expired token | Rejected | Yes |
| Global contact release false | Advocate mobile hidden | Partial |
| Global release true, assignment release false | Advocate mobile hidden in all response fields | Primary advocate tested; advocates array needs explicit assertion |
| Both release flags true | Approved assigned advocate mobile visible | Yes |
| Unapproved advocate | Not returned | Missing |
| Message empty/whitespace | Rejected | Missing |
| Message >3,000 characters through direct RPC | Rejected | Yes |
| Five messages within rolling window | Accepted | Yes |
| Sixth message in rolling window | Rejected | Yes |
| Concurrent sends | No more than five accepted | Missing |
| Expired token sending message | Rejected | Yes |
| Anonymous caller ACL | Only intended roles can execute | Missing |
| PUBLIC EXECUTE | Removed if least-privilege design approved, named roles retained | Missing |
| Photo helper private/unapproved profile | No path / false | Separate public-directory test required |
| Portal response shape | Existing frontend keys remain compatible | Missing as runtime contract test |
| Client document upload | Existing endpoint still accepts valid token/mobile and rejects invalid/expired | Missing as E2E test |

## 5. Specific test design cautions

- Concurrency must use at least two independent database sessions synchronized to send at the same time. A sequential loop does not prove row-lock behavior.
- The test should assert the entire response: both `advocates[]` and `advocate` must suppress mobile when the assignment-level permission is false.
- The portal response contains legal matter, chat and document metadata. Tests must assert that wrong-token/mobile requests return no client/matter/messages/documents.
- PUBLIC EXECUTE ACL cleanup is a separate decision. Do not revoke it until PostgREST role behavior and all callers are tested. Preserve anon/authenticated/service_role only if that is the approved caller contract.
- Do not use real client tokens, mobiles, matter text, documents, or production copies in fixtures.
- Do not run the SQL fixture in the shared TEST project; it contains inserts/updates and is explicitly intended for a disposable database.

## 6. Execution prerequisites

No disposable PostgreSQL runner or Supabase branch is currently available. To provision an isolated Supabase branch, the owner must:
- select the organization;
- review the quoted hourly cost;
- explicitly approve any non-zero charge.

Alternative: provide a separately managed disposable PostgreSQL 16 connection/runner. It must be isolated and contain no real ILS data. No credentials should be pasted into chat.

## 7. Gate result and non-actions

**Gate: HOLD — rehearsal execution cannot safely start until an isolated PostgreSQL target is approved and available.**

No Supabase branch/project was created. No TEST or Production SQL was executed for this rehearsal. No customer or professional records were read or written. No migrations, RPCs, permissions, Edge Functions, source runtime, payments, pricing or unrelated PRs were changed.


## 8. No-cost execution path discovered

The repository already defines a GitHub Actions workflow:
`.github/workflows/test-business-compliance-enquiry.yml`.

It provisions a job-scoped PostgreSQL 16 service container on the GitHub-hosted runner, executes the business-compliance fixture, applies the client portal hardening/reconciliation migrations through `scripts/test-private-client-portal-rpcs.sql`, runs the Node static contract test, and then runs browser regressions. This is a no-new-Supabase-project route and is preferable to creating a paid Supabase branch.

However:
- The workflow's pull-request path filter does not include `docs/**`, so this documentation-only PR does not trigger it.
- The workflow contains a `workflow_dispatch` trigger, but no workflow-dispatch action is available through the current connected GitHub tools in this session.
- The local execution container has Node/Python but no `psql`, PostgreSQL server, Docker, Podman or PostgreSQL Python driver.
- The referenced `scripts/test-business-compliance-postgres.sql` fixture was subsequently verified in the repository directory listing and raw file endpoint; the earlier individual file lookup failure was a retrieval-path issue, not a missing file.
- The private portal SQL test was extended in this PR to assert assignment-level mobile suppression in both `advocate` and `advocates[]`, wrong mobile/token response minimization, null expiry, unapproved advocate filtering, whitespace-only message rejection, and intended named-role RPC execute access.
- Concurrent sends still require a multi-session test and remain uncovered. Full PUBLIC ACL policy remains a separate design/compatibility decision; this test does not revoke or assert removal of PUBLIC EXECUTE.

## 9. Revised no-cost gate

Use the existing GitHub-hosted PostgreSQL 16 workflow only after its fixture dependency is resolved and its run is observable. Do not create a Supabase branch, alter the workflow path filters, or run SQL against shared TEST/Production merely to force execution.

Until then, the rehearsal remains HOLD. Static source review and test augmentation are complete. The augmented SQL test is now on the PR head and matches the existing workflow's path filter; execution evidence is still pending.


## 10. No-cost CI execution evidence — 2026-12-22

The existing GitHub-hosted workflow ran successfully on the PR head commit `91115fd66c6ec90306df4f24895ff6dbdada0447` (run #824):
- Disposable PostgreSQL 16 service container initialized and torn down.
- CRM security migrations executed successfully.
- Targeted customer notification migration executed successfully.
- Private Client Portal hardening/reconciliation SQL and expanded negative tests executed successfully.
- Static Client Portal security contract passed.
- Anonymous lead privilege allowlist passed.
- Admin CRM and Client Portal migration checks passed.
- Business enquiry Playwright browser regression passed.
- First-touch attribution browser regression passed.
- Separate notification-recipient-routing PostgreSQL job passed.
- Both jobs in the Business Compliance Enquiry E2E workflow completed with success.
- Advocate SEO Lifecycle workflow #1881 completed with success.

This is meaningful disposable CI evidence for the tested migration and browser contracts. It is not a production deployment, live portal E2E, concurrency test, document-upload E2E, or Production database proof.

## 11. Remaining blockers after CI success

1. Concurrent message sends: the SQL test is sequential. Add a separate-session concurrency test to verify the row lock enforces no more than five accepted messages in the five-minute window.
2. Document upload compatibility: no complete authenticated/anonymous upload workflow E2E was executed.
3. Response minimization and pagination: portal message/progress/document list caps remain a design review item.
4. ACL policy: PUBLIC EXECUTE decision remains separate; named-role access checks do not prove PUBLIC revocation and no ACL change was made.
5. Production drift: the previously observed deployed Production function definitions still require a separate, approved deployment plan and live compatibility evidence.

**Gate:** CI PASS for current test suite; Production remediation HOLD. Do not merge solely on this result. Keep PR #472 Draft until independent review, concurrency/document-upload coverage, CI on final head and owner release approval are complete.


## 12. Concurrent rate-limit regression — 2026-12-22

The existing GitHub-hosted workflow completed successfully on run #828, head commit `64179c00e92b547ab9a9384948a551d2fbf2805f`:
- Both `business-compliance-enquiry` and `notification-recipient-routing` jobs completed successfully.
- New multi-session script `scripts/test-private-client-portal-concurrency.sh` launched ten independent PostgreSQL client sessions concurrently against the synthetic fixture.
- Test asserted exactly five accepted messages, five rejected messages, and five persisted client messages within the rolling five-minute window.
- The new concurrency step completed successfully.
- Existing SQL security, static contract, business enquiry browser regression and first-touch attribution browser regression also passed.

This closes the isolated concurrency test gap for the tested fixture/function definition. It does not prove live Production behavior or clear Production drift.

## 13. Document upload compatibility audit

A separate source audit is recorded in `docs/architecture/ils-aes-client-document-upload-compatibility-audit.md`.

Findings:
1. Client document list/download requests send only `client_id` and `document_id`, while the Edge Function requires the private access token + registered mobile to identify token-only clients. This is a client compatibility blocker.
2. The document Edge Function's token expiry check allows NULL expiry to pass, unlike the hardened SQL portal RPCs which require a non-NULL future expiry.
3. The Edge Function enforces 15 MiB and non-empty file checks but lacks server-side MIME/extension/signature allowlisting.
4. All uploaded documents are currently inserted with `client_visible: true`; this disclosure policy requires owner confirmation before any change.

No runtime source was changed. No synthetic upload test was added that would falsely treat the current broken client list/download contract as success.

**Updated gate:** Isolated concurrency regression PASS. Document Upload Compatibility HOLD pending narrowly scoped runtime remediation and disposable end-to-end round-trip tests. Production remediation remains HOLD. Keep PR #472 Draft and Unmerged.
