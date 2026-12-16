# Obsolete TEST Professional Operator UI Retirement

Date: 2026-12-16. Environment: TEST only.

## Evidence
- Deployed `ils-test-professional-operator-ui` version 10 calls `ils-test-operator-bootstrap-public-config`, which was already retired with HTTP 410.
- Its page therefore cannot initialize the Supabase client and cannot reach the provisioning workflow.
- Seven daily TEST log windows from 2026-12-09 08:58 UTC through 2026-12-16 08:58 UTC showed zero invocations for the obsolete UI, retired config endpoint or current console endpoint.
- Repository code search found no tracked application callsite for the obsolete UI.
- The separate `ils-test-professional-operator-console-v2` remains available and calls the same TEST-only professional provisioning endpoint directly using the operator's verified access token.

## Change
The obsolete UI endpoint now returns HTTP 410 and has no Supabase client, auth, service-role, RPC, provisioning or network side effects.

## Preserved
- `ils-test-professional-operator-console-v2` remains unchanged.
- `ils-test-synthetic-professional-auth-provision-v1` remains unchanged.
- No synthetic Auth identity, approval, claim, JWT or handoff was created.
- Production untouched.
