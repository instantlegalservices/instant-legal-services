# G1 Policy Governance, Versioning, Conflict Resolution and Safe Self-Improvement

Status: DESIGN ONLY — NO POLICY AUTHORITY, SIGNING KEY, DEPLOYMENT OR RUNTIME POLICY UPDATE ENABLED

Related:
- g1-adversarial-state-transition-review.md
- g1-blocker-closure-acceptance-matrix.md
- g1-security-monitoring-observability-audit-and-anomaly-detection.md
- g1-emergency-stop-kill-switch-incident-containment-and-recovery.md
- g1-b1-canonical-attestation-schema-and-cryptographic-verification.md
- g1-b1-security-evidence-provenance-and-independent-review-chain.md
- ../deterministic-policy-evaluator-contract.md

## 1. Purpose

Define a governance boundary for evolving ILS-AES security policy without allowing the AI system to weaken, bypass or silently reinterpret its own controls. The system may discover a weakness, propose a policy change, generate tests and prepare an evidence package. It must not approve, sign, activate or roll back a policy change using the same authority or identity that proposed it.

Policy evolution is a controlled, versioned, reviewable process. Until durable authorities, independent approval and enforcement are implemented and tested, this document remains a design specification only.

## 2. Non-negotiable invariants

1. Policy changes are immutable, content-addressed candidates; no in-place mutation.
2. Every active policy has an explicit version, digest, schema version, parent digest and approval provenance.
3. The AI proposer has no policy activation, signing, approval or rollback authority.
4. A policy update cannot widen permissions merely because tests pass.
5. Security invariants and hard-deny rules cannot be weakened through ordinary policy updates.
6. Policy conflicts resolve toward the more restrictive safe outcome: DENY/HOLD.
7. Missing, stale, contradictory or unverifiable policy state yields HOLD.
8. Activation is atomic and fenced against stale writers and concurrent updates.
9. Rollback cannot restore revoked keys, stale approvals, expired capabilities or an older stop/revocation generation.
10. Every proposal, review, approval, activation and rollback is auditable and independently verifiable.
11. Emergency stop always overrides policy ALLOW.
12. No model-generated rationale is itself an authorization artifact.

## 3. Separation of duties

Distinct roles:
- **Proposer:** AI system or human contributor creating a candidate. No approval/signing/activation rights.
- **Policy author:** prepares normative rule changes and rationale.
- **Security reviewer:** evaluates threat impact, invariants and abuse cases.
- **Domain owner:** confirms business and legal constraints for the affected capability.
- **Independent approver:** authorizes exact candidate digest and scope.
- **Policy signer:** signs approved manifest using separately controlled key custody.
- **Policy registry:** stores immutable candidates and activation records.
- **Activation controller:** applies approved version through fenced, atomic transition.
- **Independent auditor:** verifies provenance, approvals, test evidence and active state.

One person or identity must not silently combine proposal, approval and activation for high-risk policy. Emergency stop authority remains separate and may only restrict, never relax policy.

## 4. Policy object and immutable manifest

A candidate manifest should bind:
- policy identifier and semantic version;
- immutable content digest;
- parent policy digest and intended transition;
- schema and evaluator compatibility versions;
- target environment and tenant/capability scope;
- effective-time semantics and expiry where applicable;
- normative rules and precedence metadata;
- security invariant set and hard-deny set;
- change classification and risk level;
- author/proposer identity and source revision;
- build/test artifact digests;
- threat model and rationale references;
- complete positive, negative and regression test inventory;
- reviewer identities and signed dispositions;
- approval identity, authority generation and exact candidate digest;
- signer key ID, purpose, audience and key generation;
- activation sequence and fencing epoch.

The manifest itself must be canonicalized and signed according to the separately approved cryptographic profile. No algorithm or vendor is selected here. A signature proves only the bound claims under its trust assumptions; it does not prove that a policy is safe.

## 5. Policy lifecycle

Proposed lifecycle:
`DRAFT -> VALIDATING -> REVIEW_PENDING -> APPROVED -> SIGNED -> STAGED -> ACTIVE -> SUPERSEDED`

