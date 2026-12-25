# ILS-AES Durable Credential Replay and Key Revocation Reference

Status: REFERENCE SQL + DISPOSABLE CI TESTS ONLY — NOT A SUPABASE MIGRATION, NOT DEPLOYED

## Scope

This addition provides a PostgreSQL reference boundary for one-time workload credential IDs (JTI) and key revocation ordering. It is deliberately separate from the existing queue reference schema:

- `workload_keys` stores issuer/key identity, fixed algorithm and purpose, status, per-key generation, a public-key fingerprint, validity window and revocation timestamp. It does not store private key material.
- `workload_credential_jti` has a unique `(issuer_id, jti)` key and stores only a SHA-256 credential digest, key identity/generation, expiry and consumption time. It never stores the bearer credential or signature.
- `consume_workload_credential_jti` locks the exact key row `FOR UPDATE`, checks current status/generation/validity, then atomically inserts the JTI. First use returns `CONSUMED`; exact repeat returns `DENY_REPLAY`; reuse of the same JTI with a different credential digest or key binding returns `DENY_JTI_COLLISION`.
- `revoke_workload_key` takes the same key-row lock, checks the expected generation, changes status to revoked and increments generation exactly once. A stale repeated revocation is rejected.

## Monotonic lifecycle and append-only reference guards

The disposable reference now adds database triggers that provide defense in depth against accidental privileged mutations:

- key issuer/key identity, algorithm, purpose, public-key fingerprint and validity bounds cannot be rewritten in place;
- an active key can move only to a terminal status with exactly one generation advance;
- revoked/retired keys cannot be reactivated or have their terminal generation/revocation timestamp rewritten;
- consumed JTI rows reject UPDATE, DELETE and TRUNCATE. Any retention/archive design must be separately reviewed and preserve independently verifiable replay history.

The PostgreSQL smoke test attempts key reactivation and JTI update/delete/truncate and expects all four operations to be rejected.

These triggers are not a security boundary against a database owner or superuser: privileged operators may disable/bypass triggers, and an older backup still rolls back the state. They do not replace the authenticated independent witness, complete event archive, restore quarantine or commit-time fencing. No production grants or deployment are added.

## Revocation-versus-consumption ordering

Both operations lock the same issuer/key row in the same database. Under PostgreSQL row-lock serialization:
- if consumption obtains the lock first, the JTI is consumed and commits before revocation can commit; that use is ordered before revocation;
- if revocation obtains the lock first, it changes status and generation; the later consumer sees the revoked/stale row and is denied;
- concurrent attempts cannot both act on an obsolete active generation after the revocation transaction commits.

This is a reference transaction-ordering property, not a claim about a distributed identity provider or an external side-effect sink. Production use must prove the same lock/transaction semantics on its actual database, including isolation, failover, restore and connection-pool behavior.

## Important trust boundary

The SQL receives issuer, key ID, generation, JTI, digest and expiry as parameters. It does **not** verify Ed25519 signatures or authenticate the caller. Those values remain untrusted until a separately authenticated adapter verifies the signature and binds the database call to its own identity. The reference functions are SECURITY INVOKER, RLS is enabled without policies, and PUBLIC privileges are revoked. No application grants are issued.

The public-key fingerprint is an identity/reference value, not a verification key. The authoritative public key, trust-root bootstrap, registry transport, authenticated adapter-to-database channel and database principal binding remain future work.

## Replay retention and recovery

The unique JTI row must remain until after credential expiry plus the maximum accepted clock-skew and recovery window. Deleting entries earlier can re-enable replay. This reference intentionally supplies no cleanup function or automatic deletion policy. A production retention design must define bounded credential lifetime, skew, backup/restore behavior, replay-ledger continuity and a fail-closed response if the ledger is unavailable.

A database restore that rolls the JTI ledger or key generation backward can re-enable revoked credentials or replayed JTIs. Production acceptance therefore requires monotonic generation and replay-state continuity across backup restore and failover; this disposable SQL test does not prove that property.

## Verification

- `workload-credential-replay-revocation-smoke.sql` exercises first consumption, exact replay denial, JTI collision denial, successful generation-advancing revocation, post-revocation denial and stale revocation retry.
- `workload-credential-replay-revocation-reference.test.cjs` pins lock-before-consume ordering, unique JTI constraints, digest-only storage, generation advancement and default-deny privilege boundaries.
- CI applies this reference SQL only to a disposable PostgreSQL service.

G1-B1/B2/B6 remain OPEN / HOLD. No provider, issuer, trust root, key custody, production runtime, Supabase migration, RLS policy, app grant, secret, UPI/payment path or external tool execution is selected or enabled.
