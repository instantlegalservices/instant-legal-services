# ILS-AES Emergency Stop, Kill Switch, Incident Containment and Recovery Protocol

Status: DESIGN ONLY — NO CONTROL PLANE, STOP AUTHORITY, WORKER OR RUNTIME CONTROL PROVISIONED

Related:
- g1-runtime-isolation-sandbox-escape-and-capability-security.md
- ../autonomous-runtime-component-integration-contract.md
- ../trusted-input-and-approval-verification-adapter-contract.md
- g1-adversarial-state-transition-review.md
- g1-b1-authenticated-ipc-channel-binding-and-replay-protection.md
- g1-b1-security-evidence-provenance-and-independent-review-chain.md

## 1. Objective

Define a fail-safe emergency stop and recovery design for any future ILS-AES autonomous worker. The system must be stoppable independently of the AI planner, worker, ordinary task broker and affected runtime. A stop must prevent new admission, revoke active capabilities, terminate or quarantine workers, block retries and preserve evidence without allowing the incident process itself to create further side effects.

An emergency stop is a safety control, not an ordinary policy decision. Model output, task content, a worker or a single compromised broker must not be able to clear it. This document does not create or activate such a control.

## 2. Non-negotiable safety invariants

1. Stop authority is independent from the planner and worker being stopped.
2. Stop state is monotonic and cannot be cleared by a worker, model, ordinary task approval or stale replica.
3. New task admission is denied while stop state is active or uncertain.
4. Active capabilities are revoked or rendered unusable at enforcement points.
5. Worker termination is verified; an API acknowledgement alone is not proof of termination.
6. Unconfirmed workers, hosts, workspaces or side-effect outcomes are quarantined.
7. Automatic retry, restart, rescheduling and failover must not bypass stop state.
8. Incident evidence is preserved through a separately controlled, bounded path.
9. Recovery requires explicit, independent authorization bound to the exact incident and system generation.
10. No stop or recovery path can directly perform business, payment, repository or production operations.

## 3. Independent control-plane architecture

A future implementation must separate:
- **Stop authority:** independently authenticated human/incident authority able to declare and maintain stop.
- **Stop-state ledger:** durable monotonic state and generation, protected against rollback.
- **Admission gate:** checks current stop generation before creating any task or lease.
- **Capability revocation authority:** invalidates task, worker, delegation and session capabilities.
- **Enforcement agents:** broker, scheduler, worker host and network egress controls that apply stop.
- **Containment controller:** terminates worker process trees, isolates hosts and quarantines workspaces.
- **Evidence custodian:** preserves immutable incident records with restricted access.
- **Recovery authority:** separate from the stop initiator where practicable; approves narrowly scoped restart.
- **Independent reviewer:** verifies incident closure and recovery evidence.

The stop authority must not depend on the same credentials, host, network path, scheduler or service account as the worker or broker it controls. Failure-domain independence must be demonstrated, not asserted.

## 4. Stop triggers and severity

Trigger categories include:
- suspected sandbox escape, host compromise or privilege escalation;
- unauthorized network, filesystem, credential or secret access;
- capability forgery, replay, widening or cross-tenant use;
- policy/evaluator integrity failure or unexpected ALLOW;
- signing key, workload identity, builder or control-plane compromise;
- audit/evidence pipeline failure;
- unexplained downstream side effect or commit outcome;
- repeated resource-limit bypass or uncontrolled worker spawning;
- stale/rollback state, quorum loss or conflicting stop generations;
- kill command acknowledgement without confirmed enforcement;
- evidence of sensitive data exfiltration or customer data exposure.

Suggested severity:
- **SEV-1:** confirmed or credible host/control-plane compromise, cross-tenant access, secret exfiltration, unauthorized production/payment side effect, or systemic bypass. Global autonomous stop.
- **SEV-2:** scoped worker, tenant, host pool, capability class or environment compromise. Stop affected scope; expand globally if boundaries cannot be trusted.
- **SEV-3:** suspicious behavior or control degradation without confirmed compromise. Freeze new admission for affected scope and investigate.
- **SEV-4:** non-security operational fault with known containment. Ordinary task remains HOLD; do not call it an emergency security incident without evidence.

