# Workload Credential Independent Witness — Acceptance Contract

Status: DESIGN / REVIEW CONTRACT ONLY — NOT IMPLEMENTED OR DEPLOYED

Related:
- `workload-credential-replay-revocation-reference.sql`
- `workload-credential-recovery-gate.md`
- `durable-witness-and-failover-fencing-protocol.md`
- `witness-integrity-quorum-and-lease-time-threat-model.md`
- `workload-credential-witness-trust-root-and-key-ceremony.md`
- `workload-credential-witness-protocol-state-machine.md`
- `workload-credential-cryptographic-negative-test-vectors.md`

## 1. Scope and non-claims

This contract defines the minimum semantics for a future independently durable authority that prevents workload-key revocation and consumed-JTI state from being rolled back by restoring an older application database. It does not choose a vendor, database, consensus protocol, HSM, clock, region, credential, or deployment. It creates no infrastructure, key, secret, migration, route, permission, or runtime activation.

The current PostgreSQL reference stores key state and consumed JTIs in one database. The recovery comparator is synthetic and caller-fed. Neither is an independent witness. A second table, schema, database, replica, backup, process, or object-store bucket is not independent merely because it has a different name or endpoint.

## 2. Authorities and failure-domain separation

A reviewed implementation must identify all of the following as distinct authorities:

1. **Credential verifier:** authenticates the signed credential and binds issuer, key ID, generation, JTI, digest, audience, scope and expiry to a verified workload identity.
2. **Replay/key ledger:** stores the full consumed-JTI records and key lifecycle state. It is not allowed to lower the independent witness floor.
3. **Independent monotonic witness:** authenticates requests and atomically compare-and-advances the highest accepted key/revocation and replay-ledger checkpoint. It must have a separately justified administrative, credential, backup, restore and failure domain.
4. **Protected commit sink:** enforces the current fencing epoch at the same serialization point as every protected mutation. A gateway-only pre-check is insufficient.
5. **Recovery controller:** coordinates quarantine and reconciliation but cannot create trust, lower a floor, or clear HOLD.
6. **Independent approver / auditor:** reviews exceptional recovery and evidence; the recovery controller cannot approve itself.

The architecture review must document correlated compromise and outage assumptions. If the witness can be rolled back by the same administrator, credentials, control plane or backup restore as the ledger, the independence claim fails.

## 3. Witness checkpoint contract

For each issuer/key lineage, the witness must durably retain a domain-separated checkpoint binding at least:

`(issuer_id, key_id, key_generation, key_status, revocation_epoch, jti_sequence, jti_head_hash, checkpoint_id, previous_checkpoint_hash, transition_id, witness_term, fencing_epoch)`

Requirements:

- Key generation, revocation epoch, JTI sequence, witness term and sink fencing epoch are distinct monotonic dimensions. None may be reset by key rotation, process restart, database restore or failover.
- JTI sequence advances exactly once for each newly accepted JTI event. A duplicate JTI does not advance it.
- The event hash binds canonical event type, issuer/key identity, key generation, JTI digest, credential digest, expiry, sequence and previous event hash. Do not store bearer credentials or signatures in the witness.
- Key status transitions are explicit and monotonic. Revoked/retired keys cannot return to active under the same lineage/generation. Re-enrolment requires a new key identity and independently reviewed lineage transition.
- Witness compare-and-advance is authenticated, scoped, linearizable and idempotent by stable transition ID plus request digest. Reusing an ID with different content is rejected.
- The witness response binds its identity, checkpoint tuple, term/epoch, request digest and a unique response/checkpoint identity. Authentication and anti-replay verification are mandatory.
- Request and response bytes use the single reviewed, versioned canonicalization and domain-separation profile in `workload-credential-witness-trust-root-and-key-ceremony.md`. Ordinary JSON serialization, partial-field signing or caller-selected canonicalization is not acceptable.
- The verifier checks exact audience, operation, tenant/issuer/key lineage, predecessor checkpoint, transition ID, request digest, response ID, signing-key purpose/status and trust-root version. A valid signature with any mismatch is rejected.
- Anti-replay state is durable and scoped to the witness identity and protocol domain. Duplicate exact responses may be reconciled idempotently by the same transition ID; a response for another request, predecessor, audience, scope or protocol version cannot be reused. Expired/revoked signing keys and stale response/checkpoint identities are rejected even when the signature cryptographically verifies.
- A successful database write alone is not evidence that the witness advanced. A witness acknowledgement alone is not proof that the ledger commit completed.

## 4. Consume and revoke protocol

The exact distributed transaction protocol must be independently reviewed. At minimum, it must preserve these semantics:

### New JTI consumption

