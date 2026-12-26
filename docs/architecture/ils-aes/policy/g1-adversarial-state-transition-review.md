# ILS-AES G1 Adversarial State-Transition Review

Status: DESIGN / SYNTHETIC-HARNESS REVIEW — NOT A PRODUCTION SECURITY CERTIFICATION
Reviewed revision: `46760e2c0507c972ad01ae50e0ab7c79c3723f77`
Scope: policy promotion, approval consumption/revocation, decision freshness, action commit, crash and retry semantics.

## 1. Executive result

The reviewed source contains useful process-local semantic tests for fail-closed outcomes, exact idempotency, approval/key revocation ordering, and policy CAS conflicts. The tests do not establish cross-process, durable, distributed, or external side-effect atomicity.

No new production code change is justified by this review: the important limitations are already documented as synthetic-only and the real durable protocol is intentionally design-only. The correct result is **NOT IMPLEMENTATION-READY** until the external trust authorities and sink commit protocol exist and are independently verified.

## 2. State-transition map

### Policy promotion

Expected future states:

`NO_INTENT -> PREPARED -> WITNESS_ADVANCED_PENDING_LEDGER -> COMMITTED`

Alternative outcomes:
- `PREPARED -> HOLD` when witness outcome cannot be established.
- `WITNESS_ADVANCED_PENDING_LEDGER -> HOLD` when matching immutable intent/history is missing or inconsistent.
- A confirmed no-advance result may leave the same immutable intent eligible for an exact retry; no successor intent may overtake it.
- `COMMITTED` is terminal for that transition. A retry with the same idempotency identity and digest returns the same receipt; changed payload is rejected.

The witness checkpoint advance and policy-ledger commit are separate events. The ledger's committed transition is the policy-commit linearization point. No PREPARED or witness-only state is usable as current policy.

### Approval lifecycle

Expected future states:

`ACTIVE -> CONSUMED -> USED`

Revocation may occur before consumption, between consumption and use, or after use:
- Revocation before consumption blocks consume.
- Revocation after consumption but before operation commit blocks the operation.
- Operation commit before revocation remains a committed historical outcome; later distinct operations are denied.
- Lost responses are reconciled using the same immutable idempotency identity.
- An unknown outcome is not a retry permit and remains UNKNOWN/HOLD until authoritative evidence resolves it.

A future implementation must serialize approval/key revocation, nonce consumption and final side-effect commit through a shared authoritative condition or a proven downstream atomic protocol.

## 3. Reviewed synthetic evidence

The reviewed files include:
- `policy/evaluate-policy.cjs` and `evaluate-policy.test.cjs`;
- `policy/trusted-input-adapter.cjs` and `trusted-input-adapter.test.cjs`;
- `autonomous-runtime-component-integration-contract.md`;
- `trusted-input-and-approval-verification-adapter-contract.md`;
- durable witness and witness-integrity protocols.

Observed synthetic test coverage includes:
- 24-way concurrent nonce consumption with one winner inside one authority instance;
- key revocation ordered before commit blocks the operation;
- commit ordered before later revocation preserves the historical committed journal entry while blocking later operations;
- exact idempotent retry after a lost operation response creates no second synthetic journal entry;
- changed payload under an idempotency key is rejected;
- policy transitions racing from the same predecessor are serialized in the in-memory coordinator;
- policy retry remains HOLD when ledger or witness dependency is unavailable;
- production environment is explicitly HOLD in the pure evaluator.

These are process-local test semantics. They are not evidence of independent workers, database isolation, restart recovery, witness quorum, downstream side-effect atomicity, or actual resource fencing.

## 4. Trust-boundary blockers

### G1-B1 — Evaluator input provenance

The pure evaluator accepts fields such as `contractValidated`, `policyConfigTrusted`, `orchestratorIdentityTrusted`, `workspaceIdentityVerified`, and approval trust/status as supplied input. These are not self-authenticating facts. A future adapter must construct and authenticate them across a defined process boundary; the evaluator must not treat caller-set booleans or plain objects as authority.

Current disposition: documented test-only boundary; production blocker.

### G1-B2 — Approval identity and key registry provenance

The approval verifier cryptographically verifies an envelope against a supplied key registry and checks approver authorization against supplied context. Signature verification proves possession of the mapped private key for the signed bytes; it does not independently prove issuer identity, approver identity, role assignment, authentication assurance, or registry freshness.

Current disposition: explicit contract gap; production blocker until authenticated identity/key/revocation authorities exist.

### G1-B3 — Durable nonce and revocation ordering

