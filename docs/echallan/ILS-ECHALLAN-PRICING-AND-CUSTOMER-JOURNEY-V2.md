# ILS eChallan Pricing & Customer Journey — V2

Status: pricing/decision contract only. This is not a live checkout or government integration. Do not activate fees until separate ILS fee-collection approval, checkout/CRM integration, refund handling and end-to-end tests are complete.

## 1. Stage 1 — ILS challan check

- Optional ILS-assisted challan check/review: **₹29**.
- Disclose what it covers: intake, review of customer-provided challan details/documents, and initial next-step classification.
- The official government portal remains free. ₹29 is an ILS service fee, not a government fee.
- Do not claim automated live status verification unless an approved official data source supports it.
- Never collect OTPs, passwords, UPI PINs, card credentials or authentication secrets.
- Unverified or conflicting evidence goes to Manual Review; do not imply confirmed status.

## 2. Stage 2A — Online or Virtual Court payment assistance

When the official route is verified as payable, including a Virtual Court-forwarded challan that remains payable online:

| Component | Amount |
|---|---:|
| Professional assistance charge | ₹200 |
| ILS service charge | ₹49 |
| Total ILS service fee | ₹249 |
| Previously paid check fee credit | −₹29 |
| Additional amount payable to ILS | **₹220** |

Show the total service fee ₹249, ₹29 already paid credit and ₹220 balance. Never charge ₹29 twice.

**Government challan amount is separate.** Customer pays directly on the official eChallan/Virtual Court channel unless ILS later receives written approval for a permitted collection/remittance arrangement. ₹220 is not part of the government fine.

ILS assistance target: **24–48 hours** for the defined ILS assistance task after complete documents, consent and required payment. This is an ILS service target only, not a government/court/payment-settlement/disposal guarantee. Notify the customer if delay becomes likely.

## 3. Stage 2B — Confirmed Regular Court transfer

If authoritative evidence confirms Regular Court transfer and no official online payment route remains:

- Offer professional-led challan disposal assistance.
- Assigned professional reviews facts, documents, jurisdiction, work and urgency, then **sets the professional fee**.
- Display an itemized written quote before checkout.
- Customer expressly accepts the quote before payment/work.
- Do not show a fixed ₹200, ₹249, ₹299 or other professional fee for this route.
- The ₹29 check fee is credited only to the same matter if the customer proceeds, as disclosed at checkout.
- Court fine, compounding amount, court costs and third-party/statutory expenses remain separate.
- No guaranteed cancellation, waiver, reduction, disposal or court timeline.

Virtual Court referral alone is not proof of Regular Court transfer. If no payment route is verified and no Regular Court transfer is confirmed, use Manual Review.

## 4. Consent, accounting and payment controls

Keep separate ledger entries/states for: (1) ₹29 check order/payment, (2) same-matter ₹29 credit, (3) ₹249 proposed service fee and ₹220 balance, (4) professional and ILS fee components, (5) customer consent and accepted scope, (6) government amount paid directly by customer, and (7) official receipt and disposal status.

Use idempotency and prevent duplicate charges/credit reuse. Credit is single-use, same-matter, tied to a verified paid order, and cannot exceed the balance due. Refund/cancellation must reverse unused credit consistently.

## 5. Authorization gates remain closed

The decision engine only classifies and calculates proposed amounts. It does not authorize payment. ILS checkout, professional checkout, government-dues collection and payment_allowed remain false until a separate reviewed authorization layer exists.

Before public launch: fee/consumer disclosure review, applicable professional-conduct review, payment-provider approval, checkout/CRM idempotency, refunds/reconciliation, audit logging, security review and end-to-end tests. Do not modify production checkout or claim this flow is live from this document/engine change alone.
