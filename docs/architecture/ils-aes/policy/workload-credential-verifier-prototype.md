# ILS-AES Workload Credential Verifier Prototype

Status: SYNTHETIC CRYPTOGRAPHIC TEST PRIMITIVE — NOT A TRUST AUTHORITY, NOT DEPLOYED

## What is implemented

`workload-credential-verifier-prototype.cjs` implements an offline Ed25519 verification primitive for a narrowly defined workload credential envelope. It:
- accepts one exact envelope shape and one exact claim set; key IDs and JTIs must be bounded (1–128 character) ASCII tokens using letters, digits, dot, underscore, colon or hyphen;
- rejects duplicate JSON keys, unknown fields, malformed encodings and oversized input;
- fixes the signature algorithm to Ed25519 and domain-separates signed bytes with `ILS-AES-WORKLOAD-CREDENTIAL-V1`, binding the envelope `key_id` and complete payload into the signature;
- binds issuer, exact workload subject, audience and environment to explicit verifier context;
- enforces strict UTC issued-at, not-before and expiry checks, including a five-minute maximum credential lifetime;
- checks key purpose, algorithm, status, activation/expiry and exact monotonic key-status generation in the supplied registry; credential issuance and expiry must both fall within the signing key's validity window;
- verifies a 64-byte Ed25519 signature and returns an opaque process-local branded result;
- returns HOLD for malformed, stale, revoked, unavailable or contradictory evidence.

The synthetic signer helper exists only to create ephemeral test fixtures. Tests generate a fresh Ed25519 keypair in memory; no private key is committed or persisted.

## Credential envelope

The exact outer envelope fields are `key_id`, `algorithm`, `payload`, `signature`. Payload fields are `issuer`, `subject`, `audience`, `environment`, `issued_at`, `not_before`, `expires_at`, `jti`, and `key_generation`. No optional or unknown claims are accepted by this prototype.

The key registry fixture entry binds Ed25519, purpose `ils-aes-workload-authentication`, active status, generation, public key and key validity window. The verifier requires the credential's key generation to equal the current supplied registry generation.

## Test coverage

`workload-credential-verifier-prototype.test.cjs` covers valid signature verification; forged result objects; signed-claim tampering; issuer/audience/environment mismatch; expired, future-issued, not-yet-valid, inverted and overlong credentials; unknown, revoked, stale-generation, wrong-purpose, expired and wrong-algorithm keys; credentials issued before key activation or expiring after key expiry; algorithm confusion; malformed base64url; RSA key substitution; key-ID alias substitution (the key identifier is part of the signed bytes); duplicate JSON keys; unknown envelope/claim fields; malformed context/registry; invalid, whitespace-bearing, path-like and overlong key-ID/JTI tokens; oversized input; and invalid signer inputs. Additional adversarial cases verify that Proxy traps and accessor getters on verifier context/registry inputs are not invoked, and that non-plain prototypes or hidden registry properties fail closed.

## Replay acceptance boundary model

The separate `workload-credential-replay-acceptance-model.cjs` is a pure structural classifier. It accepts only a process-local branded verifier result and an exact receipt shape binding issuer, JTI, key ID, key generation, SHA-256 digest of the domain-separated signed bytes plus signature, a positive ledger sequence, and the exact operation ID plus a SHA-256 digest derived inside the classifier from the supplied canonical JSON operation descriptor. A receipt for one operation cannot be structurally reused for a different operation; malformed operation descriptors HOLD. The descriptor itself remains caller-supplied and unauthenticated. A matching `CONSUMED` receipt returns only `READY_FOR_SEPARATE_COMMIT_FENCE`; a matching `DENY_REPLAY` receipt returns DENY. Missing, malformed, unknown-status or mismatched receipts return HOLD.

This is **not durable replay protection**: the receipt is caller-supplied and unauthenticated, and the classifier does not query, write, lock or authenticate a ledger. It does not prove uniqueness, atomic consumption, freshness, independent witness agreement or transaction coupling. The result must never be treated as permission to execute an operation. An authoritative adapter still needs authenticated ledger evidence, atomic unique JTI consumption and commit-time identity/key/membership revalidation plus sink fencing. The offline tests exercise only this structural boundary.

## Critical limitations

This primitive does **not** establish that its context, clock, registry or public-key bytes are authoritative. The key registry is supplied by the caller; no provider discovery, trust-root bootstrap, authenticated registry transport, key custody, monotonic generation persistence, revocation serialization, failover/restore continuity, durable JTI replay ledger, workload registration, tenant membership, database identity binding or sink commit fencing exists. A key can be revoked immediately after this function returns; the function cannot serialize that revocation with a later authorization or side effect.

The opaque WeakSet marker is process-local and cannot be used across process boundaries. The replay classifier's structurally matched result is also non-authoritative and is not an authorization token. The helper's generated signatures are test-only. A production adapter must obtain verifier context and registry from independently authenticated authorities and must revalidate key/workload/membership generations at the authoritative operation boundary.

No provider is selected. No Supabase schema, RLS policy, application grant, migration, secret, runtime, production resource, UPI/payment flow or tool execution is changed. G1-B1/B2/B6 remain OPEN / HOLD.
