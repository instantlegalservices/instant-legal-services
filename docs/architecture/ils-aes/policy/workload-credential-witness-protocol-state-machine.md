# Workload Credential Witness Protocol State Machine

Status: DESIGN / REVIEW CONTRACT ONLY — NOT IMPLEMENTED OR DEPLOYED

Related:
- workload-credential-independent-witness-acceptance-contract.md
- workload-credential-witness-trust-root-and-key-ceremony.md
- witness-integrity-quorum-and-lease-time-threat-model.md
- durable-witness-and-failover-fencing-protocol.md
- workload-credential-recovery-gate.md
- workload-credential-distributed-fault-injection-plan.md

## 1. Purpose and boundary

This document defines a fail-closed lifecycle for a future authenticated, independently durable workload-credential witness. It specifies state names, permitted transitions, guards, crash recovery and terminal/blocked conditions.

This is specification only. No state machine, service, provider, algorithm suite, database, HSM/KMS, key, secret, migration, route, permission or runtime activation is created. The current comparator remains synthetic and does not implement this protocol.

## 2. State model

The protocol state is a tuple:

(lifecycle_state, trust_root_version, witness_key_generation, checkpoint_head, witness_term, fencing_epoch, unresolved_transition_id, quarantine_reason)

Monotonic dimensions are independent and must never be reset by another dimension. Durable witness state and each protected sink's accepted fencing floor must be reconciled independently.

| State | Meaning | Protected operations |
|---|---|---|
| UNINITIALIZED | No accepted bootstrap trust ceremony or initial lineage | Deny |
| BOOTSTRAP_PENDING | Ceremony evidence is being verified | Deny |
| BOOTSTRAPPED | Root, witness identity and initial monotonic lineage verified; not serving | Deny |
| ACTIVATING | Initial key, anchor, checkpoint and sink readiness checks | Deny |
| ACTIVE | Trust, continuity and sink fencing verified | Only explicitly scoped operations |
| TRANSITION_PENDING | One immutable transition is unresolved | Deny conflicting/new transitions; reconcile same ID only |
| ROTATING | Approved key/root rotation is in progress | Deny unrelated new advances |
| QUARANTINED | Restore, failover or integrity reconciliation in progress | Deny |
| HOLD | Safety cannot be proven or an integrity conflict exists | Deny |
| RECOVERY_PENDING | Separately approved recovery ceremony underway | Deny |
| RETIRED | Authority permanently disabled; lineage retained for audit | Deny |

HOLD is sticky. It cannot be cleared by a coordinator, application database, health check, ordinary retry, timeout, process restart or witness self-assertion. Clearing HOLD requires an independently authenticated recovery decision bound to the exact lineage and current anchored floor.

RETIRED is terminal for that witness identity/lineage. Re-enrolment requires a new identity and separately reviewed bootstrap; it cannot reuse or reset the retired lineage.

## 3. State invariants

1. Any state other than ACTIVE denies protected workload operations and protected mutations.
2. ACTIVE requires verified bootstrap, current trust-root and witness-key status, authenticated witness responses, a valid independent anti-rollback anchor, no unresolved transition, and commit-sink fencing at mutation serialization.
3. A state label never substitutes for checking checkpoint, key generation, revocation epoch, JTI sequence/hash, witness term and sink fencing epoch.
4. A valid signature is not proof of freshness, quorum commit, independent durability or anti-rollback continuity.
5. There is at most one unresolved transition per issuer/key lineage. A successor cannot overtake an unresolved predecessor.
6. Transition ID and canonical request digest are immutable. Same ID with a different digest is a hard conflict and enters HOLD.
7. A timeout or lost response after a possible durable action is UNKNOWN, not failure and not success. Reconcile by the original transition ID.
8. Restored state is quarantined before credential consumption or protected mutation.
9. No lower checkpoint, key generation, revocation epoch, JTI sequence, witness term or fencing epoch can become acceptable after a higher value is independently acknowledged.
10. Every protected sink enforces the current fencing epoch at the actual mutation serialization/commit point.
11. Clock validity cannot override a stale fencing epoch. Untrusted or uncertain time rejects time-dependent operations.
12. Security evidence must be append-only or independently protected; a mutable status flag is insufficient.

## 4. Permitted lifecycle transitions

