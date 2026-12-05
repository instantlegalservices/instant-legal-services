# GST execution-boundary audit — source snapshot 2026-12-03

## Scope and evidence

Reviewed the exact source tree at shared GST calculator update commit `6c65e461ddab81ee274a26a3eaf4c4c48ae239c4`:
- `assets/ils-tools.js` (blob `f865484fae6e5b61752b158d714c7d75f998f986`)
- `assets/ils-tools-catalog.js` (blob `056e9772bffc18c06a8c64dc5937192457060ce7`)
- `docs/security/gst-professional-tool-execution-registry.json`

This is a static source audit, not an authenticated browser E2E, runtime verification, legal accuracy certification, or approval to wire quota calls. All 36 GST-related catalogue actions remain `NOT_YET_VERIFIED`.

## Confirmed lifecycle blocker

The current frontend calls `consumeProfessionalToolUse(slug)` from `open(slug)` before rendering the tool. This consumes allowance on tool-open, not on a successful user-triggered computation. It therefore does not implement the required reserve → execute → settle lifecycle.

The current quota helper also returns `{ok:true, eligible:false, degraded:true}` when Supabase is unavailable or the RPC errors, explicitly preserving access. That is fail-open behavior and can bypass the 50-use member allowance during service failure. Do not silently change this policy; require a documented product/security decision and regression tests.

`logRun()` is best-effort history persistence to `tool_runs`; it stores `input_data` and `result_data`, catches errors, and does not constitute a quota success receipt or reservation settlement. The reconciliation UI claims invoice-level source rows are not saved, but the lifecycle/history contract must be checked end-to-end before quota fingerprints/events are introduced. Do not put taxpayer identifiers, invoice rows, PAN, GSTIN, names, CSV contents, or document text in idempotency keys, fingerprints, or quota events.

## Handler observations

| Catalogue actions / handlers | Static evidence | Boundary status |
|---|---|---|
| GST calculator, inclusive/exclusive, CGST/SGST/IGST | User-supplied amount/rate; click handler validates non-negative numeric values, calculates, renders, then calls `logRun`. | NOT_YET_VERIFIED |
| GST interest, late fee, demand, refund, ITC calculators | User-input arithmetic; some use `Number(value)||0`; refund/demand worksheets are not category-specific statutory determinations. Results render before history write. | NOT_YET_VERIFIED |
| GST return due-date planner | Calls `ILS_GST_DATES.getPlanningDueDate`; result explicitly warns that extensions and applicability must be checked. | NOT_YET_VERIFIED |
| E-invoice checker | Uses AATO category selected by user and a 30-calendar-day reference; warns that applicability, exemptions and IRP rules must be checked. | NOT_YET_VERIFIED |
| GST HSN/SAC and rate finder | Opens official GSTN HSN search and CBIC rate schedule; it does not return a verified classification/rate itself. | NOT_YET_VERIFIED |
| GST invoice / credit / debit note generator | Builds a local draft and arithmetic; does not establish statutory completeness or validate GSTIN, mandatory particulars, rate, place of supply, or original-document linkage. | NOT_YET_VERIFIED |
| Five CSV reconciliation modes | Reads two local CSVs, enforces 10 MB per file and 20,000 rows through parser API, computes reconciliation, renders aggregate report, then writes aggregate history. | NOT_YET_VERIFIED |
| GSTIN Validator | Static format/checksum and bulk CSV validation; explicitly does not verify live registration status. | NOT_YET_VERIFIED |
| AI GST Notice Analyzer | Sends question/context through `ILS.ai`; returns answer/sources, then writes history with question/context/result. Must audit server-side data handling and history privacy before any quota integration. | NOT_YET_VERIFIED |
| GST Due-Date Calendar, GST+TDS Combined Calculator, Invoice+GST Calculator | Generic guided fallback according to registry; exact action callback and completion semantics need separate runtime trace. | NOT_YET_VERIFIED |

## Required implementation contract before quota wiring

1. Opening any tool must only read quota status; it must not consume or reserve a use.
2. Reserve immediately before the actual user-triggered action, using the exact catalogue slug, an idempotency key and a canonical SHA-256 fingerprint of non-sensitive normalized action parameters.
3. Execute only when the server returns an explicit reservation authorization.
4. Settle success only after a validated result has been rendered; settle handled failures as failed without consuming the free use.
5. Repeated clicks/retries must retain operation identity. Reconcile uncertain network outcomes; never blindly create a second reservation.
6. Shared handlers must receive the exact catalogue slug as a separate immutable context; do not infer it from mode, report slug, or history slug.
7. No raw client/taxpayer content or identifiers in idempotency keys, fingerprints, or quota events.
8. Keep public paid access, existing UPI checkout/proof/verification/unlock and current UI unchanged.
9. Do not enable frontend quota wiring until the reservation/settlement migration chain is reviewed and applied to TEST under explicit approval, and a real approved/verified TEST professional completes authenticated E2E.
10. Add fail-open/fail-closed outage policy tests before deciding how RPC failures affect execution.

## Current decision

**HOLD — no quota wiring.** This source audit establishes useful handler classes and concrete lifecycle gaps, but does not certify all 32 GST action boundaries. The registry must continue to mark every action `NOT_YET_VERIFIED` and `quota_wiring_enabled: false` until per-action runtime evidence, server lifecycle tests, and authenticated TEST professional E2E exist.

No Supabase migration was applied. No TEST or Production data was changed. No frontend/runtime source was modified by this audit.


## Corrected catalogue inventory count

A follow-up deduplicated inventory using `category === "gst"` plus five explicitly included adjacent GST slugs identifies **36 GST-related catalogue entries** (31 tagged GST plus five adjacent entries, overlap deduplicated). The earlier 32-entry figure was incomplete and is superseded by `gst-per-action-execution-test-matrix-20261203.md`. All 36 remain `NOT_YET_VERIFIED`.
