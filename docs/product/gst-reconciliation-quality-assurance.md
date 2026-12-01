# GST Reconciliation Quality Assurance Gate

## Purpose
Cross-check the supplied reconciliation dataset counters, exception records, closeout report and risk report before a human reviews the result.

## Checks
- Source/parsed/malformed row count relationships.
- Duplicate rows and unknown mapping labels.
- Exception ID uniqueness, evidence presence and confidence.
- Closeout and risk report SHA-256 integrity.
- Fixture ID, fixture hash, tool version and return-period alignment.
- Task status totals and exception-to-risk-score coverage.
- Outstanding tasks and manual-review queue.

## Outcomes
- `quality_checks_passed`: no warnings or structural failures in the supplied inputs.
- `requires_human_review`: warnings remain, including unknown labels, evidence gaps or unresolved tasks.
- `blocked`: invalid structure, inconsistent summaries or provenance mismatch.

## Limitations
A passed result validates only supplied data structure, provenance and workflow evidence. It is not GST return validation, tax/legal advice, GSTN acceptance or filing certification. It does not clear exceptions, submit returns or authorize filing. No data is persisted.
