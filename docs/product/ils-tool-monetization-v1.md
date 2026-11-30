# ILS Tool Monetization V1 — Recurring + Pay-per-use Blueprint

**Status:** Design/audit proposal only. No schema, payment, pricing, entitlement, or Production changes are made by this document.

## Executive decision

ILS should monetize tools through two complementary streams:

1. **Pay-per-use:** one-time purchase for a clearly defined premium operation or output.
2. **Monthly plans:** recurring access to a defined bundle of GST and business-compliance workflows, usage allowances, and support features.

Keep basic calculators and simple guidance useful as acquisition tools. Charge for genuinely valuable incremental work: bulk processing, reconciliation, exception reports, downloadable professional packs, recurring compliance workspaces, saved history, multi-entity workspaces, and priority processing where actually provided.

GST and business compliance are the first vertical. Legal-professional work must remain separately priced and structured; ILS platform/admin fees must not be presented as a commission or deduction from advocate fees. Do not create referral/commission logic on advocate fees.

## Verified current repository findings (2026-11-30)

- `assets/ils-tools.js` already exposes paid report tiers with fallback display prices: ₹9, ₹19, ₹29, ₹39, ₹45, ₹85, and ₹125.
- The same file hydrates report prices from active `services` and `service_prices` rows. The frontend fallback is not proof of the live configured price.
- Existing checkout uses `ils_create_service_order` and the `razorpay-payments` Edge Function; the latter verifies Razorpay signatures server-side. The current tool flow also has a UPI QR/payment-proof mode enabled in `assets/ils-tools.js`.
- Professional members have a 50-use quota through `ils_professional_tool_usage`, `ils_get_professional_tool_usage()`, and `ils_consume_professional_tool_use(text)`.

### Professional 50-use eligibility policy (owner-confirmed requirement)

The 50 free uses are an **onboarded-professional benefit only**. They are not a public-user promotion and must never be granted merely because a visitor creates an account or selects a professional role in the browser.

### Additional source audit — onboarding is not approval

A follow-up inspection of the current registration and portal code found that `register-professional/index.ts` creates a Supabase Auth user with `app_metadata.profession` and `ils_network_member:true` immediately, while the matching `professional_join_requests` row is explicitly inserted with both `status:"Pending"` and `verification_status:"Pending"`. Therefore JWT profession metadata is not evidence of completed onboarding and must not grant the 50-use allowance.

The existing admin approval handler updates both `status` and `verification_status` to `Approved` together. The professional portal resolves these accounts from `professional_join_requests` and also has a separate associate trust-profile verification path.

**Authoritative eligibility checks for the quota service must be:**
- Advocate: a registration row linked to the authenticated `auth_user_id` with both `status` and `verification_status` equal to `Approved`.
- CA, CS, HR and GST Practitioner: a `professional_join_requests` row linked to the authenticated `auth_user_id` with both status fields equal to `Approved`. These categories are not eligible while pending, regardless of Auth metadata.
- Assistant/Associate: an authenticated user's own `ils_associate_trust_profiles` row with `role_type='ASSISTANT'`, `profile_status='VERIFIED'`, and all four verification flags (`identity_verified`, `qualification_verified`, `professional_registration_verified`, `capability_verified`) true.
- If a category's authoritative table/columns cannot be safely queried, eligibility must fail closed; never fall back to JWT profession metadata.

This is a quota entitlement rule only; it does not alter public listing or portal visibility. A registration account being created is not the same as an approved, onboarded professional.



### GSTIN Validator engine audit — additional correctness defects

