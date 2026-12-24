# ILS-AES Durable Witness and Failover Fencing Protocol

Status: DESIGN-ONLY SECURITY PROTOCOL — NOT IMPLEMENTED
Scope: G1 policy anti-rollback, split-brain exclusion and commit-time fencing
Related: `policy-version-ledger-contract.md`

## 1. Non-negotiable boundary

This protocol defines a future implementation contract. It does not select a vendor, create a database, witness service, credential, key, migration, network route, runtime, or permission to execute actions. The current Node.js witness remains process-local simulation. A second table, replica, or backup in the same rollback domain is not an independent witness.

The design must not claim atomicity across two systems unless a concrete implementation proves it. A coordinator's in-memory generation, a signed token without durable replay state, a repository commit, or a cached ALLOW result is never a fencing authority.

## 2. Authorities and failure domains

- **Policy ledger:** durable authoritative transition intent and append-only transition history. It cannot mint signing keys or lower the witness floor.
- **Monotonic witness:** independently administered, linearizable compare-and-advance authority. It stores the highest witnessed checkpoint tuple and the fencing epoch. A witness advance is not, by itself, a policy-ledger commit. It cannot alter policy content.
- **Commit sink:** every protected mutation target. It validates the current fencing epoch at the mutation's actual serialization/commit point, not only at request admission.
- **Coordinator:** untrusted orchestration. It may propose transitions but cannot grant itself a higher epoch.
- **Recovery controller:** reconciles durable intent, witness state and ledger state. It cannot bypass a HOLD or invent missing history.
- **Security administrators:** separately authenticated bootstrap, witness key custody, recovery and emergency procedures.

The witness must have an independent anti-rollback mechanism and administrative boundary. If its own storage can be restored to an older state without external detection, it is not a rollback-resistant witness.

## 3. Checkpoint and epoch tuple

For each immutable policy lineage, the witness maintains:

`(policy_id, sequence, policy_digest, checkpoint_id, checkpoint_hash, transition_id, witness_record_state)`

The witness checkpoint record must not overload policy commit status: its record state describes witness-side processing (for example, ADVANCED_PENDING_LEDGER or RECONCILED), not whether the ledger has made the policy current. The policy-ledger commit state remains authoritative for policy usability.

- `sequence` increases for each policy transition.
- The coordinator fencing epoch is a separate monotonic counter scoped to the protected resource/sink authority (or a documented narrower scope that covers every mutation target). It is not embedded as though it were a per-policy sequence. A lease binds both the exact policy checkpoint and the applicable sink/resource epoch.
- `checkpoint_hash` binds the canonical checkpoint, previous checkpoint hash and transition-intent digest.
- Policy sequence, coordinator fencing epoch and consensus term are distinct monotonic dimensions. Key rotation does not reset any of them.
- The witness accepts only authenticated, domain-separated requests with exact policy scope and expected prior tuple.
- Integer overflow, unknown lineage, missing predecessor, stale epoch, ambiguous outcome or unavailable witness means HOLD.

## 4. Safe transition protocol across ledger and witness

Do not assume a distributed transaction between the ledger and witness. Use a recoverable intent protocol:

1. Validate the signed policy bundle, canonical digest, policy lineage, expected current tuple, idempotency key and authorization.
2. In one serializable ledger transaction, write an immutable `PREPARED` intent with a unique transition ID, exact proposed tuple, previous checkpoint hash, request digest and idempotency binding. Do not expose the new policy as current. Enforce at most one unresolved PREPARED intent per policy lineage; a second transition must not be prepared while an earlier intent is unresolved.
3. Ask the witness to compare-and-advance from the exact expected checkpoint to a checkpoint binding the prepared intent digest. The witness operation is idempotent by transition ID and request digest. A different digest under the same ID is rejected. This is a witness advancement, not yet a usable policy commit.
4. Only after the witness confirms the exact checkpoint, finalize the ledger transaction: append the committed transition, update current policy pointer and record the witness checkpoint reference atomically. The ledger's committed transition is the policy-commit linearization point; it may occur only after the matching witness advance is confirmed.
5. Policy reads and action use accept only a tuple whose ledger committed record and witness checkpoint match exactly. A PREPARED intent is never usable.
6. If the witness advanced but the ledger finalization did not complete, recovery verifies the immutable PREPARED intent against the witness and completes finalization idempotently. It must not issue a second policy advance. Until that intent is finalized or moved to an independently reviewed terminal recovery state, the policy lineage is blocked from preparing or advancing any successor transition.
7. If the ledger is missing the matching intent, the witness checkpoint is unknown, or hashes/lineage disagree, enter HOLD and require audited recovery from independently retained evidence. Never reconstruct policy content from caller input.
8. If the ledger prepared an intent but the witness did not advance, recovery may safely retry the same witness operation with the same transition ID and digest. It must not change the intent payload. No later transition may overtake this intent.
9. An unknown network outcome is reconciled by transition ID against the authoritative witness and ledger before any retry. No blind retry with a new ID. If either authority cannot prove whether the advance occurred, keep the lineage blocked and HOLD.

This ordering intentionally prefers an unavailable policy over a split-brain or rollback acceptance. It does not guarantee availability during a partition.

## 5. Coordinator lease and fencing protocol

