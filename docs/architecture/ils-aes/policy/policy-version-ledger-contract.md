# ILS-AES Durable Policy Version Ledger Contract

Status: DESIGN-ONLY TRUSTED CONTROL-PLANE CONTRACT — NOT IMPLEMENTED
Scope: G1 policy integrity and anti-rollback
Related: `trusted-input-adapter.cjs`, `trusted-input-and-approval-verification-adapter-contract.md`, `deterministic-policy-evaluator-prototype-status.md`

This contract defines the minimum properties of a future durable policy-version authority. It does not create a database, service, credential, signing key, migration, runtime, or execution permission. The current `createSyntheticPolicyVersionLedger` remains an in-memory test double and MUST NOT be treated as a durable anchor.

## 1. Security objective and threat model

For each immutable policy ID, the authority must prevent an older or conflicting policy from becoming current after a newer policy has been accepted. The design must tolerate concurrent writers, process restarts, service restarts, retries, partial failures, stale replicas, backup restoration, and attempted storage rollback.

The protected state is a tuple:

`(policy_id, highest_sequence, policy_version, policy_sha256, checkpoint_id, updated_at)`

The sequence is a positive safe integer and strictly increases for each accepted policy transition. The policy digest is SHA-256 over the exact canonical policy payload. A policy ID is never reused for a different policy lineage.

## 2. Trust roots and bootstrap

1. The policy signing trust root and the initial monotonic checkpoint must be provisioned through a separately authenticated, audited administrative ceremony.
2. The bootstrap record must bind policy ID, initial sequence, policy version, policy digest, signing-key ID, checkpoint ID, issuer, creation time, and an independent approval reference.
3. The first trusted sequence floor must not be accepted from task input, model output, environment variables, repository files, or a caller-provided object.
4. The service must retain a verifiable checkpoint outside the mutable ledger's own failure domain. A ledger database snapshot alone is not an anti-rollback anchor.
5. If bootstrap provenance, checkpoint integrity, or the independent witness is unavailable, policy verification returns HOLD.
6. There is no default sequence-zero trust for a known policy ID after initialization. Unknown policy IDs require explicit bootstrap.

## 3. Atomic advance protocol

A production implementation MUST expose one authenticated operation equivalent to:

`advance(policy_id, expected_current_sequence, new_sequence, new_version, new_digest, signed_bundle_digest, idempotency_key)`

The operation MUST run in a durable serializable transaction or equivalent linearizable compare-and-swap primitive:

1. Read the current trusted row and verify its checkpoint/epoch.
2. Require the supplied expected sequence to equal the current sequence.
3. Require `new_sequence > current_sequence`; normal promotion should be exactly `current_sequence + 1` unless an independently approved gap policy is defined.
4. Require the verified signed bundle's policy ID, sequence, version and digest to exactly match the proposed transition.
5. Reject same-sequence changes, lower sequences, reused idempotency keys with different payloads, and any attempt to skip or rewrite history.
6. Atomically write the immutable PREPARED intent and idempotency binding in the ledger. Enforce at most one unresolved PREPARED intent per policy lineage; no successor transition may overtake it. Because the ledger and independent witness are separate failure domains, do not claim a cross-system atomic transaction. Follow the recoverable intent, witness compare-and-advance, and idempotent ledger-finalization protocol in `durable-witness-and-failover-fencing-protocol.md` §4. Witness advancement is not itself policy commit. The ledger current pointer becomes usable only after the exact witness checkpoint is confirmed and the committed transition is atomically finalized in the ledger.
7. Commit only if all integrity checks and audit writes succeed. If any participant is unavailable, abort and return HOLD.
8. Return the committed checkpoint ID and exact resulting tuple. A timeout or unknown commit outcome must be reconciled by idempotency key and authoritative read; it must never blindly retry as a new transition.

Two writers racing from the same expected sequence must not both commit. One may commit; the other must receive a stale-version/CAS conflict and re-read through the trusted authority. It must not silently overwrite the winner.

## 3.1 Independent witness and coordinator fencing

The durable witness, failover epoch, coordinator lease, and commit-time fencing requirements are specified in `durable-witness-and-failover-fencing-protocol.md`. The coordinator fencing epoch is distinct from policy sequence and consensus term, and is scoped to the protected sink/resource authority. A lease binds both the policy checkpoint and the applicable sink/resource epoch. A stale coordinator token must be rejected by the actual mutation sink at its serialization/commit point; a gateway-only pre-check is insufficient. The ledger and witness are not assumed to share a distributed transaction. Any ambiguous or unreconciled state is HOLD.

## 4. Read and use protocol

A policy is usable only after the consumer verifies:
- the signed policy bundle and canonical digest;
- the policy ID, version, sequence and exact digest against the durable authoritative current tuple;
- the checkpoint signature/identity and its freshness;
- the external witness or independently protected checkpoint;
- key purpose, status, validity and revocation freshness;
- the policy audience, environment and effective validity interval.

A cache may only be used if it is bounded by an authenticated checkpoint lease with an explicit maximum age and audience. If the lease expires, witness is unreachable, checkpoint is stale, or current state cannot be established, return HOLD. A cache or read replica must never lower the highest sequence.