**Authoritative format reference:** CBIC's current registration-rules page states that Rule 10 GSTIN format uses two State-code characters, ten PAN or Tax Deduction and Collection Account Number (TAN) characters, two entity-code characters, and one checksum character. Rule 5 separately provides the registration route for persons required to deduct or collect tax at source. Rule 10 does not itself enumerate the category-specific character values for every registration class. A GST training presentation published by the UT Administration of Daman & Diu describes category-specific 13th/14th positions (including TDS/TCS and ISD examples), but its current applicability and test vectors must be independently confirmed against current GSTN/CBIC material before those patterns are enabled in code. Therefore the current engine must be labelled as a limited structural checker and must not claim universal GSTIN coverage. References: CBIC registration rules (https://cbic-gst.gov.in/gst-registration-rules.html), especially Rules 3 and 5, and the departmental GST TDS training presentation (https://ddvat.gov.in/docs/User_Manuals/GST%20User%20Manual/Taxpayer%20TDS%20%28Department%29-Presentation.pdf).

**Observed defects in `assets/ils-gstin-validator.js`:**

1. The embedded identifier logic accepts either PAN or TAN patterns, and the UI explicitly says PAN/TAN, but `reservedPosition` and the overall regex always require character 14 to be `Z`. This creates an unverified mixed scope: TAN-shaped values are accepted only when they also satisfy the common `Z` pattern, while the engine does not identify which registration class is being checked. Do not claim full TDS/TCS/ISD coverage until current official category rules and valid test vectors are confirmed.
2. The engine hardcodes a single general format: position 13 is `[1-9A-Z]`, position 14 is `Z`, and position 15 is a check digit. That does not cover all category-specific GST identifiers described in the departmental format guide. Either explicitly scope the tool to standard PAN-based GSTINs and remove misleading TAN/general claims, or implement category-aware patterns with verified official test vectors.
3. `clean()` strips all whitespace and hyphens anywhere in the supplied value. This is a normalization policy and must be explicitly tested/documented; it should not silently turn arbitrary malformed input into an accepted identifier without showing the normalized value and explaining the normalization.

**Observed defects in `assets/ils-gst-reconciliation.js` CSV parser:**

1. A quote inside an unquoted field was previously accepted as a literal character. PR #227 now rejects that malformed input and unexpected non-whitespace after a closing quote; keep the regression tests mandatory.
2. After a closing quote, arbitrary characters before the delimiter are appended to the field rather than rejected (for example, `"ABC"XYZ`).
3. Rows with more fields than the header are silently truncated when mapped to header keys; field-count mismatch should be surfaced as a row-specific parse error.
4. Blank records were previously removed before row numbering, causing incorrect physical line references. PR #227 now adds source-line metadata and regression coverage for blank lines and quoted multiline records; retain this as a required regression gate.
5. The parser must preserve correct physical line tracking for CRLF, LF, quoted multiline fields, and blank rows, or report logical record numbers explicitly rather than calling them CSV row numbers.

**Required regression tests before the validator is described as production-grade:**

- Standard PAN-based GSTIN: known official positive and negative vectors, including check digit mutation and each state-code boundary.
- Tax Deductor/TCS/ISD and other supported identifier classes: one verified positive and negative vector per class; if not supported, reject with a clear “category not supported by this checker” message rather than generic “invalid GSTIN”.
- PAN/TAN mismatch with position-14 category marker: confirm the intended Rule 10/category-specific behavior.
- Input normalization: lowercase, leading/trailing spaces, embedded spaces, hyphens, Unicode lookalike characters, punctuation, and non-ASCII digits.
- CSV: quote in unquoted field, characters after closing quote, escaped quotes, quoted commas, quoted CRLF/LF, too many/few fields, blank physical lines, BOM, duplicate normalized headers, empty headers, malformed terminal quote, 20,000/20,001 rows, and 10 MB boundary.
- For every CSV exception, assert the physical line/record number and ensure no misleading preview/export is produced.

**Release decision:** The current engine is not yet proven to be a universal GSTIN validator. Keep it as an explicitly scoped structural pre-check until category coverage and parser defects are fixed and independently tested. No code or Production behavior is changed by this audit note.

### GSTIN Validator pilot — source-audited baseline and acceptance gates

