# GST Paid Tool Checkout — Existing UPI Only

## Mandatory payment-rail decision
GST paid-tool checkout must reuse the existing Instant Legal Services UPI QR + manual payment-proof workflow. Do not introduce Razorpay, a new payment gateway, card checkout, wallet or an alternative payment rail for this GST scope.

## Existing ILS flow to reuse
1. Create the normal ILS service order through `ils_create_service_order`; trusted server-side catalogue pricing remains authoritative.
2. Display the existing ILS UPI QR / UPI app intent for that order and exact INR amount.
3. Customer submits UTR and payment-success screenshot through the existing private `payment-proofs` Storage flow and `ils_submit_upi_payment_proof`.
4. Show pending status using `ils_get_upi_proof_status`; a submitted screenshot or client claim never counts as payment.
5. Existing authorized admin verifies the proof against the received UPI transaction/account statement.
6. Unlock the paid tool/report only when the server-confirmed order status is `paid`.

## GST scope currently enabled by this contract
- `gst-calculator`
- `gst-interest-calculator`
- `invoice-total-calculator`

These use the existing `professional-report-basic` service mapping. The adapter does not set or override the service price.

## Boundaries
The new module is a tested checkout-routing contract only. It does not call Supabase, create orders, upload proofs, verify UTRs, approve payments, or unlock tools. Live integration must reuse the existing UPI functions and admin workflow without changing them. Preserve current payment proof security, private storage, amount/order binding and admin verification. No new gateway.

## Required before live wiring
- Confirm each GST tool's existing service mapping and server catalogue price.
- Run TEST end-to-end: create order, UPI QR display, proof upload, pending status, admin verification, paid order status, and unlock only after paid.
- Negative-test wrong amount, wrong order, wrong UPI destination, duplicate UTR, unverified screenshot, rejected proof and concurrent submissions.
- Do not modify Production or payment schema without explicit authorization.