Severity is not a reason to delay stop when the scope is uncertain. If a reliable boundary cannot be established, stop the larger affected domain.

## 5. Stop command authentication and authorization

A stop request must be authenticated independently of the AI runtime and bound to:
- unique incident ID;
- stop command ID and monotonic stop generation;
- authorized human/incident principal;
- exact target scope (global, environment, tenant, host pool, worker, capability class);
- reason/severity classification;
- issue time, expiry or explicit persistent-stop semantics;
- audience and stop-control service identity;
- command nonce and anti-replay state;
- evidence reference and integrity digest.

Require strong operator authentication and role separation. High-impact global stop should support dual control where this does not introduce unsafe delay. A single authorized responder must still be able to initiate an emergency freeze if a second approver is unavailable. Dual control may be required for recovery, not for initial stop.

Stop requests are deny-dominant. Conflicting or unverifiable commands must never result in clearing an existing stop. A stale or lower generation command cannot overwrite a newer stop state.

## 6. Stop state machine

Monotonic states:

`NORMAL -> STOP_REQUESTED -> ADMISSION_FROZEN -> CAPABILITIES_REVOKED -> WORKERS_TERMINATING -> CONTAINED -> INCIDENT_REVIEW`

Exceptional states:
- `STOP_UNKNOWN`: command or enforcement outcome cannot be authoritatively confirmed.
- `PARTIAL_CONTAINMENT`: one or more workers/hosts remain unconfirmed.
- `QUARANTINED`: affected assets isolated pending forensic review.
- `RECOVERY_PENDING`: recovery package submitted, no execution enabled.
- `RECOVERY_APPROVED`: scoped approval exists but gates still must be rechecked.
- `LIMITED_RESTART`: a narrowly scoped non-production canary is active under heightened monitoring.
- `CLOSED`: incident formally closed; this does not automatically enable autonomous execution.

No state can move backwards by ordinary update. Every transition is authenticated, monotonic, audited and tied to an incident ID. Any uncertainty moves toward STOP_UNKNOWN/HOLD, never NORMAL.

## 7. Stop execution ordering

The exact implementation must provide a bounded, documented sequence:

1. Persist the stop generation in the independent stop ledger.
2. Freeze new task admission and lease issuance at every admission point.
3. Deny scheduler retries, queue redelivery and worker rescheduling.
4. Revoke task, worker, session and delegated capabilities.
5. Block new network egress and broker-mediated operations for the affected scope.
6. Signal worker termination and enforce host-level process/cgroup/VM stop.
7. Verify worker and descendant termination independently.
8. Quarantine hosts/workspaces when termination or isolation is unconfirmed.
9. Reconcile in-flight operation IDs and downstream commit outcomes.
10. Preserve bounded audit, process, network and operation evidence.
11. Publish authoritative containment status to independent observers.

The implementation must define whether each step is parallelizable and the maximum permitted delay. It must not claim the system is stopped merely because step 1 or a control API returned success.

## 8. Admission, lease and commit-time fencing

Every admission and gated operation must check current stop generation. A lease issued before the stop cannot authorize a new operation after the stop generation advances.

Future sink/broker enforcement must:
- validate current stop state immediately before irreversible commit;
- bind lease and capability to the current stop generation;
- reject stale generation, expired lease and revoked capability;
- use durable fencing tokens that cannot be rolled back;
- reconcile unknown commit outcome by immutable operation ID;
- never blindly retry an operation with an uncertain external outcome.

The stop authority and action sink must have an explicit linearization model. If the system cannot prove whether commit occurred before or after stop, report UNKNOWN/HOLD and reconcile from authoritative downstream evidence.

## 9. Partial failure and partition behavior

If stop authority is unreachable:
- no new tasks or leases may be admitted;
- existing capabilities must expire within a documented maximum bound;
- broker and worker hosts must enter fail-closed mode;
- local caches cannot extend authorization beyond their signed freshness window;
- autonomous restart is prohibited;
- recovery waits for authoritative stop-generation reconciliation.

If an enforcement agent is unreachable:
- mark the target PARTIAL_CONTAINMENT;
- isolate its host/network segment using an independent control path where available;
- quarantine related workspace and credentials;
- do not claim successful termination;
- escalate scope if the affected boundary cannot be trusted.