The current GSTIN Validator is a suitable first pilot because its input processing is local and its result scope is intentionally limited to structure/check-digit validation. The current UI explicitly states that it does not check live registration status, taxpayer identity, cancellation/suspension status, or ITC eligibility. Keep those boundaries visible in every language and in exported reports.

**Observed current behavior in the monetization branch (`assets/ils-tools.js`):**

- The single-GSTIN action calls `ILS_GSTIN_VALIDATOR.validateGSTIN` and logs only `{mode, count}` plus a boolean result; it does not send the raw GSTIN to `tool_runs`.
- The bulk action checks a 10 MB file-size limit, reads the CSV in the browser, calls the local CSV validator, shows up to 100 preview rows, and logs aggregate counts only. It does not save the source file or individual GSTIN rows to account history.
- The bulk result offers an exception report; the report must retain the same “format validation only” limitation and must not imply active GST registration or ITC eligibility.
- Metering must preserve the privacy property: send only tool slug, operation type, count/size band if needed, and idempotency metadata to the server.
- **Current monetization defect remains:** `open(slug)` calls `consumeProfessionalToolUse(slug)` before the tool is rendered. The current quota RPC has no idempotency key or reserve/commit/release lifecycle. Do not launch paid/free-quota enforcement on this path until replaced.

**GSTIN Validator V2 acceptance matrix:**

| Test | Expected result | Metering expectation |
|---|---|---|
| Open tool, close without input | Tool opens normally | 0 committed uses |
| Empty single input | Inline validation prompt; no operation | 0 committed uses |
| Valid-format single GSTIN | Structural result shown with explicit no-live-status notice | 1 committed operation after successful completion |
| Invalid-format/check-digit GSTIN | Reasons shown; no claim of active/inactive status | 1 completed validation operation |
| Same request retried with same idempotency key | Same operation result; no duplicate charge | 1 committed use total |
| Bulk CSV with 1 row / 20,000 rows | Correct count and capped preview; full exception export | 1 bulk operation, not 20,000 separate charges; row bands only if transparently disclosed |
| CSV over 10 MB / malformed CSV / missing GSTIN column | Clear error; no false completion | Reservation released; 0 committed uses |
| Browser tab closes before result | No completed operation | Reservation expires/releases; 0 committed uses |
| Two concurrent validations near quota boundary | Atomic server decision; never exceed free allowance | No double commit for same idempotency key |
| Quota service unavailable | Protected operation pauses with retry; no silent premium/quota bypass | No commit; public non-metered functions unchanged |
| Approval revoked or professional suspended | Next eligibility check denies free allowance | No new free use; historical ledger retained |
| Anonymous/public/client/pending account | Existing public tool access remains separate | No professional free allowance |

**Release blockers before enabling paid or free quota on GSTIN Validator:**

1. Add a server-side reservation operation with unique idempotency key, authenticated user binding, active tool-catalog check, price/version snapshot where paid, and atomic quota/credit reservation.
2. Add commit and release/expiry transitions. A completed single validation commits once; a completed bulk validation commits once under the published bulk policy; opening never commits.
3. Enforce approved professional eligibility from authoritative onboarding records at reservation time, not JWT profession claims or email-only matches.
4. Return a server-calculated quote/entitlement before execution. Never trust client-supplied price, remaining quota, profession, or operation count.
5. Keep raw GSTIN and row-level CSV data client-side. Verify by network inspection that no source values or file contents are sent to metering/history endpoints.
6. Add unit tests for GSTIN checksum/state-code/identifier format and CSV parser edge cases (quoted commas, escaped quotes, CRLF/LF, BOM, blank rows, duplicate headers, duplicate GSTINs, malformed quoting, oversized file/row count). Independently review authoritative test vectors before calling validation accurate.
7. Add browser tests for mobile/keyboard behavior, duplicate-click prevention, report export, accessibility labels, and Hindi/English/other-language parity of scope and warnings.
8. Run concurrency, replay, failure-injection, RLS/advisor, and end-to-end TEST checks against the confirmed full ILS TEST project before release.