1. Verify credential signature and all claims before treating the request as a candidate.
2. Derive stable operation ID and canonical request digest from authenticated identity and exact credential/key/JTI scope.
3. Serialize against key revocation and other consumption for the issuer/key lineage.
4. Persist an immutable pending intent with expected prior witness tuple and event digest. Pending intent is not authorization.
5. Advance witness by compare-and-advance using the same transition ID/digest. Witness rejects stale predecessor, wrong identity, duplicate conflicting ID or lower generation.
6. Finalize the replay-ledger event only after matching witness confirmation, or use another reviewed protocol that proves an equivalent single acceptance linearization point.
7. Return CONSUMED only when ledger and witness agree on the committed event. Unknown response outcome requires reconciliation by the same operation ID; never retry as a new event.
8. If the witness is unavailable, stale, ambiguous, unauthenticated or divergent, return HOLD and do not accept the credential.

### Key revocation / retirement

- Revocation and JTI consumption must have one documented serialization order across the ledger and witness.
- A revocation transition increments generation/revocation epoch monotonically and binds the predecessor checkpoint.
- Once revocation is witness-acknowledged, no stale database or delayed consumer may accept the old generation.
- If a witness advance succeeds but ledger finalization is interrupted, keep the lineage blocked and reconcile the same immutable intent. No later transition may overtake it.
- Conflicting or uncertain outcomes remain HOLD; never infer success from a timeout.

The architecture must state the exact linearization point. If it cannot prove one acceptance order across revocation and consumption, the system is not eligible to authorize workload actions.

## 5. Restore and failover admission

All restored databases, replicas and coordinators start quarantined. No workload credential may be consumed and no protected mutation may be served until:

1. backup provenance and schema are verified;
2. witness identity, trust-root version and independent anti-rollback integrity are established;
3. restored key generation, key status and revocation epoch are compared with witness;
4. replay sequence and event-chain head are compared with witness;
5. every missing event is recovered from a complete authenticated archive, with exact predecessor and digest validation;
6. a lagging snapshot is replayed only under a reviewed procedure that cannot bypass revocation;
7. an ahead-of-witness or same-sequence/different-hash state is treated as an integrity incident, not automatically trusted;
8. a fresh sink fencing epoch is acquired and stale coordinators are excluded;
9. commit sinks prove that fencing is checked atomically with protected mutation;
10. independent approval and immutable recovery evidence are recorded.

If any required authority, event, predecessor, key status, epoch, proof or approval is unavailable or ambiguous, remain quarantined/HOLD. Never clear quarantine by setting a database flag based on restored database contents.

A hash head cannot reconstruct missing JTI rows. An independently authenticated, complete event archive is required to replay events; absent that archive, remain HOLD.

## 6. Required adversarial acceptance tests

A future real implementation must provide reproducible, multi-process tests with independent witness failure domain evidence for:

- restore database before key revocation; old key must remain denied;
- restore database before JTI consumption; previously consumed JTI must remain denied;
- witness unavailable, stale, corrupt, rolled back or unauthenticated; all protected operations HOLD;
- witness ahead of ledger with complete archive; exact reviewed replay and reconciliation only;
- witness ahead with missing/truncated archive; HOLD with no inferred rows;
- ledger ahead of witness; integrity incident, no automatic witness promotion;
- equal sequence with different head hash, identity substitution or forged event; HOLD;
- consume-first and revoke-first races across independent processes; one deterministic serialized result;
- crash before witness advance, after witness advance, before ledger finalize and after finalize-before-response;
- lost response and exact retry; one event only; conflicting idempotency reuse rejected;
- stale coordinator request after a newer fencing epoch; sink rejects at commit point;
- partition, quorum loss, witness restore, stale member rejoin and key/trust-root rotation;
- clock rollback/jump/unavailable conditions for any time-bounded lease;
- replay retention, archive retention and backup retention boundaries.

Each test must record exact build, witness/ledger identities, failure-domain evidence, request/transition IDs, before/after tuples, fault injection, sink result and signed evidence hashes. Synthetic single-process tests cannot substitute for this evidence.

## 7. Current implementation gap

| Capability | Current evidence | Status |
|---|---|---|
| SQL key/JTI transaction ordering | Disposable single-PostgreSQL smoke and race harness | Partial reference only |
| Stale backup rollback detection | Disposable logical dump/restore test | PASS for detection only |
| Demonstration of replay after stale restore | Disposable stale DB accepts old JTI | Confirmed risk / quarantine required |
| Structural restored-vs-witness comparison | Synthetic read-only Node comparator | Prototype only |
| Authenticated independent witness | None | OPEN |
| Complete authenticated JTI event archive | None | OPEN |
| Cross-domain durable compare-and-advance | None | OPEN |
| Sink-side atomic fencing | None | OPEN |
| Real independent failover/restore fault injection | None | OPEN |
| Independent security review | None | OPEN |

No status in this table authorizes production use. No provider or deployment should be selected until threat model, ownership, recovery, consistency guarantees and independent review are complete.

## 8. Release gate

G1 remains HOLD until authenticated independent witness continuity, complete event recovery, cross-process serialization, restore/failover fencing, commit-sink enforcement, exact-head reproducible CI, and independent security review all pass. Do not merge or deploy based solely on this contract or the disposable smoke tests.
