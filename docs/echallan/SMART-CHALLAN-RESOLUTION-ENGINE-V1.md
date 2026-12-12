# ILS Smart Challan Resolution Engine — V1 Contract

Status: implementation foundation / fixture-tested only. Not connected to a live government data source, customer checkout, CRM, or production Supabase.

## 1. Scope boundary

The existing `ils-government-route-verifier` is an availability/URL verifier. It verifies HTTPS, host allowlisting, redirects and HTTP response status for a catalogued official route. It does **not** verify a specific challan, current payment availability, the payable amount, or court-transfer status. Never use its PASS result as challan eligibility evidence.

The V1 decision module is deliberately pure: it accepts a normalized evidence object and returns a classification. It performs no network requests, writes, payments, customer tracking, or secret collection.

## 2. Customer journey and decision table

| Evidence after authoritative lookup | Customer outcome |
|---|---|
| Fresh verified payable amount and official payment currently available | Option A: government payable amount + ₹299 ILS Professional Handling & Convenience Charge |
| Fresh verified no-payment status and confirmed Regular Court transfer | Option B: ₹299 initial ILS professional-handling advance; further professional fee separately quoted |
| Virtual Court referral, but no verified current payment option | Manual Review |
| Missing, stale, future-dated, conflicting, unsupported, or non-authoritative evidence | Manual Review; no resolution payment |

A Virtual Court referral label alone does not mean the challan is unpayable. The official eChallan guidance notes that a Virtual Court-forwarded challan may remain payable through eChallan. Current payment availability takes precedence over referral labels.

## 3. Normalized source evidence contract

A future approved source adapter must produce, at minimum:

- `authoritative: true` only when source access and evidence are approved and verified.
- `source_id`: registered authority/adapter identifier; never a user-provided value.
- `observed_at`: source observation timestamp in ISO 8601 UTC.
- `payment_available`: explicit boolean from the official source; null/unknown is not false.
- `government_amount`: exact current payable amount in INR, when payment is available.
- `currency: "INR"`.
- `court_transfer`: `NONE`, `VIRTUAL_COURT`, `REGULAR_COURT`, or unknown.

Adapter records must also retain source URL/authority, request and response correlation IDs where permitted, evidence provenance, source response time, freshness, and a tamper-evident audit reference. Do not persist unnecessary personal data.

## 4. Freshness and fail-closed behaviour

- V1 uses a strict ten-minute evidence freshness ceiling as an engineering guard, not a government SLA.
- Reject missing timestamps, future timestamps, stale records, unsupported currencies, missing amounts, and unknown payment availability.
- Re-fetch and revalidate the official payable amount immediately before Option A checkout. If it changes, stop and obtain explicit re-consent to the revised total.
- Multiple challans are evaluated independently; never collapse different challans into one inferred status.
- Any source outage, CAPTCHA/OTP challenge, blocked request, ambiguity, conflicting source or unsupported authority yields Manual Review.
- Never bypass CAPTCHA/OTP, automate access contrary to source terms, or collect customer passwords, OTPs, UPI PINs or authentication secrets.

## 5. Checkout authorization is a separate gate

The decision engine's `ELIGIBLE` result means only that the evidence fits the Option A or Option B classification. It is **not** permission to create a checkout, collect an ILS fee, or collect/remit government dues. The engine must return `ils_fee_checkout_authorized: false`, `government_dues_collection_authorized: false`, and `payment_allowed: false` for both paid classifications until a separate reviewed authorization layer is implemented. A downstream checkout must fail closed unless it independently verifies the relevant approval/configuration and records customer consent.

## 6. Option A payment and settlement boundary

Customer disclosure must say ILS will handle payment of the verified government dues on the customer's behalf, subject to a compliant, approved collection/remittance arrangement and customer authorization. The internal route label (Online / Virtual Court) is not shown as the customer-facing option name.

Proposed customer total = verified government amount + ₹299 ILS fee. This is a displayed-price calculation only; the engine does not authorize collection. Any government-side change or additional amount requires fresh customer consent. Government payment initiation, payment settlement, official receipt, and final challan disposal are separate states. Payment success must never be presented as disposal confirmation.

Do not activate Option A collection until legal/compliance review confirms that ILS's collection and remittance model is permitted for the relevant authority and payment channel. A normal ILS UPI QR must not be presumed sufficient for government collections.

## 7. Option B boundary

Show Option B only on confirmed Regular Court transfer and confirmed absence of an official payment route. The proposed ₹299 initial ILS professional-handling advance may be offered for checkout only after the separate ILS fee-collection approval gate is implemented and passed. Disclose that further advocate/professional charges and court-imposed fines are separate, quoted/confirmed before further work, and subject to court facts and schedule. A 10–30 day estimate, if later offered, is an ILS planning estimate only and not a court guarantee.

## 8. Required state machine before live launch

`INPUT_RECEIVED → SOURCE_LOOKUP_PENDING → SOURCE_VERIFIED → ELIGIBILITY_CLASSIFIED → CUSTOMER_CONSENT_PENDING → ILS_CHECKOUT_PENDING → ILS_PAYMENT_CONFIRMED → GOVERNMENT_PAYMENT_PENDING → GOVERNMENT_PAYMENT_SETTLED → OFFICIAL_RECEIPT_RECORDED → DISPOSAL_STATUS_PENDING → DISPOSED_CONFIRMED`

Alternative safe terminal states: `MANUAL_REVIEW`, `SOURCE_UNAVAILABLE`, `CUSTOMER_DECLINED`, `PAYMENT_FAILED`, `GOVERNMENT_PAYMENT_FAILED`, `REFUND_PENDING`, `REFUNDED`, `DISPOSAL_NOT_CONFIRMED`.

Every transition needs an actor, timestamp, idempotency key, source/evidence reference and audit event. Do not skip or infer transitions.

## 9. Release gates

1. Confirm official data access and legal permission for each supported source/state.
2. Confirm permitted payment collection/remittance arrangement with the relevant authority/channel and legal/compliance review.
3. Implement adapter with source provenance, freshness and outage handling.
4. Integrate existing ILS UPI checkout/CRM only after the above gates; do not replace existing checkout.
5. Add security, idempotency, refund, reconciliation, source-fixture and end-to-end tests.
6. Review public eChallan copy and remove the superseded ₹29 message only when the new journey is genuinely functional and verified.
7. Merge only after CI and integration evidence. No production rollout is part of this branch.
