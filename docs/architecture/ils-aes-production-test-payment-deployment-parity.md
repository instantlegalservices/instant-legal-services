# ILS-AES Production–TEST Payment Deployment Parity — Read-Only Verification

Status: READ-ONLY OBSERVATION — PAYMENT RELEASE GATE HOLD
Review date: 2026-12-22
Related PR: #472
Projects:
- Production: `odqebkdzkjfxzyzbrndt`
- TEST: `bgsbuepolooybdqrzmoa`

## 1. Safety boundary

This review used Supabase project metadata, migration inventory, Edge Function inventory and deployed Edge Function source retrieval. It ran only SELECT queries against PostgreSQL system/catalog metadata for function and trigger definitions.

No customer, CRM, order, payment, payment-proof, refund, entitlement or financial rows were queried. No Edge Function was invoked. No secrets were listed or read. No migrations, functions, triggers, project settings, secrets, payment routes, pricing, or data were changed.

## 2. Project health and migration inventory

Both projects reported `ACTIVE_HEALTHY`.

| Item | Production | TEST |
|---|---:|---:|
| Applied migration entries returned | 57 | 741 |
| Active Edge Functions returned | 20 | 85 |
| `razorpay-payments` | Active, version 2 | Active, version 7 |
| `razorpay-webhook` | Active, version 2 | Active, version 7 |

The counts are inventory metadata, not a statement that TEST is a production-equivalent schema. TEST contains extensive test-only and synthetic migrations.

## 3. Deployed Razorpay implementation differs

### Production — deployed version 2

The deployed Production `razorpay-payments` source:
- creates Razorpay orders;
- verifies the checkout HMAC signature;
- directly updates `payments`, `orders`, and `service_requests` to paid;
- creates/upserts entitlement in the same handler;
- does not contain the newer `fetchCapturedPayment` provider API lookup;
- does not call `ils_finalize_razorpay_payment`.

The deployed Production `razorpay-webhook` source:
- verifies the webhook HMAC using a direct string comparison;
- processes captured/paid and failed events;
- directly writes payment/order/service-request status and entitlement state;
- does not retrieve the payment from Razorpay's Payments API before finalization;
- does not call the atomic finalizer.

Production function metadata:
- `razorpay-payments`: ACTIVE, version 2, `verify_jwt=true`.
- `razorpay-webhook`: ACTIVE, version 2, `verify_jwt=false` (provider webhook endpoint configuration).

### TEST — deployed version 7

The deployed TEST `razorpay-payments` source contains:
- constant-time-style `safeEqual` HMAC comparison;
- a Razorpay Payments API lookup for captured-payment evidence;
- captured status, gateway order ID, amount and currency checks;
- call to `ils_finalize_razorpay_payment` for atomic database finalization.

The deployed TEST `razorpay-webhook` source contains:
- webhook HMAC validation using `safeEqual`;
- event allowlisting for `payment.captured` and `order.paid`;
- a Razorpay Payments API lookup;
- captured status, ID, order, amount and currency checks;
- call to `ils_finalize_razorpay_payment`.

TEST function metadata:
- `razorpay-payments`: ACTIVE, version 7, `verify_jwt=true`.
- `razorpay-webhook`: ACTIVE, version 7, `verify_jwt=false`.

**Finding:** The deployed Production Razorpay functions are not at the same hardening level as the deployed TEST functions reviewed. This is a verified deployment-source difference. It does not establish whether the Production secrets are configured, whether the endpoints are being used, or whether a customer has experienced an issue.

## 4. Database finalizer and paid-status guard parity

Read-only PostgreSQL catalog checks returned:

| Database object | Production | TEST |
|---|---|---|
| `ils_finalize_razorpay_payment(uuid,text,text,jsonb)` | NOT FOUND | FOUND |
| `ils_guard_verified_payment_status()` | NOT FOUND | FOUND |
| Trigger on `orders` for verified paid status | NOT FOUND | FOUND |
| Trigger on `payments` for verified paid status | NOT FOUND | FOUND |
| Trigger on `service_requests` for verified paid status | NOT FOUND | FOUND |

TEST trigger definitions invoke `ils_guard_verified_payment_status()` before insert or update on all three tables.

Production has the UPI proof RPCs and the admin revenue dashboard, but the catalog check did not find the newer Razorpay atomic finalizer or paid-status guard function. The Production migration inventory also did not show the source migration entries for the later atomic Razorpay finalizer and verified-payment guard reviewed in the repository. This aligns with the catalog evidence; no attempt was made to apply them.

## 5. UPI source/deployment observation

Production database catalog contains:
- `ils_submit_upi_payment_proof(...)`
- `ils_admin_verify_upi_payment_proof(...)`

The TEST project additionally exposes active Edge Functions `submit-upi-payment` and `verify-upi-submission` associated with its separate synthetic/test payment flow. These are not evidence that the same Edge Functions are deployed in Production.

This review did not query proof rows, transaction references, screenshots, or customer payment history. It did not validate a live UPI payment.

## 6. UPI-only policy remains unverified end-to-end

Production and TEST both still have active Razorpay payment and webhook Edge Functions. The website source previously reviewed sets `QR_ONLY_PAYMENT_MODE = true` in the shared tools path, but an active Edge Function remains deployed.

An active function does not by itself prove that the public website exposes a usable Razorpay checkout or that provider credentials are configured. Conversely, the frontend QR-only flag does not prove that every possible call path is unreachable.

**Conclusion:** The operational UPI-only requirement is not yet proven end-to-end. Do not disable or delete the Razorpay functions as part of this review.

## 7. Risk interpretation and required hold

The Production v2 functions can write paid state directly, while TEST v7 uses captured-payment API verification and an atomic finalizer. Production catalog checks did not find the finalizer or guard function/triggers. This is a material payment-integrity parity gap.

No conclusion is made about exploitation, actual payment loss, or current Razorpay secret configuration. No financial records were inspected.

**HOLD:** Do not autonomously deploy TEST payment code, apply migrations, change triggers, disable endpoints, rotate secrets, or alter payment configuration. Any remediation requires:
1. owner-approved exact Production scope;
2. source-to-deployed migration and function diff review;
3. explicit confirmation of intended UPI-only policy and Razorpay decommissioning requirements;
4. full regression plan for UPI, orders, CRM linkage, entitlements and admin verification;
5. tested rollback and independent review;
6. a separate explicit Production approval.

## 8. Non-actions

No Production/TEST write, migration, Edge Function invocation/deployment, secret access, provider API call, payment transaction, webhook test, customer-data access, pricing change, refund, or existing working-chain modification was performed.

**Gate result: HOLD — parity gap documented; no runtime remediation authorized or attempted.**