**Commercial policy:** Use a clear approved-professional allowance and transparent paid bulk tier only after operation policy, server price, refund handling, and checkout linkage are verified. Do not charge per GSTIN row by default; bulk processing is one user-initiated operation unless a separately disclosed row-based plan is approved. This blueprint does not change any Production price.

### Identity-linkage and lifecycle safeguards

- Quota eligibility must use the authenticated `auth.uid()` and an exact `auth_user_id` foreign-key match on the approved registration/trust record. Do not use email-only matching for billing entitlements: the existing portal's email fallback is a profile-recovery behavior, not sufficient proof for granting free usage.
- Require both approval fields to equal `Approved` (case-normalized) and reject every other state, including `Pending`, `Rejected`, `Cancelled`, `Suspended`, missing, null, or unknown values. This positive allow-list is safer than a deny-list.
- Do not use `public_profile` as the eligibility flag. Public visibility and professional tool entitlement are separate decisions; an approved internal-only professional may still qualify if ILS onboarding policy says so.
- For the Associate path, require the exact authenticated `user_id` match and all verification flags plus `profile_status='VERIFIED'`. Missing trust table or any query error means not eligible, not a fallback to Auth metadata.
- Existing professional quota migration only explicitly recognizes `advocate`, `ca`, and `cs` in its `profession` constraint. Any additional category (HR, GST Practitioner, Assistant/Associate) must be supported by a deliberate schema/category update and tests before being granted quota; do not silently coerce them to Advocate or CA/CS.
- Add lifecycle tests for approval, revocation, suspension, account relinking, email changes, and concurrent attempts. Once a professional is suspended/rejected or the authenticated account is no longer linked to the approved record, the next quota check must deny further free use. Preserve previously committed usage events for audit.

- Eligible: an ILS professional whose registration/profile has been reviewed, approved, linked to the authenticated account, and is currently active. Initial eligible groups are onboarded Advocates, CAs and CSs; any additional professional category must be explicitly enabled by ILS policy.
- Not eligible: public users/clients, anonymous visitors, applicants with pending verification, rejected or suspended professionals, and accounts whose professional identity cannot be verified server-side.
- The server must derive eligibility from the authoritative onboarding/approval record and authenticated user ID. Never trust client role, profile text, query parameters, local storage, or a frontend flag.
- The 50-use allowance applies only to eligible professional accounts. Public users follow the public free-tool and paid per-use rules; they do not inherit the professional allowance.
- When the professional allowance is exhausted, show the applicable paid top-up/monthly plan options. Do not silently convert a public user into a professional or grant extra uses.
- The reset period must follow an explicitly configured quota policy. Do not label it “50 per month” until a monthly reset is implemented and verified.
- Add automated negative tests proving that public, pending, rejected, suspended, and role-tampered accounts receive zero professional free quota, alongside positive tests for approved active professionals.
- The current quota is consumed when a tool is opened, not when a billable operation successfully completes. A quota RPC error currently degrades to non-member behavior and preserves access. This is a reliability/monetization gap: failed opens can consume quota, while quota service failure is fail-open.
- When the 50-use allowance is exhausted, the current UI offers a return-to-tools action; it does not show a complete paid top-up or subscription-upgrade path.
- No subscription-plan, recurring-invoice, renewal, or subscription-entitlement schema/flow was found in the inspected repository tree. This is a repository inspection finding, not a claim about external payment-provider account configuration.
- Existing GST rate finder foundation deliberately contains no verified rate records. Do not sell an authoritative GST rate result until the notification ingestion, review, and effective-date evidence pipeline is complete.

### Isolated Supabase TEST inspection (read-only, 2026-11-30)

