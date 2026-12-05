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
PR #262 adds only the database contract; it does not change `assets/ils-tools.js`, existing UPI checkout, report unlock or Production. **Current TEST status (2026-12-05):** the reservation/settlement migration is applied to the isolated TEST project and the reservation table plus reserve/settle RPCs are present. This supersedes the earlier 2026-12-01 note that TEST was not a compatible target. The current ledgers are empty, and no authenticated professional execution E2E has been completed. Do not apply this migration again to TEST or apply it to Production. The authenticated synthetic professional operator flow remains the prerequisite for hosted E2E.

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

## Fresh TEST and frontend audit (2026-12-05)

### TEST database status
- The reservation/settlement migration was applied to the isolated TEST project only on 2026-12-05. The TEST project now exposes the reservation table and reserve/settle RPCs; the usage, reservation and event ledgers currently contain zero rows.
- This is schema/deployment evidence only. It is not an authenticated professional execution E2E: no synthetic professional Auth mapping has been provisioned yet, and no quota execution has been recorded.
- Production was not changed. Do not infer that Production has this migration or these RPCs.
- The synthetic operator workflow remains a separate prerequisite. The latest TEST provisioning audit found no row in `ils_test_synthetic_professional_auth_provisioning`; operator-authenticated PREPARE → APPROVE → PROVISION is still required before hosted handoff/quota E2E.

### Current main-branch GST execution inventory (2026-12-05)
A fresh source read of `assets/ils-tools.js` at blob `e1a50d315663b60c5b6f7a1d53a8a751e4f7d192` identified the following handlers:

| Handler | Current history slug | Status for execution settlement |
|---|---|---|
| `gstCalculator` | `gst-calculator` | Has post-result history call; explicit reservation wrapper still required |
| `gstCoreCalculator` | `gst-calculator` | Shared renderer; actual catalog slug is lost unless passed through |
| `gstPaymentCalculator` | `gst-payment-interest-calculator` | Has post-result history call; explicit wrapper required |
| `gstReconcile` | none | No history signal; reconciliation completion boundary must be added |
| `gstComplianceChecklist` | `gst-compliance-checklist` | Multiple variants share one history slug; pass exact catalog slug |
| `gstReturnDueDatePlanner` | `gst-return-due-date` | Has post-result history call; explicit wrapper required |
| `gstDocumentGenerator` | none | No history signal; count only after validated document draft is built |
| `gstClassificationFinder` | `gst-classification-verification` | Shared by HSN/SAC Finder and GST Rate Finder; pass exact catalog slug |
| `eInvoiceChecker` | `einvoice-checker` | Has post-result history call; explicit wrapper required |
| `ewayValidityCalculator` | `eway-validity-calculator` | Has post-result history call; explicit wrapper required |
| `gstCompositionCalculator` | `gst-composition-calculator` | Has post-result history call; explicit wrapper required |
| `gstLateFeeCalculator` | `gst-late-fee-calculator` | Has post-result history call; explicit wrapper required |
| `gstDemandCalculator` | `gst-demand-calculator` | Has post-result history call; explicit wrapper required |
| `gstRefundCalculator` | `gst-refund-calculator` | Has post-result history call; explicit wrapper required |
| `itcCalculator` | `itc-calculator` | Has post-result history call; explicit wrapper required |

The current `open(slug)` still calls the legacy `ils_consume_professional_tool_use` before selecting/rendering the tool. This is the confirmed open-time consumption defect. Do not deploy a partial replacement: every GST Calculate / Generate / Reconcile action must be covered by an explicit wrapper before removing the legacy path.

### Exact implementation acceptance criteria
1. A tool-open event never calls either reserve or settle.
2. Each execution uses a fresh idempotency UUID and a canonical SHA-256 fingerprint over a normalized, privacy-safe request representation. Raw GSTINs, PANs, invoice lines and taxpayer documents must not be written to the usage ledger.
3. Reserve runs immediately before computation. A replayed reservation with `can_execute=false` must not execute the calculation again.
4. Only a validated successful result settles `succeeded`; handled validation or execution errors settle `failed`. A tab close/network loss is left to reservation expiry and does not imply success.
5. Shared renderers receive the exact catalog slug as an argument; history slugs must not be used as billing identifiers.
6. HSN/SAC Finder, GST Rate Finder, GST reconciliation, GST invoice/credit/debit-note generation, checklists and all calculators are individually covered.
7. Professional entitlement remains limited to approved/onboarded members; the 50-use allowance is global per professional account, not per tool. Non-members retain the existing access behavior.
8. Existing UPI-only paid report/export checkout remains unchanged.
9. Hosted TEST proves 50 successful settlements, rejection of the 51st reservation, failure consumes zero, duplicate settlement consumes once, duplicate/replayed reservation cannot execute twice, concurrency cannot exceed 50, cross-user settlement is rejected, and expiry releases reserved capacity.

Until these criteria pass, keep the integration unmerged and do not change Production.


### TEST quota RPC authorization review (2026-12-05)
Read-only inspection of the deployed TEST definitions and ACLs found:
- `ils_reserve_professional_tool_use(text,uuid,text)`, `ils_settle_professional_tool_use(uuid,text)` and `ils_professional_member_context()` are `SECURITY DEFINER`; all are executable by `authenticated` and `service_role`, not by `anon`.
- Both quota RPCs derive the user from `auth.uid()`; settlement rejects a reservation whose `user_id` differs from the caller. Membership lookup requires approved status, approved verification status, accepted undertaking, and an allow-listed professional type.
- The quota tables have RLS enabled, no direct RLS policies, and table ACLs limited to `postgres` and `service_role`; no direct `anon` or `authenticated` table grants were found.
- The `public` schema does not grant CREATE to `anon`, `authenticated` or `service_role`. The RPCs set `search_path=public, pg_temp`; their referenced application tables/functions are schema-qualified. This reduces the practical object-shadowing risk, but the functions should still be hardened to a non-writable minimal search path (or empty search path with all references qualified) before Production release.
- Reservation constraints enforce a per-user idempotency key, SHA-256-shaped fingerprint, valid statuses and bounded free-use counters. The usage row is locked during reserve and settle, serializing a professional's quota updates.
- `get_public_appreciation_cards(integer)` is intentionally callable by `anon` as a SECURITY DEFINER function and returns only published appreciation-card fields, with a hard maximum of 50 rows. Confirm this public endpoint is intended; the Supabase linter warning is not itself proof of a vulnerability.
- The broader TEST linter reports 73 authenticated-callable SECURITY DEFINER functions. This focused review covered only the three quota/membership RPCs and the public appreciation-card function; it does not certify the other 72 functions.

No permission, schema, table policy, Auth identity or Production setting was changed during this review. Hosted authenticated E2E remains blocked on operator-authenticated synthetic professional provisioning.