A policy decision must bind the verified policy digest, sequence and checkpoint ID. The action gateway must re-check current policy state immediately before any future gated side effect. A previously valid ALLOW result does not authorize use after policy advancement or revocation.

## 5. Backup, restore and disaster recovery

- Restoring a database backup must not restore the trust floor to an earlier sequence.
- Before serving traffic after restore, reconcile the restored ledger against the independent monotonic witness.
- If the restored row is behind the witness, restore the higher authenticated checkpoint and replay append-only transition records with integrity verification; if reconciliation is impossible, HOLD.
- If the database claims a sequence higher than the witness, treat it as an integrity incident; do not auto-accept the higher value.
- The witness must be protected against rollback in a separate administrative/security domain. A second table in the same database is not independent protection.
- Key rotation and policy rollback are distinct: key rotation may change the signing key, but it cannot lower the policy sequence. Emergency policy rollback must be a newly signed, higher-sequence policy whose content intentionally restores earlier behavior, with separate explicit approval and audit trail.

## 6. Concurrency, idempotency and failure semantics

Required properties:
- linearizable compare-and-swap per policy ID;
- durable uniqueness for `(policy_id, sequence)` and idempotency key;
- append-only transition history with tamper-evident chaining or signed checkpoints;
- transactionally coupled current-state and audit writes;
- bounded, explicit retry behavior;
- no success response before durable commit;
- unknown outcomes reconciled before retry;
- no stale-read fallback when the authority is unavailable;
- no fail-open mode and no automatic floor reset.

Stable failure outcomes should include:
- `POLICY_LEDGER_UNAVAILABLE`
- `POLICY_CHECKPOINT_UNTRUSTED`
- `POLICY_WITNESS_UNAVAILABLE`
- `POLICY_ROLLBACK_REJECTED`
- `POLICY_SEQUENCE_CONFLICT`
- `POLICY_CAS_CONFLICT`
- `POLICY_IDEMPOTENCY_CONFLICT`
- `POLICY_HISTORY_INTEGRITY_FAILED`
- `POLICY_STATE_UNKNOWN`

All failure outcomes must prevent policy promotion and gated execution.

## 7. Required adversarial acceptance tests

A future implementation must demonstrate these tests against the real transactional persistence implementation and an independently simulated witness, not only mocks:

1. Two concurrent advances from the same sequence: exactly one commit.
2. Two concurrent identical idempotent retries: one transition, consistent response.
3. Reuse of an idempotency key with a different digest: reject.
4. Same sequence with a different version or digest: reject.
5. Lower sequence after higher sequence: reject.
6. Sequence gap or integer overflow: reject unless explicitly authorized by a versioned rule.
7. Process crash before commit: no partial current row or history record.
8. Process crash after commit but before response: reconcile by idempotency key, no duplicate transition.
9. Audit append failure: transaction aborts.
10. Checkpoint signing/witness failure: transaction aborts or state remains unusable.
11. Stale read replica: cannot authorize a lower sequence.
12. Expired checkpoint lease: HOLD.
13. Witness outage: HOLD, never stale-cache fallback.
14. Restore an older backup: witness detects rollback and blocks service.
15. Tamper with transition history: integrity verification fails closed.
16. Attempt to rewrite or delete a committed transition: reject and alert.
17. Key rotation with unchanged policy sequence: policy sequence does not decrease or reset.
18. Emergency content rollback: requires a higher sequence and separate approval.
19. Policy ID collision or attempted lineage reuse: reject.
20. Unknown commit outcome: reconciliation prevents double advance.
21. Policy advances between evaluation and action: action gateway rejects stale decision.
22. Clock skew or stale revocation data: HOLD.

Acceptance evidence must include exact source revision, database isolation/transaction configuration, migration review, concurrency traces, crash-injection evidence, witness failure evidence, and independent security review. Unit tests or a process-local map are insufficient.

## 8. Separation of responsibilities

- Policy signer: signs immutable policy bundles; cannot directly mutate the durable current pointer.
- Policy registry/ledger: validates and atomically records transitions; cannot mint signing keys.
- Independent witness: anchors monotonic checkpoints; cannot alter policy content.
- Evaluator: consumes a verified snapshot and produces a deterministic decision; cannot advance policy state.
- Action gateway: revalidates policy checkpoint and task/approval scope before any future side effect.
- Security reviewer: approves bootstrap, key lifecycle and emergency rollback under a separately authenticated process.

No component may infer authority from a caller-supplied sequence, a signed bundle alone, an ALLOW object, or a repository commit.

## 9. Implementation gate

This document is design-only. Before any durable implementation:
1. Obtain independent security architecture review of this contract and threat model.
2. Select and justify a storage technology with documented serializable/linearizable semantics.
3. Define independent checkpoint witness, trust-root bootstrap, recovery and key custody.
4. Define migration, rollback and disaster-recovery procedures without touching current ILS production systems.
5. Implement in a separate isolated synthetic harness with no production credentials or network routes.
6. Run the adversarial acceptance tests and independent review on an exact immutable revision.
7. Obtain explicit human authorization for a separately scoped deployment proposal.

Until then, no durable store, migration, network service, runtime activation, repository write gateway, TEST/Production integration, or autonomous execution is authorized.