The connected project named **ILS UPI Isolated Test** (`bgsbuepolooybdqrzmoa`) was inspected read-only. It is not assumed to be a full clone of the live application:

- It has 691 recorded migrations and the core commerce tables (`services`, `service_prices`, `orders`, `order_items`, `payments`, `entitlements`).
- Its `services` table currently contains only five products: `digital-form-assistance` (₹160), `ils-enquiry-fee-199` (₹299), `legal_assistance` (no active price), `official-route-guidance` (₹19), and `synthetic-legal-service` (₹999).
- The inspected TEST schema did not contain `ils_professional_tool_usage`, `ils_professional_tool_usage_events`, or any subscription/plan tables.
- `ils_create_service_order` exists and takes its price from the latest active `service_prices` row; it binds order ownership to `auth.uid()` and supports an idempotent checkout intent.
- The tool report service slugs and the 50-use professional quota migration are therefore not proven to be installed in this isolated TEST project.

**Implication:** do not run the monetization migration against this project until its role as the intended TEST target is confirmed and the schema/migration drift is reconciled. No SQL writes or migrations were performed. The Production project was not modified.

## Pricing architecture

### A. One-time / per-use products

Keep current report tiers as existing configurable products until the live admin prices and service slugs are verified. Do not hard-code new live prices in frontend code.

Potential billable operations (activate only after feature and cost validation):

| Operation | Charge event | Monetization form |
|---|---|---|
| Detailed calculation/report PDF | Successful report generation after verified order | Per-use |
| Bulk GSTIN validation | Completed batch, with disclosed row limit | Per batch / volume band |
| GSTR-2B / purchase reconciliation | Completed reconciliation with exception summary | Per filing period / data-volume band |
| Sales vs GSTR-1 reconciliation | Completed reconciliation report | Per filing period |
| HSN/SAC evidence pack | Verified classification evidence report, only when source evidence is available | Per report |
| GST notice analysis pack | Completed document analysis with page/size limits disclosed | Per document / page band |
| Invoice / credit-note export pack | Successful export generation | Per-use or monthly allowance |

Do not charge for failed requests, duplicate retries, previews, or an operation that never produced the promised deliverable. A free preview must clearly state what is included and what is paid.

### B. Monthly packages (planning prices, not live configuration)

These amounts are drawn from the existing ILS business plan and must be revalidated against delivery costs, tax treatment, support load, and admin pricing before activation.

| Package | Planning price | Target customer | Possible included value |
|---|---:|---|---|
| ILS Shopkeeper Basic | ₹999/month | Small shopkeeper | GST reminders, basic invoice tools, limited monthly reports, one business profile |
| ILS Trader Standard | ₹2,499/month | Active trader | Basic features plus reconciliation allowance, higher document limits, compliance calendar |
| ILS Business Plus | ₹4,999/month | Growing business | Multi-user/entity allowance, larger reconciliation volume, exception reports, priority queue where staffed |

The plan matrix must specify exact quotas, exclusions, overage prices, renewal date, cancellation/expiry behavior, and taxes before it is exposed to customers. Never advertise "unlimited" unless capacity and fair-use rules support it.

### C. Entitlement rules

- A successful, server-verified payment creates an entitlement for a specific plan/product and billing period.
- Entitlements have explicit `starts_at`, `ends_at`, `status`, `plan_version`, and `source_order_id`.
- Usage is metered by billable action, not by opening a tool.
- Every billable action carries an idempotency key and immutable usage event. A retry must not charge twice.
- The server validates user ownership, active entitlement, quota, current server-side price, and action eligibility before execution or unlock.
- A paid output unlocks only after verified payment. Never trust a browser success callback, client-supplied amount, or screenshot alone.
- Failed/abandoned payment creates no entitlement. Refund/reversal policy must revoke or adjust entitlement consistently and retain an audit record.
- Monthly renewals must not silently auto-charge until the required provider mandate/consent and tested recurring-payment integration exist. A safe first release may use manual renewal orders with clear expiry notices.

