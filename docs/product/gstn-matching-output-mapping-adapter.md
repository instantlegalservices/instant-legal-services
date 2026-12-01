# GSTN Matching Output Mapping Adapter

## Purpose
An isolated adapter for mapping an observed official result label to one of the ILS comparison categories only when an explicit approved, fixture-backed mapping entry exists.

## Mapping contract
Every mapping entry requires the exact observed official label, one allowed ILS category (`exact_match`, `partial_match`, `probable_match`, `unmatched`) and evidence containing fixture ID, evidence reference, SHA-256, actual tool version, reviewer identity and explicit approval. Registry creation rejects malformed evidence, unsupported categories and normalized duplicate labels. Normalization is limited to trimming, collapsing whitespace and case-insensitive lookup; it does not infer synonyms or aliases.

An unrecognized label is returned as `unknown_official_label`, with no ILS category and mandatory manual review. This is an adapter safety state, not a fifth matching category.

## Mismatch terminology
The word `Mismatch` is captured independently as terminology evidence. It is never promoted to a matching category and is never silently converted into Partial, Unmatched or another result.

## Scope and limitations
This module does not parse CSV files, infer official semantics, generate candidates, compare invoices, or assert GSTN parity. It does not integrate with the comparison engine, existing UI, tool catalogue, database, Supabase or Production. It does not store source rows or echo taxpayer identifiers. Actual official label mappings must remain empty until a redacted genuine Matching Offline Tool output fixture and independent review provide exact evidence.
