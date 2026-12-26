# ILS-AES Credential Acceptance Boundary Model

Status: PURE STRUCTURAL MODEL — NOT AN AUTHORIZATION ADAPTER

## Purpose

This model joins the offline Ed25519 verifier's process-local branded result to a separately returned replay-ledger record. It checks that a first-consumption response is bound to the exact verified issuer, key ID, key generation, JTI, credential digest and expiry.

A matching result is named `CANDIDATE_FOR_AUTHENTICATED_COMMIT_ADAPTER`, never ALLOW or AUTHORIZED. The ledger response is caller-supplied and unauthenticated in this model. Structural equality cannot prove that PostgreSQL returned the record, that the caller has an authenticated database identity, or that the ledger is durable and rollback-resistant.

## Fail-closed outcomes

- No process-local verifier brand: HOLD.
- Malformed, proxy, accessor, unknown or extra ledger fields: HOLD.
- Replay or JTI collision: HOLD with explicit reason.
- Missing, unavailable, stale-key or non-consumed ledger outcome: HOLD.
- Any issuer/key/generation/JTI/digest/expiry/consumption-time mismatch: HOLD.
- Exact structural match to CONSUMED: candidate for a separately authenticated commit adapter only.

## Tests

The companion test covers first consumption, forged/cross-process verifier result, replay, JTI collision, unavailable and non-consumed ledger responses, every binding dimension, malformed time, Proxy/accessor rejection and extra fields.

## What remains open

This does not authenticate the ledger response, calculate or verify a signed ledger receipt, establish a trusted clock, persist or atomically consume a JTI, bind the database principal to a workload identity, serialize revocation with an external operation, or fence a side-effect sink. The existing SQL remains disposable reference-only. No runtime path imports this model; no provider, production database, Supabase migration, grant, secret, tool execution or UPI/payment flow is enabled. G1-B1/B2/B6 remain OPEN / HOLD.