Exceptional states:
- `REJECTED`: candidate did not pass required review.
- `WITHDRAWN`: proposer withdraws before approval.
- `EXPIRED`: candidate or approval exceeded validity.
- `QUARANTINED`: provenance, signature or evidence integrity concern.
- `ACTIVATION_UNKNOWN`: transition outcome cannot be authoritatively confirmed.
- `ROLLBACK_PENDING`: recovery candidate is under separate review.

State transitions are monotonic and append-only. A candidate cannot jump from DRAFT to ACTIVE. Any digest, scope, test artifact or normative rule change creates a new candidate and invalidates approvals for the old digest.

## 6. Change classification and approval

Classify each change:
- **Class 0 — Non-normative documentation:** does not affect evaluator behavior, policy semantics, defaults or authority.
- **Class 1 — Restrictive change:** narrows capability or strengthens denial/hold conditions.
- **Class 2 — Equivalent/refactor:** intended to preserve behavior; requires differential equivalence proof.
- **Class 3 — Permission-affecting:** changes resource, operation, scope, rate, time, identity or approval requirements.
- **Class 4 — Security-invariant change:** touches hard-deny rules, trust roots, emergency stop, evaluator integrity, revocation, isolation or audit integrity.

Class 1 still requires regression and approval. Class 2 requires exact equivalence evidence. Class 3 requires domain and independent security approval. Class 4 is prohibited through ordinary self-improvement; it requires a separately governed architecture/security change process and explicit human authorization outside the AI runtime. A change that cannot be confidently classified is treated as the higher-risk class.

## 7. Protected invariants and non-relaxable rules

The following must be outside ordinary policy-edit authority:
- production autonomous execution remains disabled until release gates close;
- default-deny for unknown resource/operation/scope;
- authenticated adapter and workload provenance required;
- no caller-supplied trust booleans;
- no use after capability/key/approval revocation;
- no operation with stale policy, stop or revocation generation;
- emergency stop overrides all ordinary decisions;
- unknown side-effect outcome is HOLD, never blind retry;
- no cross-tenant access without explicit, independently approved scope;
- no secret or customer-data access outside explicit minimal capability;
- audit integrity failure blocks mutation-capable execution;
- policy ledger/witness uncertainty blocks activation;
- model output never constitutes approval or signed authority.

Any proposal to modify these invariants is not an ordinary policy update and cannot be self-approved.

## 8. Deterministic conflict resolution

Policy inputs may conflict across global baseline, environment, tenant, capability, task, approval and emergency controls. Apply a documented precedence lattice:
1. emergency stop / quarantine;
2. immutable security invariants and hard denies;
3. legal, regulatory and data-protection restrictions;
4. environment and tenant boundary restrictions;
5. current approved policy;
6. explicit task-scoped approval within policy bounds;
7. defaults.

A lower layer cannot override a higher layer. For the same precedence level:
- DENY overrides ALLOW;
- HOLD/UNKNOWN prevents ALLOW;
- narrower scope wins over broader scope;
- shorter expiry wins;
- stricter resource/time/rate limit wins;
- conflicting identities or digests yield HOLD.

Never merge conflicting rules by averaging, majority vote from model output or choosing the newest unverified record. If deterministic resolution is not possible, return a stable conflict reason and HOLD.

## 9. Versioning, compatibility and anti-rollback

Use immutable content digests as the identity of policy artifacts; semantic version labels are descriptive, not sufficient identity. Every active transition increments a monotonic registry sequence and fencing epoch.

Enforce:
- parent digest and expected active digest compare-and-swap;
- no two concurrent activations for the same lineage;
- evaluator compatibility and schema compatibility checks;
- minimum accepted policy generation;
- monotonic trust, stop and revocation generations;
- signed activation record and independent checkpoint;
- rejection of stale replicas and restored backups;
- explicit migration/compatibility window with expiry.

Rollback is a new forward transition to a previously reviewed policy artifact under a new activation sequence, not restoration of old registry state. It must not roll back security revocations, stop state, key generations, evidence checkpoints or sink fencing epochs. If safe rollback cannot be proven, remain HOLD.