The transactional approval authority uses a process-local serialized queue, maps and sets. Its generation, nonce-consumption records, revocation records and operation journal disappear with process loss and do not coordinate other instances.

Current disposition: synthetic-only; requires durable uniqueness, monotonic revocation generation, cross-process concurrency tests and restore protection.

### G1-B4 — Real side-effect commit

The synthetic `commitUse()` records a simulated operation. It does not execute or atomically control an external side effect. A future sink must enforce approval, key status, policy checkpoint, kill switch, lease/fencing epoch, idempotency key and operation digest at the actual mutation commit point, or join an equivalent proven atomic protocol.

Current disposition: no external sink implementation; all real gated writes must remain HOLD.

### G1-B5 — Distributed policy transition

The synthetic policy ledger swaps in-memory current/witness/history/idempotency state within one process. It does not implement the separate PREPARED → independent witness advance → ledger finalization protocol. It cannot prove witness rollback protection, quorum safety, crash recovery or anchor reconciliation.

Current disposition: design-only protocol; production blocker.

### G1-B6 — Decision freshness and replay

An ALLOW result is descriptive and must not be treated as a bearer credential. A future gateway must bind the decision to task digest, policy digest/checkpoint, adapter attestation, exact operation/resource, approval/revocation generation, current fencing epoch and expiry; all mutable authority conditions must be rechecked at commit.

Current disposition: integration contract specifies the requirement; runtime enforcement not implemented.

## 5. Race and crash acceptance matrix

A future implementation must exercise each case against real durable state and at least two independent workers/processes:

1. Policy CAS race from the same predecessor — exactly one transition commits.
2. PREPARED intent exists while a second policy transition attempts to start — second transition is blocked.
3. Witness advances, coordinator crashes before ledger finalization — same intent reconciles once.
4. Witness response lost after advance — exact query/retry returns same receipt, no second advance.
5. Ledger finalization response lost — authoritative read resolves COMMITTED versus UNKNOWN.
6. Witness quorum loss between prepare and advance — no policy use; HOLD.
7. Anchor reconciliation incomplete after quorum commit — no rollback-resistant acknowledgement and no successor advance.
8. Ledger backup restored behind witness — authenticated recovery or HOLD.
9. Witness backup restored behind independent anchor — no writable service until integrity is re-established.
10. Two coordinators race for one sink epoch — one epoch wins.
11. Old coordinator request admitted before failover but committed after new epoch — sink rejects.
12. Revocation races nonce consumption in both commit orders.
13. Revocation races final operation commit in both commit orders.
14. Exact retry after committed operation and subsequent revocation — returns historical result only, no new effect.
15. Same idempotency key with altered operation/approval digest — reject.
16. Two processes consume the same approval nonce — one winner globally.
17. Key rotation/revocation races checkpoint acceptance — authoritative serialization decides one order.
18. Kill-switch activation races downstream commit — defined linearization decides; no ambiguous write.
19. Time source unavailable or clock moves backwards across lease expiry — HOLD.
20. Stale cache or read replica after policy/revocation advancement — cannot authorize.
21. Sink restart from stale backup — cannot lower fencing floor.
22. Downstream response lost after actual commit — reconcile same idempotency identity; never duplicate.
23. Audit store unavailable at any authorization/commit boundary — no gated side effect.
24. Unknown commit outcome — UNKNOWN/HOLD until authoritative downstream evidence.

For every test, capture durable policy head, witness/anchor head, epoch, revocation generation, nonce uniqueness, operation journal, downstream side-effect record, idempotency identity, audit event and exact source revision. API response assertions alone are insufficient.

## 6. Readiness decision

| Area | Review disposition |
|---|---|
| Pure deterministic evaluator | Synthetic semantic tests only |
| Approval envelope signature validation | Offline verifier only; authority provenance missing |
| In-memory approval authority | Single-process model only |
| Durable policy ledger | Not implemented |
| Independent witness / anchor | Not implemented |
| Quorum and trusted-time guarantees | Not selected or implemented |
| Action sink commit-time fencing | Not implemented |
| Cross-process crash/recovery evidence | Not available |
| Production autonomous execution | Prohibited / HOLD |

## 7. Required next gate

Before implementation, obtain independent architecture review and define authenticated adapter/process boundaries, durable policy and revocation authorities, witness/anchor technology and failure domains, trusted time, sink-level fencing/idempotency semantics, recovery procedures and exact adversarial acceptance evidence.

Until those gates pass and separately authorized implementation is completed, keep this work design-only. Do not change TEST/Production, existing ILS working chains, payments, customer data, databases, credentials, migrations or runtime permissions.
