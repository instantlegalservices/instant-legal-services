# GST Professional Free Quota — Eligibility and Consumption Audit

## Product requirement
The 50-use free allowance is exclusively for professionals who have completed ILS onboarding and whose professional record is approved and verified. Public users, applicants with pending status, rejected/cancelled applicants, and accounts with only a self-declared profession must not receive the professional allowance.

## Repository evidence (read-only)
The existing `ils_professional_member_context()` implementation in `supabase/migrations/20260927081029_professional_tool_free_usage_50.sql` and the later hardening migration `20260927210205_professional_onboarding_undertaking_and_secure_member_context.sql` use a predicate equivalent to status not in rejected/cancelled for advocate registrations and professional join requests. That predicate also admits pending applicants. The hardening migration comments that JWT profession metadata is only a compatibility hint, but its registration-record predicate still does not require explicit approved + verified status.

The current browser flow in `assets/ils-tools.js` calls `consumeProfessionalToolUse(slug)` at the beginning of `open(slug)`. The backing `ils_consume_professional_tool_use(text)` RPC immediately increments `free_used` and writes a usage event. Therefore merely opening a tool consumes an allowance; it is not settled after successful execution. A user who opens a tool and abandons it can lose a free use.

## This PR adds
A pure, tested eligibility contract requiring:
- authenticated user identity;
- a linked professional registration record;
- supported professional category;
- explicit approved onboarding status AND approved verification status;
- authenticated user ID exactly matches the professional record;
- undertaking acceptance when required.

It does not connect this contract to Supabase or modify the existing RPC/browser code.

## Mandatory implementation gates before live activation
1. Inspect live schema and status semantics for every supported professional registration type (advocate, CA, CS, GST practitioner, HR and associate).
2. Update the server-side eligibility RPC to require exact approved/verified states and matching authenticated record ownership. Do not trust user-editable metadata.
3. Introduce server-side atomic usage reservation and settlement. Reserve before execution; consume only after successful completion; release/settle failed or abandoned runs without charging a use.
4. Add idempotency, concurrent reservation limits and recovery for expired reservations.
5. TEST positive and negative cases for every professional type, plus public user, pending/rejected records, identity mismatch, undertaking missing, duplicate requests, concurrent execution and abandoned sessions.
6. Preserve existing UPI checkout: paid users must use the current ILS UPI QR, payment-proof submission and admin verification. Do not introduce a gateway.
7. Obtain explicit approval before any Production database or application change.

## Safety
This is an audit and pure contract only. No existing tool UI, JavaScript, Supabase schema/RPC, Production data, pricing, payment flow or deployment is modified. PR remains draft until the TEST integration and full E2E evidence exist.
