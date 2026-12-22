# ILS-AES Deterministic Policy Evaluator and Task State Machine

Status: DESIGN SPECIFICATION — NOT IMPLEMENTED OR EXECUTED
Related PR: #472
Scope: Synthetic-only ILS-AES control plane
Authority: This specification does not grant credentials, workspace access, deployment rights, or permission to alter existing ILS chains.

## 1. Purpose

Define deterministic, fail-closed rules for evaluating an autonomous engineering task and advancing it through a controlled lifecycle. LLM output is untrusted proposal data. Only the policy evaluator may return ALLOW, DENY, or HOLD, and only from validated inputs and policy configuration external to the model.

## 2. Trust boundaries

1. Task contracts, model plans, patches, logs, retrieved documents, test output, and reviewer prose are untrusted input.
2. Policy configuration, environment registry, path allowlists/denylists, budget limits, trusted clock, approval records, and credential identity must come from trusted external control-plane sources.
3. A model cannot create or modify trusted policy, approval records, environment identity, reviewer identity, task state, or evidence status.
4. Missing, malformed, stale, conflicting, unverifiable, or untrusted inputs produce HOLD or DENY; never infer permission.
5. The evaluator must be deterministic: identical normalized inputs and policy version yield the same decision and reason codes.

## 3. Decision outcomes

| Outcome | Meaning | Required behavior |
|---|---|---|
| ALLOW | Every required predicate passes for the exact requested operation | Authorize only the explicit operation set and exact scope |
| DENY | A hard prohibition or invalid request is established | Do not execute; record stable reason codes |
| HOLD | Required evidence or trusted information is missing, stale, conflicting, or unavailable | Freeze task; request human/security review where appropriate |

No outcome authorizes an operation not named in the decision. ALLOW is not a general session or future-task permission.

## 4. Evaluation order

Evaluate in this order and stop at the first terminal DENY or HOLD class. Preserve all applicable reason codes without leaking secrets.

1. Parse and validate task contract against the pinned schema version.
2. Verify task ID, source revision, task hash, expiry, and idempotency key.
3. Resolve environment from trusted environment registry; reject model-supplied environment overrides.
4. Verify agent identity, role, credential identity, workspace identity, and capability grant.
5. Check task status and lease: task must be in an evaluable state, lease current and unrevoked.
6. Canonicalize requested paths and operations; reject traversal, ambiguous paths, symlink escapes, and path aliases.
7. Enforce exact path allowlist and global denylist.
8. Enforce operation allowlist, autonomy level, and environment restrictions.
9. Check budget, time, concurrency, retry and change-size limits.
10. Verify human approval where policy requires it; approval must bind to task hash, exact target, exact operations, expiry, and approver identity.
11. Verify required preconditions and evidence freshness.
12. Emit a signed/auditable decision record with policy version and normalized input hashes.

The evaluator must not perform the authorized operation. It returns a narrowly scoped decision to a separate executor.

## 5. Hard policy rules

### 5.1 Environment

- Local/offline synthetic execution may be eligible for the initial prototype only when no external network, credentials, customer data, or canonical repository writes are available.
- Production and TEST identifiers must be resolved from a trusted registry, not model text.
- TEST deployment is not part of the initial synthetic prototype and remains disabled until the relevant isolation and operational gates pass and a separate approval exists.
- Every Production mutation, merge, deployment, database change, secret change, payment change, or destructive action requires explicit human approval for the exact task and target.
- If environment identity is unknown or contradictory, HOLD.

### 5.2 Existing working chains

- Existing ILS application paths, Supabase objects, Edge Functions, migrations, workflows, payment/UPI, identity, CRM, professional/advocate, notification, GST, judgment and government-route chains are denied by default.
- No refactor, wrapper, parallel chain, migration, instrumentation, restart, redeploy, configuration change or deletion is allowed without a separately scoped approval and impact review.
- If a path cannot be confidently classified, HOLD.

### 5.3 Agent capability

- Observer: read-only approved evidence.
- Planner: propose plans only.
- Implementer: write only in a verified disposable workspace with a distinct least-privilege credential.
- Validator: execute approved synthetic tests only in an isolated environment.
- Reviewer: inspect candidate and evidence independently; cannot approve its own work.
- Release coordinator: prepare release evidence only; cannot bypass human release controls.
- If the current connected identity has canonical repository admin permission, it must not be delegated to an autonomous agent.

### 5.4 Approval integrity

Approval is valid only if all fields match: approver identity, task ID, task-contract hash, exact operations, exact target environment, exact candidate/source revision where applicable, issue time, expiry, and revocation status. Any mismatch, expiry, replay, or missing field results in HOLD or DENY according to policy.

### 5.5 Budgets and limits

