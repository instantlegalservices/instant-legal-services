# GST per-action execution test matrix — 2026-12-03

## Scope correction

The catalogue registry contains **36 GST-related entries** under the audit inclusion rule below (31 tagged `gst` plus five explicitly included adjacent GST actions; overlap is deduplicated). Earlier audit prose referred to 32; that count was incomplete and is superseded by this inventory. This is a static test plan, not runtime evidence. All 36 remain `NOT_YET_VERIFIED`.

Inclusion rule: registry items where `category === "gst"` OR slug is one of `gst-to-turnover-reconciliation`, `ai-gst-notice-analyzer`, `gst-due-date-calendar`, `gst-tds-combined-calculator`, `invoice-gst-calculator`.

## Per-action matrix

| Exact catalogue slug | Tool | Handler class | Minimum evidence required | Status |
|---|---|---|---|---|
| `gst-to-turnover-reconciliation` | GST-to-Turnover Reconciliation | `reconciliation` | CSV schema, size/row limits, duplicate/missing rows, totals, deterministic matching, privacy (raw rows never persisted), failure cleanup | NOT_YET_VERIFIED |
| `gst-calculator` | GST Calculator | `calculator_or_estimator` | Numeric boundary, invalid/empty input, precision/rounding, zero values, output render and history side effects | NOT_YET_VERIFIED |
| `gst-inclusive-exclusive-calculator` | GST Inclusive/Exclusive Calculator | `calculator_or_estimator` | Numeric boundary, invalid/empty input, precision/rounding, zero values, output render and history side effects | NOT_YET_VERIFIED |
| `cgst-sgst-igst-calculator` | CGST/SGST/IGST Calculator | `calculator_or_estimator` | Numeric boundary, invalid/empty input, precision/rounding, zero values, output render and history side effects | NOT_YET_VERIFIED |
| `gst-interest-calculator` | GST Interest Calculator | `calculator_or_estimator` | Numeric boundary, invalid/empty input, precision/rounding, zero values, output render and history side effects | NOT_YET_VERIFIED |
| `gst-late-fee-calculator` | GST Late Fee Calculator | `calculator_or_estimator` | Numeric boundary, invalid/empty input, precision/rounding, zero values, output render and history side effects | NOT_YET_VERIFIED |
| `gst-composition-calculator` | GST Composition Scheme Calculator | `calculator_or_estimator` | Numeric boundary, invalid/empty input, precision/rounding, zero values, output render and history side effects | NOT_YET_VERIFIED |
| `gst-registration-eligibility` | GST Registration Eligibility Checker | `checklist_or_workflow` | Required/optional answers, conditional branches, completion state, export/print if present, no misleading statutory conclusion | NOT_YET_VERIFIED |
| `gst-registration-documents` | GST Registration Document Checklist | `checklist_or_workflow` | Required/optional answers, conditional branches, completion state, export/print if present, no misleading statutory conclusion | NOT_YET_VERIFIED |
| `gst-return-due-date` | GST Return Due-Date Calculator | `dedicated_handler` | Handler-specific valid/invalid fixtures, external-source/official-link semantics, stale/unavailable-source behavior | NOT_YET_VERIFIED |
| `gstr1-checklist` | GSTR-1 Checklist | `checklist_or_workflow` | Required/optional answers, conditional branches, completion state, export/print if present, no misleading statutory conclusion | NOT_YET_VERIFIED |
| `gstr3b-checklist` | GSTR-3B Checklist | `checklist_or_workflow` | Required/optional answers, conditional branches, completion state, export/print if present, no misleading statutory conclusion | NOT_YET_VERIFIED |
| `gstr9-checklist` | GSTR-9 Checklist | `checklist_or_workflow` | Required/optional answers, conditional branches, completion state, export/print if present, no misleading statutory conclusion | NOT_YET_VERIFIED |
| `gstr9c-checklist` | GSTR-9C Checklist | `checklist_or_workflow` | Required/optional answers, conditional branches, completion state, export/print if present, no misleading statutory conclusion | NOT_YET_VERIFIED |
| `itc-calculator` | ITC Calculator | `calculator_or_estimator` | Numeric boundary, invalid/empty input, precision/rounding, zero values, output render and history side effects | NOT_YET_VERIFIED |
| `itc-reconciliation-tool` | ITC Reconciliation Tool | `reconciliation` | CSV schema, size/row limits, duplicate/missing rows, totals, deterministic matching, privacy (raw rows never persisted), failure cleanup | NOT_YET_VERIFIED |
| `gstr-2b-reconciliation` | GSTR-2B Reconciliation | `reconciliation` | CSV schema, size/row limits, duplicate/missing rows, totals, deterministic matching, privacy (raw rows never persisted), failure cleanup | NOT_YET_VERIFIED |
| `purchase-vs-2b-difference-finder` | Purchase vs 2B Difference Finder | `reconciliation` | CSV schema, size/row limits, duplicate/missing rows, totals, deterministic matching, privacy (raw rows never persisted), failure cleanup | NOT_YET_VERIFIED |
| `sales-vs-gstr-1-reconciliation` | Sales vs GSTR-1 Reconciliation | `reconciliation` | CSV schema, size/row limits, duplicate/missing rows, totals, deterministic matching, privacy (raw rows never persisted), failure cleanup | NOT_YET_VERIFIED |
| `einvoice-checker` | E-Invoice Calculator/Checker | `dedicated_handler` | Handler-specific valid/invalid fixtures, external-source/official-link semantics, stale/unavailable-source behavior | NOT_YET_VERIFIED |
| `eway-validity-calculator` | E-Way Bill Distance/Validity Calculator | `calculator_or_estimator` | Numeric boundary, invalid/empty input, precision/rounding, zero values, output render and history side effects | NOT_YET_VERIFIED |
| `gst-payment-interest-calculator` | GST Payment/Interest Calculator | `calculator_or_estimator` | Numeric boundary, invalid/empty input, precision/rounding, zero values, output render and history side effects | NOT_YET_VERIFIED |
| `gst-demand-calculator` | GST Demand Calculator | `calculator_or_estimator` | Numeric boundary, invalid/empty input, precision/rounding, zero values, output render and history side effects | NOT_YET_VERIFIED |
| `gst-notice-checklist` | GST Notice Response Checklist | `checklist_or_workflow` | Required/optional answers, conditional branches, completion state, export/print if present, no misleading statutory conclusion | NOT_YET_VERIFIED |
| `gst-refund-calculator` | GST Refund Calculator | `calculator_or_estimator` | Numeric boundary, invalid/empty input, precision/rounding, zero values, output render and history side effects | NOT_YET_VERIFIED |
| `lut-checklist` | LUT Checklist/Generator | `checklist_or_workflow` | Required/optional answers, conditional branches, completion state, export/print if present, no misleading statutory conclusion | NOT_YET_VERIFIED |
| `gst-invoice-generator` | GST Invoice Generator | `document_workflow` | Required fields, tax arithmetic, mandatory disclosure warnings, draft/export integrity, no false filing/validation claims | NOT_YET_VERIFIED |
| `gst-credit-debit-note-generator` | Credit/Debit Note Generator | `document_workflow` | Required fields, tax arithmetic, mandatory disclosure warnings, draft/export integrity, no false filing/validation claims | NOT_YET_VERIFIED |
| `gst-hsn-sac-finder` | GST HSN/SAC Finder | `dedicated_handler` | Handler-specific valid/invalid fixtures, external-source/official-link semantics, stale/unavailable-source behavior | NOT_YET_VERIFIED |
| `gst-rate-finder` | GST Rate Finder | `dedicated_handler` | Handler-specific valid/invalid fixtures, external-source/official-link semantics, stale/unavailable-source behavior | NOT_YET_VERIFIED |
| `gst-amendment-checklist` | GST Amendment Checklist | `checklist_or_workflow` | Required/optional answers, conditional branches, completion state, export/print if present, no misleading statutory conclusion | NOT_YET_VERIFIED |
| `gst-cancellation-checklist` | GST Cancellation Checklist | `checklist_or_workflow` | Required/optional answers, conditional branches, completion state, export/print if present, no misleading statutory conclusion | NOT_YET_VERIFIED |
| `ai-gst-notice-analyzer` | AI GST Notice Analyzer | `ai_workflow` | No PII persistence, prompt/data minimization, provider error/timeout, citation/source display, safe uncertainty wording | NOT_YET_VERIFIED |
| `gst-due-date-calendar` | GST Due-Date Calendar | `generic_guided_fallback` | Explicitly label guided fallback; validate no false calculation/filing claims; exact catalogue slug retained | NOT_YET_VERIFIED |
| `gst-tds-combined-calculator` | GST + TDS Combined Calculator | `generic_guided_fallback` | Explicitly label guided fallback; validate no false calculation/filing claims; exact catalogue slug retained | NOT_YET_VERIFIED |
| `invoice-gst-calculator` | Invoice + GST Calculator | `generic_guided_fallback` | Explicitly label guided fallback; validate no false calculation/filing claims; exact catalogue slug retained | NOT_YET_VERIFIED |