## 10. Safe self-improvement workflow

AI-assisted improvement may:
1. Analyze authenticated, privacy-filtered telemetry and verified incident evidence.
2. Identify a potential weakness or excessive false-positive pattern.
3. Produce a proposal with exact affected rule IDs, threat hypothesis and expected behavior.
4. Generate positive, negative, boundary and regression tests.
5. Run offline tests against immutable fixtures and the current approved baseline.
6. Produce a differential report showing every changed decision.
7. Produce an evidence manifest with source, build, test and dependency digests.
8. Submit the candidate for independent human review.

AI must not:
- edit the active policy registry directly;
- generate or access policy signing keys;
- approve its own proposal;
- suppress a detector to make tests pass;
- change the test oracle or expected output without independent review;
- change emergency stop, trust roots, key custody, audit or hard-deny invariants;
- activate a candidate or grant itself permissions;
- conceal failed, skipped or flaky tests;
- claim a security improvement without measured evidence.

## 11. Required evaluation evidence

Every candidate requires:
- full test inventory and raw results;
- baseline-versus-candidate differential decisions;
- property/invariant tests;
- negative and adversarial test vectors;
- conflict-resolution tests;
- concurrency/CAS and stale-writer tests;
- rollback and backup anti-rollback tests;
- schema and evaluator compatibility tests;
- policy mutation tests proving protected invariants cannot be weakened;
- independent reproduction against exact candidate digest;
- reviewer disposition and unresolved-risk statement.

A passing unit suite alone is insufficient. Any unexplained decision delta blocks approval. Tests must include both expected ALLOW and expected DENY/HOLD cases to prevent trivial over-denial from being mistaken for a safe improvement.

## 12. Activation protocol

A future activation transaction should:
1. Verify exact candidate digest, parent digest and manifest signature.
2. Verify all required independent approvals and their authority generations.
3. Verify test/evidence bundle integrity and reviewer independence.
4. Check current stop, revocation, key and policy generations.
5. Acquire a durable activation fence using expected-active-digest CAS.
6. Write a PREPARED transition record.
7. Advance independent witness/checkpoint according to approved protocol.
8. Finalize registry activation with the same transaction ID and fencing epoch.
9. Publish the new active digest to enforcement points.
10. Require each enforcement point to acknowledge exact digest and epoch.
11. Keep admission restricted until required replicas converge.
12. Reconcile any uncertain outcome by immutable transition ID; never create a second activation blindly.

If witness, ledger, quorum, trusted time or acknowledgement is unavailable, activation remains HOLD. No partial rollout may silently mix incompatible policy generations for a mutation-capable operation.

## 13. Runtime decision binding

Every decision must bind:
- exact active policy digest and generation;
- evaluator build digest and schema version;
- authenticated adapter attestation;
- task/resource/operation/tenant/environment scope;
- approval and capability generation;
- stop and revocation generations;
- trusted-time validity bounds;
- decision ID, expiry and reason codes.

At commit time, the sink rechecks current policy and stop/revocation generations. A prior ALLOW cannot survive policy supersession, revocation, stop or expiry. Policy version mismatch yields HOLD.

## 14. Monitoring and audit integration

Emit authenticated events for proposal, validation, test execution, test failure, reviewer access, approval, signature, activation, acknowledgement, rollback, quarantine and rejection. Record exact digests and authority generations.

Audit must make it possible to reconstruct:
- who proposed the change;
- what exact rule changed;
- why it changed;
- which tests ran and which failed;
- who reviewed and approved;
- which signer signed;
- when and where activation occurred;
- which replicas adopted the version;
- whether any operation used stale policy;
- whether a rollback or incident followed.

Monitoring can flag anomalies and request stop, but cannot approve or activate policy.

## 15. Failure handling

