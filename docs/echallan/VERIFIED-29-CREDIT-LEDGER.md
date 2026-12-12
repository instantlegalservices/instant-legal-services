# eChallan verified ₹29 credit ledger — foundation

## Scope
This migration creates a private ledger entry only after the existing manual UPI verifier writes a `public.payments` row with `status='paid'` for an order that satisfies all of these server-side conditions:

- INR order total is exactly ₹29.
- The order belongs to the same authenticated customer as its service request.
- Exactly one order item exists.
- The order item service matches the service request service.
- The service slug is exactly `traffic-challan-check-29`.

The credit is linked to the source service request and source order. Unique constraints prevent a second credit for the same request or source order. A screenshot or submitted UTR alone does not create a credit.

## Not included / not activated
- No public page, checkout, payment amount, or Production deployment is changed by this PR.
- No ₹220 balance order is created.
- No client can read or mutate the ledger.
- No credit redemption, refund handling, professional payout, Regular Court quotation, or matter-linking UI is implemented here.
- Existing `ils-enquiry-fee-199` / ₹299 pricing and checkout remain untouched.

## Required next step before any balance checkout
Implement a separate authenticated server-side RPC that locks the source credit row, verifies ownership and same-matter linkage, verifies the source order and payment remain valid, and reserves the credit atomically against one explicitly accepted ₹249 online-assistance quote. The remaining ₹220 order must be created in the same database transaction, with a unique idempotency key and no ability to reuse the credit. A separate verified-payment transition should mark it redeemed. Refund/cancellation must release or reverse credit only through an audited admin workflow.

Regular Court matters must bypass this fixed-price balance flow and use an itemized professional-set quote accepted by the customer first.
