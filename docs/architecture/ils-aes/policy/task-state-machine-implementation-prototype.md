# ILS-AES Task State Machine — Executable Transition Planner Prototype

Status: EXECUTABLE PURE PLANNER — SYNTHETIC ONLY / NOT A RUNTIME OR TRUST AUTHORITY

## Implemented

The adjacent `task-state-machine.cjs` accepts three bounded serialized JSON inputs (state snapshot, transition request and facts) through the existing duplicate-key-safe parser. It returns either REJECT, REPLAY or a deterministic PLANNED transition. It performs no I/O, persistence, scheduling, queue operation, worker execution, workspace mutation, network access, model call or external publication.

The planner implements the lifecycle in `task-state-machine-spec.md`:
- guarded intake, normalization, triage and planning;
- policy-bound authorization, workspace admission and implementation admission;
- frozen candidate verification, independent-review gate and deliverable gate;
- bounded repair transitions;
- terminal denial, hold, failure, cancellation and expiry;
- monotonic state versions, stale-version rejection, task/source binding and bounded idempotency replay records.

Guard objects reject unknown fields and non-boolean values. Authorization must be ALLOW, task-hash bound, not expired and no later than the task expiry. Workspace admission requires a disposable workspace, verified identity/isolation/lease and inactive kill switch. Implementation admission rechecks workspace integrity, path and operation scope, budget, current authorization and kill switch. Review and DELIVERABLE are bound to the exact verified candidate hash; DELIVERABLE additionally requires distinct reviewer identity and complete evidence.

## Commit protocol boundary — intentionally not implemented

The returned `next_state` is a proposed state snapshot, not a committed state. A future trusted control plane MUST atomically compare-and-set the authoritative stored state using task ID, expected state version, task hash, source revision and idempotency identity. The caller must persist the transition event and state change in one transaction or equivalent linearizable protocol. If commit response is ambiguous, it must read authoritative state and reconcile the same idempotency key; it must not apply the transition twice.

The current planner cannot authenticate the supplied state snapshot, facts, clock, policy decision, lease, workspace, kill-switch signal, reviewer identity or evidence references. The flags in test fixtures are semantic inputs, not trust claims. The idempotency records are caller-supplied snapshot data and are not durable or anti-rollback protected. This module therefore MUST NOT be connected to a real queue, worker, repository, Supabase project, payment flow, model provider, production system or action gateway.

## Test coverage

`task-state-machine.test.cjs` covers valid guarded transitions, exact replay, conflicting idempotency reuse, stale versions, terminal immutability, unlisted transitions, missing/unknown guards, task/source mismatch, 40-character Git and 64-character digest revisions, authorization expiry, workspace/implementation kill-switch admission, candidate-hash binding, reviewer separation, duplicate JSON keys, malformed inputs, and timestamp rejection.

The offline CI workflow includes this suite alongside the existing policy evaluator and trusted-input adapter suites. A passing CI run proves only the deterministic synthetic planner contract at that exact commit. It does not close G1-B1 through G1-B6.

## Remaining runtime work

1. Authenticated adapter/workload identity and attestation across a real process boundary.
2. Durable authoritative task state, idempotency and atomic compare-and-set.
3. Trusted clock, policy/key/approval registry and revocation ordering.
4. Real kill-switch authority and worker termination proof.
5. Disposable isolated worker/workspace with capability-scoped tool gateway.
6. Commit-time authorization/fencing at each actual side-effect sink.
7. Independent reviewer identity, evidence custody and failure-injection tests.
8. Independent security review and separately approved staged activation.

Disposition: useful executable core prototype; autonomous runtime remains DISABLED / HOLD.