1. A coordinator requests leadership for a declared protected resource/sink scope from the witness using authenticated identity and the exact expected current epoch. The epoch namespace and scope must be stable across all coordinator instances that can reach that sink.
2. The witness atomically increments the epoch and issues a short-lived, audience-bound lease containing policy scope, coordinator identity, epoch, lease ID, issue/expiry times and checkpoint hash.
3. A replacement coordinator receives a strictly higher epoch. A prior coordinator's lease is invalid immediately when the witness advances the epoch, even if the old lease's wall-clock expiry has not passed.
4. Every protected write carries the fencing epoch and lease identity. The commit sink compares them against the current durable epoch at the same serialization point as the protected mutation.
5. A sink must reject a lower epoch, expired lease, wrong audience/scope, revoked coordinator, stale checkpoint or unknown epoch. It must not rely on a coordinator-side pre-check.
6. If the sink cannot establish the current epoch or cannot atomically couple epoch validation with mutation, it returns HOLD and performs no mutation.
7. A delayed request from an old coordinator must fail even if it was admitted before failover. A request that committed before the epoch change remains ordered before failover; one serialized after the epoch change must be rejected.
8. Epoch values are never reset by coordinator restart, database restore, lease expiry or key rotation. A policy transition must not create a fresh epoch namespace or weaken the sink's current epoch floor.

A fencing token checked only by an API gateway and not by the actual mutation sink is insufficient.

## 6. Backup restore and witness reconciliation

- Before restored ledger traffic is enabled, compare its highest committed checkpoint and history head with the independently protected witness.
- Ledger behind witness: recover the exact transition from independently retained, authenticated intent/history evidence; otherwise HOLD.
- Ledger ahead of witness: treat as an integrity incident; do not automatically trust or advance the witness from the database claim.
- Same sequence with different digest, checkpoint hash, lineage or predecessor: HOLD and alert.
- Witness unavailable or its rollback integrity cannot be established: HOLD.
- A restored coordinator must obtain a new epoch from the witness. Persisted coordinator leases are not reusable.
- A backup is not a source of trust-floor authority. Backup restore cannot lower sequence or fencing epoch.

## 7. Required adversarial distributed tests

These tests must run against the selected real persistence implementation and an independently deployed/simulated witness with documented consistency semantics. A single-process mock is not acceptance evidence.

1. Two coordinators request the same expected epoch: only one receives the next epoch.
2. Old coordinator request is delayed until after new epoch issuance: commit sink rejects it.
3. Old request admitted before failover but serialized after epoch advance: reject at commit.
4. Old request serialized and committed before epoch advance: preserve the valid ordering.
5. Witness advances, coordinator crashes before ledger finalization: recovery finalizes the same prepared intent once.
6. Ledger prepares, coordinator crashes before witness call: recovery retries the same transition ID and digest.
7. Witness response is lost after successful advance: reconciliation finds the exact checkpoint; no second advance.
8. Same transition ID with changed intent digest: reject.
9. Two policy transitions race from the same checkpoint: one witness CAS succeeds.
10. Ledger backup restored behind witness: recovery or HOLD; never lower witness.
11. Ledger claims a higher sequence than witness: integrity incident and HOLD.
12. Witness backup rollback or witness quorum loss: no acceptance until independent integrity is re-established.
13. Ledger intent missing while witness references it: HOLD and audited recovery.
14. PREPARED intent is never exposed as current policy.
15. Crash at each protocol boundary leaves a recoverable state or HOLD, never partial acceptance.
16. Stale replica and stale cache cannot authorize a policy or action.
17. Lease expiry, clock skew, revocation lag or witness partition: HOLD.
18. Fencing epoch overflow or malformed token: reject.
19. Sink restart and database restore do not lower its accepted fencing floor.
20. A sink that cannot perform commit-time epoch comparison is not eligible for protected writes.
21. Key rotation does not reset sequence, checkpoint chain or fencing epoch.
22. Emergency content rollback is a new higher-sequence transition with separate approval.
23. Duplicate requests with same idempotency key return the same committed result.
24. Concurrent retries with changed payload under one key are rejected.
25. Policy changes between evaluation and side-effect commit invalidate the old decision.
26. Cross-policy or cross-tenant checkpoint/lease substitution is rejected.

## 8. Observability and incident handling

Emit structured, tamper-evident events for prepared intent, witness CAS, checkpoint confirmation, ledger finalization, epoch issuance, lease rejection, recovery and HOLD. Events must bind transition ID, policy ID, prior/new sequence, prior/new epoch, checkpoint hash, actor identity, decision and source revision. Do not log private keys, bearer tokens or sensitive policy payloads.

Alerts are required for ledger/witness divergence, repeated CAS conflicts, witness rollback suspicion, stale coordinator traffic, unknown commit outcomes beyond the recovery budget, and any attempt to lower a sequence or epoch.

## 9.1 Witness self-integrity, quorum and lease-time prerequisites

The companion `policy/witness-integrity-quorum-and-lease-time-threat-model.md` defines the witness's own rollback threat, independent anti-rollback anchor requirements, quorum/consensus safety, trusted-time and lease-expiry rules, sink partition behaviour, disaster recovery and 24 additional adversarial scenarios. The fencing epoch remains the primary stale-coordinator exclusion mechanism; wall-clock expiry is supplementary. A sink must reject a stale epoch at the actual mutation serialization point and fail closed if it cannot prove current epoch or trusted time. No quorum, no trusted time, uncertain recovery or unproven witness continuity means HOLD.

## 9. Acceptance evidence and implementation gate

Required evidence: exact immutable revision; selected storage and documented linearizable/serializable semantics; witness failure-domain and rollback-protection evidence; commit-sink enforcement proof; transaction and concurrency traces; crash injection at every boundary; backup-restore exercise; clock and partition tests; audit integrity; independent security review.

Before implementation, obtain independent architecture review, select and justify storage and witness technology, define trust-root/bootstrap and key custody, and obtain a separately scoped human authorization. Until then, this remains design-only. No TEST/Production changes, migrations, secrets, services, runtime activation or autonomous execution are authorized.
