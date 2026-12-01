# GSTN Exception Intelligence & Root Cause Analysis

## Purpose
Fixture-scoped, evidence-bound prioritisation and aggregation of exception observations already produced by upstream review. Exception codes and their meanings are supplied by the caller; this engine does not invent GSTN root causes.

## Inputs
- Verified fixture provenance: source kind, fixture ID, SHA-256, tool version and return period.
- Semantic review consensus status.
- Row-level exception code, severity, confidence, evidence reference/hash and matching fixture provenance.
- Optional reviewer playbook entries with a documented action and evidence reference.

## Outputs
- Aggregated exception counts by caller-defined code.
- Deterministic urgent/review/routine prioritisation based on supplied severity and confidence.
- Confidence bands, separate Mismatch terminology counts and row-number-only manual review queue.
- Caller-supplied guidance availability; missing playbook entries remain manual review.

## Guardrails
- Requires a semantic review consensus record; synthetic-only evidence is insufficient.
- Does not calculate tax, decide invoice eligibility, infer official GSTN semantics, generate legal/tax advice or claim GSTN parity.
- Does not echo raw evidence references, CSV values or taxpayer identifiers.
- Severity and confidence are inputs, not independently verified facts.
- No upstream data is persisted or transmitted.

## Scope
Isolated utility, tests and documentation only. No UI, live mapping activation, comparison engine wiring, Supabase, database, Production, pricing, payments or deployment changes.
