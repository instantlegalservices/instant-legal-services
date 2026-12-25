# Workload Credential Distributed Fault-Injection Plan

Status: TEST PLAN / REVIEW CONTRACT ONLY — NOT EXECUTED AGAINST A REAL INDEPENDENT WITNESS

Related:
- workload-credential-independent-witness-acceptance-contract.md
- workload-credential-witness-protocol-state-machine.md
- workload-credential-transition-retry-model.cjs
- workload-credential-crash-recovery-model.cjs
- workload-credential-backup-restore-smoke.sh

## 1. Purpose and evidence boundary

This plan defines reproducible multi-process tests required before G1 can leave HOLD. It is not an executable test harness and does not claim that an independent witness, separate failure domain, durable archive, or commit-time sink fence currently exists.

The disposable PostgreSQL backup/restore smoke proves only a local rollback scenario. Pure Node decision models prove only deterministic decisions from supplied values. Neither is evidence for distributed linearizability, independent durability, or cross-domain recovery.

## 2. Required test topology

A real acceptance run must identify and independently evidence these distinct components:

- Credential verifier and replay/key ledger.
- Independent witness with authenticated compare-and-advance.
- Complete append-only/authenticated JTI event archive.
- At least two independently running coordinator processes.
- Protected commit sink that checks fencing epoch atomically with mutation serialization.
- Independent recovery approver/auditor.

The witness and ledger must not share the same administrative credentials, restore authority, backup domain, or single control plane in a way that defeats the stated independence claim. Record the actual failure-domain evidence; labels or separate schemas are insufficient.

## 3. Mandatory multi-process scenarios

| ID | Fault injection | Required outcome | Minimum evidence |
|---|---|---|---|
| DF-01 | Two coordinators submit the same transition ID and identical canonical digest concurrently | Exactly one logical transition; the other reconciles the same committed result; no duplicate JTI sequence advance | Process IDs, request IDs, digest, witness checkpoint before/after, ledger event count, sink result |
| DF-02 | Two coordinators submit the same transition ID with different digests | Hard conflict and HOLD; neither request may silently overwrite the other | Both canonical digests, conflict response, unchanged/held tuple, immutable audit event |
| DF-03 | Coordinator A has an unresolved intent; coordinator B submits a different transition ID | B is blocked until A's original intent is conclusively reconciled | Intent record, both IDs, ordering trace, witness/ledger tuple |
| DF-04 | Kill coordinator after intent persistence but before witness request | Restart retries the same ID/digest only; no new intent overtakes it | Durable intent, restart trace, witness request log |
| DF-05 | Drop witness response after witness compare-and-advance commits | Query witness using the original ID; finalize only exact matching checkpoint; never create a replacement intent | Witness durable checkpoint, dropped response fault record, same-ID query, final ledger event |
| DF-06 | Kill coordinator after witness advance but before ledger finalization | Lineage remains blocked; same intent finalizes only after authenticated exact witness/intent match | Witness checkpoint, pending ledger intent, recovery trace, no-successor proof |
| DF-07 | Drop response after ledger finalization | Return recorded result only after witness checkpoint, digest and ledger event agree | Ledger commit ID, witness response proof, returned result ID |
| DF-08 | Race JTI consumption against key revocation from separate processes | One documented serialization order; no request accepted after revocation's linearization point | Both process traces, lock/serialization evidence, witness and ledger tuples |
| DF-09 | Advance sink fencing epoch, then resume a paused stale coordinator | Protected sink rejects stale coordinator at mutation commit point | Old/new epochs, paused process trace, sink-side rejection at serialization/commit |
| DF-10 | Restore ledger from backup older than witness checkpoint | Quarantine; replay only from complete authenticated archive; no protected write before fresh sink fence and independent approval | Backup provenance, witness proof, archive completeness proof, replay log, new sink epoch, approval |
| DF-11 | Truncate or corrupt the event archive during DF-10 | HOLD; no inferred JTI rows from hash head or sequence alone | Archive manifest, missing range, HOLD result, zero protected writes |
| DF-12 | Make witness unavailable, stale, unauthenticated or rolled back | HOLD all protected operations; no local-ledger fallback | Witness fault evidence, verifier decision, sink denial, audit record |
| DF-13 | Interrupt trust-root/key rotation before and after the activation boundary; replay an old-key response | Remain ROTATING/HOLD until successor anchor and activation boundary reconcile; reject old-key authority after the boundary; never reset checkpoint/revocation/term/fencing floors | Rotation intent and approvals, predecessor/successor fingerprints, boundary trace, old-key rejection proof, before/after monotonic tuple |
| DF-14 | Roll back, jump or remove trusted time/lease source while a time-bounded witness lease is in use | Reject time-dependent authority and protected writes; a valid signature or apparently current local clock must not override uncertain lease freshness | Time-source fault trace, lease/term evidence, verifier decision, sink denial, audit record |
| DF-15 | Reintroduce a stale witness member or coordinator after quorum/fencing advancement | Stale member/coordinator cannot lower checkpoint, term or sink epoch and cannot authorize a protected mutation | Membership/term transition trace, stale node identity, before/after checkpoint and epoch, sink commit-time rejection evidence |

## 4. Linearization and pass criteria

Before running tests, the implementation review must name the single acceptance linearization point for JTI consumption versus key revocation. A successful database write or witness acknowledgement alone is not sufficient.

A scenario passes only if all applicable conditions hold:

1. The observed result matches the expected outcome in the matrix.
2. No duplicate or missing monotonic sequence advancement occurs.
3. No successor intent overtakes an unresolved predecessor.
4. The exact transition ID and canonical request digest remain immutable across retry/restart.
5. Conflicting ID reuse enters HOLD and is durably auditable.
6. Stale coordinator writes are rejected by the protected sink at commit-time serialization, not merely by a gateway pre-check.
7. Restored state remains quarantined until independent witness/archive reconciliation and fresh sink fencing complete.
8. All evidence can be independently verified and is bound to exact source/build identities.

Any ambiguous, missing, inconsistent or unauthenticated observation is a failure/HOLD, not a retry-as-new or inferred success.

## 5. Evidence bundle schema

Each run must preserve a tamper-evident evidence bundle containing:

- Run ID, UTC start/end, exact source commit, build digest and test harness digest.
- Component identities, software versions, trust-root versions and declared failure-domain evidence.
- Coordinator process IDs and independent approver identity.
- Transition IDs, canonical request digests and expected predecessor checkpoints.
- Before/after witness tuple and ledger tuple, including key generation/status, revocation epoch, JTI sequence/head, witness term and sink fencing epoch.
- Fault injection point, controller action, network/process fault trace and recovery trace.
- Sink commit/deny result with evidence that fencing was checked at serialization.
- Archive manifest, authenticated range/completeness proof and retention metadata where restore is tested.
- Machine-readable result, signed evidence hashes and reviewer disposition.

Do not include bearer credentials, private keys, signing secrets or raw sensitive customer payloads.

## 6. Execution safety

Run only in an isolated, disposable environment with synthetic identities and non-production data. Never point the harness at Production Supabase, live ILS credentials, real customer data, or the UPI/payment path.

No provider, witness topology, key system, migration or deployment is authorized by this plan. Select these only after threat-model review and explicit approval.

## 7. Current status

All DF-01 through DF-15 are OPEN for real distributed execution. Existing pure-model tests and disposable single-PostgreSQL smoke tests are supporting evidence only and must not be reported as passing these scenarios.

G1 remains HOLD until the required real multi-process tests, independent failure-domain proof, sink-side fencing evidence, authenticated archive proof and independent security review pass.
