# GST professional-tool action-boundary audit

**Scope:** source inspection only; no frontend implementation, database migration, UPI/payment change, or deployment.

**Source snapshot:** `assets/ils-tools.js` blob `e1a50d315663b60c5b6f7a1d53a8a751e4f7d192`; `assets/ils-tools-catalog.js` blob `49bb2e6b8c5dfbdf7f2a615eb849435876b55c06`.

## Exact catalogue slug to action mapping

| Catalogue slug | Tool | Handler | User action | Current `logRun` slug | Finding |
|---|---|---|---|---|---|
| `gst-to-turnover-reconciliation` | GST-to-Turnover Reconciliation | `gstReconcile('turnover')` | `grRun` | `turnover-reconciliation` | Mismatch: current log slug differs from catalogue slug |
| `gst-calculator` | GST Calculator | `gstCalculator` | `gstCalc` | `gst-calculator` | Exact |
| `gst-inclusive-exclusive-calculator` | GST Inclusive/Exclusive Calculator | `gstCoreCalculator('inclusive')` | `gcCalc` | `gst-calculator` | Mismatch: logs generic GST calculator slug |
| `cgst-sgst-igst-calculator` | CGST/SGST/IGST Calculator | `gstCoreCalculator('split')` | `gcCalc` | `gst-calculator` | Mismatch: logs generic GST calculator slug |
| `gst-interest-calculator` | GST Interest Calculator | `gstInterestCalculator` | `giCalc` | `gst-interest-calculator` | Exact |
| `gst-late-fee-calculator` | GST Late Fee Calculator | `gstLateFeeCalculator` | `glCalc` | `gst-late-fee-calculator` | Exact |
| `gst-composition-calculator` | GST Composition Scheme Calculator | `gstCompositionCalculator` | `gcCompCalc` | `gst-composition-calculator` | Exact |
| `gst-registration-eligibility` | GST Registration Eligibility Checker | `gstComplianceChecklist('registration')` | `gccExport` | `gst-compliance-checklist` | Mismatch: shared generic history slug |
| `gst-registration-documents` | GST Registration Document Checklist | `gstComplianceChecklist('regdocs')` | `gccExport` | `gst-compliance-checklist` | Mismatch: shared generic history slug |
| `gst-return-due-date` | GST Return Due-Date Calculator | `gstReturnDueDatePlanner` | `gdCalc` | `gst-return-due-date` | Exact |
| `gstr1-checklist` | GSTR-1 Checklist | `gstComplianceChecklist('gstr1')` | `gccExport` | `gst-compliance-checklist` | Mismatch: shared generic history slug |
| `gstr3b-checklist` | GSTR-3B Checklist | `gstComplianceChecklist('gstr3b')` | `gccExport` | `gst-compliance-checklist` | Mismatch: shared generic history slug |
| `gstr9-checklist` | GSTR-9 Checklist | `gstComplianceChecklist('gstr9')` | `gccExport` | `gst-compliance-checklist` | Mismatch: shared generic history slug |
| `gstr9c-checklist` | GSTR-9C Checklist | `gstComplianceChecklist('gstr9c')` | `gccExport` | `gst-compliance-checklist` | Mismatch: shared generic history slug |
| `itc-calculator` | ITC Calculator | `itcCalculator` | `icCalc` | `itc-calculator` | Exact |
| `itc-reconciliation-tool` | ITC Reconciliation Tool | `gstReconcile('itc')` | `grRun` | `itc-reconciliation` | Mismatch: mode-derived history slug |
| `gstr-2b-reconciliation` | GSTR-2B Reconciliation | `gstReconcile('gstr2b')` | `grRun` | `gstr2b-reconciliation` | Mismatch: punctuation/slug mismatch |
| `purchase-vs-2b-difference-finder` | Purchase vs 2B Difference Finder | `gstReconcile('purchase2b')` | `grRun` | `purchase2b-reconciliation` | Mismatch: mode-derived history slug |
| `sales-vs-gstr-1-reconciliation` | Sales vs GSTR-1 Reconciliation | `gstReconcile('sales1')` | `grRun` | `sales1-reconciliation` | Mismatch: mode-derived history slug |
| `einvoice-checker` | E-Invoice Calculator/Checker | `eInvoiceChecker` | `eiCheck` | `einvoice-checker` | Exact |
| `eway-validity-calculator` | E-Way Bill Distance/Validity Calculator | `ewayValidityCalculator` | `ewCalc` | `eway-validity-calculator` | Exact |
| `gst-payment-interest-calculator` | GST Payment/Interest Calculator | `gstPaymentCalculator` | `gpCalc` | `gst-payment-interest-calculator` | Exact |
| `gst-demand-calculator` | GST Demand Calculator | `gstDemandCalculator` | `gqCalc` | `gst-demand-calculator` | Exact |
| `gst-notice-checklist` | GST Notice Response Checklist | `gstComplianceChecklist('notice')` | `gccExport` | `gst-compliance-checklist` | Mismatch: shared generic history slug |
| `gst-refund-calculator` | GST Refund Calculator | `gstRefundCalculator` | `grfCalc` | `gst-refund-calculator` | Exact |
| `lut-checklist` | LUT Checklist/Generator | `gstComplianceChecklist('lut')` | `gccExport` | `gst-compliance-checklist` | Mismatch: shared generic history slug |
| `gst-invoice-generator` | GST Invoice Generator | `gstDocumentGenerator('invoice')` | `gdBuild` | `invoice-gst-document` | Mismatch: type-derived history slug |
| `gst-credit-debit-note-generator` | Credit/Debit Note Generator | `gstDocumentGenerator('credit')` | `gdBuild` | `credit-gst-document` | Mismatch: type-derived history slug |
| `gst-hsn-sac-finder` | GST HSN/SAC Finder | `gstClassificationFinder` | `gfPrepare` | `gst-classification-verification` | Mismatch: shared generic history slug |
| `gst-rate-finder` | GST Rate Finder | `gstClassificationFinder` | `gfPrepare` | `gst-classification-verification` | Mismatch: shared renderer and generic history slug |
| `gst-amendment-checklist` | GST Amendment Checklist | `gstComplianceChecklist('amendment')` | `gccExport` | `gst-compliance-checklist` | Mismatch: shared generic history slug |
| `gst-cancellation-checklist` | GST Cancellation Checklist | `gstComplianceChecklist('cancellation')` | `gccExport` | `gst-compliance-checklist` | Mismatch: shared generic history slug |

