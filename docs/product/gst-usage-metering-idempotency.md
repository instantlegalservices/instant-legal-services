# GST Tool Usage Metering — Idempotency Contract

## Lifecycle
1. The trusted server authenticates the actor and obtains the approved entitlement/pricing decision.
2. Before execution, reserve one use with an idempotency key, request fingerprint, unique reservation ID and entitlement period.
3. After tool execution, settle as succeeded (consume one use) or failed (consume none).
4. Identical retries replay the prior reservation/settlement; reusing a key with a different fingerprint is rejected.

## Mandatory production controls
This repository module is a pure state-transition contract over caller-provided ledger data. It is not a database ledger and cannot provide cross-process atomicity. Production must implement the same transitions in a server-side database transaction or atomic RPC with unique constraints on idempotency key and reservation ID, row locking/serializable semantics, authenticated actor binding, trusted payment verification, immutable audit events, timeout/recovery for abandoned reservations, and rate limits. Never accept ledger, identity, authorization or payment state from the browser.

## Charging semantics
A successful settled execution consumes one use. Failed execution consumes none. A reservation alone does not consume a use. Paid execution requires server-side verified payment before reservation/authorization. This module does not process refunds, partial execution, subscription renewals or chargebacks.

## Scope
Pure Node.js lifecycle contract, regression tests and CI only. No Supabase, database, payment gateway, UI, production pricing or deployment changes.