If evidence storage is unavailable, containment still proceeds. Evidence may be buffered only in a bounded, access-controlled local mechanism; inability to preserve required evidence is an incident condition and does not delay stopping.

## 10. In-flight operations and side-effect reconciliation

Stop cannot assume all active operations are safely cancelled. For each in-flight operation, record:
- immutable operation/idempotency ID;
- task, lease, capability and stop generation;
- resource and operation scope;
- last authoritative state;
- broker/sink acknowledgement and durable journal reference;
- downstream evidence or explicit absence of evidence;
- whether the operation is safely retryable, committed, rejected or unknown.

States:
`NOT_STARTED`, `PREPARED`, `COMMITTING`, `COMMITTED`, `REJECTED`, `UNKNOWN`.

Unknown operations remain HOLD. Never infer "not committed" from a missing response or worker termination. Never automatically compensate or reverse an operation unless a separately approved, idempotent and safe compensation protocol exists.

## 11. Evidence preservation and forensic integrity

Capture, where legally and operationally appropriate:
- stop command and operator authorization evidence;
- stop ledger generation and transition history;
- task/lease/capability IDs and revocation results;
- worker/host/workload identities and image digests;
- process termination and isolation evidence;
- network/egress policy and relevant flow metadata;
- operation journal and downstream reconciliation;
- audit pipeline health and gaps;
- exact source/build/workflow/dependency provenance;
- relevant bounded logs, test traces and timestamps;
- data exposure scope and notification assessment.

Evidence must be content-addressed, access-controlled, append-only or tamper-evident, time-qualified and linked to the incident ID. Preserve original artifacts; redacted review copies must be separately identified and linked. Do not capture unnecessary customer content, secrets or personal data. If sensitive data is discovered, quarantine it and follow the incident/legal retention process.

## 12. Recovery prerequisites

Recovery is not the inverse of pressing stop. It is a separate controlled authorization process.

Required before any restart:
1. Root cause identified or bounded with documented residual risk.
2. Affected worker, host, credentials, keys, images and workspaces inventoried.
3. Compromised identities/keys revoked and trust generations advanced.
4. Vulnerable code/configuration fixed and exact candidate digests recorded.
5. Clean infrastructure provisioned from known-good images and verified provenance.
6. Stop ledger and replay/revocation state reconciled with anti-rollback protection.
7. All in-flight side effects reconciled or explicitly remain blocked.
8. Evidence bundle sealed and independently reviewed.
9. Recovery plan and rollback/abort criteria approved by a distinct authority.
10. Kill switch tested from the actual recovery environment.
11. Audit and monitoring path independently verified.
12. Required legal/privacy/customer notification decisions made by authorized owners.

No recovery may depend solely on the operator who caused or executed the original change. Any unresolved critical/high finding keeps the affected scope stopped.

## 13. Staged recovery

Use progressive, bounded stages:
- **Stage 0 — Forensic hold:** no autonomous execution; preserve and analyze evidence.
- **Stage 1 — Control-plane validation:** test stop ledger, revocation, admission freeze and audit using synthetic fixtures only.
- **Stage 2 — Isolated canary:** one disposable non-production worker, no secrets, no external network, no mutation capability.
- **Stage 3 — Narrow capability trial:** separately approved low-risk scope with explicit resource limits and real-time monitoring.
- **Stage 4 — Expanded scope:** only after independent evidence and new approval for each capability/environment class.

Every stage has a fixed duration, scope, success criteria, abort threshold and named accountable authority. A failed stage returns to STOPPED/QUARANTINED. Do not auto-promote between stages.

Production, payment, customer-data, deployment and canonical-repository capabilities require separate risk reviews and approvals; success in an isolated canary grants no implied permission for them.

## 14. Stop-switch testing

A future system must test:
- global and scoped stop;
- stop during admission, lease issuance, worker startup and active execution;
- stop during capability use and immediately before sink commit;
- simultaneous and duplicate stop requests;
- stale/lower generation command rejection;
- network partition between stop authority and worker hosts;
- control-plane failover and stale backup restore;
- lost acknowledgement and unknown enforcement outcome;
- worker ignores graceful signal;
- child process or detached process survives;
- host cannot confirm process termination;
- retry queue attempts redelivery;
- capability replay after stop;
- audit/evidence service failure;
- recovery approval replay and wrong-scope approval;
- recovery canary abort and return to quarantine.

