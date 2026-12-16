# Second-wave TEST provisioning endpoint retirement

## Scope

This is a TEST-only retirement of legacy provisioning/bootstrap endpoints that remained deployed after the first retirement wave. The canonical workflow remains the repository page `ils-test-synthetic-provision.html`, which calls `ils-test-synthetic-provision-prep-v2` and `ils-test-synthetic-auth-provision-v7`.

## Evidence and rationale

- The additional legacy endpoints were found in the live TEST Edge Function inventory, not in active application call sites.
- Seven-day TEST Edge invocation log slices (9–16 December 2026 UTC) returned no matching invocation records for these endpoints.
- Default-branch code search found no functional references to these endpoints; the matches were limited to historical audit documentation.
- The v1 claim RPC is revoked from anon, authenticated, and service_role. The current v2 claim/reconciliation/finalization path remains service_role-only.
- The old generic synthetic-auth endpoint can create an Auth identity directly and update provisioning state without the current v2 claim/reconciliation protocol. It is therefore retired even though its use was not observed in the available log window.

## Retired endpoints

- `ils-test-operator-bootstrap`: legacy secret-gated one-time operator binding endpoint.
- `ils-test-operator-bootstrap-ui-v3` and `ils-test-operator-bootstrap-ui`: old public UI pages that depended on retired config/bridge endpoints.
- `ils-test-synthetic-auth-provision-v4`: legacy `@test.invalid` identity flow using the revoked v1 claim RPC.
- `ils-test-synthetic-provision-prep-v1`: legacy request-preparation and approval-binding path.
- `ils-test-synthetic-auth-provision`: legacy direct Auth identity creation endpoint.

Each retired JSON endpoint returns `410 LEGACY_ENDPOINT_DEPRECATED` without reading secrets, authenticating, parsing the request body, calling Auth, invoking RPCs, or calling another endpoint. Retired UI pages are inert noindex HTML with HTTP 410.

## Preserved

- `ils-test-synthetic-provision-prep-v2` and `ils-test-synthetic-auth-provision-v7` remain unchanged.
- `ils-test-synthetic-auth-provision-clean-1075` is not retired in this phase because it is a read-only validation diagnostic; keep it separate from identity-creation routes.
- `ils-test-synthetic-professional-auth-provision-v1` is a distinct professional-auth workflow and is outside this change.

## Deployment posture

Preserve existing JWT verification settings: `true` for protected JSON endpoints and `false` for public UI shells. The Supabase Edge Function status may remain ACTIVE; the handler itself is fail-closed with HTTP 410. Deploy to TEST only after CI passes. No Production deployment, database migration, Auth identity creation, JWT issuance, approval, claim, reconciliation, assignment, payment, or notification is part of this change.
