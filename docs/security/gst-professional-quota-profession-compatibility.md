# GST professional quota profession compatibility

## Purpose
The existing 50-use ledger constrains profession to advocate, ca, and cs. The strict eligibility migration also recognizes hr, gst_practitioner, and assistant_associate. The database constraint must accept those categories before eligible users can be provisioned.

## Ordered migration dependency
1. Apply the existing 20260927081029_professional_tool_free_usage_50.sql base ledger.
2. Apply 20261201170000_expand_professional_tool_usage_profession_types.sql (this PR).
3. Apply 20261201180000_require_approved_verified_professional_for_free_quota.sql.
4. Apply 20261201190000_gst_professional_tool_usage_reserve_settle.sql only after independent SQL integration and E2E gates pass.

## Safety boundaries
- Does not modify existing quota counters or the 50-use limit.
- Does not consume a use, create an order, change prices, or modify payment records.
- Does not change checkout or UPI QR/manual proof verification.
- Does not grant eligibility; strict member-context remains the authorization source.
- Existing paid tool access and public/non-member behavior must be regression-tested.

## Verification
Run scripts/test-gst-professional-quota-profession-compat.sql after this migration. Then run strict eligibility, reservation/settlement, UPI checkout, and existing GST tool regression suites in TEST. Do not deploy to Production until real authenticated-user E2E evidence is captured.
