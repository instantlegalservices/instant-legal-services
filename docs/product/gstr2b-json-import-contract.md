# GSTR-2B JSON Import Contract — Evidence Gate

Status: **discovery contract only — no invoice import enabled**.

## Why this gate exists

GSTN's public GSTR-2B user guide confirms that the portal provides a JSON download for viewing in the GSTN Matching Offline Tool. The public manual describes the operational download path and business sections, but the public material reviewed for this change does not provide a complete, versioned JSON schema or a downloadable representative portal JSON fixture.

Therefore, ILS must not promote a community schema, GSTR-1 upload schema, or a guessed field layout to an authoritative GSTR-2B import contract. A JSON file that parses successfully is not proof that its invoice records have been correctly understood.

## Officially documented business-section inventory

The GST Portal GSTR-2B manual describes the following document tables. The list below is a business-scope inventory, not a claim that the exact JSON property names are confirmed.

| Business section | Meaning | Mapping gate |
|---|---|---|
| B2B | Inward supplies from registered persons | Official JSON fixture required |
| B2BA | Amendments to B2B invoices | Original/amended document linkage required |
| B2B CDNR / CDNR | Debit and credit notes from registered persons | Note type and document identity required |
| B2B CDNRA / CDNRA | Amendments to debit/credit notes | Original/amended note linkage required |
| ISD | ITC from Input Service Distributors | ISD-specific document/tax treatment required |
| ISDA | Amendments to ISD credits | Original/amended ISD linkage required |
| IMPG | Import of goods | ICEGATE/customs reference and tax-head semantics required |
| IMPGSEZ | Imports from SEZ | SEZ-specific document/tax treatment required |
| IMPG amendments | Amendments to import tables (manual lists them from October 2025) | Versioned amendment fixture required |
| Other ECO / special tables | As shown in the portal's current table selector and period-specific manual | Inspect actual portal fixture and period version |

The exact table selector and business semantics can evolve. Do not hardcode the list as exhaustive for all financial periods.

## Classification is not a single flat field

The official GSTR-2B guide distinguishes ITC Available, ITC Not Available, ITC Reversal and ITC Rejected summaries, with table-level document details. ILS must preserve source-section and eligibility/reversal/rejection context when the downloaded JSON provides it. It must not infer eligibility from the mere presence of an invoice or from a boolean guessed from a third-party schema.

## Evidence hierarchy

1. **Authoritative for the parser:** redacted GSTR-2B JSON files downloaded by a taxpayer from the authenticated GST Portal, across representative periods and sections; record the portal download date and return period.
2. **Authoritative for the offline workflow:** GSTN's Matching Offline Tool manual and the official purchase-register template/installer package.
3. **Supporting only:** official GSTR-2B portal user guide and FAQ for business meaning, section inventory and download process.
4. **Discovery only, never parser authority:** public GitHub schemas, third-party GSP examples, blogs, or GSTR-1 upload JSON examples. These can help form questions but cannot establish the taxpayer portal download schema.

## Required redacted fixtures before implementation

Collect at least one genuine portal JSON fixture for each available section and period variant, including:

- B2B invoice with multiple tax-rate line items and reverse-charge/ITC context where applicable.
- B2BA amended invoice with original-document references.
- CDNR credit note and debit note examples.
- CDNRA amended note with original-document references.
- ISD and ISDA examples.
- IMPG and IMPGSEZ examples, including amendments if present.
- ITC Available, Not Available, Reversal and Rejected examples.
- Empty/absent sections and a multi-document file.

Redaction must retain the exact key names, data types, array/object nesting, date formats, enum values and null/absent-field patterns. Replace GSTINs, invoice numbers, names, addresses, customs references and monetary values with synthetic values while preserving valid formats and cross-record relationships. Never upload unredacted taxpayer data to a public repository.

## Parser acceptance gates

A section is importable only after its fixture-backed mapping has tests for:

- Exact root/envelope version and required keys.
- Field type, nullability, date and amount parsing.
- Section-to-document mapping and source provenance.
- Original/amended linkage without losing either document.
- Credit/debit note polarity and tax-head treatment.
- IGST/CGST/SGST/cess component preservation.
- ITC availability/reversal/rejection context.
- Duplicate detection that does not silently discard source rows.
- Unknown keys retained as warnings, not silently misinterpreted.
- Unsupported section/version rejected or explicitly marked incomplete.
- Deterministic totals reconciled to official file summary where available.
- Privacy: no raw taxpayer data in logs, telemetry, test output or analytics.

## Current ILS implementation boundary

The current `assets/ils-gstr2b-json-intake.js` module is deliberately schema-agnostic. It validates file size, JSON syntax and structural safety, and reports key/array shape without returning data values. It returns `schema_unmapped`, `schema_mapped: false`, and `import_ready: false`. It does not extract invoices, compute ITC, classify sections, or create a reconciliation result.

The local file API reads a user-selected `.json` file in the browser only. No server upload or raw-document persistence is performed by this module.

