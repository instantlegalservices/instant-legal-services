# GSTN Matching Output Semantic Review Gate

## Purpose
A controlled review-evidence gate for human semantic assessment of observed result labels in one fixture. It does not decide what GSTN labels mean and does not infer official mappings.

## Required evidence
- Fixture source kind, fixture ID, SHA-256, observed tool version and return period.
- A bounded sample with row number, redacted row reference, row SHA-256 and observed label.
- At least two distinct reviewers, each explicitly attesting independence and no conflict.
- Per-label category decision, written rationale, evidence reference/hash, fixture provenance and complete sample-row coverage.

## Decision behavior
- Missing, invalid or inconsistent evidence blocks the review.
- Category disagreement blocks all mapping candidates and identifies affected labels using non-reversible short label keys.
- Consensus produces candidate mappings only; activation still requires manual independent sign-off.
- Only the four pre-existing ILS comparison categories are accepted. `Mismatch` is not added as a category.
- The tool does not return taxpayer identifiers, raw source row references or CSV cell values.

## Important limitations
No official GSTN label names or category meanings are pre-populated. Synthetic tests validate the review workflow, not GSTN semantics. This gate cannot certify official behavior or parity. A genuine redacted GSTN fixture, official documentation, qualified independent reviewers and manual sign-off remain mandatory.

## Non-impact scope
No UI, comparison engine, live mapping registry, Supabase, database, Production, pricing, payments, persistence or deployment changes.
