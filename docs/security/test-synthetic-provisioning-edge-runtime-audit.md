# TEST Synthetic Provisioning Edge Runtime Audit

**Audit date:** 2026-12-16  
**Environment:** TEST Supabase project only  
**Scope:** Deployed Edge Function metadata/source, repository UI call chain, database RPC grants, and available recent function logs. No endpoint was invoked.

## Canonical generic provisioning UI call chain

The repository page `ils-test-synthetic-provision.html` calls:

1. `ils-test-synthetic-provision-prep-v2` — deployed version 12, `verify_jwt=true`.
2. `ils_record_synthetic_operator_approval_v1` — called with the operator's authenticated user JWT; the database RPC derives the operator from `auth.uid()`.
3. `ils-test-synthetic-auth-provision-v7` — deployed version 15, `verify_jwt=true`.

The exact deployed sources for steps 1 and 3 are mirrored in this repository under `supabase/functions/`. The mirror is a source-recovery operation only; it did not deploy or change the live Edge Functions.

### Preparation endpoint

The deployed `ils-test-synthetic-provision-prep-v2`:
- validates the bearer token against Supabase Auth;
- checks the caller against the active `TEST_PROVISION_OPERATOR` gate;
- prepares a TEST-only synthetic request;
- creates a pending explicit-approval binding with a 30-minute TTL;
- returns the approval nonce and snapshot hash for the separate authenticated approval step;
- does not create an Auth identity, issue a JWT, expose a password, access Production, or use real customer data.

### Explicit operator approval RPC

The live `ils_record_synthetic_operator_approval_v1` RPC:
- derives the operator identity from `auth.uid()` (not a caller-supplied user ID);
- requires an active `TEST_PROVISION_OPERATOR`;
- requires the matching request and pending explicit-approval binding;
- rejects expired bindings, nonce mismatch, snapshot mismatch, unsafe capability flags, or unsafe request state;
- records an approval event with a SHA-256 nonce hash;
- changes the binding/request to APPROVED/READY and enables only the approved synthetic identity/JWT capabilities.

Its current EXECUTE grants are denied to anon and allowed to authenticated/service_role. The generic Edge Function does not bypass this approval RPC.

### Provision endpoint

The deployed `ils-test-synthetic-auth-provision-v7`:
- requires a verified user JWT and active operator membership;
- checks the explicit approval binding is APPROVED and unexpired;
- checks the request is TEST, synthetic-only, explicitly approved, and not already provisioned;
- uses `ils_claim_synthetic_provision_v2`, which checks active operator membership, request eligibility, approval expiry, and single-flight claim state;
- uses the read-only existing-identity resolver, which only returns NOT_FOUND after checking the synthetic email contract and request binding;
- creates the Auth identity only after those checks;
- invokes the canonical commit RPC;
- does not return the generated password or issue/return a JWT.

**Recovery limitation:** if the commit step does not return COMMITTED/ALREADY_COMMITTED, v7 currently returns `RECONCILIATION_REQUIRED` and leaves recovery to a separate controlled path. The deployed v6 endpoint contains a reconciliation/finalization pattern, but it uses the retired v1 claim RPC. Do not switch to v6. A future recovery improvement should port the v6 recovery behavior to the v7/v2 claim contract and cover it in disposable PostgreSQL 16 tests before any TEST deployment.

## Legacy and duplicate deployed endpoints

The following older slugs remain ACTIVE in Supabase, but are not the repository page's canonical call path:

- `ils-test-synthetic-auth-provision-v5` (version 8): uses the old `@test.invalid` email contract and `ils_claim_synthetic_provision_v1`.
- `ils-test-synthetic-auth-provision-v6` (version 8): also calls `ils_claim_synthetic_provision_v1`.
- `ils-test-synthetic-auth-provision-v4`, `ils-test-synthetic-auth-provision`, and `ils-test-synthetic-auth-provision-clean-1075`: separate older deployed slugs; not selected by the current repository UI.
- `ils-test-synthetic-professional-auth-provision-v1`: a separate professional identity/trust-profile workflow, not the generic provisioning page path.

The current database denies EXECUTE on `ils_claim_synthetic_provision_v1` to anon, authenticated, and service_role. Therefore the v5/v6 service-role RPC calls fail closed under the current grant state. They should not be used or re-enabled without a separate review.

The current UI's canonical v7 path uses `ils_claim_synthetic_provision_v2`, which is granted to service_role and enforces active operator membership, request state, approval expiry, and single-flight behavior.

## Operator bootstrap endpoints

- `ils-test-operator-bootstrap` (version 11, verify_jwt=true) and `ils-test-operator-bootstrap-v5` (version 8, verify_jwt=true) both require the bootstrap secret and a verified Auth user; they bind through `ils_bind_test_operator_bootstrap_v2`.
- `ils-test-operator-bootstrap-ui-bridge` (version 12, verify_jwt=true) calls the v5 endpoint.
- The public config and UI diagnostic endpoints are not the identity-binding RPC.
- The TEST bootstrap gate is already CONSUMED and immutable. Do not invoke or reset these endpoints.

## Invocation evidence

The available recent TEST function log window contained no `ils-test-synthetic-*` or `ils-test-operator-bootstrap*` invocations. This is a limited recent-log observation, not proof that these endpoints have never been used.

## Source tracking and safety

- The two canonical generic Edge Function source files and their `deno.json` files are now mirrored in `supabase/functions/`.
- Their deployed metadata at audit time: prep-v2 version 12 (`verify_jwt=true`); provision-v7 version 15 (`verify_jwt=true`).
- No deployed Edge Function was changed in this audit.
- No Auth identity, JWT, approval, claim, commit, reconciliation, assignment, notification, or payment action was invoked.
- TEST and Production database state remained unchanged.