## GST-first advanced tool roadmap

1. **GSTIN Validator Pro:** bulk CSV/XLSX input, strict format validation, duplicate detection, downloadable error report, live registration status only if a verified official integration is available.
2. **HSN/SAC Finder:** search by description/code, goods/services distinction, code length validation, source links and explicit advisory warning.
3. **GST Rate Finder:** notification-backed rate history, effective date, CGST/SGST/UTGST/IGST treatment, cess base/unit, exemptions and conditions, amendments/corrigenda, source page/PDF evidence, reviewer identity. No rate should be shown as verified without source evidence and review.
4. **GSTR-2B Reconciliation:** secure file parsing, schema validation, duplicate/invoice matching, tolerances, exception categories, exportable reconciliation report.
5. **Sales vs GSTR-1 / Books vs GST:** period-wise comparisons, mismatch explanations, evidence trail and downloadable exception packs.
6. **GST Compliance Workspace:** entity profile, return calendar, reminders, document checklist, recurring period history and paid assisted-service handoff.

AI may assist with extraction, mapping suggestions, anomaly explanations, and draft narratives. It must not be the final authority for legal classification, statutory rate, filing, or tax liability. Keep evidence, deterministic checks, and human review for high-impact conclusions.

## Required architecture before a subscription launch

### 1. Catalog and pricing
- One server-managed product catalog for one-time products and plans.
- Versioned prices; existing orders retain their original amount.
- Frontend displays price and tax treatment returned by the server.
- Admin controls activate/deactivate products and edit prices with an audit trail.
- Never expose service-role keys or accept price/plan entitlements from browser input.

### 2. Usage metering
- Separate `tool_open`, `tool_run_started`, `tool_run_succeeded`, `tool_run_failed`, and `billable_usage` events.
- Meter only the event defined by the product's pricing rule.
- Atomic quota reservation/commit/release to prevent concurrent overuse and charging for failed jobs.
- Idempotency key unique per user + product + operation.
- Clear quota screen with remaining usage, exact overage price, and upgrade action.

### 3. Payments and subscription lifecycle
- Preserve current UPI proof flow and Razorpay one-time checkout until a separately tested replacement is approved.
- Verify provider signatures server-side; reconcile provider webhooks with orders idempotently.
- Subscription state machine: pending → active → past_due/grace_period → expired/cancelled; refund/reversal state handled explicitly.
- Store provider subscription/mandate identifiers only server-side and never log secrets.
- Invoice/receipt, GST tax treatment, renewal reminder, cancellation, failed-renewal recovery and customer support paths are required.

### 4. Security and privacy
- RLS and server-side ownership checks for usage, orders, invoices, plans and entitlements.
- No direct authenticated writes to billing state.
- Minimize uploaded financial/tax documents; define retention and deletion windows.
- Signed download URLs with short expiry; never expose private files publicly.
- Audit all admin pricing, entitlement overrides, refunds, and manual activations.

### Source-level confirmation

The repository implementation confirms the quota issue at code level:

- `consumeProfessionalToolUse(slug)` invokes `ils_consume_professional_tool_use` and is called inside `open(slug)` before the tool workspace is rendered.
- The quota RPC increments `free_used` and inserts an event immediately; it has no reservation/commit/release lifecycle or operation idempotency key.
- RPC errors are treated as degraded non-member access to preserve existing tool access.
- `logRun(slug,input,result)` is the common post-operation history hook, but it currently records history only; it does not meter usage. This is the natural integration point for a future success event, but it cannot alone enforce a pre-run quota safely.
- The GSTIN Validator performs single and CSV validation locally and calls `logRun` only after a result is produced. It explicitly does not check live GST registration status. This makes it a good first pilot for operation-based metering, not for claiming live GST verification.

## Current quota defect and required correction

