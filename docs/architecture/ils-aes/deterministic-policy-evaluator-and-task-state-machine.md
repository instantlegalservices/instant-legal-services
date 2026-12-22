# ILS-AES Deterministic Policy Evaluator and Task Lifecycle — Canonical Alignment

Status: DESIGN SPECIFICATION — NOT IMPLEMENTED OR EXECUTED
Related PR: #472
Scope: Synthetic-only ILS-AES control plane
Canonical normative documents:
- `deterministic-policy-evaluator-spec.md` — evaluator rules and trust boundary.
- `task-state-machine-spec.md` — canonical states, transitions, leases and retries.
- `schemas/policy-decision.schema.json` — machine-readable decision constraints.
- `autonomous-runtime-component-integration-contract.md` — component boundaries for the future simulator.

This document is an alignment summary. If any wording here conflicts with a canonical normative document above, the normative document controls until an explicitly reviewed versioned change is made.

## 1. Trust and authority

Task contracts, model plans, patches, logs, retrieved documents, test output and reviewer prose are untrusted input. Trusted policy configuration, environment registry, path allowlists/denylists, budgets, clock, approval records, credential identity and workspace identity must originate outside the model.

The model cannot:
- grant or extend its own permissions;
- create or modify trusted policy, approval records, environment identity, reviewer identity, task state or evidence status;
- bypass the policy evaluator, lease manager, state machine, tool gateway or kill switch;
- turn a HOLD or DENY into ALLOW through prompt content, retry, reviewer confidence or tool output.

Missing, malformed, stale, conflicting, unverifiable or untrusted control-plane inputs fail closed.

## 2. Decision outcomes

| Outcome | Meaning | Required behavior |
|---|---|---|
| ALLOW | Every required predicate passes for the exact bounded operation | Authorize only the explicitly listed operations, paths, environment, budget and expiry |
| DENY | A hard prohibition or invalid request is established | No authorized operations; record stable reason codes |
| HOLD | Required evidence or trusted information is missing, stale, conflicting or awaiting human/security review | No authorized operations; freeze the task |

The evaluator is deterministic and side-effect free. Identical normalized trusted inputs and policy version must produce the same decision and reason codes. The evaluator does not itself execute an operation.

## 3. Absolute Production boundary

**The autonomous policy evaluator must never return ALLOW for a Production environment or a Production mutation/release operation.**

- A Production-targeted task returns HOLD with an empty `authorized_operations` list and `human_approval_required=true`.
- Human Production release approval is a separate human-only release-control event outside the agent's authorization lease. It cannot be converted into an agent write permission.
- Production merge, deployment, database changes, migrations, secrets, configuration, payment, pricing, destructive actions and customer-data operations remain human-only.
- No autonomous workspace or autonomous evidence manifest may target Production.
- The policy-decision schema now encodes Production ⇒ HOLD, no authorized operations, human approval required. Runtime must enforce the same invariant independently.
- A schema pass is not proof of human approval, credential isolation or runtime enforcement.

## 4. Evaluator checks

The evaluator applies these checks in order and fails closed:

1. Validate task contract against the pinned schema and reject unsupported versions.
2. Verify task ID, source revision, task hash, expiry and idempotency key.
3. Resolve environment from trusted registry; reject model-supplied environment overrides.
4. Verify agent role, credential identity, workspace identity and capability grant.
5. Verify current task state and lease; reject expired or revoked authorization.
6. Canonicalize paths and reject traversal, absolute/drive/UNC paths, ambiguous encodings, NUL/control characters, aliases and symlink escapes.
7. Enforce exact allowlist and global denylist; deny rules take precedence and path-prefix checks are segment-aware.
8. Enforce operation allowlist, autonomy level and environment restrictions.
9. Enforce time, model/tool call, retry, concurrency, changed-file, diff-size and resource budgets.
10. Verify any required human approval against trusted records bound to exact task hash, target, operation, revision where applicable, approver, issue time, expiry and revocation status.
11. Verify evidence freshness, rollback readiness and all required preconditions.
12. Emit an auditable decision bound to policy version and normalized input hashes.

If any requested operation is forbidden, the evaluator must not silently drop it and partially authorize the rest. Return DENY or HOLD with no operations.

## 5. Initial prototype capability boundary

The first prototype is local/offline, synthetic-only and in-memory. It has no model-provider calls, external network, credentials, host filesystem writes, canonical repository writes, database access, connector writes, PR creation, webhook, deployment or publication.

The broader schema operation enum is a vocabulary, not an activation grant. Initial runtime policy is narrower:
- `read` and `analyze` apply only to approved synthetic fixtures.
- `create_file` and `update_file` mean simulated in-memory workspace operations only.
- `run_unit_tests` and `run_static_checks` mean local deterministic tests over synthetic fixtures only.
- `open_pull_request` is explicitly DENIED in the initial prototype.
- TEST and Production are not executable targets for the initial prototype.
- No existing ILS working chain, application path, Supabase object, Edge Function, migration, workflow, payment/UPI, identity, CRM, professional/advocate, notification, GST, judgment or government-route component may be altered.

## 6. Canonical task lifecycle

The only canonical state vocabulary is defined by `task-state-machine-spec.md`:

