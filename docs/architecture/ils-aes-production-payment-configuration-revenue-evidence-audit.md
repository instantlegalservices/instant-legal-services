# ILS-AES Production Payment Configuration and Revenue Evidence Audit

Status: READ-ONLY METADATA / SOURCE REVIEW — NO FINANCIAL ROW ACCESS
Review date: 2026-12-22
Related PR: #472

## 1. Safety boundary

This review inspected:
- Supabase project and Edge Function metadata;
- public table names, columns, primary keys and RLS-enabled flags;
- PostgreSQL policy definitions and function metadata/definitions;
- existing repository source already reviewed in this PR.

It did not query any business/customer/payment/refund/ledger rows. It did not inspect secret values, list environment-variable values, call Razorpay, invoke Edge Functions, run a payment, create a refund, or write to either database. No schema, policy, function, trigger, source runtime, secret, setting, price, or payment chain was changed.

A Supabase secret-metadata listing action was not available in the connected tool catalog. Therefore secret presence/configuration is **UNKNOWN**, not absent.

## 2. Production financial schema surface

Production contains these core tables, all with RLS enabled:
- `orders`: user, service request, order number, subtotal, discount, total, INR currency, status, timestamp.
- `order_items`: order/service linkage, quantity, unit price, total.
- `payments`: order linkage, gateway IDs, amount, currency, status, paid timestamp.
- `payment_events`: payment linkage, event type, payload, timestamp.
- `payment_proofs`: order/user linkage, amount, UPI reference, proof metadata, verification state and verifier.
- `entitlements`: user/service/order linkage and entitlement state.

The core Production schema does not expose the TEST-only refund/cancellation case/rules tables or the separate quote/payment-transaction/reconciliation/state-event model described below.

## 3. TEST-only additional financial schema surface

TEST includes additional tables absent from the Production public table inventory reviewed:
- `ils_refund_cancellation_rules`
- `ils_payment_refund_cases`
- `ils_payment_transactions`
- `ils_payment_reconciliation`
- `ils_payment_state_rules`
- `ils_payment_state_events`
- `ils_customer_payment_status`
- `ils_payment_projection_integrity_rules`
- `ils_payment_projection_integrity_events`

TEST also includes payout-ledger and revenue-optimization/stress-test tables. These are design/schema artifacts and test-environment capabilities. Their presence is not proof of a Production financial ledger, a live provider integration, or a completed refund.

The TEST schema is not a safe migration bundle for Production. No migration was proposed or applied.

## 4. RLS policy metadata

Production RLS policies inspected for core payment tables include:
- owner-scoped SELECT policies for orders, payments, order items and entitlements;
- admin ALL policies guarded by `ils_is_admin()` for orders, payments, order items, payment events and entitlements;
- own-row INSERT/SELECT policies for payment proofs, with admin SELECT permitted by the policy expression.

TEST has owner SELECT policies for the corresponding core order/payment tables and a customer payment projection SELECT policy. The TEST payment-proof table has an own SELECT policy in the reviewed policy inventory.

The policy expressions were inspected as metadata; no access simulation or privilege escalation test was run. This is not a complete RLS audit and does not prove every view, RPC, storage bucket, trigger, or service-role path is safe.

## 5. Revenue dashboard: verified Production semantics

Production has `ils_admin_revenue_dashboard(integer)`. Its function definition:
- checks `auth.uid()` and `ils_is_admin()`;
- reports order counts by pending/paid/failed;
- defines `revenue_paid` as `sum(orders.total)` where `orders.status='paid'`;
- returns recent order details joined to service requests, customer profiles, services and tools, including customer name/mobile and request details.

Consequences:
1. `revenue_paid` is gross paid-order total, not net collections.
2. It does not subtract refunds, payment fees, chargebacks, provider settlement deductions, taxes, professional payouts, fulfilment costs, or refunds in the inspected function definition.
3. The RPC returns personal/customer details in the order list; it must not be called by an autonomous agent or exposed as an aggregate-only analytics feed.
4. It is admin-gated, but no authorization test was performed in this review.

The TEST project does not have a function with this exact Production signature/name in the catalog query.

## 6. Payment/refund capability conclusion

Production has no separate refund case/rules/reconciliation/state-event table family in its public table inventory. TEST has those design tables, but no Production parity.

Production's core `orders.status` and `payments.status` constraints include refunded/partially_refunded values, but allowed status labels alone do not establish a verified refund workflow. Production still lacks the verified atomic Razorpay finalizer/paid-status guard previously identified in the prior audit.

No provider secret configuration was verified. No claim is made about whether Razorpay credentials are present or whether provider webhook settings are configured.

## 7. Revenue Intelligence readiness

| KPI | Current evidence status |
|---|---|
| Paid order gross value | Available through admin-only RPC; not net cash |
| Verified UPI payment submissions | Core proof workflow exists; no rows inspected |
| Provider-captured Razorpay payments | Production deployed-source hardening gap previously identified |
| Refund amounts completed | Not verified in Production |
| Provider settlement/fees | Not verified |
| Chargebacks/reversals | Not verified |
| Professional payout actuals | Not verified from Production ledger |
| Fulfilment cost per paid order | Not verified |
| Net collections | NOT MEASURED |
| Contribution margin / net profit | NOT MEASURED |

A future agent-facing revenue interface must be a separate aggregate-only, least-privilege read path. It must not call the existing admin revenue RPC because that RPC returns personal/customer data. Until a human-approved source-of-truth mapping and privacy review exist, no live revenue rows should be queried by the agent.

## 8. Next safe step

The next phase is a **repository-only design specification** for an aggregate revenue evidence contract:
- exact source tables and trusted status predicates;
- no customer names, mobiles, free-text details, UTRs, screenshots, gateway IDs, or user IDs in agent outputs;
- paid collection evidence, refunds, provider fees/settlement, chargebacks, payouts and fulfilment costs separated;
- idempotent reconciliation and exception queues;
- explicit NOT_MEASURED values when a source is missing;
- human approval before any Production SQL, view, RPC, policy, migration, or provider change.

No Production aggregate query or financial-row access is included in this authorization.

## 9. Gate result and non-actions

**HOLD — Production net revenue, refund, settlement and contribution reporting are not yet evidence-complete.**

No secret values were read. No customer or financial rows were queried. No database or source runtime changes, provider calls, Edge Function invocations/deployments, migrations, payment actions, refunds, or unrelated PR changes were performed.
