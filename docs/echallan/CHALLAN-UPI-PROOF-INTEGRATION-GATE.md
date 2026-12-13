# Challan UPI proof integration gate

## Purpose

This TEST-only regression fixture connects the challan credit ledger to the website's existing manual-UPI proof flow:

1. Customer creates a ₹29 challan-check order.
2. Customer uploads a proof to the private \`payment-proofs\` Storage bucket.
3. \`ils_submit_upi_payment_proof\` validates order ownership, UPI ID, UTR, Storage ownership and actual object metadata.
4. The authorized admin verifies the proof through \`ils_admin_verify_upi_payment_proof\`.
5. The verified \`upi_manual\` payment and \`upi_payment_verified\` event create one ₹29 challan credit.
6. The customer accepts the ₹249 assistance total and ₹220 remaining balance.
7. The customer submits a second UPI proof; admin verification records the ₹220 payment and redeems the same credit.
8. Both service requests remain linked to the original CRM matter.

## Running the integration fixture

Run \`scripts/test-challan-upi-proof-integration.sql\` only in the isolated TEST Supabase SQL Editor, after the four referenced migrations are present.

The fixture selects existing TEST admin/customer identities, creates synthetic Storage metadata and synthetic UPI proof references, then forces a rollback using a PL/pgSQL subtransaction. It does not upload an image, contact a bank, transfer funds, or retain synthetic auth, CRM, order, proof, payment, event, entitlement or credit rows.

Do not run this script against Production.

## CI scope

The GitHub workflow validates that the website UPI proof verifier, challan payment triggers, balance checkout and rollback-only integration fixture retain matching contracts. It is a source-contract check, not a substitute for executing the SQL fixture in isolated TEST.

## Release gate

This work does not activate public challan checkout. The customer-facing ₹29 and ₹220 proof flows still require a separate UI implementation and verified TEST execution before release. The existing ₹299 generic enquiry route remains unchanged. QR-only UPI mode remains enabled; no Razorpay/gateway path is enabled.
