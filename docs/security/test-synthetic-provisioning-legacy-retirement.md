# TEST synthetic provisioning legacy endpoint retirement

## Scope

This change retires only obsolete TEST-only provisioning/bootstrap entry points. The canonical synthetic provisioning UI remains `ils-test-synthetic-provision.html`, using `ils-test-synthetic-provision-prep-v2` and `ils-test-synthetic-auth-provision-v7`.

## Retired entry points

- `ils-test-synthetic-auth-provision-v5`: retired v1 claim protocol and legacy `@test.invalid` contract.
- `ils-test-synthetic-auth-provision-v6`: retired v1 claim protocol and legacy `@test.invalid` contract.
- `ils-test-operator-bootstrap-v5`: one-time bootstrap gate is already CONSUMED; endpoint now returns HTTP 410.
- `ils-test-operator-bootstrap-ui-bridge`: no longer forwards requests to bootstrap v5.
- `ils-test-operator-bootstrap-ui-v4` and `ils-test-synthetic-provision-ui-v1`: inert HTTP 410 pages.
- `ils-test-operator-bootstrap-public-config`: retired with HTTP 410; the former public configuration endpoint is no longer needed by any current repository page. Its previous response contained only the public publishable key and project URL, not a service-role secret.
- Repository page `ils-test-operator-bootstrap.html`: static retirement notice; no login form or bridge call.

## Security behavior

- Legacy JSON endpoints return `410 LEGACY_ENDPOINT_DEPRECATED` without parsing request bodies, reading secrets, querying Auth, invoking RPCs, or creating identities.
- The bridge retains an explicit production-site CORS allowlist and handles OPTIONS without forwarding.
- JWT verification settings must remain unchanged at deployment: true for v5/v6, bootstrap v5 and bridge; false only for the two legacy HTML shells that were previously public UI pages.
- Canonical v7 and prep-v2 sources are not modified by this change.
- Do not reset/reuse the consumed operator bootstrap gate.

## Verification

Run `node scripts/test-legacy-test-provisioning-retirement.mjs`. It verifies the canonical page still calls v7, the retired bootstrap page no longer authenticates, and every legacy endpoint is inert and returns 410.

This is TEST-only. No Production deployment, database migration, Auth identity creation, JWT issuance, approval, claim, reconciliation, assignment, payment, or notification is part of this change.
