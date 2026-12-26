# ILS-AES Witness Integrity, Quorum and Lease-Time Threat Model

Status: DESIGN-ONLY SECURITY REVIEW — NOT IMPLEMENTED
Scope: G1 independent witness self-protection, quorum safety, trusted time and lease validity
Related: `durable-witness-and-failover-fencing-protocol.md`, `policy-version-ledger-contract.md`

## 1. Objective and explicit non-claims

This document defines failure and attack conditions that a future independent monotonic witness must survive. It does not select a database, consensus implementation, hardware security module, cloud provider, clock source, or deployment topology. It creates no service, credential, key, migration, runtime route or execution authority.

The current synthetic witness is process-local and volatile. None of the controls below is implemented by that test double. Passing tests against the synthetic witness cannot establish witness durability, quorum safety, trusted time or backup rollback resistance.

## 2. Witness self-rollback threat

A witness is not independent merely because it runs in another process or uses another table. Its monotonic state can still be rolled back by:
- restoring a stale snapshot or disk image;
- replacing a node with an older replica;
- losing acknowledged writes during failover;
- restoring both witness and its supposed external checkpoint from the same backup domain;
- rolling back key-status or trust-root state;
- replaying an old signed response after restart;
- administrative reset, reinitialization or lineage reuse;
- split-brain quorum or unsafe recovery from a minority replica.

**Required invariant:** once a checkpoint or fencing epoch is acknowledged as committed, no permitted recovery, failover, restore, reconfiguration or key rotation may make an earlier value acceptable.

If continuity cannot be proven from an independently protected trust anchor, the witness must enter HOLD. It must not bootstrap a lower value from the ledger, a backup, a coordinator, a repository, or a caller.

## 3. Independent anti-rollback anchor

A future design must identify a trust anchor outside the witness's own mutable storage and administrative failure domain. The witness's externally visible acknowledgement semantics must be explicit: a checkpoint/epoch is not described as rollback-resistant and acknowledged until the selected protocol can prove that its quorum-committed state and the independent anchor's monotonic state are reconciled. If quorum commit succeeds but anchor reconciliation is incomplete, the witness must expose an unresolved recovery state, must not acknowledge a rollback-resistant advance, and must block later advances in that affected scope until reconciliation or audited HOLD. The review must establish:
- who controls the anchor and its recovery credentials;
- how it records the highest acknowledged witness term/epoch and checkpoint head;
- how an anchor update is authenticated and made monotonic;
- how the anchor itself detects restore, replay, loss or equivocation;
- how witness key rotation and anchor trust-root rotation are ordered;
- how disaster recovery proves continuity without accepting caller-provided state.

A second database, replica, object-store copy or backup controlled by the same administrative credentials is not automatically independent. The threat model must explicitly state correlated failure assumptions. If no independent anchor can be justified, the system must not claim rollback-resistant witness durability.

## 4. Quorum and consensus safety

The selected implementation must document its actual consistency and failover guarantees. At minimum:
1. Only a quorum that preserves the documented consensus safety rules may acknowledge a new checkpoint or fencing epoch.
2. A minority partition must not issue a competing writable leader or acknowledge a conflicting advance.
3. A new leader must recover the committed log/checkpoint head before accepting requests.
4. Acknowledged writes must not be lost during supported failover. The implementation must define whether acknowledgement requires synchronous anchor confirmation or another independently reviewed protocol; asynchronous best-effort replication is not sufficient evidence.
5. Membership changes must be authenticated, audited and safely ordered; stale members cannot rejoin as writable authorities using old state.
6. A quorum loss, uncertain term, divergent committed heads, or failed integrity check returns HOLD.
7. Read replicas may serve non-authoritative diagnostics only unless a bounded, authenticated lease proves freshness; they cannot grant acceptance or lower the high-water mark.
8. Consensus term, witness epoch, policy sequence and key-status generation must be separately named and bound. They must not be conflated or reset by one another.
9. A quorum restore from backup requires independent comparison with the anti-rollback anchor before writes are enabled.

Do not infer these properties from a product label or a successful local integration test. Obtain the selected storage system's exact consistency documentation and validate it with fault injection.

## 5. Lease time and clock manipulation

Fencing epoch is the primary stale-coordinator exclusion mechanism. Wall-clock lease expiry is an additional validity condition, not a replacement for commit-time epoch checks.

A future lease must bind:
- issuer and witness identity;
- coordinator principal and workload identity;
- audience and exact policy/resource scope;
- fencing epoch and checkpoint head;
- unique lease ID;
- issue time, expiry time and maximum TTL;
- clock-policy/version identifier;
- signing-key ID and algorithm.

The design must define:
- the trusted time source and its authenticated provenance;
- maximum allowed clock skew and uncertainty;
- behaviour when time moves backwards, jumps forward or becomes unavailable;
- how a sink validates lease expiry after restart;
- how time-source/key compromise is detected and recovered;
- whether lease freshness is checked online or via a bounded signed assertion.

