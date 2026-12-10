# GST Matching Offline Tool output evidence validator

## Scope

This metadata-only validator records what a reviewer actually observed in a redacted Matching Offline Tool output fixture. Its six category keys reflect the documented categories tracked in the current ILS evidence contract. It does not assert that a particular downloaded CSV contains every category or that these labels exhaust all current tool versions.

The seven parameter keys reflect the documented matching inputs: supplier GSTIN, document type, document number, document date, total taxable value, total tax amount, and tax-head-wise amounts. This is an evidence checklist, not a claim that each field appears in the result export.

## Version and provenance

Every review is bound to fixture ID, exact SHA-256 and the reviewer-recorded tool version. The source fixture must have a valid UTC acquisition timestamp and explicit redaction attestations. The version must be transcribed from the actual downloaded tool; do not infer it from an old manual example.

## Terminology

The manual/FAQ evidence has used both a six-category result taxonomy and a separate “Mismatch” wording. The validator captures a separately observed mismatch label without silently adding it as a seventh result category. Reviewers must record the exact visible wording and its evidence reference.

## Privacy and release boundary

Observed items require a safe evidence basename and literal observed label. Missing or not-applicable items require a rationale. The report returns only keys, labels, statuses and counts; it never accepts or emits output rows, GSTINs, invoice values, or taxpayer data.

A complete inventory advances only to independent_matching_output_semantics_review_required. It does not implement CSV parsing, establish exact GSTN output semantics, claim matching parity, or authorize automatic reconciliation. Real redacted official output fixtures remain mandatory.
