# GST Tool Usage Entitlement Policy

## Product rule
- Only a verified, approved, onboarded professional with a professional ID can receive free uses.
- The free quota is supplied as configuration; default product intent is 50 uses.
- Public users are paid from the first use.
- Approved professionals beyond their configured free quota receive a paid-use quote.
- The entitlement period identifier and quota are supplied by the billing/contract layer; this module invents no monthly or calendar reset.

## Security and payment boundary
This module creates a quote only. It does not authenticate users, verify onboarding records, reserve/decrement usage, process payment, verify payment callbacks or authorize tool execution. A production server must authenticate the principal, read entitlement state from trusted storage, reserve usage atomically with an idempotency key, verify payment server-side where due, and only then authorize execution. Never trust client-supplied principal, counters or payment state.

## Pricing
Per-use INR amount is injected by trusted pricing configuration in paise. No price is hardcoded by this policy module.

## Scope
Pure Node.js policy evaluator, tests, documentation and CI only. No UI, Supabase, database, payment gateway, pricing changes, Production or deployment.
