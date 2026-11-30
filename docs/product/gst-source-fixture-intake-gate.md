# GST Source Fixture Intake Gate

Status: **evidence collection only — no GSTN source mapping or import enabled**.

This gate is the hand-off between the schema-agnostic GSTR-2B JSON safety inspector and any future fixture-backed adapter. It intentionally does not define raw GSTN JSON property names or Purchase Register workbook headers.

## Official source workflow verified

- GSTN's GSTR-2B user manual says that, when document volume exceeds the portal's on-screen threshold, the download page can generate JSON for the Matching Offline Tool or Excel. The JSON is generated from the authenticated portal workflow for a selected financial year and return period.
- GSTN's Matching Offline Tool manual describes opening the downloaded GSTR-2B JSON in the offline tool and importing the Purchase Register through its supplied template workflow.
- The template's exact workbook headers, sheet names, data types, formulas and validations must be inspected from the actual current official Matching Offline Tool distribution. Do not reconstruct them from screenshots, third-party descriptions or old copies.

Official references:
- https://tutorial.gst.gov.in/userguide/returns/Manual_gstr2b.htm
- https://tutorial.gst.gov.in/userguide/returns/FAQ_gstr2b.htm
- https://tutorial.gst.gov.in/downloads/matchingtool.pdf

## Fixture provenance record

For every submitted fixture, record this metadata in a sidecar JSON file. The sidecar describes provenance; it is not a parser schema.

```json
{
  "fixture_id": "replace-with-unique-id",
  "source_kind": "gst_portal_gstr2b_json | gstn_purchase_register_template | gstn_purchase_register_filled",
  "source_authority": "GST Portal | GSTN Matching Offline Tool distribution",
  "downloaded_at_utc": "YYYY-MM-DDTHH:mm:ssZ",
  "return_period": "YYYY-MM",
  "tool_version": "exact displayed version or unknown",
  "original_filename": "redacted-filename",
  "redaction": {
    "performed": true,
    "reviewed_by": "reviewer",
    "structure_preserved": true,
    "sensitive_values_replaced": true
  },
  "sha256": "sha256-of-redacted-fixture",
  "notes": "Describe any known limitations without including taxpayer data."
}
```

Do not commit unredacted GSTINs, legal names, addresses, invoice numbers, bank/customs references, credentials, tokens or other taxpayer-identifying information. Keep a private local copy only where legally and operationally appropriate. Never place raw fixture values in logs, CI output, screenshots or analytics.

## Required GSTR-2B JSON coverage

Collect genuine, redacted portal downloads covering the available sections and observed period variants, including:
- B2B and B2BA;
- CDNR and CDNRA, including both credit and debit note examples where present;
- ISD and ISDA;
- IMPG, IMPGSEZ and their amendment/reversal cases where present;
- ECO and other special tables present for the period;
- ITC Available, Not Available, Reversal and Rejected contexts;
- empty/absent sections, multi-document files, null/omitted fields and representative amendment references.

The exact section inventory is period-dependent. A section not present in a fixture must not be fabricated to satisfy coverage.

## Required Purchase Register workbook coverage

Obtain the workbook from the current official GSTN Matching Offline Tool distribution, not a third-party re-created template. Preserve an untouched copy for evidence and create a separate redacted working copy.

Inspect and record:
- workbook file type and version/distribution provenance;
- every sheet name and visibility state;
- exact header text, order, merged cells and header row location;
- cell data types, number formats, date formats and formula cells;
- required/optional columns and blank-cell behavior;
- validations, named ranges, hidden rows/columns and protected sheets;
- whether the tool accepts XLSX, CSV, or both, and any export/import constraints.

Do not assume a normal taxpayer's purchase register spreadsheet is compatible with the GSTN template. An ILS adapter may later support broader customer formats as a separate feature, but that must not be represented as GSTN Matching Offline Tool template compatibility.

## Adapter release gates

A source adapter can be enabled only when all applicable gates pass:

1. Provenance sidecar is complete and reviewed.
2. Fixture is redacted and structure-preserving.
3. Raw root/envelope and version handling are fixture-backed.
4. Every mapped field has a source path, type, nullability and transformation rule.
5. Section provenance and ITC bucket are preserved.
6. Amendments retain original and amended records plus portal delta semantics.
7. Credit/debit note polarity and import/SEZ tax semantics are covered.
8. Missing values remain unknown; no missing tax head is silently converted to zero.
9. Duplicate detection retains source rows and reports ambiguity.
10. Unknown fields/sections are surfaced as warnings; unsupported versions fail closed.
11. Totals reconcile to portal summaries where available.
12. Tests cover malformed, oversized, deeply nested, empty and mixed-version inputs.
13. Privacy tests prove no fixture values are emitted in logs or telemetry.
14. The browser import remains local unless a separately reviewed product decision explicitly changes that privacy boundary.

## Current implementation boundary

The current `assets/ils-gstr2b-json-intake.js` is a safety/shape inspector. It returns `schema_unmapped`, `schema_mapped: false`, and `import_ready: false`. It does not extract invoices or classify ITC. Its synthetic tests verify defensive inspection only and are not evidence of GSTN schema compatibility.

The current reconciliation engine consumes normalized CSV-style register records; it is not yet a fixture-backed parser for GSTN portal JSON or the official Purchase Register workbook.

**Do not change these boundaries until genuine redacted source fixtures and all relevant adapter gates have been reviewed and tested.**
