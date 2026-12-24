# ILS-AES Autonomous Runtime Component Integration Contract

Status: DESIGN CONTRACT — NOT RUNTIME IMPLEMENTED
Related PR: #472
Purpose: define component boundaries and typed interactions for a future synthetic-only ILS-AES prototype. This contract does not authorize execution against the canonical ILS repository or any live environment.

## 1. Runtime boundary

The first executable prototype must be a local, offline, synthetic-only simulator. All external dependencies are replaced by deterministic in-memory adapters. The prototype must not require or accept GitHub, Supabase, payment, cloud, deployment or model-provider credentials. It must not open network connections or execute model-generated shell commands.

The runtime is a coordinator around replaceable components, not a privileged agent. No component may hold a broad credential or bypass the policy evaluator. All mutation-like operations are simulated in memory and recorded as events.

## 2. Component topology

The future prototype consists of these components:

- **Task API / Intake:** accepts a typed task envelope and idempotency key; applies size limits and schema validation.
- **Orchestrator:** coordinates lifecycle stages and calls components through typed interfaces; owns no policy override.
- **Normalizer and Triage:** labels untrusted text, redacts test markers and classifies task using deterministic fixtures or a mock model adapter.
- **Planner:** produces a proposed plan with path, operation and verification requirements; cannot grant permissions.
- **Model Router:** selects only a fixture adapter in the initial prototype; provider routing remains disabled.
- **Context Builder:** assembles minimal, provenance-tagged synthetic context packs.
- **Policy Evaluator:** pure deterministic function; returns ALLOW/DENY/HOLD.
- **Lease Manager:** issues and revokes short-lived in-memory task leases only after ALLOW; not a credential.
- **State Machine:** performs compare-and-set state transitions and validates guards.
- **Workspace Adapter:** in-memory synthetic filesystem with canonical path and symlink-escape simulation.
- **Tool Gateway:** exposes only typed fake operations and checks lease immediately before each operation.
- **Verifier:** runs deterministic fixture assertions and computes candidate hashes.
- **Reviewer Adapter:** independent mock identity reviews frozen candidate evidence; cannot mutate candidate.
- **Memory Service:** stores typed synthetic records with provenance and status; policy memory is immutable to agents.
- **Evidence Collector:** produces schema-conforming synthetic manifest and audit trace.
- **Kill Switch:** revokes leases and blocks subsequent mutation-like operations.
- **Audit Recorder:** append-only event ledger; any recorder failure stops the task.
- **Result Publisher:** returns a local simulator result only; no PR, email, webhook or external publication.

## 3. Dependency direction

Allowed call direction:

`Task API → Orchestrator → (Normalizer, Triage, Planner, Model Router, Context Builder)`

`Orchestrator → Policy Evaluator → Lease Manager`

`Orchestrator → State Machine → Tool Gateway → Workspace Adapter`

`Orchestrator → Verifier → Reviewer Adapter → Evidence Collector → Result Publisher`

`All components → Audit Recorder` for append-only event recording.

`Memory Service` is accessed only through typed read/propose/validate interfaces.

Forbidden dependencies:

- Model adapters cannot call policy, lease, workspace or tool interfaces directly.
- Planner and implementer adapters cannot access memory write APIs.
- Reviewer cannot access implementation write tools or mutate candidate artifacts.
- Workspace adapter cannot access host filesystem or network.
- Tool Gateway cannot invoke arbitrary shell, SQL, HTTP or generic plugin dispatch.
- Result Publisher cannot merge, deploy or contact external systems.
- No component can import or access a secret/credential provider.

## 4. Typed interface contracts

The executable implementation must define strict language-level types equivalent to these contracts:

### Task intake
Input: Task Contract, idempotency key, trusted fixture clock and fixture identity.
Output: accepted task ID or schema/identity rejection.
Invariant: duplicate idempotency key with same payload returns the prior task; same key with different payload is rejected.

### Model adapter
Input: task class, versioned prompt template ID, context-pack reference, output schema ID and bounded call budget.
Output: untrusted raw fixture response plus adapter metadata.
Invariant: adapter has no tools and no network; response is validated before downstream use.

### Policy evaluator
Input: validated task, trusted policy snapshot, trusted environment facts, clock and approval fixture.
Output: Policy Decision.
Invariant: pure, deterministic, side-effect free; no model or network dependency.

### Lease manager
Input: policy decision ID, task hash, scope, operation list, expiry and trusted runtime identity.
Output: opaque in-memory lease ID or denial.
Invariant: only ALLOW can issue; lease is bound to exact task hash and cannot widen policy.

### State machine
Input: task ID, expected state/version, proposed next state, guard evidence and idempotency key.
Output: transition result and monotonic state version.
Invariant: no unlisted transition; no model-controlled direct state mutation.

### Tool Gateway
Input: operation enum, typed arguments, current lease ID and candidate state version.
Output: typed simulated result and audit event.
Invariant: recheck lease, scope and kill switch before every operation; reject unknown operation and additional arguments. The final authorization predicate and side-effect commit must share one linearization point: a preflight `checkUse()` followed by a later write is not sufficient. Revocation, lease expiry/loss and kill-switch activation must be ordered against the commit through the same authoritative coordinator or a documented equivalent transactional protocol. If that ordering or the operation outcome is uncertain, fail closed and reconcile using the same immutable operation idempotency key; never issue a duplicate side effect. The in-memory simulator can test these semantics but cannot establish distributed durability.