| From | To | Required guard / evidence |
|---|---|---|
| UNINITIALIZED | BOOTSTRAP_PENDING | Explicit owner-approved ceremony initiated; no implicit trust |
| BOOTSTRAP_PENDING | BOOTSTRAPPED | Independent root fingerprint, witness identity, two-person approval, signed ceremony manifest and new lineage verified |
| BOOTSTRAP_PENDING | HOLD | Missing, conflicting, substituted or unverifiable ceremony evidence |
| BOOTSTRAPPED | ACTIVATING | Initial anchor/checkpoint and sink readiness checks begin |
| ACTIVATING | ACTIVE | Authenticated witness proof, independent anchor continuity, current key status, no unresolved intent, sink fencing test passes |
| ACTIVATING | HOLD | Any readiness check fails or is ambiguous |
| ACTIVE | TRANSITION_PENDING | One immutable, authenticated, scoped transition intent is durably prepared |
| TRANSITION_PENDING | ACTIVE | Same transition ID/digest reconciled; witness and ledger agree; transition finalized; no unresolved intent |
| ACTIVE | ROTATING | Independently approved predecessor-bound key/root rotation intent prepared |
| ROTATING | ACTIVE | New trust/key state and independent anchor agree; activation boundary verified; old key rejected for new responses |
| ROTATING | HOLD | Rotation outcome, custody, proof-of-possession or anchor update is uncertain/conflicting |
| ACTIVE | QUARANTINED | Restore, failover, suspected rollback or continuity check initiated before service resumes |
| QUARANTINED | ACTIVE | Complete authenticated history reconciled; independent anchor verified; fresh sink epoch issued/enforced; independent approval recorded |
| QUARANTINED | HOLD | Missing archive, mismatched head, uncertain anchor, failed fencing or incomplete evidence |
| HOLD | RECOVERY_PENDING | Independent recovery authority approves scoped recovery plan and evidence manifest |
| RECOVERY_PENDING | ACTIVE | Independent reviewers approve exact reconciled tuple; trust and sink floors proven; fresh fencing epoch committed |
| RECOVERY_PENDING | HOLD | Any recovery step fails, is incomplete or ambiguous |
| ACTIVE | RETIRED | Authorized retirement; durable revocation, audit and final monotonic checkpoint evidence recorded |
| BOOTSTRAPPED / ACTIVATING / ACTIVE / TRANSITION_PENDING / ROTATING / QUARANTINED / RECOVERY_PENDING | HOLD | Integrity violation, trust loss, split-brain uncertainty, stale response, anchor rollback or unresolvable transition |

No transition is implied merely because it is absent from this table. Unlisted transitions are invalid and must be rejected without side effects.

## 5. Transition execution contract

Every request must bind protocol version/domain separator, authenticated caller and authorization scope, witness identity/audience, expected prior checkpoint, stable transition ID, canonical digest, proposed monotonic tuple, predecessor/successor key identities where relevant, evidence references and independent approvals.

Before mutation, validate authentication, trust-root version, caller authorization, scope, current key status, expected predecessor, transition legality, idempotency binding and anti-rollback floor.

Persist one immutable pending intent. Witness compare-and-advance must be atomic and linearizable for the exact scope. A transition is not complete until its durable authorities agree and evidence is recorded. Never expose partially completed state as ACTIVE.

If the witness advanced but the ledger did not finalize, only the same intent may be reconciled. If the ledger prepared an intent but witness outcome is unknown, block successor transitions and query using the same ID. If either side cannot prove the exact result, enter HOLD.

## 6. Rotation sub-state and ordering

The immutable rotation intent binds old/new root versions, old/new key IDs, purpose, scope, algorithm, fingerprint, predecessor checkpoint, activation boundary, transition ID and request digest.

Required ordering:
1. Verify current ACTIVE state and independently anchored predecessor.
2. Verify independent approval and successor fingerprint through bootstrap trust domain.
3. Verify successor proof of possession and exact purpose/scope.
4. Persist immutable rotation intent.
5. Commit monotonic trust-root/key-status transition to independent anchor.
6. Activate successor at the defined boundary.
7. Reject old key for new authoritative responses after boundary.
8. Verify witness response and checkpoint continuity using successor.
9. Finalize rotation and record evidence.
10. Return ACTIVE only after every required authority agrees.

