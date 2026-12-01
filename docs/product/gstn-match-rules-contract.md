# GSTN Matching Offline Tool — Match Rules Contract

Status: source-backed requirements; implementation not yet authorized for GSTN parity.

## Official source reviewed

GSTN, *FAQs and User Manual — Matching Offline Tool*:
https://tutorial.gst.gov.in/downloads/matchingtool.pdf

Relevant sections:
- FAQ page 7–10 (PDF pages 7–10): Purchase Register template requirement, six result categories, seven matching parameters, refinement/tolerance.
- Manual pages 36–45 (PDF pages 36–45): match results and refinement workflow.

The manual states that the Purchase Register must use the template distributed with the Matching Offline Tool; a different format will not import. The downloaded tool ZIP includes a Purchase Register template. ILS has not yet obtained and verified that actual workbook, so no sheet/header/column contract is asserted here.

## Source-backed matching parameters

The seven parameters are:
1. Supplier GSTIN
2. Document type
3. Document number
4. Document date
5. Total taxable value
6. Total tax amount (IGST + CGST + SGST + Cess)
7. Tax amount head-wise (IGST, CGST, SGST/UTGST, Cess)

The manual's exact-match description also enumerates the individual tax heads. Do not treat matching only the consolidated tax total as an exact match.

## Source-backed result categories

The FAQ describes six categories:
- Exact Match: all seven parameters match.
- Partial Match: GSTIN and document type match, with exactly one mismatch among document number, document date, taxable value, total tax amount, or tax-head-wise amount.
- Probable Match: GSTIN or document type differs while parameters 3–7 match.
- Unmatched: the manual describes 4/7 or 5/7 score cases where GSTIN, document type, document number (including any configured approximation logic), and document date match, but one or more tax values exceed configured tolerance.
- In GSTR-2B not in PR: a GSTR-2B document has no corresponding PR record and is not classified in another match category.
- In PR not in GSTR-2B: a PR document has no corresponding GSTR-2B record and is not classified in another match category.

The detailed manual section additionally uses the label “Mismatch” for few-parameter mismatches or missing records and distinguishes “Unmatched” for two or more mismatches. The FAQ and detailed UI wording are not fully identical. ILS must preserve the source wording in evidence and must not silently collapse categories until tested against the current official tool.

## Refinement and tolerance

The FAQ says:
- Tax-head tolerance can be selected from 0 to 10.
- Tolerance is applied to individual IGST, CGST, SGST/UTGST, or Cess values.
- Tolerance is not applied to consolidated tax amount.
- Document-number approximation logic may be enabled while refining results.

Implementation must not assume whether the tolerance unit is rupees, paise, percentage, or another representation without validating the current tool's UI and outputs. Do not apply a hidden default tolerance. Default should be strict/exact comparison until the unit and boundary behavior are verified.

## Required implementation safeguards

1. Preserve raw source values and mapped normalized values separately; never overwrite source evidence.
2. Keep source-to-normalized field mapping versioned and auditable.
3. Normalize GSTIN/document type/document number/date only under explicit, tested rules.
4. Compare all four tax heads independently; calculate consolidated tax only as a separate derived check.
5. Make tolerance and document-number approximation explicit user choices; show their effects in the result explanation.
6. Distinguish “no counterpart found” from “counterpart found but values differ”.
7. Never infer a match from invoice number alone.
8. Never label ILS results “GSTN identical”, “GSTN certified”, or “100% accurate” without a versioned parity test against the official Matching Offline Tool.
9. The official template must be acquired from the GST Portal's current Matching Offline Tool ZIP, hashed, redacted if needed, and reviewed before workbook mapping or import compatibility claims.
10. Synthetic fixtures validate our own code only; they are not evidence of GSTN template compatibility or output parity.

## Acceptance test matrix before implementation

- All seven parameters identical -> Exact Match.
- Exactly one eligible parameter differs while GSTIN and document type match -> Partial Match.
- GSTIN or document type differs while document number, date, taxable value, total tax and tax-head-wise amounts match -> Probable Match.
- Tax-head tolerance boundary: values exactly at, just below, and just above configured tolerance for each tax head.
- Consolidated total equal but tax-head allocation differs -> not Exact Match.
- Taxable value differs while tax heads match -> category follows the official rule, not a custom heuristic.
- Document number approximation disabled/enabled -> separately recorded outcomes.
- GSTR-2B-only and PR-only documents -> distinct unmatched-side categories.
- Duplicate candidate invoices -> ambiguous; do not auto-pick one without deterministic official-compatible evidence.
- Missing/invalid mapped fields -> validation error, not a guessed match.
- No raw taxpayer data in logs, telemetry, CI output, or error messages.

## Current gate

**BLOCKED — official Purchase Register workbook and current Matching Offline Tool output fixtures are not yet available.**

Permitted now: source-backed requirements, synthetic unit tests for isolated utilities, and local-only workbook structural inspection.

Not permitted yet: claiming template import compatibility, claiming GSTN matching parity, mapping guessed workbook headers, or enabling automatic ITC decisions based on this contract.
