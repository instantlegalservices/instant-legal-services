# TEST Synthetic Auth Handoff Token Binding and Atomic Consumption

Date: 2026-12-16. Environment: TEST only.

## Findings
- Customer, document and notification handoff issuers did not bind the provider token hash to the handoff row.
- Customer confirmation marked CONSUMED after downstream work, permitting concurrent confirmation attempts to race.
- Document and notification confirmation used OTP type `email` although issuers generate `magiclink` tokens.
- Document and notification confirmation did not enforce synthetic metadata and confirmed-email checks.
- Handoff tables have RLS enabled and anon/authenticated direct SELECT grants are absent. Professional handoff already has a dedicated atomic consume RPC and remains unchanged.

## Fix
- Add `provider_token_hash` to the shared TEST handoff table. Store only SHA-256 digest, never raw token.
- All three issuers bind the digest before returning the URL; failed binding supersedes the row and withholds the URL.
- All three confirmation handlers require exact digest, verify OTP as `magiclink`, verify expected synthetic identity and confirmed-email metadata, and atomically transition ISSUED → CONSUMED using conditional update matching digest and expiry.
- Consume before downstream E2E invocation; retries cannot replay. Downstream failure leaves handoff consumed.
- Document and notification handlers require exact TEST project hostname.

## Preserved
Professional auth handoff, downstream E2E functions, Production, real customer data, payment/CRM flows. No live magic link was issued or consumed.

## Deployment boundary
Apply additive migration and deploy exact sources to TEST only after merge/CI. Never deploy to Production. Do not invoke these endpoints as smoke tests: they issue/consume auth links and may create evidence.

## Evidence limitation
Seven daily log slices from 2026-12-09 08:44 UTC through 2026-12-16 08:44 UTC contained no invocation records for inspected handoff/confirmation endpoints. This is not proof of no historical manual invocation.


CI correction note: the TEST project guard uses hostname-string checks to avoid TypeScript literal-type comparison errors; no project identifiers or credentials are exposed by the handlers.