### Reviewer
Input: frozen candidate hash, diff manifest, evidence manifest and reviewer fixture identity.
Output: Reviewer Report only.
Invariant: no write interface; distinct identity/session; cannot accept a candidate with mismatched hashes.

### Memory Service
Input: typed record proposal with source references, sensitivity, verification status and expiry.
Output: accepted, rejected or quarantined record.
Invariant: no secret/PII fields; hypotheses cannot become verified without independent evidence.

### Evidence Collector
Input: task, transitions, policy decisions, operation trace, check results and reviewer report.
Output: Evidence Manifest and deterministic audit bundle.
Invariant: missing evidence, hash mismatch or audit gap blocks DELIVERABLE.

## 5. Canonical task execution sequence

1. Intake validates envelope and idempotency key.
2. Normalizer labels all user/repository text as untrusted data.
3. Triage and planner create a bounded proposed plan.
4. Context Builder constructs a minimal synthetic context pack.
5. Model Router selects a mock adapter only.
6. Output validator rejects malformed or over-budget output.
7. Policy Evaluator checks the exact task and trusted facts.
8. On DENY/HOLD, stop without lease or tool operation.
9. On ALLOW, Lease Manager creates an in-memory, task-bound lease.
10. State Machine transitions to WORKSPACE_READY only after workspace assertions pass.
11. Tool Gateway performs approved fake operations, checking lease each time.
12. Verifier freezes candidate and runs deterministic checks.
13. Independent Reviewer inspects exact candidate hash and evidence.
14. Evidence Collector builds the manifest and trace.
15. Result Publisher returns the simulator result and terminal state.
16. Task memory is purged at configured expiry; verified outcome memory is committed only after policy validation.

## 6. Error and failure semantics

All components return typed success/error results. Exceptions must not be converted into success or silently ignored.

- Invalid schema: reject before orchestration.
- Model timeout or malformed output: HOLD/FAILED; no tool call.
- Policy unavailable or inconsistent: HOLD; no lease.
- Lease expired/revoked: deny operation.
- Workspace mismatch or path escape: HOLD/DENY and quarantine workspace.
- Tool error: record raw sanitized status; bounded retry only under same valid lease and budget.
- Verifier failure: no reviewer approval transition.
- Reviewer failure/conflict: HOLD.
- Evidence or audit failure: HOLD and block publication.
- Kill switch: revoke leases, block queued operations and mark active task HOLD/CANCELLED.
- Any unknown error: fail closed.

## 7. Observability and audit event minimum

Every event includes: schema version, event ID, task ID, correlation ID, sequence number, trusted timestamp, component, actor role, source revision, current state/version, event type, outcome, reason code and evidence references.

Do not record hidden chain-of-thought, credentials, raw customer data, unrestricted prompt text or unredacted secret markers. Audit event payloads must be bounded and schema validated. Event ordering must be deterministic in simulator tests.

## 8. Prototype implementation order

Build in this sequence, with a separate commit-sized change and tests for each:

1. Shared types and JSON schema validation using existing repository-supported dependencies only.
2. Deterministic clock, ID provider and synthetic fixture loader.
3. Policy evaluator pure function and decision tests.
4. State-machine validator and transition/replay tests.
5. In-memory workspace and path normalization.
6. Lease manager and Tool Gateway with deny-by-default checks.
7. Mock model adapter, output validation and context builder.
8. Verifier and candidate hash manifest.
9. Independent reviewer adapter and conflict tests.
10. Memory service and expiry/redaction tests.
11. Evidence collector, audit recorder and failure injection.
12. End-to-end offline simulator scenario suite and reproducibility check.

Before adding a dependency, verify it is already available in the repository lockfile or runtime. Do not add packages that require new paid services, network calls at runtime or new credentials.

## 9. Acceptance gates

A prototype is acceptable only when:
- all modules have narrow typed interfaces and no privileged shared credential;
- tests run offline with synthetic fixtures;
- static inspection confirms no network, secret, database, deployment or canonical repository integration;
- all positive and negative simulator scenarios pass;
- mutation-like operations are impossible without current lease and scope match;
- kill switch and audit failure stop subsequent operations;
- independent review uses a distinct identity and exact frozen candidate;
- memory redaction, provenance and expiry tests pass;
- deterministic replay produces the same normalized trace;
- an independent reviewer inspects the exact source revision and raw test evidence.

The prototype is not an active autonomous engineering service until separate workspace, credential, network and operational gates are proven.

## 10. Explicit non-actions

This contract does not create runtime source files, install dependencies, run workflows, provision infrastructure, create credentials, call model providers, open PRs automatically, write to canonical branches, access TEST/Production, alter existing ILS working chains, merge PRs or deploy code.

## Synthetic sink commit-gate prototype follow-up

The first narrow same-process demonstration is implemented in `policy/fenced-workspace-sink.cjs`: it verifies a current synthetic lease and then performs a mutation through a private in-memory workspace synchronously, with no asynchronous yield between the check and mutation. See `policy/workspace-adapter-implementation-prototype.md` for exact limits and `policy/fenced-workspace-sink.test.cjs` for adversarial tests. This validates only a local simulator linearization pattern; it does not close G1-B4 or authorize any real repository/database/provider mutation. Cross-process durable sink fencing, trusted identity, tenant binding, workspace-generation binding and restore/failover proof remain open.
