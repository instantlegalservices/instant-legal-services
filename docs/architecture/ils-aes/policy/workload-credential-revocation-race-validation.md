# Workload Credential Revocation and Expiry Race Validation

Status: DISPOSABLE POSTGRESQL CONCURRENCY HARNESS — NOT PRODUCTION EVIDENCE

## Three deterministic lock-order scenarios

`workload-credential-revocation-race-smoke.sh` opens independent PostgreSQL sessions and observes `pg_stat_activity` lock waits rather than relying only on sleeps or final row counts.

1. **Consume first, revoke second.** Session A consumes a JTI and holds the transaction/key-row lock. Session B attempts revocation and must be observed waiting on a database lock. After A commits, B must revoke and advance generation exactly once. Expected serialized order: CONSUMED then REVOKED.
2. **Revoke first, consume second.** Session A revokes and holds the transaction open. Session B attempts to consume a credential at the old generation and must be observed waiting. After revocation commits, B must return `DENY_KEY_STALE_OR_INACTIVE`; no JTI row may be inserted.
3. **Credential expires while waiting.** Session A locks the key row. Session B invokes consumption with a credential expiry one second in the future and must wait. After the lock is released, B must reject the expired credential and leave no JTI row.

The harness verifies the exact resulting JTI counts and key generations. It runs only against the disposable PostgreSQL service in CI.

## Defect found and corrected

The first implementation sampled `clock_timestamp()` before acquiring the key-row `FOR UPDATE` lock. A credential could therefore expire during a long lock wait but still pass the expiry comparison using the stale pre-wait timestamp.

The implementation now samples time **after** acquiring the key-row lock and confirming the key exists. A static regression test pins this ordering, and scenario 3 exercises the wait/expiry race against PostgreSQL.

## What this proves and what it does not

It tests PostgreSQL row-lock serialization for the reference functions in one disposable database instance. It does not prove distributed identity-provider revocation, connection-pool cancellation semantics, failover/restore continuity, cross-region replication, authenticated adapter identity, signature verification inside SQL, or atomic fencing at an external side-effect sink. It does not close G1-B1/B2/B6.

No production database, Supabase migration, RLS policy, app grant, secret, runtime, provider, or UPI/payment path is changed.
