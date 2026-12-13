# eChallan ₹249 online-assistance balance checkout

## Commercial rule
- Online / eligible Virtual Court assistance total: ₹249 (₹200 professional assistance + ₹49 ILS fee).
- A verified ₹29 check credit from the same customer's original challan matter is applied once.
- New UPI order amount: ₹220.
- Government challan dues are never included in this order and remain payable by the customer on official government channels.
- Regular Court transfer / disposal matters do not use this fixed-price function; they require a separately accepted professional-set quote.

## Server-side safeguards
- Requires authenticated owner of the source credit.
- Requires explicit customer acceptance of ₹249 total and ₹220 balance.
- Locks the credit row and source order in the same transaction.
- Re-verifies source order paid state, INR 29 amount, paid payment ledger row, original service slug, owner, and CRM matter link.
- Creates the balance request against the same existing CRM `client_requirement_id`; it does not create a duplicate CRM lead.
- Creates one ₹220 pending order with ₹249 subtotal and ₹29 discount.
- Stores acceptance, source credit, source request, and checkout intent on the new service request.
- Idempotent retries reuse the existing pending order; a credit cannot be reserved against a second order.
- Credit becomes redeemed only when the existing UPI verifier records the balance order as paid.
- Admin release is permitted only while the balance order is pending and there is no paid payment or pending UPI proof. The releasing admin, timestamp, and mandatory reason are stored on the private credit ledger.

## Schema compatibility
The migration detects the active schema shape rather than assuming identical Production and isolated TEST columns:
- Service active marker: `is_active=true` or `status='active'`.
- Service price amount: `price` or `amount`; `billing_type` is inserted only when the column exists.
- Order breakdown: Production `subtotal/discount/total` or TEST `total` only.
- Order item amount: `total` or `line_total`; `service_price_id` is included when available.

## Not activated
This migration is code-only. It does not update the public eChallan page, invoke the RPC from the frontend, apply a Production migration, or enable checkout. A separate E2E must test authenticated ownership, same-CRM-matter linking, parallel checkout, UPI verification, retry, and admin release before UI integration.
