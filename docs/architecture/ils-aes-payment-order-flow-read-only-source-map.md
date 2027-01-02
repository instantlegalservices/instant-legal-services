# ILS-AES Existing Payment and Order Flow — Read-Only Source Map

Status: STATIC SOURCE REVIEW ONLY — NOT A LIVE PAYMENT/LEDGER AUDIT
Related PR: #472
Source branch reviewed: main
Review date: 2026-12-22
Safety boundary: no runtime calls, no customer/payment row queries, no writes

## 1. Scope and confidence

This map was derived from repository source and migration files on `main`. It describes the code paths and contracts present in source. It does not prove that the same revisions are deployed, that all environment migrations are applied, or that a live transaction succeeds.

No Supabase SQL was executed. No Edge Function was invoked. No payment, order, CRM, proof, refund, or customer records were read.

## 2. Customer-facing universal enquiry path

Observed source path:

1. `assistance.html` builds a public enquiry payload and a `checkout_intent_id`.
2. The public enquiry is submitted through `ILS.submitRequirement(...)` before the authenticated checkout handoff.
3. The checkout then calls `window.ILS_TOOLS.createOrder("ils-enquiry-fee-199", details, ...)` with `resumeCheckout`, `forceQr`, and `autoPay` options on the universal service form.
4. The same opaque checkout intent is passed into the service/order flow so the pre-auth CRM lead and later order can be linked.

The legacy service slug `ils-enquiry-fee-199` is intentionally still used in source and tests. The price configuration migration updates the existing product to ₹299. The slug is not evidence that the active price is ₹199; do not rename it as part of an audit.

## 3. Order creation and idempotency

- `assets/ils-tools.js` maps supported product slugs and calls `public.ils_create_service_order`.
- The RPC requires an authenticated user and an active service.
- The RPC reads the active `service_prices` row on the server and creates the pending order and order item using that stored price. Client-supplied display metadata is not the authoritative order price.
- The checkout-resume path looks up the signed-in user's request by the opaque intent and service slug, then reuses its existing pending order. It refuses to create a fresh payable order if the found order is no longer pending.
- `20261209183100_atomic_checkout_intent_idempotency.sql` adds a unique intent index and a transaction-scoped advisory lock to serialize same-user/same-intent retries.
- `20261215100000_link_public_enquiry_to_checkout_intent.sql` defines the CRM linkage trigger for the explicit universal-service-form and client-portal-catalogue sources. It links the opaque intent to a CRM lead and checks the submitted name/mobile against an existing intent.

Static review confirms intended idempotency controls in source; it does not prove live schema state or absence of historical exceptions.

## 4. UPI QR and proof path

In `assets/ils-tools.js`:

- `QR_ONLY_PAYMENT_MODE = true` is present in the shared tools payment path.
- The universal enquiry path passes `forceQr: true`; the paid enquiry auto-pay path uses the shared UPI QR/proof flow.
- The displayed UPI destination is `8445609837@axl`.
- The customer sees a QR and UPI deep link, then submits a transaction reference, claimed payee name, and payment-success screenshot.
- The screenshot is uploaded to the private `payment-proofs` bucket under a user/order-specific path.
- The client calculates SHA-256 and submits metadata through `ils_submit_upi_payment_proof`.
- The client polls `ils_get_upi_proof_status`; it unlocks only when the server reports the order status as paid. A pending or merely uploaded screenshot is not treated as successful payment.

The source comments explicitly state that a screenshot is evidence, not independent bank confirmation.

## 5. UPI proof verification and ledger writes

The reviewed Production migration source for `ils_submit_upi_payment_proof` checks, among other things:

- authenticated order ownership and pending order status;
- submitted amount against the order total;
- configured UPI destination;
- transaction reference format and cross-order reuse;
- proof path ownership and exact Storage object;
- file MIME type, size and SHA-256 format;
- duplicate pending proof prevention.

The reviewed `ils_admin_verify_upi_payment_proof` source requires an admin, locks the proof/order/request, checks owner, amount, currency and pending states, validates exactly one order item and matching service, and then atomically marks proof/order/request paid, inserts a manual-UPI payment and event, and creates an entitlement.

The `20261218120000_guard_verified_payment_status.sql` migration adds a trigger guard so paid status transitions require a transaction-local verified-payment marker. This is a source-level contract, not evidence of deployed state.

