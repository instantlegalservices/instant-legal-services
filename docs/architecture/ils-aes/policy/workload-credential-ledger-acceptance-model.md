# ILS-AES Workload Credential Ledger Acceptance Model

Status: PURE STRUCTURAL MODEL — NOT A DURABLE LEDGER ADAPTER OR AUTHORIZATION

## Purpose

This model defines the hand-off between the offline Ed25519 verifier prototype and a future durable JTI-consumption adapter. It now accepts only the exact process-local result branded by the verifier's private WeakSet; copying or reconstructing the visible result fields does not satisfy that check. The verifier computes a SHA-256 digest from the accepted signed envelope components, and the ledger receipt must bind to that digest together with issuer, JTI, key ID and key generation.

## Decision behaviour

- Missing, malformed, unknown or contradictory evidence returns HOLD.
- REPLAY returns DENY_REPLAY; KEY_STALE returns DENY_KEY_STALE.
- UNAVAILABLE, JTI_COLLISION and unknown outcomes remain HOLD.
- A structurally matching CONSUMED receipt produces only CANDIDATE_FOR_AUTHENTICATED_RECEIPT_AND_COMMIT_FENCE_VALIDATION.
- The candidate is not ALLOW, authorization, proof of persistence, or permission to perform a side effect.

## Security boundary

The verifier WeakSet brand is process-local and cannot cross process boundaries. The ledger receipt remains caller-supplied data: this model does not verify a receipt signature, authenticate the ledger, prove atomic insertion, establish durability, detect rollback across restore/failover, or prove ledger independence. A structurally matching fabricated receipt can still pass this model if it is supplied alongside the genuine in-process verifier result. Therefore the result remains a candidate only.

The digest is computed by the verifier from the signed domain-separated payload bytes and signature. This is a stable binding for this prototype, not a substitute for a separately specified production canonicalization and transport contract. The model does not itself call a database or prove JTI consumption.

Before any real operation, a production adapter still needs independently authenticated ledger identity and receipt verification, durable uniqueness on (issuer, JTI), monotonic ledger epoch/sequence, anti-rollback recovery, revocation serialization, and commit-time sink fencing. The existing disposable PostgreSQL reference is not a production adapter and does not close these gaps.

## Tests

Tests cover genuine verifier-branded result acceptance, rejection of copied/forged result objects, receipt binding mismatches, replay, stale key, unavailable ledger, JTI collision, unknown outcomes, invalid ledger positions, malformed and hostile inputs, proxy/accessor rejection, immutability and deterministic repeated evaluation.

No database, Supabase schema, RLS policy, application grant, secret, runtime, provider, production resource, UPI/payment flow or tool-execution path is changed.