**Do not change `import_ready` to true until the authoritative fixture set and all acceptance gates above pass.**

## Official references reviewed

- GSTN, [Manual — Viewing Form GSTR-2B](https://tutorial.gst.gov.in/userguide/returns/Manual_gstr2b.htm): portal JSON download workflow, summary categories, table descriptions and period-specific table-selector changes.
- GSTN, [FAQ — Form GSTR-2B](https://tutorial.gst.gov.in/userguide/returns/FAQ_gstr2b.htm): purpose of the statement, availability and source systems.
- GSTN, [Matching Offline Tool manual](https://tutorial.gst.gov.in/downloads/matchingtool.pdf): offline JSON workflow, purchase-register matching and official matching behavior.

These sources document product behavior and business meaning. They are not treated as a complete JSON schema.

## Amendment and ITC summary semantics (official FAQ cross-check)

The official GSTR-2B FAQ states that amendment summary values are **differential amounts (Amended − Original)**, while document details display the **revised/amended document details with reference to the original document**. Therefore an importer must retain both:
- the original document identity and values, where supplied;
- the revised document identity and values;
- the portal's amendment linkage/reference;
- the portal summary delta as a separately reconciled value.

Do not add an amended document's full revised tax value to the original value. Do not overwrite the original row. A correct implementation must be able to explain the delta and the revised document separately.

For import Bill of Entry GSTIN amendments, the FAQ describes a reversal entry for the incorrect GSTIN and a new entry for the correct GSTIN in the IMPGA amendment view. Do not collapse these into a simple vendor-GSTIN replacement; retain both reversal and replacement events.

The portal FAQ also identifies the following ITC buckets/tables and treatment that must remain distinct in the normalized model:
- ITC Available, ITC Not Available, ITC Reversal, ITC Rejected.
- B2B invoice/debit-note tables and their amendment tables.
- Credit-note tables, including reverse-charge credit notes and their amendments.
- ISD invoices and ISD credit notes/amendments.
- ECO and ECO amendments (section 9(5)).
- Rule 37A ITC reversal tables and related amendments.
- IMPG / IMPGA and IMPGSEZ / IMPGSEZA, including amendment/reversal semantics.

The section/table inventory is period-dependent; the official manual notes additional import amendment tables from October 2025. The importer must preserve the period and the original source-table identifier for every record.

## Amendment acceptance tests (required)

- An amendment record with no resolvable original reference is marked `parent_not_found`, not silently treated as a new invoice.
- Multiple possible originals are marked `ambiguous_parent`; no automatic pairing.
- Original and amended rows are both retained with separate provenance.
- Summary delta equals amended minus original for each tax head and taxable value when both operands are present.
- Missing operands produce `unknown`, never an invented zero.
- Negative deltas are valid and must not be clamped.
- Portal-provided delta and locally recomputed delta are compared and any variance is surfaced.
- Reversal and replacement events remain separate where the portal presents them separately.

## Implemented isolated arithmetic primitive

The branch now contains `assets/ils-gst-amendment-delta.js`, a deterministic helper that:
- computes each supplied amount delta as amended minus original;
- preserves negative and zero deltas;
- returns `null`/incomplete when either operand is absent (never substitutes zero);
- compares a portal-supplied delta against the computed delta per taxable value and tax head;
- surfaces field-level variance and unknown counts.

This helper is intentionally not wired into the reconciliation UI or JSON importer. It does not identify original documents, infer amendments, change ITC eligibility, apply portal section rules, or claim GSTN parity. It can be integrated only after verified portal JSON fixtures establish the correct field mapping and original-reference relationships.

## Implemented isolated amendment-parent resolver

The branch now includes `assets/ils-gst-amendment-parent-resolver.js`. It accepts a **normalized internal contract**, not raw GSTN JSON:
- `id`: unique stable row id;
- `referenceKey`: normalized identity key for a candidate original;
- `isAmendment`: explicit boolean from a future verified section mapper;
- `originalRef`: normalized original-reference value from a future verified section mapper.

It returns explicit statuses: `resolved`, `parent_not_found`, `ambiguous_parent`, `parent_is_amendment`, `cycle_detected`, and `not_amendment`. Duplicate IDs are rejected. More than one original candidate is never auto-paired. An amendment pointing to another amendment is not silently chained.

This helper is deliberately not connected to the JSON intake or live reconciliation. The meaning and normalization of GSTN original-document references must be established from genuine redacted portal JSON fixtures before a mapper may populate this internal contract. The helper does not establish GSTN parity by itself.

## Normalized document contract (implemented, isolated)

The branch also contains `assets/ils-gst-normalized-document.js`. This is an internal, schema-independent contract for downstream processing after a separately verified section mapper has interpreted an authoritative portal fixture. It is **not** a declaration of raw GSTN JSON property names and is not connected to the JSON intake or reconciliation UI.

The contract preserves:
- stable internal record id, original source-section identifier, return period and source row;
- normalized document type (invoice, debit note, credit note, ISD invoice/credit note, import Bill of Entry, SEZ import, e-commerce supply, other, unknown);
- distinct ITC buckets (available, not available, reversal, rejected, unknown);
- document number/date and supplier GSTIN when supplied;
- taxable value and each tax head as a finite number or `null`; negative values are retained;
- explicit amendment flag and original-document reference. An amendment without an explicit reference is rejected rather than guessed.

Batch validation rejects duplicate internal record ids. Missing tax amounts remain `null`; the helper never converts missing values to zero and does not infer ITC eligibility. The `mappingStatus` field defaults to `normalized_contract_only` to make the evidence boundary explicit.

A dedicated Node test workflow validates the contract. Passing these tests establishes only internal contract behavior; it does not establish GSTN schema mapping, section completeness, tax calculation parity, ITC eligibility, amendment-parent resolution, or importer readiness.

## Implemented isolated section and ITC evidence validator

The branch adds `assets/ils-gst-section-itc-evidence.js` with a dedicated regression workflow. It consumes the internal normalized-document contract and separately supplied evidence metadata; it does not parse raw GSTN JSON.

- Internal section labels (B2B/B2BA/CDNR/CDNRA/ISD/ISDA/IMPG/IMPGA/IMPGSEZ/IMPGSEZA/ECO/ECOA/RULE37A) are a controlled business taxonomy, **not confirmed raw JSON property names** and not asserted to be exhaustive for every period.
- Section/document-type incompatibility is flagged for review and blocks evidence completion; it does not auto-reject or rewrite the document.
- ITC bucket provenance is accepted only when a document-detail evidence record explicitly matches internal record id, source section and return period, uses a supported bucket, and passes section/document-type consistency.
- Portal summary evidence remains aggregate-only and cannot be assigned to a single invoice.
- Manual review remains separately labelled and is not represented as portal evidence.
- Missing, unknown, mismatched or unsupported evidence remains insufficient. The validator never infers ITC eligibility: `itcEligibility` is always `not_assessed`.

A passing test establishes only deterministic behavior of this internal evidence gate. It does not verify that a particular source record actually came from GSTN, establish legal ITC entitlement, or enable GSTR-2B import. A future fixture-backed mapper must populate the evidence contract from genuine, redacted portal JSON and must retain a verifiable source trail.

## GSTN-style multi-dimensional reconciliation: current code boundary

The CSV reconciliation engine has been extended conservatively, with evidence-completeness gates:

- An Exact classification requires GSTIN, document type, document number, document date, taxable value, total tax and all four tax heads on both sides. Per the GSTN Matching Offline Tool manual, total tax is the sum of IGST + CGST + SGST + CESS; a separate `total_tax` column is not required when all four tax heads are present.
- If all tax-head values are absent, the total-tax comparison remains unknown and the record is insufficient; blank tax heads are never silently treated as zero when every head is blank.
- Probable pairing requires a unique one-to-one candidate, exactly one differing identity field (GSTIN or document type), and matching document number, date, taxable value, the computed sum of tax heads and all individual tax heads within configured per-head tolerances. Ambiguous candidates remain unpaired.
- GSTN-style Unmatched is emitted only when identity (GSTIN, document type and document number) and document date are present/equal, and at least one reported tax value differs beyond its applicable tolerance. Unknown tax operands do not create Unmatched.
- A single document-date variance with otherwise complete equal evidence remains Partial. Other incomplete or multi-parameter cases retain explicit insufficient/multi-parameter review outcomes.
- Optional document-number approximation remains off by default and collision-protected.

The engine still consumes the ILS-supported CSV format. It is not yet a complete GSTN Matching Offline Tool clone: it does not ingest authenticated GSTR-2B JSON, enforce the official purchase-register template, model all portal section/IMS/amendment states, or prove official parity for every matching edge case. UI labels and marketing must preserve that limitation.

## GSTN purchase-register template compatibility gate

The GSTN Matching Offline Tool manual states that its purchase-register import accepts the template supplied with the Matching Offline Tool download; a purchase register maintained in another format will not import. The manual describes the import as Excel/CSV but does not publish the complete template header/column contract in the manual itself.

Therefore ILS must not claim “GSTN official purchase-register template compatible” from generic CSV aliases or from the matching-parameter list alone. Before implementing a dedicated template adapter, obtain a current, unmodified template from the official GST Portal Matching Offline Tool package and preserve a versioned, synthetic/redacted fixture with its source version/date. Then:
- record exact sheet name(s), header labels, required/optional columns, accepted document-type values, date/amount formats and row limits from the actual workbook;
- validate the workbook/CSV structure without changing user data;
- produce row-specific validation errors and preserve original row provenance;
- test a known-good official template fixture and negative fixtures (missing/renamed/duplicate headers, invalid document type, malformed date/amount, empty and over-limit rows);
- keep the current ILS flexible CSV intake separate from any future official-template adapter.

Until that fixture is available and independently verified, official-template compatibility remains **not verified**. This is an evidence gate, not a claim that ILS currently imports GSTN's proprietary template.
