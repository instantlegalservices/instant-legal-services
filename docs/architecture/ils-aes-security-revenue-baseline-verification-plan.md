# ILS-AES Security and Revenue Baseline Verification Plan

Status: PLAN ONLY — BASELINES NOT MEASURED
Related PR: #472
Mode: read-only discovery first; no live financial/customer data access in this phase

## 1. Objective

Define how ILS-AES will establish trustworthy security and revenue baselines before any autonomous action is allowed. The purpose is to avoid invented metrics, accidental exposure of customer data, and unsafe changes to payment or existing business chains.

## 2. Baseline principles

- Evidence must come from an identified authoritative source and a defined time window.
- No metric is reported as actual unless source completeness and calculation are verified.
- No customer names, phone numbers, case details, documents, payment references, bank details, or professional personal data are needed for aggregate KPI reporting.
- Use aggregated, minimized, read-only extracts only after a separate data-access approval.
- Never write, reconcile, repair, reprice, refund, or alter live financial records during baseline collection.
- Missing data is reported as unavailable, not estimated or silently treated as zero.
- Preserve existing UPI and payment processing chains; do not add a parallel ledger or shadow pipeline.

## 3. Security baseline evidence

| Domain | Evidence required | Collection boundary |
|---|---|---|
| GitHub identity | Current connected identity and canonical repo permission | Read-only metadata |
| Branch governance | Protection/rulesets, required checks, bypass actors | Owner/admin read-only evidence; currently not verified |
| Actions security | Workflow permissions, secret scope, environment reviewers | Owner/admin read-only evidence; do not dispatch or rerun |
| Supabase security | Project health and advisor findings | Read-only project metadata/advisor results |
| Database access | Role grants, RLS policy inventory and sensitive RPC exposure | Read-only schema/security review; no policy changes |
| Edge Functions | Function inventory and deployment configuration classification | Read-only metadata; no invocation/deployment |
| Secret hygiene | Secret scanning results and credential inventory metadata | Never retrieve or print secret values |
| Runner isolation | Dedicated credential and network negative tests | Not provisioned; do not claim verified |
| Incident readiness | Kill switch owner, response contacts, rollback/restore evidence | Owner-supplied evidence; no live toggles |

## 4. Revenue baseline evidence

### 4.1 Authoritative source hierarchy

1. Verified payment-provider/server confirmation and existing internal order/ledger records.
2. Existing CRM order/lead records linked by non-sensitive internal IDs.
3. Fulfilment completion and refund records.
4. Analytics events only for funnel diagnostics, never as proof of collected revenue.

Do not infer payment completion from browser redirects, screenshots, client-side status, form submissions, or payment initiation.

### 4.2 Minimum aggregate KPIs

| KPI | Definition |
|---|---|
| Verified paid orders | Count of unique orders with server/provider-confirmed successful payment |
| Gross collections | Sum of verified successful payment amounts |
| Refunds | Sum of completed refunds in the same reporting window |
| Net collections | Gross collections minus completed refunds |
| Payment failure rate | Failed verified attempts / total verified attempts, with retries deduplicated |
| Unmatched payment count | Provider-confirmed transactions not matched to an order |
| Duplicate payment count | Confirmed duplicate collections, not merely duplicate events |
| Enquiry-to-paid conversion | Unique paid orders / eligible unique enquiries |
| Fulfilment completion rate | Completed paid orders / paid orders due for fulfilment |
| Fulfilment cost | Direct professional and operational costs attributable to completed work |
| Contribution | Net collections minus direct fulfilment and payment costs |
| Refund ageing | Time from refund request/approval to completed refund |

### 4.3 Required dimensions

Report only aggregated cohorts where counts are large enough to reduce re-identification risk:
- Service category
- Month/week
- Broad geography (district only if cohort size is sufficient)
- Acquisition channel, if reliable attribution exists
- New vs repeat customer

Do not expose per-customer or per-case details to agents.

## 5. Reporting and reconciliation controls

- Define one timezone (Asia/Kolkata) and explicit inclusive/exclusive date boundaries.
- Deduplicate payment retries using existing transaction/order identifiers; do not invent new identifiers.
- Separate event counts from unique orders and actual provider transactions.
- Show gross, refund, net and contribution figures separately.
- Reconcile provider totals against existing internal records in read-only mode.
- Flag mismatches with aggregate counts and masked internal references only.
- No auto-fix, auto-refund, auto-credit, auto-payout, or ledger mutation.
- Preserve source query, extraction timestamp, row count, filters, and calculation version for audit.
- Use a second-person review for all financial baseline calculations.

## 6. Required owner inputs before aggregate financial extraction

The owner must explicitly approve:
- Exact source systems/tables or approved reporting views
- Reporting period and timezone
- Whether aggregate payment/order/CRM data may be queried read-only
- Which fields are allowed (prefer amount, status, dates, coarse service category only)
- Minimum cohort threshold and retention period
- Reviewer responsible for validating the results

Until this approval exists, do not query customer/payment/CRM rows.

## 7. Security baseline acceptance criteria

- Canonical GitHub agent credential boundary remains denied and documented.
- Branch protection/rulesets and Actions/environment controls are verified by an authorized owner.
- No agent credential has Production/TEST Supabase access.
- No runner can reach Production/TEST or payment endpoints.
- Secret and personal-data scans run against isolated artifacts.
- All negative isolation tests pass with evidence.
- No existing working chain or workflow is modified during baseline collection.

## 8. Revenue baseline acceptance criteria

- Source of truth for paid status is documented.
- Provider and internal order totals reconcile or exceptions are explicitly listed.
- Reporting period and timezone are explicit.
- Gross collections, refunds, net collections, direct costs and contribution are separately reported.
- No customer-level data is disclosed to agents.
- Missing/ambiguous data is marked unavailable.
- Financial calculations are independently reviewed.
- No live records are modified.

## 9. Current status

| Item | Status |
|---|---|
| Security baseline methodology | Documented |
| GitHub canonical admin identity | Confirmed for connected account |
| Branch protection/rulesets | Not verified |
| Actions/environment security | Not verified |
| Supabase security advisor findings | Previously observed read-only; not re-run in this step |
| Dedicated agent credential | Not provisioned |
| Isolated runner/network tests | Not provisioned / not run |
| Revenue source-of-truth mapping | Not established |
| Aggregate financial extraction | Not approved / not performed |
| Actual revenue KPIs | Not measured |
| Contribution margin | Not measured |
| Live financial writes | Prohibited |

## 10. Explicit non-actions

No payment/order/CRM rows were queried. No customer or professional data was accessed. No UPI, payment, pricing, refund, payout, ledger, CRM, database, Supabase, Edge Function, workflow, secret, Production, TEST or existing working chain was changed. No security credential or runner was provisioned.

## 11. Next gate

The next phase is a read-only source mapping of the existing payment and order flow using repository code and schema metadata only, without querying customer or payment records. Aggregate financial extraction requires the separate owner approval described in Section 6. Security and revenue baselines must remain marked NOT MEASURED until evidence is collected and independently checked.
