# GST tool execution-to-settlement integration audit

## Verified browser behavior (main branch snapshot, 2026-12-01)
- `assets/ils-tools.js` calls `consumeProfessionalToolUse(slug)` at the beginning of `open(slug)`, before the tool renderer is selected. Opening a tool therefore consumes quota before the user has entered inputs or received a result.
- The current `logRun` helper persists tool history only when a particular tool handler calls it. Static source inspection found 42 distinct hard-coded `logRun` tool slugs, not universal coverage for the full catalog.
- GST tools are not uniformly covered by this history hook. The GST reconciliation handlers and several classification/document/checklist workflows cannot be assumed to produce a `logRun` event. Therefore `logRun` cannot be treated as a complete or authoritative successful-execution signal.
- The UI has multiple renderer families and asynchronous handlers. A renderer opening successfully is not equivalent to a calculation/report execution succeeding.

## Integration decision
Do not replace the current browser quota call with reserve-at-open plus settle-at-render until each monetised tool has an explicit, verified completion boundary. A future integration should:
1. Reserve immediately before the user-triggered calculation/report action, not merely when opening the tool.
2. Settle `succeeded` only after the tool has produced and validated its output; settle `failed` for handled execution failures.
3. Keep a per-execution idempotency key and canonical lowercase SHA-256 request fingerprint.
4. Cover all GST execution paths explicitly, including CSV reconciliation, classification, invoice/document generation and guided workflows.
5. Test refresh, duplicate clicks, retries, tab closure, network interruption and expired reservations.
6. Avoid storing raw taxpayer data in reservation keys, fingerprints or usage events.

## Release boundary
PR #262 adds only the database contract. It does not change `assets/ils-tools.js`, existing UPI checkout, report unlock or Production. The isolated TEST project previously audited does not contain the professional usage tables/RPCs, so it is not currently a compatible E2E target. No migration should be applied until a schema-compatible TEST environment is provisioned and all required tests pass.

## GST renderer inventory (source inspection, 2026-12-01)

The following handlers were inspected in `assets/ils-tools.js`. A `logRun` call occurs after the visible result is assembled in several handlers, but it is a history hook, not a server-authoritative success receipt. The slug recorded is not always the catalog slug.

| Handler | Current history slug | Integration finding |
|---|---|---|
| `gstCalculator` | `gst-calculator` | Result assembled before history call; suitable candidate for an explicit completion wrapper after output validation |
| `gstCoreCalculator` | `gst-calculator` | Inclusive/split variants collapse to the same history slug; preserve actual catalog slug separately |
| `gstInterestCalculator` | `gst-interest-calculator` | Result assembled before history call; explicit wrapper still required |
| `invoiceTotalCalculator` | `invoice-total-calculator` | Result assembled before history call; explicit wrapper still required |
| `gstPaymentCalculator` | `gst-payment-interest-calculator` | Distinct catalog slug appears to be recorded; verify catalogue mapping before wiring |
| `gstClassificationFinder` | `gst-classification-verification` | Handler is shared by HSN/SAC and GST rate finder; actual tool slug must be passed from caller |
| `gstDocumentGenerator` | none found | No `logRun` success signal; invoice/credit-note generation needs an explicit output-complete boundary |
| `gstComplianceChecklist` | `gst-compliance-checklist` | Multiple checklist variants collapse to one history slug; actual variant and validated completion must be retained |
| `eInvoiceChecker` | `einvoice-checker` | Result assembled before history call; explicit wrapper still required |
| `ewayValidityCalculator` | `eway-validity-calculator` | Result assembled before history call; explicit wrapper still required |
| `gstCompositionCalculator` | `gst-composition-calculator` | Result assembled before history call; explicit wrapper still required |
| `gstLateFeeCalculator` | `gst-late-fee-calculator` | Result assembled before history call; explicit wrapper still required |
| `gstDemandCalculator` | `gst-demand-calculator` | Result assembled before history call; explicit wrapper still required |
| `gstRefundCalculator` | `gst-refund-calculator` | Result assembled before history call; explicit wrapper still required |

### Required integration design

- Pass the actual catalog slug into shared renderers; do not infer the billed tool from a shared history slug.
- Introduce a single explicit execution wrapper around each user-triggered Calculate / Generate / Reconcile action. It must reserve immediately before computation, reject replayed reservations with `can_execute=false`, and settle only after a validated result has been rendered or generated.
- For document generation, define success as a validated document artifact being produced, not merely opening the generator or showing a form.
- For reconciliation/CSV workflows, define success as the completed result package and provenance validation, not file selection, parsing start, or renderer opening.
- Keep failure settlement on handled validation/execution failures. For tab closure or network loss, rely on reservation expiry/recovery; never infer success from missing client telemetry.
- Keep the legacy `ils_consume_professional_tool_use` call out of the new path. The current open-time call must be replaced atomically with the new execution wrapper only after TEST validation, or a single use may be charged before execution and then charged again.

This inventory is a source-level map only. It is not evidence that the handlers are already wired to reservation/settlement.
