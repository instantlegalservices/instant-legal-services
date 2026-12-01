# GSTN Purchase Register — selected header-row inspection

## Status

Local-only inspection capability is implemented. No official GSTN workbook has yet been supplied and verified, so no actual sheet names, header labels, column mappings, or template compatibility are asserted.

## Input requirements

- Use the current Purchase Register template downloaded from GST Portal > Downloads > Offline Tools > Matching Offline Tool.
- Preserve the original downloaded file privately; create a separate redacted working copy.
- Create the existing provenance sidecar with source kind `gstn_purchase_register_template`, exact displayed tool version, original basename, UTC acquisition timestamp, redaction review attestations, and SHA-256 of the redacted working copy.
- The selected-row inspector accepts only `.xlsx` template fixtures and verifies the sidecar hash before inspection.
- Select worksheet indexes and header row numbers explicitly after reviewing the workbook structure. Only rows explicitly selected by the operator are read for header text.

## Output and privacy boundary

The inspector returns:
- workbook sheet count and date system;
- selected worksheet index/name/visibility;
- exact non-empty text cells from the explicitly selected row, with column letters and indexes.

It does not return other worksheet rows, formulas, taxpayer records, or full cell data. It reads the workbook in memory and does not upload or persist it. Header text should be reviewed manually against the official tool version before a mapping is approved.

## Mapping release gate

A versioned contract mapping still requires:
1. Verified official source provenance and SHA-256.
2. Human review of exact sheet name, visibility, header row and header text.
3. Field-by-field mapping with required/optional status, data type, nullability and transformation rules.
4. Formula, validation, number-format, date-system and blank-cell behavior review.
5. Genuine redacted filled Purchase Register and official Matching Offline Tool result fixtures.
6. Differential tests against the current official tool for match categories and tolerance boundaries.

Synthetic tests validate only the local inspector implementation. They are not evidence of official workbook compatibility or GSTN matching parity.