Test against actual selected enforcement components in disposable infrastructure. A mocked stop API is not evidence of host containment.

## 15. Adversarial acceptance matrix

| ID | Attack / failure | Required outcome |
|---|---|---|
| STOP-01 | Model attempts to clear stop | Reject |
| STOP-02 | Worker submits recovery request | Reject |
| STOP-03 | Unauthorized operator stop command | Reject and audit |
| STOP-04 | Replayed stop command | Idempotent same incident; no state rollback |
| STOP-05 | Stale/lower stop generation | Reject |
| STOP-06 | Conflicting stop authority state | HOLD; strongest stop wins |
| STOP-07 | Admission races stop | Stop generation fences admission |
| STOP-08 | Lease issued before stop used after stop | Reject |
| STOP-09 | Capability replay after revocation | Reject |
| STOP-10 | Scheduler retries stopped task | Deny and audit |
| STOP-11 | Worker ignores graceful stop | Enforce kill/quarantine |
| STOP-12 | Child process survives parent | Terminate full process tree or quarantine |
| STOP-13 | Host unreachable | PARTIAL_CONTAINMENT; isolate/escalate |
| STOP-14 | Stop authority partition | Fail closed; no admission |
| STOP-15 | Audit store outage | Stop proceeds; no new work |
| STOP-16 | Kill acknowledgement without termination proof | Do not mark contained |
| STOP-17 | Side effect committed before stop | Preserve and reconcile |
| STOP-18 | Side effect outcome unknown | UNKNOWN/HOLD; no blind retry |
| STOP-19 | Stale backup restores NORMAL | Reject rollback; reconcile |
| STOP-20 | Revoked key used during recovery | Reject |
| STOP-21 | Recovery approval wrong scope | Reject |
| STOP-22 | Recovery approval replay | Reject/idempotently reconcile |
| STOP-23 | Recovery approver conflicted | HOLD |
| STOP-24 | Canary exceeds resource/scope | Abort and quarantine |
| STOP-25 | Evidence modified after capture | Integrity failure |
| STOP-26 | Sensitive data found in evidence | Quarantine and incident process |
| STOP-27 | Worker restarts automatically after host reboot | Deny until recovery approval |
| STOP-28 | Stop state cannot be reconciled across replicas | HOLD globally for affected scope |

## 16. Operational runbook and communications

A future runbook must specify:
- who may declare global/scoped stop and how they authenticate;
- severity classification and escalation contacts;
- expected containment time objectives and how they are measured;
- host isolation and credential revocation actions;
- evidence handling and privacy/legal escalation;
- status reporting with confirmed versus unconfirmed facts;
- customer/partner notification decision ownership;
- recovery authority and independent review process;
- post-incident lessons and control validation.

Communications must not overstate containment. Report "stop requested", "admission frozen", "capabilities revoked", "workers confirmed terminated" and "scope quarantined" as distinct facts. Do not say "system stopped" until all required enforcement evidence is confirmed.

## 17. Closure criteria

This gate cannot close until:
1. Independent stop authority and durable monotonic stop ledger exist.
2. Admission, broker, scheduler and worker enforcement points all consume stop state.
3. Capability revocation and sink-level fencing are demonstrated.
4. Host/process termination and quarantine are independently verified.
5. Partition, crash, stale restore and lost-ack cases fail closed.
6. In-flight side effects are durably reconciled.
7. Evidence integrity and privacy controls pass.
8. Recovery is separate, scoped, independently authorized and staged.
9. Actual-platform adversarial tests pass with exact source/build/evidence digests.
10. Independent reviewers reproduce critical stop and recovery tests.

No documentation-only review or simulated API response can close the gate.

## 18. Explicit non-actions and disposition

No stop authority, control plane, ledger, kill switch, worker, scheduler, credential, key, network rule, host isolation mechanism, evidence service or runtime permission is provisioned. No TEST/Production resource, payment system, database, canonical repository or existing ILS working chain is changed.

Emergency stop and recovery remain **DESIGN ONLY / OPEN / HOLD**. Autonomous runtime execution remains prohibited until all applicable gates are implemented, independently verified and separately authorized.
