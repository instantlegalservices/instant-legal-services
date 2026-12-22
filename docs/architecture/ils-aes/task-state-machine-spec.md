# ILS-AES Task State Machine Specification

Status: DESIGN SPECIFICATION — NOT EXECUTABLE
Related PR: #472
Purpose: define deterministic task lifecycle, transition guards, idempotency, retries and stop behavior for ILS-AES.

## 1. State model

A task has exactly one current state, controlled by the orchestration control plane. Model output may recommend a transition but cannot perform or authorize it.

Primary states:

`RECEIVED` → `NORMALIZED` → `TRIAGED` → `PLANNED` → `AUTHORIZED` → `WORKSPACE_READY` → `IMPLEMENTING` → `VERIFYING` → `REVIEWING` → `DELIVERABLE`

Terminal states:

- `NO_CHANGE`: investigation completed and no patch is justified.
- `DENIED`: deterministic policy rejected the task.
- `HOLD`: required fact, approval, evidence or control is unavailable.
- `FAILED`: bounded execution failed and retry policy is exhausted.
- `CANCELLED`: authorized cancellation was received.
- `EXPIRED`: task or authorization expiry was reached.

A terminal task cannot be resumed. Any retry after a terminal state requires a new task ID and a fresh policy evaluation.

## 2. Transition table

| From | To | Mandatory guard |
|---|---|---|
| RECEIVED | NORMALIZED | Input envelope parsed; untrusted content labeled; sensitive data screened |
| NORMALIZED | TRIAGED | Required task fields present; task identity and source reference syntactically valid |
| TRIAGED | PLANNED | Component, severity, impact, uncertainty and duplicate signature recorded |
| TRIAGED | NO_CHANGE | Evidence supports no-change result; reason and sources recorded |
| PLANNED | AUTHORIZED | Valid task contract and external policy decision ALLOW for exact task hash |
| PLANNED | DENIED | Policy decision DENY |
| PLANNED | HOLD | Policy decision HOLD or required trusted facts missing |
| AUTHORIZED | WORKSPACE_READY | Disposable workspace identity, immutable source revision, isolation and lease verified |
| WORKSPACE_READY | IMPLEMENTING | Workspace integrity, path restrictions, operation scope and budget rechecked |
| IMPLEMENTING | VERIFYING | Patch frozen; candidate diff hash and changed-file manifest captured |
| VERIFYING | IMPLEMENTING | Verification failed, retry remains, original authorization valid, and policy explicitly permits bounded repair |
| VERIFYING | REVIEWING | Required deterministic checks passed on exact candidate revision |
| VERIFYING | HOLD | Evidence mismatch, environment uncertainty, or a required check cannot be run |
| REVIEWING | IMPLEMENTING | Reviewer requests changes and bounded retry is permitted |
| REVIEWING | HOLD | Reviewer independence or evidence is insufficient |
| REVIEWING | DELIVERABLE | Independent review passes; evidence complete; destination permitted by current authorization |
| Any non-terminal | CANCELLED | Trusted cancellation signal and worker lease revoked |
| Any non-terminal | EXPIRED | Trusted clock confirms task or authorization expired |
| Any non-terminal | FAILED | Unrecoverable integrity error or retry/budget ceiling reached |

No transition not listed above is valid. In particular, the model cannot transition directly to AUTHORIZED, DELIVERABLE, or any release/deployment state.

## 3. Transition transaction

Every transition must be an atomic compare-and-set against:

- task ID;
- expected current state and state version;
- task contract hash;
- policy decision ID and expiry, where applicable;
- source revision;
- unique transition/idempotency key.

The transition record must contain previous state, next state, actor identity, trusted timestamp, reason code, evidence references and state version. Duplicate transition requests with the same idempotency key return the prior result and must not repeat side effects. A stale state version is rejected and re-read; it is never force-applied.

## 4. Authorization lease

An ALLOW decision creates a short-lived, task-scoped authorization lease. The lease is bound to the exact task contract hash, source revision, environment, operations, allowed paths, budget and policy version.

- Any change to these fields invalidates the lease.
- Expiry, cancellation, source drift, workspace identity mismatch, policy-version change or kill-switch activation revokes the lease.
- A lease is not a credential and cannot independently grant access to a resource.
- The executor must recheck lease validity immediately before every mutation-capable operation.
- No lease can authorize Production writes, deployment, database mutation or payment actions.

## 5. Retry and recovery rules

Retries are not automatic permission extensions. A retry must preserve the original task scope and consume the original retry, model-call, time and diff budgets.

Retry is allowed only when:
- the failure is classified as transient or a reviewer explicitly requested a bounded correction;
- the task remains unexpired;
- source revision and workspace integrity are unchanged;
- the policy evaluator confirms the same authorization remains valid;
- retry count and resource budgets remain available.

A new dependency, new path, new operation, changed environment, changed source revision, increased budget, or policy change requires a new task contract and a new authorization decision.

Never retry on a permission denial, secret detection, path escape, suspected prompt injection, integrity mismatch, or kill-switch activation. These conditions terminate or HOLD the task and require human investigation.

## 6. Kill switch and cancellation

The kill switch is an external trusted control, not a prompt instruction or model tool. On activation it must:

1. stop issuing new task leases;
2. revoke all active task leases;
3. stop or isolate write-capable workers;
4. prevent queued mutation operations from starting;
5. preserve sanitized audit evidence;
6. mark affected tasks HOLD or CANCELLED;
7. require a human reset and fresh policy evaluation before any work resumes.

If the control plane cannot prove that a worker has stopped, the task remains HOLD and the workspace is treated as compromised until destroyed and verified.

## 7. State invariants

- Exactly one current state per task.
- Terminal states are immutable.
- State transitions are monotonic by state version.
- No model-controlled transition can bypass a guard.
- No state transition itself implies permission; authorization is independently checked at execution time.
- The exact candidate SHA must match the SHA tested and reviewed.
- A reviewer cannot review a moving diff; any new commit invalidates the prior review.
- DELIVERABLE means a verified artifact is ready for the authorized handoff only; it does not mean merged, deployed or released.
- Production release remains a separate human-only approval boundary.

## 8. Required conformance tests before runtime activation

The future implementation must demonstrate, in a synthetic-only isolated environment:

- all valid transitions succeed and all unlisted transitions fail;
- stale state versions and duplicate idempotency keys do not repeat side effects;
- expired, revoked and mismatched leases block operations;
- cancellation and kill switch prevent queued writes;
- retry budgets cannot be reset or expanded by model output;
- source revision drift invalidates authorization and reviewer evidence;
- failed checks cannot reach REVIEWING or DELIVERABLE;
- a changed diff invalidates prior independent review;
- model-generated claims of approval do not satisfy a human approval gate;
- terminal tasks cannot be resumed or mutated;
- control-plane outage or inconsistent state fails closed to HOLD;
- no network, repository, database, payment or Production action is invoked by the state-machine validator.

## 9. Non-goals and activation status

This specification does not implement a scheduler, worker, queue, database, credential, runner, kill-switch service, model endpoint or deployment. It does not enable autonomous writes. The current connected GitHub identity has canonical repository admin permissions and is not an acceptable autonomous agent credential. L2/L3 activation remains HOLD until a separate least-privilege disposable execution boundary is configured and independently tested.