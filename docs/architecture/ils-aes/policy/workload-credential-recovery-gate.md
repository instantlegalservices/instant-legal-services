# Workload Credential Recovery Gate — Synthetic Structural Prototype

Status: SYNTHETIC FAIL-CLOSED COMPARISON ONLY — NOT DURABLE, NOT AUTHENTICATED, NOT DEPLOYED

## Purpose

This prototype adds a narrow recovery admission check for the workload key/replay state represented by a restored snapshot and a separately supplied witness snapshot. It is deliberately read-only: it does not repair, advance, overwrite, or authorize either state.

The comparison tuple is:

`(issuer_id, key_id, key_generation, key_status, revocation_epoch, jti_sequence, jti_head_hash)`

A structural match returns `READY_FOR_SEPARATE_VALIDATION`, not `ALLOW`, not a production-ready state, and not permission to serve traffic. All mismatches or unavailable inputs return `HOLD`.

## Fail-closed rules exercised

- Restored key generation or revocation epoch behind the witness: HOLD.
- Restored key state ahead of the witness: HOLD as an integrity conflict.
- Key status disagreement at the same generation: HOLD.
- Restored JTI sequence behind or ahead of the witness: HOLD.
- Same JTI sequence with a different ledger head hash: HOLD.
- Issuer/key substitution, malformed fields, accessor-backed values or Proxy inputs: HOLD.
- Witness unavailable: HOLD.

The gate intentionally does not attempt to reconstruct missing JTI rows from a hash. A hash proves neither the contents nor availability of the missing replay events. Recovery from a lagging backup requires an independently authenticated, complete event archive and an independently protected witness, followed by a separately reviewed replay procedure. If those are unavailable, the system stays isolated.

## Test coverage

`workload-credential-recovery-gate.test.cjs` covers matching floors, witness outage, pre-revocation backup, key-state rollback/ahead conflict, status conflict, JTI rollback/ahead conflict, same-sequence hash conflict, cross-issuer/key substitution, malformed snapshots, accessor/Proxy rejection and invalid options.

The test is a deterministic structural unit test. It is not a database restore drill, process-kill test, replication test, independent witness test, cryptographic verification, or proof of durable replay protection.

## Critical trust boundary

The module receives both snapshots as arguments. It does not authenticate the witness, verify signatures, establish witness independence, check a trusted clock, query PostgreSQL, inspect WAL/LSN, validate backup manifests, prove archive completeness, fence a primary, or couple a decision to a database commit. A caller cannot treat the returned result as authorization evidence.

The existing disposable PostgreSQL CI remains a single instance. Passing this prototype does not prove continuity across backup restore, crash, replica promotion, failover, regions or administrative failure domains.

## Required next evidence

Before this gate can be promoted beyond synthetic structural testing, a separately authorized design must define:
1. authenticated witness and archive identities, trust-root bootstrap and key custody;
2. independently protected monotonic key/revocation and JTI-event floors;
3. event-chain format, retention, completeness proofs and recovery replay semantics;
4. exact storage consistency, failover acknowledgement and stale-primary fencing semantics;
5. quarantine-first restore and commit-time enforcement;
6. real multi-process crash, backup-restore, lagging-replica and failover fault injection;
7. independent security review and exact-revision reproducible evidence.

No provider, service, migration, credential, secret, Supabase/Production resource, runtime route or UPI/payment path is selected or changed by this prototype. G1-B1/B2/B6 remain OPEN / HOLD.
