# ILS-AES Workload Credential Ledger Acceptance Model

Status: PURE STRUCTURAL MODEL — NOT A DURABLE LEDGER ADAPTER OR AUTHORIZATION

## Purpose

This model defines the narrow hand-off contract between the offline Ed25519 verifier prototype and a future durable JTI-consumption adapter. It prevents a locally verified credential from being treated as consumed merely because its JTI exists in a request, and requires a returned ledger receipt to bind the issuer, JTI, credential digest, key ID and key generation.

## Decision behaviour

- Missing, malformed, unknown or contradictory evidence returns HOLD.
- A ledger outcome of REPLAY returns DENY_REPLAY.
- KEY_STALE returns DENY_KEY_STALE.
- UNAVAILABLE, JTI_COLLISION and unknown outcomes remain HOLD.
- Only a structurally matching CONSUMED receipt produces CANDIDATE_FOR_AUTHENTICATED_RECEIPT_AND_COMMIT_FENCE_VALIDATION.
- The candidate is not ALLOW, authorization, proof of persistence, or permission to perform a side effect.

The The verifier prototype now emits a SHA-256 credential digest over its domain-separated signed bytes and signature. The model binds the receipt to that digest. The digest is a content identifier, not an authenticated ledger receipt; this model does not authenticate the ledger or prove durable consumption.

## Security boundary

All receipt fields are caller-supplied data. The model does not verify a receipt signature, authenticate the ledger, prove atomic insertion, establish durability, detect rollback across restore/failover, or prove ledger independence. A malicious or compromised caller can fabricate a structurally matching receipt. The process-local verifier brand is also not carried across process boundaries; this model checks only the documented result shape and marker string, not the verifier's WeakSet membership.

Before any real operation, a production adapter still needs independently authenticated ledger identity and receipt verification, durable uniqueness on (issuer, JTI), exact digest binding, monotonic ledger epoch/sequence, anti-rollback recovery, revocation serialization, and commit-time sink fencing. The existing disposable PostgreSQL reference is not a production adapter and does not close these gaps.

## Tests

The test suite covers the matching candidate path, replay, stale key, unavailable ledger, JTI collision, unknown outcomes, every binding mismatch, invalid ledger positions, malformed and hostile inputs, proxy/accessor rejection, immutability and deterministic repeated evaluation.

No database, Supabase schema, RLS policy, application grant, secret, runtime, provider, production resource, UPI/payment flow or tool-execution path is changed.
