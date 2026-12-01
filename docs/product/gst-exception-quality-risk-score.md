# GST Exception Quality & Workflow Priority Score

## Purpose
Provide a deterministic, explainable triage score for exception work queues using caller-supplied attributes. This is an operational workflow-priority indicator only.

## Scoring model (maximum 100)
- Severity: critical 40, high 30, medium 20, low 10.
- Confidence: caller-supplied confidence percentage × 0.30, rounded.
- Evidence gap: 20 points when no evidence references are supplied.
- Explicit overdue: 10 points only when a caller-supplied due date is earlier than the supplied as-of timestamp.

Bands: urgent 75–100, high 50–74, medium 25–49, low 0–24. Ties sort deterministically by opaque exception ID.

## Safeguards
- Requires fixture ID, SHA-256 and tool version.
- Rejects duplicate IDs, unknown severity, out-of-range confidence and malformed dates.
- Does not infer due dates, root causes, tax exposure or legal consequences.
- Missing evidence or confidence below 50 flags manual review.
- Output digest detects report-content changes; it does not authenticate the producer or establish trusted time.

## Limitations
Not a tax, legal, fraud or statutory compliance risk score. It does not establish liability, invoice eligibility, return correctness, GSTN acceptance or filing priority. No persistence, UI, Supabase, pricing, payments or deployment.
