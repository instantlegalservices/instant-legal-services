# GST Reconciliation Closeout Report

## Purpose
Generate a deterministic, evidence-bound operational summary from verified reconciliation task audit chains and a caller-supplied manual-review queue.

## Included
- Fixture ID, SHA-256, tool version and return period.
- Counts of open, in-progress, blocked and resolved tasks.
- Opaque task IDs, reviewer IDs and evidence references/hashes.
- Manual-review row numbers and reason codes.
- SHA-256 digest over canonical report content, with a verification helper.

## Exclusions and controls
- Every task chain is verified and must match the report's fixture provenance.
- Duplicate task IDs and malformed manual-review items are rejected.
- Only allowlisted fields are emitted; arbitrary caller fields and raw taxpayer/invoice values are omitted.
- Report hash detects later content changes but does not prove who generated the report or when.
- Output is in-memory only; no storage, filing, GSTN API, payment, legal/tax conclusion or statutory compliance certification.
- This is an operational closeout summary, not proof that a GST return is correct, filed, paid or accepted by GSTN.

## Scope
Node.js utility, regression tests, documentation and CI only. No UI, production integration, Supabase, database, pricing, payments or deployment.
