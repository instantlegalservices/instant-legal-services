# GSTN Matching Output CSV Parser

## Purpose
An isolated, bounded CSV transport parser for redacted/synthetic matching-output fixtures. It is not a GSTN-specific semantic schema implementation.

## Safety and parsing contract
- Accepts text only; caller supplies a provenance manifest with source kind `gstn_matching_output_csv`, fixture ID, SHA-256 and observed tool version.
- Handles UTF-8 BOM, comma/semicolon/tab delimiters, quoted cells, escaped quotes, CRLF/LF and embedded newlines.
- Delimiter detection rejects ambiguous or undetectable input rather than guessing.
- Rejects malformed quoting, inconsistent row widths, blank/duplicate headers, duplicate data rows and configured byte/row/column/field limits.
- Retains every header and unknown column. Optional result-label and Mismatch terminology columns are extracted only when explicitly named by caller configuration.
- Parser errors expose stable error codes and row number only; they do not echo cell values.
- `Mismatch` remains a separate terminology field. No official label-to-ILS category mapping or matching classification is performed.

## Evidence and limitations
This parser does not calculate or independently verify the supplied SHA-256; it binds output to the preflight provenance object. The caller must supply the actual preflight verification result. Synthetic regression fixtures do not prove official GSTN schema compatibility. Do not populate production schemas, map official labels, claim parity, or integrate with live tools until a genuine redacted official CSV fixture and independent review exist.

## Non-impact scope
No existing UI, tool catalogue, comparison engine wiring, Supabase, database, Production, pricing, payment, customer data persistence or deployment changes.
