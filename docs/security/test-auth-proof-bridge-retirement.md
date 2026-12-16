# TEST Authentication-Proof Bridge Retirement Audit

Date: 2026-12-16  
Environment: TEST project only  
Scope: duplicate authentication-proof bridge versions v2–v7.

## Evidence reviewed

- Deployed TEST Edge Function inventory: all six versions existed and had no tracked application call-site found in the current repository search.
- Deployed source review: each bridge only forwarded `CAPTURE_REAL_CUSTOMER_ACTION_EVIDENCE` to the same `ils-customer-action-e2e-real` function. Versions v3–v7 used their own access-token verification with the service-role client; v2 relied on gateway JWT verification.
- All TEST UI/console functions were inspected. The retained `ils-test-auth-proof-ui` calls the original `ils-test-auth-proof-bridge` (v1), not v2–v7.
- Seven 24-hour TEST log slices covering 2026-12-09 08:40 UTC through 2026-12-16 08:40 UTC returned no matching invocations for the proof-bridge family.
- GitHub source search returned no current repository call-site for v2–v7. Deployed UI source inspection was also performed; v1 remains the only bridge referenced by the retained auth-proof UI.

## Change

The six duplicate endpoints v2–v7 are converted to inert HTTP 410 responses. They no longer validate tokens, invoke downstream E2E functions, or use service-role credentials.

## Explicitly preserved

- `ils-test-auth-proof-bridge` (v1): retained because deployed `ils-test-auth-proof-ui` calls it.
- `ils-test-auth-proof-ui`: unchanged.
- `ils-customer-action-e2e-real`: unchanged.
- Synthetic magic-link handoff and its customer/document/notification confirmation flows: unchanged pending a separate end-to-end dependency and safety review.
- All Production functions and databases: untouched.

## Safety boundary

This PR is source-only. It does not invoke any endpoint, create identities, issue JWTs, create evidence, alter database state, or deploy to TEST/Production. TEST deployment is conditional on CI passing and post-merge source verification. No Production deployment is included.

## Limitations

No invocation was observed in the queried seven-day log window. Absence of logs is not proof that an external/manual client never uses a function. The endpoints are TEST-only duplicate adapters; the retained v1 UI route is verified from deployed source.