If old-key compromise is suspected, do not require the suspected key to approve its own revocation. Use the pre-established independent emergency authority; until then, HOLD. Root rotation cannot reset checkpoint sequence, revocation epoch, witness term or sink fencing epoch.

## 7. Crash and retry matrix

| Crash / ambiguity point | Required restart behaviour |
|---|---|
| Before intent persistence | No transition exists; re-read current state before retry |
| After intent persistence, before witness request | Reuse same intent ID/digest; no successor intent |
| During witness request, outcome unknown | HOLD transition scope; query witness by same ID |
| Witness rejected before advance | Reconcile authenticated rejection; do not mutate tuple |
| Witness advanced, response lost | Verify exact witness checkpoint and finalize same intent |
| Witness advanced, ledger finalization failed | Block lineage; idempotently finalize same intent after proof |
| Ledger finalized, response lost | Return recorded result only after verifying matching witness checkpoint |
| During key activation | Remain ROTATING/HOLD; never accept both keys beyond defined overlap |
| During restore before anchor comparison | QUARANTINED; no service |
| Sink fencing cannot be proven | HOLD; no protected write |

A retry must never generate a new transition ID for an operation whose prior outcome is unknown. Exact duplicate requests are idempotent; same ID with different content is rejected and audited.

## 8. Invalid transitions and adversarial cases

The implementation must reject or HOLD:
- UNINITIALIZED directly to ACTIVE;
- BOOTSTRAP_PENDING to ACTIVE without completed ceremony;
- ACTIVE after process restart without re-verifying witness and anchor continuity;
- HOLD to ACTIVE by local flag, ordinary operator action or health probe;
- QUARANTINED to ACTIVE using only restored database contents;
- ROTATING to ACTIVE before anchor and key activation agree;
- old-root or old-key response replay after rotation;
- same transition ID with changed digest;
- successor transition while prior intent is unresolved;
- lower or reused checkpoint/epoch/lineage values;
- unknown, missing or conflicting predecessor;
- correctly signed but stale witness response;
- expired/uncertain lease or unavailable trusted time;
- stale coordinator mutation after new fencing epoch;
- partial archive presented as complete;
- recovery approval not independent from recovery executor;
- state transition whose audit evidence cannot be verified.

## 9. Required model and implementation tests

Before promotion, implement a pure reference model and exhaustive transition tests, then test the selected real witness and sink with multi-process fault injection. At minimum:
- every allowed transition succeeds only with complete guards;
- every unlisted transition is rejected without changing monotonic values;
- every guard failure leaves state unchanged or moves to HOLD as specified;
- HOLD cannot be cleared by ordinary caller or process restart;
- RETIRED cannot reactivate;
- exact retry is idempotent; conflicting idempotency reuse fails;
- unresolved intent blocks successors;
- crash points recover deterministically or remain HOLD;
- stale witness/anchor/ledger state cannot produce ACTIVE;
- rotation never resets any monotonic dimension;
- sink rejects stale epochs at commit-time serialization;
- state and evidence survive supported restore/failover without rollback.

A single-process model proves only deterministic transition logic. It cannot prove independent witness durability, consensus safety, trusted time, key custody, distributed serialization or sink-side fencing.

## 10. Pure reference model and test boundary

The adjacent files provide a deterministic lifecycle reference model:

- `workload-credential-witness-state-machine-model.cjs`
- `workload-credential-witness-state-machine-model.test.cjs`
- `workload-credential-transition-retry-model.cjs`
- `workload-credential-transition-retry-model.test.cjs`
- `workload-credential-crash-recovery-model.cjs`
- `workload-credential-crash-recovery-model.test.cjs`

