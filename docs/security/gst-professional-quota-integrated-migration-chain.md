# ILS professional quota migration chain — integrated review branch

## Purpose
This branch is based on the reservation/settlement contract branch and carries forward the profession compatibility and anonymous-RPC ACL hardening migrations that were previously isolated in PR #263. This makes the ordered migration dependency visible in one reviewable branch before browser execution integration.

## Required order
1. `20260927081029_professional_tool_free_usage_50.sql` — base 50-use ledger.
2. `20261201170000_expand_professional_tool_usage_profession_types.sql` — allow advocate, CA, CS, HR, GST practitioner and associate assistant.
3. `20261201171000_harden_professional_tool_quota_rpc_anon_acl.sql` — authenticated-only execution for the legacy quota RPCs.
4. `20261201180000_require_approved_verified_professional_for_free_quota.sql` — strict linked, approved, verified onboarding eligibility (inherited from the PR #262 base ancestry).
5. `20261201190000_gst_professional_tool_usage_reserve_settle.sql` — atomic reservation and settlement contract.

## Current branch scope
- Includes the two compatibility/security migrations and their disposable PostgreSQL 16 migration-chain tests/workflow.
- Inherits strict eligibility and reservation/settlement SQL from its base branch.
- Does not change `assets/ils-tools.js`, any browser execution path, catalog pricing, orders, UPI checkout, UPI proof verification, report unlock, UI, or Production.
- Does not apply any new migration to Supabase TEST or Production.

## Required gates before browser wiring
1. CI must pass for the compatibility chain and reservation/settlement contract on the same branch.
2. Review migration ordering and verify no duplicate/conflicting migration names.
3. Apply only to an isolated, schema-compatible TEST environment after an explicit test plan.
4. Provision a controlled approved + verified professional identity for each supported category, and negative-test unapproved/unverified/unlinked users.
5. Verify reservation concurrency, replay, mismatched fingerprints, failed settlement, expiry, cross-user settlement and exactly-once success.
6. Verify public/non-member paid access and the existing UPI-only order → proof submission → admin verification → paid unlock flow.
7. Only after these pass, implement action-level browser integration. Never charge at tool-open time or infer success from `logRun()`.

## Quota and payment policy
The professional free allowance remains 50 successful executions overall per eligible ILS professional account. Public/non-member users do not receive the professional free allowance. Existing UPI checkout and proof-verification flow remains authoritative and unchanged.