**Fail-closed rules:**
- If the sink cannot establish trusted current time within the permitted uncertainty, reject time-bounded leases and HOLD.
- If a lease exceeds maximum TTL, has a future issue time outside skew, is expired, or has ambiguous time validity, reject it.
- If a coordinator's local clock claims validity but the authoritative sink cannot establish it, local claims are irrelevant.
- A clock rollback must never extend an already expired lease.
- A clock jump must not permit a lease outside its signed issue/expiry interval.
- A fresh epoch invalidates every prior epoch lease immediately, irrespective of remaining wall-clock TTL.
- A lease expiry check performed only at request admission is insufficient; it must be coupled to the actual protected commit condition.

## 6. Commit-sink fencing under partitions

Every protected sink must compare the presented epoch against a durable current epoch at the same serialization point as the mutation. If the sink cannot reach or prove the current fencing authority, it must not write using a cached epoch unless a separately reviewed protocol proves that cache's bounded validity and cannot admit a superseded epoch.

A gateway check, coordinator lock, local mutex, in-memory counter, signed token or queue ordering alone is insufficient. If the sink cannot enforce commit-time fencing, that sink is not eligible for autonomous protected writes.

A request that commits before a new epoch is linearized may complete. A request that reaches its mutation serialization point after the new epoch is linearized must fail. The design must provide a traceable ordering point for both events.

## 7. Backup, restore and disaster recovery

Before any restored witness is writable:
1. Keep serving state disabled.
2. Verify witness identity, trust-root version, consensus term/epoch, committed checkpoint head and key-status generation.
3. Compare the restored state with the independently protected anti-rollback anchor.
4. Verify the committed log and checkpoint chain, including predecessor continuity.
5. Reconcile only from authenticated evidence under a separately approved recovery procedure.
6. Require a fresh coordinator epoch after recovery.
7. Record the recovery operator, evidence hashes, prior/new heads, decision and independent approval.
8. If any value is missing, ambiguous, lower than the anchor, or conflicting, remain HOLD.

Never automatically advance the independent anchor merely because the restored witness or ledger claims a higher value. Higher-but-unverifiable state is an integrity incident, not proof.

## 8. Adversarial test matrix

The selected real witness and storage implementation must be tested with independent processes and fault injection:

1. Restore a witness snapshot from before the latest acknowledged checkpoint.
2. Restore a stale witness node and attempt to rejoin it as leader.
3. Partition the quorum and attempt writes from both sides.
4. Lose quorum after request admission but before checkpoint commit.
5. Crash the leader after durable commit but before response.
6. Crash before durable commit and verify no acknowledgement was issued.
7. Fail over after an acknowledged checkpoint and prove it remains present.
8. Attempt membership change with stale or unauthorized member state.
9. Replay a previously valid signed witness response after epoch advancement.
10. Roll back witness key-status generation or trust-root metadata.
11. Restore both witness and backup from the same administrative failure domain and verify the design detects the lack of independent evidence.
12. Move the clock backwards across lease expiry.
13. Jump the clock forwards beyond maximum skew.
14. Make trusted time unavailable during lease verification.
15. Race lease expiry with a protected commit.
16. Issue a new fencing epoch while an old request is queued at the sink.
17. Partition the sink from the witness after admission but before commit.
18. Restart the sink with an older local epoch snapshot.
19. Revoke the witness signing key while a checkpoint acceptance is in flight.
20. Rotate trust roots during failover and verify no reset of sequence, epoch or checkpoint head.
21. Restore a backup with a higher but unanchored sequence and verify HOLD.
22. Replay a stale read-replica response after a newer checkpoint is committed.
23. Attempt to reset or reuse a witness/policy lineage identifier.
24. Attempt recovery with missing predecessor history or mismatched checkpoint hash.

For each scenario, capture exact source revision, storage/consensus configuration, committed checkpoint head, term/epoch, key-status generation, sink side-effect ledger, audit evidence and final state. Expected outcomes are COMMITTED only when the documented linearization rules prove safety; otherwise REJECTED or UNKNOWN/HOLD. API response assertions alone are insufficient.

## 9. Required review questions

Independent reviewers must answer:
- What exact event makes a witness checkpoint committed and acknowledged?
- Can any supported failover lose that acknowledged checkpoint?
- What prevents an administrator or restore process from lowering the witness floor?
- Which independent authority detects witness rollback, and what protects that authority?
- Can two partitions both acknowledge a checkpoint or epoch?
- Does the sink check fencing at the mutation's real commit point?
- What happens when time or quorum is unavailable?
- How are key rotation, trust-root rotation and recovery serialized?
- Which failures cause HOLD, and can any fallback accidentally re-enable writes?
- What evidence proves the answers on the selected real implementation?

Unanswered questions are blockers, not assumptions.

## 10. Implementation gate

No implementation should begin until the architecture review selects a justified independent anti-rollback anchor, documents quorum and storage semantics, establishes trusted-time provenance, and defines recovery and key custody. Any later implementation requires separate scope, explicit authorization, isolated test infrastructure, exact-head adversarial evidence and independent security review.

Until then, no TEST/Production change, migration, secret, service, runtime activation or autonomous execution is authorized.
