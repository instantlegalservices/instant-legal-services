# ILS-AES Aggregate Revenue Evidence Contract — Design Only

Status: DESIGN SPECIFICATION — NO SQL / NO RUNTIME IMPLEMENTATION
Date: 2026-12-22
Related PR: #472

## 1. Purpose

Define a future privacy-preserving evidence contract for ILS Revenue Intelligence. The contract is intended to support aggregate dashboards and agent analysis without exposing customer identities, legal matter details, payment references, screenshots, or provider credentials.

This document does not authorize database objects, views, RPCs, policies, migrations, jobs, provider integrations, or data access.

## 2. Non-negotiable invariants

1. Payment is recognized only from an authoritative verified state transition.
2. A customer-submitted UPI reference or screenshot is not proof of receipt.
3. A Razorpay browser callback is not provider capture evidence by itself.
4. Refunds reduce collections only when provider/bank completion evidence is reconciled to the original captured payment.
5. Operational service status such as `cancelled` or `refunded` is not itself a financial transaction.
6. Duplicate webhooks, retries, repeated UTRs, partial captures and partial refunds must be idempotently handled.
7. Agent output is aggregate-only. No customer names, mobile numbers, emails, user IDs, order numbers, legal issue descriptions, UTRs, proof paths, screenshot hashes, gateway IDs or raw event payloads.
8. Missing evidence is reported as `NOT_MEASURED`, never estimated from an unrelated field.
9. Agents are read-only. They cannot approve payments/refunds, edit amounts, settle payouts, change prices, or write to a ledger.
10. Production access requires a separate approved least-privilege path and privacy/security review.

## 3. Evidence layers and trust

| Layer | Evidence | Trust use |
|---|---|---|
| Order intent | Order and order-item record | Demand / conversion denominator only |
| Payment attempt | Gateway order or UPI proof submission | Attempt tracking, not collection |
| Verified capture | Provider API capture confirmation or authorized UPI verifier evidence | Gross collected amount |
| Refund completion | Provider/bank-confirmed refund ID and completed amount linked to original capture | Refund deduction |
| Settlement | Provider settlement statement / bank credit reconciliation | Cash settlement and fee evidence |
| Chargeback / reversal | Provider/bank debit evidence linked to original transaction | Collection reversal |
| Delivery | Verified service fulfilment event and professional work evidence | Fulfilment completion and cost attribution |
| Payout | Approved and paid professional payout evidence | Variable delivery cost |

Every financial fact should carry source type, source reference internal to the restricted ledger, currency, amount in minor units, observed timestamp, verified timestamp, and reconciliation state. Restricted source references must never be emitted to the agent.

## 4. Canonical aggregate measures

All amounts are INR minor units (paise) in the evidence layer and formatted only at presentation time.

- `orders_created_count`: distinct eligible orders created in the reporting window.
- `payment_attempt_count`: distinct payment attempts; never equated with paid orders.
- `gross_verified_collections_minor`: sum of unique provider/UPI-verified captured amounts, excluding pending/failed attempts.
- `refunds_completed_minor`: sum of unique completed full/partial refunds with provider/bank confirmation.
- `chargebacks_and_reversals_minor`: sum of verified debits/reversals linked to captured payments.
- `net_verified_collections_minor`: gross verified collections minus completed refunds and verified chargebacks/reversals.
- `provider_fees_minor`: provider-confirmed fee/tax charges from settlement evidence.
- `settled_cash_minor`: bank/provider-confirmed net settlement received.
- `professional_payouts_paid_minor`: approved, paid payout ledger amounts.
- `fulfilment_cost_minor`: evidenced direct delivery costs attributable to fulfilled orders.
- `contribution_minor`: net verified collections less provider fees, paid professional payouts and evidenced direct fulfilment costs.
- `unmatched_payment_count`: provider/UPI evidence not matched to one unique ILS order.
- `duplicate_payment_evidence_count`: duplicate provider events/references suppressed by idempotency.
- `refund_pending_count`: refund requests not yet provider/bank-confirmed complete.
- `reconciliation_exception_count`: unresolved amount, currency, order, settlement, status or duplicate mismatches.

If a component source is missing, dependent metrics must be `NOT_MEASURED`. Do not substitute order status, service status, modelled revenue, target revenue, assumed refund rate, or customer-entered values.

