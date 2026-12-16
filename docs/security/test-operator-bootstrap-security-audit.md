# TEST Operator Bootstrap Security Audit

**Scope:** Read-only inspection of TEST project `bgsbuepolooybdqrzmoa` on 2026-12-16. No live bootstrap, identity creation, JWT issuance, approval renewal, or gate mutation was performed.

## Current TEST state

- One bootstrap gate exists; environment is TEST, one-time-only is true, status is `CONSUMED`.
- All dangerous capability flags are false: Auth identity creation, operator binding, Production access, real customer data, and secret exposure.
- One active `TEST_PROVISION_OPERATOR` record exists and is linked to a confirmed Auth identity.
- That existing operator Auth identity is not marked as a synthetic provisioning identity and has no provisioning-request link. This is consistent with a bootstrap flow that binds an already-existing confirmed identity; it is not evidence that the operator account itself was created by the synthetic provisioning flow.
- Bootstrap gate and provisioning tables have RLS and FORCE RLS enabled, no client-facing policies, and no direct anon/authenticated table privileges.
- The bootstrap gate has no direct anon/authenticated/service_role INSERT, UPDATE, or DELETE privileges. The service_role has SELECT only.
- Bootstrap RPCs are SECURITY DEFINER and EXECUTE is denied to anon/authenticated, granted only to service_role.

## Historical flow and canonical path

TEST migration ledger records the progression:

| Version | Migration | Role |
|---|---|---|
| `20260910080944` | `harden_test_operator_bootstrap_gate_v1` | Gate guard and one-time transition restrictions |
| `20260910082653` | `test_operator_bootstrap_authorized_transition_v1` | Legacy v1 authorization transition |
| `20260911102326` | `action_1084_test_operator_bootstrap_bridge_v1` | Legacy v1 binder |
| `20260911102745` | `action_1084_test_operator_bootstrap_authorization_fix_v1` | v2 authorization preflight |
| `20260911103104` | `action_1084_test_operator_bootstrap_atomic_binding_v1` | v2 atomic binder |
| `20260911194311` | `action_1084_atomic_bootstrap_transition_guard_fix_v1` | Atomic transition guard correction |

### Legacy v1 path

The v1 authorizer attempts to move the gate from LOCKED to READY, while the legacy binder requires READY and `operator_binding_allowed=true`. The current gate guard rejects unsafe capability flags becoming true. This makes the legacy v1 path inconsistent with the present guard contract. Do not invoke it or attempt to repair the already-consumed gate.

### v2 path

- `ils_authorize_test_operator_bootstrap_v2` is a read-only preflight. It confirms the locked TEST gate and safe flags; it does not persist a separate human approver record or change gate state.
- `ils_bind_test_operator_bootstrap_v2` checks a pre-existing confirmed Auth identity, requires the one-time TEST gate to remain LOCKED, checks that no operator exists, and atomically transitions LOCKED → READY → CONSUMED while binding the operator.
- The v2 binder does not create an Auth identity, issue a JWT, expose a password, enable Production access, or enable real customer data.
- The v2 functions are service_role-only. The service-role boundary is therefore the trust boundary for this one-time administrative operation; no application call sites for the v2 RPCs were found in the current GitHub repository search.

## Regression coverage added separately

A disposable PostgreSQL 16 regression test verifies:
1. v2 preflight is read-only and leaves the gate LOCKED.
2. v2 binding attaches only a pre-existing confirmed Auth identity.
3. Binding consumes the one-time gate atomically.
4. All dangerous capability flags remain false.
5. Auth user count does not increase during binding.
6. A second binding attempt is rejected after consumption.
7. v2 RPC grants remain service_role-only.

The test uses disposable fixture data only. It does not run against TEST or Production.

## Decision

- Current TEST bootstrap is consumed and must remain consumed.
- No reset, renewal, new operator, new Auth identity, JWT, or production change is authorized or needed for this audit.
- If a future operator replacement is required, design a separate auditable break-glass process with explicit approver identity/evidence, short expiry, replay protection, and a distinct gate; do not reuse or reopen this consumed one-time gate.
