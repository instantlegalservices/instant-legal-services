# GST fixture coverage evidence gate

## Purpose

This gate validates a reviewer-authored coverage sidecar against an already validated fixture provenance manifest. It prevents source-mapping work from proceeding on incomplete or mismatched evidence inventories.

It does not parse GSTN JSON, inspect workbook cells, infer portal sections, validate GSTN matching results, or establish GSTN parity.

## Inputs

- Existing fixture provenance manifest, including fixture ID, source kind, SHA-256 and redaction attestations.
- A reviewer-authored coverage record tied to the same fixture ID, source kind and exact SHA-256.
- An evidence inventory with one explicit status for every required scenario.

For GSTR-2B JSON, the scenario keys are conceptual coverage categories, not asserted raw GSTN JSON property names. For Purchase Register workbooks, the keys describe inspection topics, not inferred worksheet names or column headers.

## Coverage states

- observed: requires a safe basename-only evidence reference.
- not_observed: requires a rationale and keeps mapping_ready false.
- not_applicable: requires a rationale. It is not silently treated as observed.

Every required scenario must appear exactly once. Unknown, duplicate or missing keys fail closed. The evidence reference is metadata only; the validator does not open or trust that file.

## Privacy and provenance

The validator compares the reviewed fixture SHA-256 with the provenance manifest SHA-256. It checks redaction attestations and returns only scenario keys/statuses and counts. It does not return fixture values, sheet names, headers, taxpayer identifiers, or evidence-file contents.

The fixture itself must still be independently reviewed and hashed using the existing local integrity verifier. A coverage report is not proof that the fixture is genuine; provenance and source authenticity remain separate review duties.

## Release boundary

A complete coverage inventory only advances to independent_source_mapping_review_required. It does not authorize an adapter, GSTN header mapping, JSON field mapping, or compatibility claim. Actual official redacted files and Matching Offline Tool output fixtures remain mandatory.