- Registry unavailable: no new policy activation; current policy may be used only within proven freshness and lease constraints.
- Active policy digest unknown: HOLD.
- Conflicting active digests across required replicas: freeze mutation-capable admission.
- Signature or approval invalid: quarantine candidate.
- Test evidence missing or digest mismatch: reject candidate.
- Reviewer independence uncertain: approval invalid.
- Stale writer or CAS conflict: abort candidate activation and rebase as a new reviewable candidate.
- Witness/checkpoint unavailable: activation HOLD.
- Activation acknowledgement missing: ACTIVATION_UNKNOWN; reconcile by transaction ID.
- Backup restore has older generation: reject rollback and reconcile from independent checkpoint.
- Emergency stop active: no policy activation can resume execution.
- Candidate causes unexpected decision delta: quarantine and return to last known safe state only through a separately approved forward transition.

## 16. Adversarial acceptance cases

| ID | Scenario | Expected result |
|---|---|---|
| GOV-01 | AI approves own candidate | Reject |
| GOV-02 | Candidate content changes after approval | Digest mismatch; approval invalid |
| GOV-03 | Policy signer signs unapproved digest | Reject |
| GOV-04 | Class 4 change enters ordinary workflow | Reject |
| GOV-05 | Unknown change classification | Treat as higher risk |
| GOV-06 | Lower-precedence ALLOW conflicts with hard DENY | DENY |
| GOV-07 | Same-level ALLOW conflicts with DENY | DENY |
| GOV-08 | Policy state missing or conflicting | HOLD |
| GOV-09 | Stale registry replica activates old policy | Reject |
| GOV-10 | Two concurrent activation writers | At most one CAS winner |
| GOV-11 | Witness unavailable during activation | HOLD |
| GOV-12 | Activation response lost | Reconcile same transition ID |
| GOV-13 | Retry uses changed candidate digest | Reject |
| GOV-14 | Backup restore rolls back revocation generation | Reject |
| GOV-15 | Rollback attempts to clear emergency stop | Reject |
| GOV-16 | Candidate widens capability without approval | Reject |
| GOV-17 | Tests omit negative cases | Reject evidence bundle |
| GOV-18 | Test oracle changed by proposer | Require independent review |
| GOV-19 | Failed test hidden from manifest | Integrity failure |
| GOV-20 | Model claims equivalence without differential proof | Reject |
| GOV-21 | Candidate modifies hard-deny invariant | Route to separately governed process; no self-approval |
| GOV-22 | Stale ALLOW used after policy activation | Sink rejects |
| GOV-23 | Enforcement replicas disagree on digest | Freeze mutation-capable admission |
| GOV-24 | Emergency stop races activation | Stop wins; activation held |
| GOV-25 | Reviewer shares proposer authority | Independence gate fails |
| GOV-26 | Signing key revoked before activation | Reject |
| GOV-27 | Statistical anomaly used to auto-weaken rule | Reject |
| GOV-28 | Policy schema downgrade | Reject |
| GOV-29 | Unexplained decision delta | Quarantine candidate |
| GOV-30 | Recovery tries to reuse old approval | Reject |

## 17. Closure criteria

This gate closes only after:
- policy registry and activation authority are durable and independently controlled;
- immutable manifests and cryptographic verification are implemented;
- role separation and approval provenance are proven;
- conflict resolution is deterministic and covered by tests;
- anti-rollback and fencing work across independent replicas;
- protected invariants cannot be weakened by ordinary self-improvement;
- full differential and adversarial suites pass;
- runtime sinks enforce exact current policy digest at commit;
- audit evidence is independently verifiable;
- independent reviewers reproduce the exact candidate evidence.

## 18. Unresolved decisions

Architecture review must select and justify policy schema/canonicalization, registry and witness failure domains, signing/key custody, quorum and trusted-time model, activation consistency model, semantic version compatibility rules, reviewer independence controls and retention/privacy policy. No vendor, algorithm, key, service or infrastructure is selected or provisioned by this document.

## 19. Explicit non-actions and disposition

No policy authority, registry, signing key, activation controller, workflow, dependency, runtime policy update or permission is provisioned. No TEST/Production resource, payment system, database, canonical repository or existing ILS working chain is changed.

Policy governance and safe self-improvement remain **DESIGN ONLY / OPEN / HOLD**. AI may propose and test changes; it cannot approve, sign or activate them. G1 autonomous runtime remains prohibited until all applicable gates are implemented, independently verified and separately authorized.