## 5. Time and attribution rules

- Use UTC timestamps for storage and explicit IST (Asia/Kolkata) for business-facing reporting.
- Distinguish order-created, payment-captured, refund-completed, settlement-received, service-completed and payout-paid dates.
- Do not count a payment twice because it appears in both a webhook and a browser verification response.
- A single payment can have multiple events but only one captured amount per provider payment ID.
- Partial refunds accumulate only up to the original captured amount.
- A refund request is not a refund completion.
- Revenue cohort and cash-settlement reports must be separate; cash receipt date is not order creation date.
- Exclude test/synthetic orders and test provider transactions from Production metrics.

## 6. Aggregate-only agent response shape

Illustrative JSON contract (not a live API and not a database schema):

```json
{
  "report_period": {
    "from_utc": "ISO-8601",
    "to_utc": "ISO-8601",
    "business_timezone": "Asia/Kolkata"
  },
  "currency": "INR",
  "evidence_status": "VERIFIED | PARTIAL | NOT_MEASURED",
  "metrics": {
    "orders_created_count": null,
    "gross_verified_collections_minor": null,
    "refunds_completed_minor": null,
    "chargebacks_and_reversals_minor": null,
    "net_verified_collections_minor": null,
    "provider_fees_minor": null,
    "settled_cash_minor": null,
    "professional_payouts_paid_minor": null,
    "fulfilment_cost_minor": null,
    "contribution_minor": null,
    "unmatched_payment_count": null,
    "duplicate_payment_evidence_count": null,
    "refund_pending_count": null,
    "reconciliation_exception_count": null
  },
  "unavailable_sources": [],
  "warnings": [],
  "generated_at_utc": "ISO-8601"
}
```

The response must not include customer-level arrays or transaction-level examples. `null` means unavailable/not measured, not zero.

## 7. Current ILS source coverage

| Source | Production status from prior audit |
|---|---|
| Core orders/order items/payments/payment events | Present; paid-state integrity gap remains |
| UPI payment proofs and admin verification RPC | Present; live rows not inspected |
| Razorpay provider-capture validation | Deployed Production version behind TEST reviewed version |
| Atomic payment finalizer / paid-status guard | Not found in Production catalog |
| Refund case/rules/reconciliation tables | Not found in Production public schema inventory |
| Provider settlement/fee source | Not verified |
| Chargeback/reversal source | Not verified |
| Production professional payout ledger | Not verified |
| Fulfilment cost evidence | Not verified |
| Aggregate-only agent feed | Not implemented / not verified |

Therefore net collections and contribution are currently `NOT_MEASURED`.

## 8. Acceptance tests required before implementation

All tests must run in a disposable environment with synthetic fixtures only:
- forged client callback cannot create paid status;
- pending/failed payment never increases gross collections;
- duplicate captured webhook is idempotent;
- mismatched provider order, amount or currency is rejected;
- UPI proof submission alone never creates verified collection;
- only authorized UPI verification creates paid evidence;
- partial/full refund is counted once and capped by captured amount;
- refund requested/pending does not reduce net collections;
- duplicate UTR/provider payment references are flagged;
- settlement mismatch remains an exception, not auto-corrected;
- test/synthetic data is excluded from Production reports;
- aggregate output contains no direct or indirect customer identifiers;
- missing settlement/refund/payout/cost sources produce `NOT_MEASURED`;
- agent credential cannot write, approve, deploy, or invoke payment/refund operations.

## 9. Promotion gates

Before any implementation:
1. confirm authoritative Production payment and UPI source-of-truth contracts;
2. resolve or formally accept the Production Razorpay integrity parity gap;
3. identify real refund, settlement, reversal, payout and fulfilment-cost evidence sources;
4. complete data classification and privacy threat model;
5. design a read-only aggregate interface with least privilege;
6. obtain owner approval for the exact isolated implementation scope;
7. independently review security, accounting semantics and rollback;
8. run synthetic E2E and negative tests;
9. require separate explicit Production approval.

## 10. Non-actions and gate

No database object, SQL, migration, Edge Function, view, RPC, RLS policy, trigger, secret, provider integration, financial record, or Production setting was changed or accessed.

**Gate: DESIGN READY FOR REVIEW; IMPLEMENTATION HOLD.**