**Important limitation:** manual UPI proof is not an automatic bank settlement feed. Screenshot/UTR submission is not sufficient by itself; an authorized admin verification step remains part of the described flow.

## 6. Legacy Razorpay source paths — UPI-only policy gate

The repository still contains a separate Razorpay implementation:

- `assets/ils-payments.js` exposes `window.ILSPayments.startPayment` and contains Razorpay checkout creation and signature verification calls.
- `assets/ils-tools.js` retains a Razorpay branch behind `QR_ONLY_PAYMENT_MODE`; with the current source flag set to true, the shared tools path chooses the UPI QR/proof branch.
- `supabase/functions/razorpay-payments/index.ts` and `supabase/functions/razorpay-webhook/index.ts` contain server-side Razorpay create/verify/webhook code.
- `supabase/migrations/20261215150000_atomic_razorpay_payment_finalization.sql` contains a separate service-role-only atomic finalizer.
- `tools.html` and `assistance.html` load `assets/ils-payments.js`. A repository search did not find a direct `ILSPayments.startPayment` call site, but the global API is still exposed by the loaded script.

Therefore, **UPI-only is enforced by the shared tools flag and force-QR call sites reviewed here, but repository-wide elimination of every reachable Razorpay path is NOT VERIFIED.** Do not disable/delete these paths in this audit. A separate call-graph and deployment review is required before asserting that no customer-facing Razorpay route is reachable.

## 7. Revenue reporting source and limitations

The admin page calls `public.ils_admin_revenue_dashboard(p_limit)`.

The reviewed migration implementation returns:
- all-time order counts by selected statuses;
- `revenue_paid` as the sum of `orders.total` where `orders.status='paid'`;
- up to the configured recent order limit with customer name, mobile, service request details and other per-order information.

This is an admin-facing operational dashboard, not a safe agent revenue-baseline interface:
- its revenue figure is all-time and has no reporting-period filter;
- it is a gross paid-order total, not net collections after refunds;
- it does not subtract fulfilment or payment costs and does not calculate contribution margin;
- its order list includes customer-identifying fields and request details.

Do not call this RPC from an autonomous agent or expose its order payload as an agent data source. A separate owner-approved, read-only, privacy-minimized aggregate reporting view would be needed before AI revenue analytics.

## 8. Refund and reconciliation mapping

Targeted repository searches did not identify a clearly named customer refund RPC or complete refund reconciliation workflow in the reviewed paths. This is **NOT VERIFIED**, not proof that no refund handling exists elsewhere.

Before reporting net revenue, the owner must map the authoritative refund source, partial-refund handling, refund completion evidence, and linkage to the original payment/order. Until then, net collections and contribution margin remain NOT MEASURED.

## 9. Revenue evidence available from this source map

Potential authoritative entities visible in source:
- `orders` and `order_items` for order value and service mapping;
- `payments` for payment method/status and amount;
- `payment_events` for verified-payment event evidence;
- `payment_proofs` for manually submitted UPI proof and admin decision;
- `service_requests` for fulfilment workflow linkage;
- `client_requirements` for CRM enquiry linkage by checkout intent;
- `entitlements` for post-payment access/fulfilment entitlement.

These are schema/source references only. No rows were queried and no baseline values were calculated.

## 10. Unresolved gates and safe next actions

1. Verify which exact source commits and migrations are deployed in Production and TEST using read-only metadata only.
2. Establish whether the loaded `ILSPayments` global has any runtime call path beyond the searched repository references; do not change it.
3. Verify whether any Razorpay Edge Functions/webhook are deployed or configured, without invoking or changing them.
4. Map refund and reversal workflows from source, migrations and admin UI.
5. Design a separate aggregate-only revenue reporting contract with no customer names, mobiles, case details, proof images or transaction references.
6. Obtain owner approval for any later aggregate data extraction; do not query rows in this phase.

## 11. Explicit non-actions

No files outside this documentation were changed. No workflows were dispatched, rerun or edited. No database queries, migrations, Edge Function calls/deployments, payment attempts, admin actions, pricing changes, refund actions, CRM/order/customer reads, or Production/TEST changes were performed.

**Gate: HOLD** for autonomous payment/revenue data access and any payment-code modification. The next phase remains read-only deployment/source parity verification and refund-flow mapping.