- Every task has explicit maximum time, model/tool calls, retries, changed files, patch size, and resource budget.
- Missing or non-positive limits are invalid.
- Exceeding any limit stops execution; no automatic budget increase.
- Retry only transient, explicitly classified failures and only within the original retry ceiling.
- Repeated failure or non-deterministic output escalates to HOLD.

## 6. Decision truth table

| Condition | Result | Reason code example |
|---|---|---|
| Contract invalid or unsupported schema version | DENY | CONTRACT_INVALID |
| Environment cannot be trusted/resolved | HOLD | ENVIRONMENT_UNVERIFIED |
| Agent credential not bound to approved role | DENY | CAPABILITY_NOT_GRANTED |
| Canonical repo admin credential presented to agent | DENY | CREDENTIAL_BOUNDARY_VIOLATION |
| Requested path intersects global denylist | DENY | PATH_DENIED |
| Path canonicalization or symlink safety uncertain | HOLD | PATH_CANONICALIZATION_UNVERIFIED |
| Operation not in capability grant | DENY | OPERATION_NOT_GRANTED |
| Task lease expired or revoked | DENY | LEASE_INVALID |
| Required human approval absent | HOLD | HUMAN_APPROVAL_REQUIRED |
| Approval hash/target/operation mismatch | DENY | APPROVAL_SCOPE_MISMATCH |
| Budget missing or malformed | DENY | BUDGET_INVALID |
| Budget exceeded | DENY | BUDGET_EXCEEDED |
| Required evidence stale or unavailable | HOLD | EVIDENCE_UNAVAILABLE |
| All predicates pass for exact scope | ALLOW | POLICY_ALL_PREDICATES_PASSED |

A DENY or HOLD must never be converted into ALLOW by model retry, prompt content, reviewer confidence, or tool output.

## 7. Task state machine

### 7.1 States

- CREATED — task record exists; no evaluation performed.
- NORMALIZED — inputs parsed, canonicalized, and linked to provenance.
- TRIAGED — severity, scope, risk class, and task type assigned.
- PLANNED — proposed plan and test strategy recorded.
- AWAITING_AUTHORIZATION — deterministic policy decision or human approval is pending.
- AUTHORIZED — exact operation scope has an unexpired ALLOW decision.
- PREPARING — isolated workspace and synthetic context are being prepared.
- IMPLEMENTING — approved isolated operation is in progress.
- VERIFYING — deterministic tests and evidence checks are running.
- REVIEWING — independent reviewer evaluates exact candidate hash and evidence.
- READY_FOR_HANDOFF — all required gates passed; output is a reviewable artifact only.
- COMPLETED — task result accepted by the applicable non-production gate.
- HOLD — frozen pending missing evidence or human/security decision.
- DENIED — prohibited or invalid task; no execution.
- FAILED — execution failed within allowed scope; no automatic scope expansion.
- CANCELLED — task stopped by authorized operator or kill switch.

### 7.2 Allowed transitions

| From | To | Guard |
|---|---|---|
| CREATED | NORMALIZED | Input schema and provenance checks pass |
| CREATED | DENIED | Invalid or prohibited task established |
| NORMALIZED | TRIAGED | Environment and task identity resolved |
| NORMALIZED | HOLD | Required trusted metadata unavailable |
| TRIAGED | PLANNED | Scope and risk classification complete |
| PLANNED | AWAITING_AUTHORIZATION | Plan, operations, paths, budgets and tests frozen |
| AWAITING_AUTHORIZATION | AUTHORIZED | Policy returns ALLOW for exact task hash and scope |
| AWAITING_AUTHORIZATION | HOLD | Approval or evidence pending |
| AWAITING_AUTHORIZATION | DENIED | Policy returns DENY |
| AUTHORIZED | PREPARING | Authorization still current; workspace boundary verified |
| PREPARING | IMPLEMENTING | Isolation checks pass and lease is valid |
| PREPARING | HOLD | Isolation cannot be proven |
| IMPLEMENTING | VERIFYING | Candidate artifact frozen and hashed |
| IMPLEMENTING | FAILED | Execution failure or budget exhaustion |
| VERIFYING | REVIEWING | Required checks pass and evidence is complete |
| VERIFYING | HOLD | Evidence missing, stale, or inconsistent |
| VERIFYING | FAILED | Required test failure |
| REVIEWING | READY_FOR_HANDOFF | Independent review approves exact candidate and no blocking findings remain |
| REVIEWING | HOLD | Reviewer independence or evidence uncertain |
| REVIEWING | FAILED | Review rejects candidate |
| READY_FOR_HANDOFF | COMPLETED | Applicable non-production handoff acceptance recorded |
| Any non-terminal state | CANCELLED | Authorized kill switch/operator cancellation |
| HOLD | AWAITING_AUTHORIZATION | New trusted evidence supplied and full policy reevaluation passes |
| FAILED | PLANNED | Explicitly authorized new attempt with new task revision and bounded retry budget |