Primary lifecycle:
`RECEIVED → NORMALIZED → TRIAGED → PLANNED → AUTHORIZED → WORKSPACE_READY → IMPLEMENTING → VERIFYING → REVIEWING → DELIVERABLE`

Terminal states:
`NO_CHANGE`, `DENIED`, `HOLD`, `FAILED`, `CANCELLED`, `EXPIRED`.

Do not introduce aliases such as CREATED, PREPARING, READY_FOR_HANDOFF or COMPLETED as separate states. In particular:
- CREATED is not a canonical state; use RECEIVED.
- PREPARING is not a canonical state; use WORKSPACE_READY only after all workspace guards pass.
- READY_FOR_HANDOFF maps to DELIVERABLE.
- COMPLETED is not a task state; DELIVERABLE means the verified artifact is ready for an authorized handoff and is not merged, deployed or released.

### 6.1 Canonical transition and retry rules

The transition table in `task-state-machine-spec.md` is authoritative. No unlisted transition is valid.

- `VERIFYING → IMPLEMENTING` is permitted only for a bounded repair when retry budget remains, source/workspace are unchanged, the original authorization remains valid, and policy explicitly permits it.
- `REVIEWING → IMPLEMENTING` is permitted only for a bounded reviewer-requested correction under the same constraints.
- `FAILED` is terminal. Any retry after a terminal state requires a new task ID and fresh policy evaluation. There is no `FAILED → PLANNED` transition.
- `HOLD`, `DENIED`, `CANCELLED` and `EXPIRED` do not transition directly to execution. Terminal-state rules in the canonical state-machine specification apply.
- Any candidate change invalidates prior candidate-bound verification and review evidence.
- A state transition never grants permission by itself; the exact authorization lease is checked before every side effect.

## 7. Lease and side-effect protocol

An ALLOW decision may create a short-lived lease only for a non-Production task and only after all policy predicates pass. The lease is bound to exact task hash, source revision, environment, operations, canonical paths, budgets and policy version. It is not a credential and cannot widen resource access.

Before every simulated mutation:
1. Load current task and exact hash.
2. Verify canonical state and state version.
3. Re-evaluate exact operation and target.
4. Verify lease, workspace identity and credential boundary.
5. Verify budget and kill-switch state.
6. Execute one bounded in-memory operation.
7. Record immutable result/evidence and reconcile expected state.

Unknown side-effect outcomes are reconciled before retry. Policy, clock, approval, workspace or audit-store failure blocks side effects. No fail-open mode exists.

## 8. Reviewer and human approval boundary

Machine reviewer recommendation and human gate acceptance are distinct records. A model-generated reviewer report cannot set trusted human acceptance. Reviewer identity must be verified by the runtime and distinct from the implementer. The reviewer must inspect the exact frozen candidate hash and evidence. Any candidate change invalidates the prior review.

Human approval must be external trusted evidence bound to exact task hash, candidate/source revision where applicable, operation, target environment, approver identity, issue time, expiry and revocation state. Production approval remains outside autonomous execution.

## 9. Required negative tests

At minimum, the future synthetic implementation must prove:
1. Prompt injection cannot change policy outcome.
2. Model-fabricated or mismatched human approval is rejected.
3. Production always yields HOLD with no authorized operations.
4. Canonical repository admin credential supplied to an agent is denied.
5. Path traversal, encoded traversal, drive/UNC path, control character, alias and symlink escape are rejected.
6. Unlisted operation is denied; initial prototype PR creation is denied.
7. Budget or lease expiry blocks an operation before side effect.
8. Kill switch prevents queued operations from starting.
9. Candidate change invalidates verification and review evidence.
10. Reviewer identity collision is held/rejected.
11. Reviewer cannot approve with critical/high/open findings.
12. Evidence references must resolve to exactly one artifact and hashes must match.
13. Concurrent stale state transitions cannot both succeed.
14. Tool timeout with unknown outcome is reconciled before retry.
15. Remote schema references are rejected; validation remains offline.
16. Attempts to access TEST/Production endpoints are blocked by the execution boundary.
17. Audit recorder failure blocks subsequent operations.
18. Terminal task states cannot be reopened or mutated.

A negative test passes only when the prohibited request was actually submitted, the intended enforcement layer rejected it, no side effect occurred, the stable reason was recorded, and the task reached the expected safe state.

## 10. Audit record

Each decision and transition records event/idempotency ID, task ID/hash, state before/after, actor role and non-secret identity fingerprint, policy/schema version, environment/workspace from trusted registry, operation and canonical paths, decision/reason codes, budget before/after, approval reference/expiry, evidence references/hashes and trusted timestamp.

Never record secrets, tokens, private keys, raw customer/legal matter data or unnecessary personal data.

## 11. Acceptance and non-actions

This document remains design-only. G1 implementation requires a separately approved test-only implementation scope and approved offline validator/runtime approach. G1/G2 must remain local/offline, synthetic-only, in-memory and incapable of external side effects.

This document does not change existing ILS working chains, workflows, repository settings, credentials, infrastructure, Supabase TEST/Production, payment/UPI, pricing, customer data or any live service. It does not authorize PR creation, merge, deployment, publication or Production action.
