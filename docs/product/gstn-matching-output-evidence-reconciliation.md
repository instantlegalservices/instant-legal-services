# GSTN Matching Output Evidence Reconciliation

## Purpose
Join the already-verified file preflight result, parser provenance, and explicitly approved label-mapping registry for one fixture. Produce a row-number-only reconciliation summary and a manual-review queue.

## Required inputs
- Validated manifest context: source kind, fixture ID, SHA-256, observed tool version and return period.
- Successful file preflight with SHA-256 integrity result and successful output-evidence review.
- Successful CSV parser result whose provenance exactly matches the manifest.
- Validated mapping registry. Every populated mapping must carry the same fixture ID, SHA-256 and tool version as the manifest.

## Behavior
- Rejects any mismatch between manifest, preflight, parser or mapping evidence.
- Applies only the mapping adapter's explicitly approved exact labels.
- Unknown labels remain `unknown_official_label` and enter manual review.
- Tracks `Mismatch` as separate terminology evidence, never as a result category.
- Returns counts and row numbers only; does not echo result labels, raw cells, GSTINs, invoice numbers or source rows.

## Limits
This is evidence reconciliation, not GSTN semantic validation, invoice matching, tax calculation or a parity certification. Empty mapping registries are allowed; all unmapped rows then require review. Synthetic tests are not official evidence. Do not integrate with live tools or claim GSTN parity until a genuine redacted official output fixture and independent semantic review are completed.

## Non-impact scope
No UI, tool catalogue, comparison engine, Supabase, database, Production, pricing, payments, persistence or deployment changes.