The crash-recovery model is a pure decision table for documented interruption points: before intent persistence, after intent persistence but before witness request, unknown witness outcome, authenticated/unauthenticated witness rejection, witness advance before ledger finalization, lost response after ledger finalization, interrupted key activation, restore before independent-anchor comparison, unproven sink fencing, and a stale coordinator attempting work after a newer fencing epoch. Interrupted key activation remains HOLD/ROTATING; restore before anchor comparison remains QUARANTINED with service denied. A coordinator whose epoch or sink epoch does not match is rejected; even matching supplied flags require commit-time sink fencing and are not authorization. For rejection/finalization decisions it requires explicit evidence flags for witness-response authentication, exact checkpoint binding and request-digest match as applicable; missing, extra or non-boolean evidence fields fail closed. Tests exhaust all eight boolean combinations for the witness-advanced/ledger-pending and ledger-finalized/response-lost decisions; only the exact three-way match can finalize or return a recorded result. Unknown witness outcome selects a same-intent query, never a new intent. A cross-model conformance test requires the retry-binding model to reconcile the exact stored transition ID/digest before the crash model's same-intent query decision is considered; a different ID is blocked while the prior intent remains unresolved. This test documents caller sequencing only and does not create an integrated runtime controller. The crash model only chooses a conservative next decision from supplied evidence flags; it does not observe actual crash state, verify witness proofs, authenticate a digest, or perform recovery.

The separate retry-binding model accepts an existing intent record (or null) and a request record. It distinguishes a new intent, exact same-ID/same-digest reconciliation, same-ID/different-digest conflict (HOLD), and a different ID attempting to overtake an unresolved intent (blocked). It performs only structural/string equality checks and requires exact enumerable own data fields (no ignored extension fields, symbol keys, non-enumerable fields, accessors, proxies, arrays or alternate prototypes); it does not authenticate IDs or digests, compute canonical digests, persist intents, or prove idempotency in a distributed system. The crash-recovery test derives same-intent query eligibility from the retry-binding result and verifies that changed-digest or different-ID retries cannot enter the witness-query path.

The lifecycle model accepts only a current state, target state and explicit guard-name list. It has no I/O, clock, cryptography, persistence, caller identity, witness connection or execution authority. It checks the declared transition graph and guard completeness only.

The Node test suite checks every declared edge with missing and complete guards, rejects known-but-unrelated extra guards, checks every unlisted state pair, direct HOLD bypass, terminal RETIRED behaviour, malformed/unknown/duplicate guards, hostile Proxy/accessor/sparse/subclass/extended guard arrays, and immutability of the exported rule catalog. It also exercises interrupted rotation, quarantine recovery, HOLD recovery sequencing and repeated pure evaluation. The model's HOLD edges include BOOTSTRAP_PENDING, BOOTSTRAPPED, ACTIVATING, ACTIVE, TRANSITION_PENDING, ROTATING, QUARANTINED and RECOVERY_PENDING, matching the failure transitions specified above. TRANSITION_PENDING enters HOLD when an unresolved intent cannot be reconciled safely; it must not be treated as ACTIVE or silently abandoned. CI runs this suite as part of the offline synthetic-contract job.

The required real distributed acceptance scenarios and evidence bundle are specified in `workload-credential-distributed-fault-injection-plan.md`. Its DF-01 through DF-15 scenarios remain OPEN until executed against a reviewed, genuinely independent witness and protected sink; the plan itself is not execution evidence.

Cross-model conformance tests check that retry conflicts feed a HOLD decision, interrupted key activation maps to HOLD, restore-before-anchor-comparison maps to QUARANTINED, unproven sink fencing maps to HOLD, and matching caller-supplied epoch flags still require a commit-time sink check. A retry-conflict matrix additionally covers exact retry, changed digest, different transition ID and malformed request; only the exact retry can reach a same-ID witness query, and even that query is not an authorization or ACTIVE transition. The matrix also verifies that supplying every recovery guard cannot bypass HOLD's required RECOVERY_PENDING stage. This verifies only the consistency of pure decision outputs and their intended lifecycle mapping; it does not integrate a runtime controller or supply authenticated evidence.

A passing pure-model test proves only deterministic graph/guard behaviour. It does not prove that supplied guard names or evidence flags correspond to real authenticated evidence, that a transition was durably committed, or that distributed authorities and protected sinks enforce the state. Callers must never pass arbitrary strings or booleans and treat model acceptance as authorization.

## 11. Release gate

G1 remains HOLD until a real authenticated independent witness, independent anti-rollback anchor, complete authenticated event archive, reviewed key ceremony, cross-process consume/revoke serialization, sink-side fencing, restore/failover fault-injection evidence and independent security review pass.

This contract is not implementation evidence and does not authorize merge, deployment or autonomous protected execution.