The current professional free-use function is called by the tool-open path. This means navigation can consume a use before the user performs work. It also treats quota RPC failure as non-member behavior. Before expanding monetization, replace this with a server-side billable-operation contract:

1. Opening a tool only reads quota; it does not consume it.
2. A billable operation requests a server-side reservation with user, tool, operation, idempotency key, and product.
3. Successful completion commits usage; failed/cancelled execution releases the reservation.
4. A quota service outage must not accidentally grant a paid operation. For non-billable/free operations, preserve access; for protected premium actions, fail closed with a retryable message.
5. A user who reaches the limit sees the paid per-use and monthly plan options, with server-quoted prices.


## GST Reconciliation Pro — evidence-backed product scope

GST Reconciliation is a professional workflow, not a simple two-column invoice comparison. The GSTN Matching Offline Tool manual identifies seven comparison parameters: supplier GSTIN, document type, document number, document date, taxable value, total tax, and tax-head-wise amounts. It describes exact, partial, probable and unmatched outcomes, plus records present only in GSTR-2B or only in the purchase register. Its refine workflow applies tolerance to individual tax heads (IGST, CGST, SGST/UTGST and cess), not merely to consolidated tax. Reference: GSTN, *FAQs and User Manual — Matching Offline Tool*, especially pages 8–10 and 45 onwards: https://tutorial.gst.gov.in/downloads/matchingtool.pdf.

The official GST Portal GSTR-2B guide confirms download options for Excel/JSON and separate ITC Available, ITC Not Available, ITC Reversal and ITC Rejected sections. The portal FAQ also says GSTR-2B is a static, auto-drafted statement and must be reconciled against the taxpayer's own books; duplicate credit must not be availed and reverse-charge liability must be handled separately. References:
- https://tutorial.gst.gov.in/userguide/returns/Manual_gstr2b.htm
- https://tutorial.gst.gov.in/userguide/returns/FAQ_gstr2b.htm

The GSTN IMS FAQ describes Accept, Reject, Pending and No Action states, and explains that rejected/pending/accepted records affect how ITC flows into GSTR-2B and GSTR-3B. GSTN announced an Excel-based IMS Offline Tool on 21 April 2026 for individual and bulk invoice actions. ILS must treat IMS state as a separate workflow and must not submit or simulate portal actions. References:
- https://tutorial.gst.gov.in/userguide/returns/FAQ_IMS_Dashboard.htm
- https://d23z1tp9il9etb.cloudfront.net/download/gstlaw/download1776922712.pdf

### V2 acceptance scope (before any paid launch)

1. **Input support:** purchase-register CSV/XLSX and official GSTR-2B JSON/Excel exports, with explicit format/version detection and clear rejection of unknown schemas. All parsing remains local in the browser unless the user explicitly chooses a separately consented secure workflow.
2. **Document identity:** GSTIN + document type + normalized document number; retain document date as a matching parameter, not silently discard it. Support invoice, debit note, credit note, amendments and other supported document classes only when the source schema maps them unambiguously.
3. **Match buckets:** exact, partial, probable, unmatched, GSTR-2B-only and purchase-register-only. Ambiguous duplicate keys must never be auto-matched.
4. **Amount checks:** taxable value, total tax and each tax head separately. User-configurable tolerance must be disclosed, bounded, and applied per tax head; no hidden default tolerance that turns a mismatch into an exact match.
5. **ITC context:** preserve source table/section, availability/reversal/rejected indicators and IMS status where present. A reconciliation result is not an ITC eligibility opinion and must never auto-approve an ITC claim.
6. **Exception evidence:** every exception retains original source filename, physical row/document reference, source table, and both-side values. Do not write invoice-level data to account history; history remains aggregate-only.
7. **Exports:** downloadable exact/partial/probable/unmatched reports, separate purchase-register-only and GSTR-2B-only schedules, and a clear review checklist. Export must preserve original identifiers and source row references.
8. **Safety:** never log raw GSTINs, invoice numbers, supplier names or source rows. No direct GST Portal login, credentials capture, IMS action, GSTR-3B filing, ITC claim, or automatic supplier communication.