**Audited entries:** 32. **Exact current history-slug matches:** 11. **Mismatched history-slug entries:** 21.

## Action-boundary rules by handler family

### CSV reconciliation (`gstReconcile`)
- Actual action button: `grRun`.
- Validation before work: both CSV files must be selected; otherwise it returns without processing.
- Execution: reads both files with `FileReader`, parses CSV rows, compares invoice keys and taxable/tax amounts, then renders the reconciliation result.
- Success boundary: only after the result is rendered and the completion status is set. CSV read/parse errors are caught and shown as failure.
- Important: the current implementation collapses multiple catalogue slugs to mode-derived history slugs. Reservation/settlement must receive the original clicked catalogue slug explicitly; do not derive it from `mode`.

### GST checklist family (`gstComplianceChecklist`)
- Actual action button: `gccExport`.
- The checklist is interactive; the action compiles selected items into a completion report, renders it, then records history.
- Ten catalogue tools share the same generic history slug `gst-compliance-checklist`. This is not a safe billing identity. Pass exact clicked slug and checklist type separately.
- Unsupported checklist types fall back to `genericGuided`; verify the requested type exists in the checklist config before enabling quota charging.

### GST document generator (`gstDocumentGenerator`)
- Actual action button: `gdBuild`.
- Numeric validation currently checks taxable value, rate and quantity; the draft is then rendered.
- Current history slug is type-derived (`invoice-gst-document` / `credit-gst-document`), not the exact catalogue slug. Preserve the original slug through the shared renderer.
- This produces a draft only; it must not be described as filing or issuing a GST invoice.

### HSN/SAC and rate finder (`gstClassificationFinder`)
- Actual action button: `gfPrepare`.
- Requires at least a code or description. It creates a verification record; it does not itself return a verified classification or current rate.
- Both catalogue entries share the renderer and generic history slug. Exact clicked slug must be passed separately.

### GST calculator family
- `gstCalculator` action `gstCalc` validates non-negative amount/rate and renders arithmetic output.
- `gstCoreCalculator` action `gcCalc` is shared by inclusive/exclusive and CGST/SGST/IGST catalogue tools. Current history write is hard-coded to `gst-calculator` even when `mode==='split'`; exact clicked slug must be passed separately.
- `gstInterestCalculator`, `gstLateFeeCalculator`, `gstCompositionCalculator`, `gstPaymentCalculator`, `itcCalculator`, `gstDemandCalculator`, `gstRefundCalculator`, `eInvoiceChecker`, `ewayValidityCalculator` each have their own action callback; preserve each tool's existing validation and rendered-output success boundary.
- Do not count opening the renderer, selecting a file, or typing inputs as a use.

## Mandatory implementation changes before enabling quota
1. Change handler invocation to pass an immutable execution context `{catalogSlug, reservationId, idempotencyKey}` from `open(slug)` into the handler factory, without reserving on open.
2. For shared handlers, pass `catalogSlug` as a separate argument; never infer it from renderer name, mode, `type`, or generic history slug.
3. Reserve immediately before the user action's expensive/meaningful work, after local validation where possible.
4. Settle success only after validated output is rendered; settle failure on caught processing errors. If the network result is uncertain, reconcile the original idempotency key rather than rerunning blindly.
5. Keep `logRun()` for history only; do not use its best-effort insert as a quota receipt.
6. Do not put raw GSTIN, PAN, supplier/customer names, invoice rows, CSV contents, or document text in idempotency keys, fingerprints, or quota events.
7. Keep the 50-use allowance restricted to server-verified, approved, onboarded ILS professionals. Public users retain existing paid access; current UPI checkout, proof submission, verification and unlock remain unchanged.

## Release gates
- This audit does not authorize frontend changes.
- PR #264 PostgreSQL CI success is not hosted Supabase TEST E2E.
- TEST requires a controlled approved/verified professional identity before a real-account reservation/settlement E2E can pass.
- All 32 catalogue actions above need browser-level success/failure/retry/double-click tests before enabling quota.
- No Production migration, merge, or deployment is included.