## Shared lifecycle assertions required for every action

1. Opening the tool performs a read-only eligibility/status check; it creates no reservation and consumes no allowance.
2. The user-triggered action reserves once using exact immutable catalogue slug and a stable operation idempotency key.
3. Server authorization is required before computation; denial means no action executes.
4. A validated, rendered result is required before successful settlement.
5. Handled execution errors settle as failed and do not consume the free allowance.
6. Double-click, retry, refresh and ambiguous network response do not create duplicate consumption; reconcile by operation identity.
7. The event/fingerprint contains no taxpayer/client content or identifiers: no GSTIN, PAN, names, invoice rows, CSV contents or document text.
8. History persistence is not treated as a quota settlement receipt.
9. Existing public paid policy, existing UPI checkout/proof/verification/unlock, and current UI remain unchanged.
10. Fail-open/fail-closed outage behavior is tested against an explicit product/security decision; do not silently change policy.

## Test fixture requirements by handler class

- **Calculator/estimator:** valid known-answer fixtures; blank, malformed, negative, zero and extreme inputs; decimal precision and rounding; result render assertion; no silent coercion of invalid values to zero.
- **Checklist/workflow:** each branch and required-field validation; no completion claim while required steps are missing; clear official verification caveat.
- **Reconciliation:** deterministic fixture CSV pairs; missing/duplicate/extra rows; amount/tax mismatch; parser limits; malformed CSV; no raw-row persistence; aggregate result correctness.
- **Dedicated handler:** handler-specific known-answer fixtures; external data/source failure; official-link behavior; source date and limitations shown.
- **Document workflow:** mandatory fields, arithmetic, draft/export round-trip, credit/debit note linkage, explicit draft-only status; no claim of statutory validation or filing.
- **AI workflow:** provider timeout/error, source attribution, prompt injection handling, data minimization, sensitive input not stored in quota metadata or history beyond approved retention policy.
- **Generic guided fallback:** explicit guidance-only labeling; no implied calculation/filing; exact catalogue slug preserved.

## Evidence promotion rules

A row can move from `NOT_YET_VERIFIED` only when its deterministic browser test, handler result assertion, lifecycle reserve/settle assertions, privacy assertions, and CI run URL/commit SHA are recorded. Static source review alone is insufficient. No blanket promotion based on a shared renderer test.

## Current release gate

**HOLD — quota wiring disabled.** No frontend quota lifecycle integration until the reservation/settlement migration is explicitly approved and applied to TEST, a real authenticated approved/verified synthetic professional completes E2E, and outage policy is explicitly decided. No Production migration, deployment, PR merge, UPI change, or public paid-policy change is authorized by this test plan.