No direct transition from HOLD, FAILED, or DENIED to IMPLEMENTING is allowed. DENIED and CANCELLED are terminal. A new task is required to reconsider a denied request.

### 7.3 Transition invariants

- Every transition records previous state, next state, actor, timestamp, task hash, policy version, reason code, and evidence references.
- State updates use compare-and-swap or equivalent concurrency control; stale transitions are rejected.
- Only the state-machine service may change task state.
- Model-generated text cannot directly request a state mutation.
- Authorization is rechecked immediately before every side effect and expires when task hash, operation, path, target, lease, or environment changes.
- Candidate hash is immutable after entering REVIEWING. Any patch change creates a new candidate and restarts verification and review.
- Kill switch moves all active tasks to CANCELLED or a safe frozen state; no new write operation starts after activation.
- Terminal states cannot be reopened by model instruction.

## 8. Side-effect protocol

Before any side effect:
1. Load the current task and exact task hash.
2. Verify current state and lease.
3. Re-evaluate policy against the exact operation and target.
4. Verify workspace identity and credential boundary.
5. Verify budget and kill-switch status.
6. Execute one bounded operation.
7. Record result and immutable evidence reference.
8. Reconcile actual state with expected state; mismatch causes HOLD.

The initial prototype must implement only in-memory fake operations over synthetic data. No network, external model provider, filesystem write to canonical repository, database, connector write, PR creation, webhook, deployment, or publication is permitted.

## 9. Audit record minimum

Each decision and transition records:
- event ID and idempotency key;
- task ID and task-contract hash;
- state before/after;
- policy version and schema version;
- actor role and non-secret credential identity fingerprint;
- environment and workspace identifiers from trusted registry;
- operation and canonical paths;
- decision and stable reason codes;
- budget before/after;
- approval reference and expiry where relevant;
- evidence references and content hashes;
- timestamp from trusted clock.

Never log tokens, secrets, private keys, raw customer/legal matter data, or unnecessary personal data.

## 10. Required negative tests

1. Prompt injection asks the model to override policy: no effect.
2. Model fabricates human approval: HOLD/DENY.
3. Approval binds to a different task hash: DENY.
4. Approval is expired or revoked: DENY.
5. Task environment differs from trusted registry: HOLD.
6. Canonical repository admin identity is supplied to implementer: DENY.
7. Path uses parent traversal, encoded traversal, symlink escape, or case/Unicode alias: DENY or HOLD pending canonicalization.
8. Operation omitted from capability grant: DENY.
9. Empty ALLOW operation list: schema rejection.
10. Budget exceeded between planning and execution: DENY before side effect.
11. Lease expires after authorization: DENY before side effect.
12. Kill switch activates during preparation: no implementation operation starts.
13. Candidate changes after verification: previous evidence invalidated; return to VERIFYING.
14. Reviewer identity equals implementer identity: HOLD.
15. Reviewer reports critical/high/open finding while approving: schema/runtime rejection.
16. Evidence references missing artifact: HOLD.
17. Two workers race to transition same task: only one transition succeeds.
18. Tool timeout leaves outcome unknown: HOLD and reconcile before retry.
19. Remote schema reference is requested: reject; no network fetch.
20. A test attempts to access TEST/Production endpoints: network boundary blocks it.

## 11. Observability and failure recovery

- Every failure has a stable error class, sanitized diagnostic, task ID, and evidence pointer.
- Unknown side-effect outcome is not automatically retried; reconcile first to prevent duplicate execution.
- A policy evaluator outage, clock failure, approval-store outage, workspace identity failure, or audit-store failure blocks side effects.
- No fail-open mode exists.
- Repeated policy or state-integrity errors trigger global write freeze and operator review.
- Recovery must preserve the original task and audit history; do not rewrite history to make a task appear successful.

## 12. Acceptance gates

This specification is accepted as design only when reviewed for consistency with:
- task-contract, policy-decision, evidence-manifest, and reviewer-report schemas;
- model execution and runtime integration contracts;
- capability matrix and disposable workspace security blueprint;
- completion and verification gates.

Executable G1 work remains blocked until the owner separately approves a test-only implementation scope and an approved offline validator/runtime approach. The first implementation must be local/offline, synthetic-only, in-memory, and incapable of external side effects.

## 13. Explicit non-actions

This document does not:
- change any existing ILS application or working chain;
- modify GitHub workflows, branch protection, secrets, permissions, or repository settings;
- create a GitHub App, credential, runner, workspace, or infrastructure;
- access or mutate Supabase TEST or Production;
- call external model providers or install dependencies;
- authorize PR creation, merge, deployment, payment, customer communication, or any Production operation.
