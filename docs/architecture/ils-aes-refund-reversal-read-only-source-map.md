# ILS-AES Refund and Reversal Workflow — Read-Only Source Map

Status: STATIC SOURCE / SCHEMA METADATA REVIEW — NOT A REFUND LEDGER AUDIT
Review date: 2026-12-22
Related PR: #472

## 1. Safety boundary

This review used repository source searches and read-only project migration/function/trigger metadata. It did not query customer, order, payment, proof, refund, or bank/provider transaction rows. No Edge Function was invoked. No migrations, functions, source files outside this documentation, or runtime configuration were changed.

## 2. Production source findings

### Admin status selector

The Production admin revenue panel includes a service-status selector with:
`pending`, `assigned`, `in_progress`, `completed`, `cancelled`, and `refunded`.

The save handler calls `ils_admin_update_service_status(p_service_request_id, p_status)`.

The reviewed source implementation updates only `public.service_requests.status`. Its allowed operational status list includes `refunded`, but it does not:
- call a payment provider refund API;
- insert a refund transaction;
- change `payments.status` to refunded;
- change `orders.status` to refunded;
- record refund amount, partial refund, provider refund ID, or completed timestamp;
- establish that money has returned to the customer.

Therefore, the admin UI's `refunded` service status is an operational workflow label, not proof of a financial refund or settlement.

### Revenue dashboard

The admin revenue RPC returns `revenue_paid` as the sum of order totals where `orders.status='paid'`. It does not calculate completed refunds or net collections. The recent order payload includes personal and service-request details and is not suitable for autonomous revenue reporting.

## 3. Refund-specific source search

Targeted searches of the canonical repository did not identify a clearly named refund RPC, refund table, provider refund call, or completed refund reconciliation path in the reviewed production payment/admin sources.

This is a bounded search result, not proof that no refund mechanism exists in an external provider dashboard, an unsearched integration, or a manual finance process.

## 4. TEST migration inventory caution

TEST migration inventory includes a historical entry named `action_433_refund_cancellation_control_engine`. The matching implementation and any genuine provider-backed refund lifecycle were not established by this source review. TEST also contains hundreds of test-only and synthetic migrations, so this ledger label is not evidence of a Production refund system or real refund execution.

No TEST synthetic refund or stress harness was invoked.

## 5. Minimum refund evidence contract required

Before ILS can report net collections or automate refund analytics, the owner must identify the authoritative financial record and verify that each refund has:
- original ILS order and payment linkage;
- provider refund ID or documented manual bank transfer reference;
- requested, approved, initiated and completed timestamps/states;
- full or partial refund amount and currency;
- provider-confirmed completion evidence;
- duplicate/refund-retry idempotency;
- reconciliation against the original captured payment;
- a clear distinction between operational service cancellation and money returned.

Until that contract is verified, report:
- gross paid orders only where supported;
- refunds as NOT MEASURED;
- net collections as NOT MEASURED;
- contribution margin as NOT MEASURED.

Do not infer a refund from a service request marked `refunded`.

## 6. Gate and non-actions

**HOLD** for automated refund actions, refund status mutation, refund reconciliation, or net revenue claims.

No refund was initiated, approved, rejected, recorded, or reconciled. No customer or payment rows were queried. No Production/TEST writes, source runtime changes, provider API calls, webhook calls, migrations, or deployments were performed.

The next safe step is owner-approved identification of the actual refund source of truth, followed by read-only mapping of that source. No code or runtime change is authorized by this report.
