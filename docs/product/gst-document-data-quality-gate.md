# GST document data-quality gate

## Scope

This isolated, deterministic audit evaluates already-normalized GST documents before a future reconciliation integration. It is not yet wired into the production UI or reconciliation adapter. It must not be represented as a production enforcement gate until integration and browser E2E evidence exist.

## Blocking findings

- Missing supplier GSTIN.
- GSTIN failing the existing ILS GSTIN structure/state/PAN-or-TAN/checksum validator.
- Missing document date.
- Duplicate supplier + document type + document number + document date identity within the supplied batch.
- Amendment parent not found, ambiguous, self-referencing/cyclic, or pointing to another amendment.

Blocking means manual review is required; it does not mean a taxpayer is non-compliant or an invoice is invalid under law.

## Warning-only findings

- Document month differs from GSTR return period. Late reporting and amendments can legitimately cause this; never reject solely on this difference.
- Negative values on an invoice or positive values on a credit note. Source export sign conventions vary; never auto-negate or clamp values.
- Source-reported total tax differs from IGST + CGST + SGST + cess by more than the configured tolerance. Preserve both values and request review.

## Explicit non-goals

- Does not determine ITC eligibility, tax liability, place of supply, rate correctness or legal validity.
- Does not infer missing tax heads as zero.
- Does not automatically pair duplicate or ambiguous invoices.
- Does not automatically resolve amendment chains or calculate amendment delta.
- Does not establish GSTN Matching Offline Tool parity.
- Does not upload, persist or log source invoice data.

## Integration gate

Before wiring into the live reconciliation path:
1. Load this module only after GSTIN validator, normalized document and amendment resolver.
2. Run the quality audit independently on Books and GSTR-2B batches.
3. Block auto-reconciliation on blocking findings and expose sanitized exception codes to the user.
4. Keep warning findings visible, preserving original source values.
5. Verify against genuine redacted source fixtures and browser E2E tests.