### Current implementation gap found in the source audit

The current reconciliation engine accepts CSV only. It now uses supplier GSTIN + document type + document number as its grouping identity and compares normalized document dates when supplied, including disclosure when a date exists on only one side. It still does not import official GSTR-2B JSON, does not implement GSTN exact/partial/probable/unmatched classification or approximation matching, and does not retain GSTR-2B source-section / IMS state. Existing duplicate detection, component-wise tax checks, source-row references, unknown-tax disclosure and local-only processing are useful foundations, but this is not yet GSTN Matching Offline Tool parity. Keep these limitations visible until the full V2 acceptance suite passes. The current PR #227 branch also adds evidence-gated Exact / Partial / Insufficient-data / multi-parameter variance classifications against the seven GSTN matching parameters; it deliberately refuses to call a record Exact when any required field is missing. The engine now accepts an separate tax-head tolerances from ₹0 to ₹10 for IGST, CGST, SGST and Cess (each defaults to ₹0.01); each value is validated by the reconciliation engine and exposed as an independent user control. This tolerance is not applied to taxable value or total-tax comparison. The multi-parameter variance label is intentionally not called the official GSTN Unmatched category. This remains an interim, evidence-gated classification rather than a complete GSTN-equivalent engine. The GST reconciliation branch also adds an opt-in document-number approximation switch based only on the GSTN manual's stated rules: ignore `/` and `-`, and ignore leading or trailing zeroes. It is disabled by default. If multiple source invoices collapse to the same approximate key, the group is treated as a duplicate/ambiguous exception and is never auto-paired. Approximation matches are separately counted and shown in details. This is a conservative implementation of the documented normalisation rules, not a claim of complete parity with the GSTN desktop tool. The PR #227 branch now has conservative probable candidate matching when exactly one of GSTIN or document type differs and invoice number, date, taxable value, total tax and every tax head are present and equal. It auto-pairs only unique one-to-one candidates; ambiguous candidates remain unmatched for manual review. Probable matching across GSTIN/document-type variations beyond this strict rule, GSTR-2B JSON ingestion, GSTN table-section preservation, IMS state, amendments, and the official purchase-register template are not yet implemented.

## Release gates (must all pass in TEST)

- Existing public/free tools still work without login where they do today.
- Opening/closing/reloading a tool does not consume quota.
- One successful billable run consumes exactly one unit.
- Failed runs, cancelled jobs and idempotent retries do not double-consume or double-charge.
- Concurrent requests cannot exceed quota or create duplicate orders.
- A tampered client amount or plan ID is rejected; server price wins.
- Payment callback without valid server verification does not unlock.
- Verified payment unlocks exactly the purchased product/plan.
- Expiry, cancellation, refund and renewal state transitions are covered.
- Existing CRM, admin, checkout-resume, UPI proof, report unlock and tool UI regression suites pass.
- Hindi, English and other supported languages communicate identical product rules and prices.
- No Production migration, payment switch, or live price change without separate explicit approval.

## Recommended execution sequence

1. Complete this audit and agree the product/price matrix.
2. Implement TEST-only server-side usage ledger and idempotent metering.
3. Add paid top-up and monthly-plan checkout using existing order architecture, without changing current live checkout mode.
4. Implement subscription lifecycle only after provider capability, mandate consent, webhooks, and reconciliation are verified.
5. Add GST-first premium workflows and validate real cost-to-serve.
6. Run end-to-end TEST, security, concurrency, billing, and regression suites.
7. Seek explicit approval before any Production rollout.

**Non-goal:** this blueprint does not authorize merging, applying migrations, changing Production, changing existing customer prices, enabling recurring auto-debit, or making any legal/tax claim that lacks official evidence.
