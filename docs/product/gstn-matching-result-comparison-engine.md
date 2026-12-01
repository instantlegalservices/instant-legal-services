# GSTN Matching Result Comparison Engine

## Scope
An isolated local comparison module for an already selected pair of normalized purchase documents. It emits ILS candidate classifications: exact, partial, probable, and unmatched. These are ILS classifications only; they are not asserted to reproduce the official GSTN Matching Offline Tool result labels or semantics.

## Classification contract
- `exact_match`: supplier GSTIN, document number, type and date agree, and taxable value plus each tax head are within configured tolerances.
- `partial_match`: core identity and document date/type agree, but taxable value or one or more tax heads differ.
- `probable_match`: supplier GSTIN and document number agree, but document type or date conflicts; manual confirmation is mandatory.
- `unmatched`: a one-sided record is explicitly classified with a reason. No candidate generation or automatic pairing is performed here.
- If identity is insufficient, evidence is incomplete, or candidates are ambiguous, no category is forced; the engine returns a separate manual-review state.

## Tax and review handling
IGST, CGST, SGST and cess differences are returned independently. Consolidated tax is derived from all four heads. Missing tax heads remain unknown and block comparison; they are never silently treated as zero. Negative credit-note values are preserved. A source-reported total that conflicts with its tax-head sum is surfaced as a manual-review exception and is not substituted for the derived amount.

Manual-review exceptions are separate from the four comparison categories. Tolerances default to zero and caller-supplied per-head/taxable/reported-total tolerances are bounded from 0 through 10.

## Safety boundary
No CSV parsing, output label mapping, candidate discovery, automatic pairing, ITC eligibility decision, taxpayer-data persistence, UI/runtime integration, Supabase, database, Production, pricing, payment or deployment changes. Synthetic tests prove implementation behavior only. Real redacted official Matching Offline Tool output fixtures and independent semantic review are still required before claiming GSTN parity or mapping official result labels.
