# ILS-AES Autonomous Model Execution Contract

Status: DESIGN SPECIFICATION — NOT RUNTIME IMPLEMENTED
Related PR: #472
Scope: autonomous reasoning, orchestration, task execution, verification and safe learning
Operating principle: model proposes; deterministic policy decides; isolated executor acts; human controls protected releases.

## 1. What “autonomous AI model” means for ILS

ILS-AES is an agentic engineering system built around one or more existing language models. It is not a proposal to train a new foundation model from scratch, nor to give an LLM unrestricted access to ILS systems.

The model performs bounded reasoning, code understanding, planning, patch drafting, test selection and evidence explanation. A deterministic control plane owns identity, permissions, state transitions, budgets, environment routing, approvals and stop conditions. An isolated executor performs only the operations explicitly granted by that control plane.

No model output, self-reported confidence, chain-of-thought, or tool response can grant permission.

## 2. Canonical control loop

Every task follows this ordered loop:

1. **Observe** — collect only allowlisted repository, CI and sanitized operational signals.
2. **Normalize** — convert source evidence into a typed, timestamped incident/task record; redact secrets and personal data.
3. **Triage** — classify component, severity, confidence, duplicate signature, likely blast radius and urgency.
4. **Plan** — produce a structured change plan with hypotheses, evidence, affected paths, dependencies, tests and rollback considerations.
5. **Authorize** — deterministic policy evaluates identity, environment, path, operation, budget, concurrency and approval class.
6. **Prepare** — create a disposable task workspace from an immutable source revision and a task-specific context pack.
7. **Implement** — generate a patch only within the approved path/operation allowlist.
8. **Verify** — run deterministic checks and relevant tests; capture exact source SHA, tool versions, commands, exit codes and artifacts.
9. **Critique** — an independent reviewer model examines the diff and evidence; it cannot edit or approve its own patch.
10. **Deliver** — publish an auditable result/PR to the authorized isolated destination, or return a no-change finding.
11. **Learn** — update non-sensitive operational memory from verified outcomes, never from unverified model claims.

Any failed authorization, missing evidence, uncertain environment, policy conflict, or integrity check transitions to HOLD. No step may be skipped by a prompt.

## 3. Task contract

The orchestrator must construct a validated task object before invoking an implementation agent:

| Field | Requirement |
|---|---|
| task_id | Unique opaque identifier; no personal data |
| source_revision | Immutable commit SHA |
| objective | One measurable outcome |
| environment | Enum from owner-controlled registry |
| allowed_paths | Explicit path list or reviewed glob set |
| denied_paths | Protected paths, always enforced |
| allowed_operations | Read, write-artifact, run-test, open-PR, etc. |
| evidence_refs | Source references with timestamps and hashes |
| acceptance_tests | Machine-checkable pass/fail conditions |
| budget | Token, time, tool-call and compute ceilings |
| concurrency_key | Repository/component/environment lock |
| approval_class | Deterministically assigned enum |
| expiry | Task authorization expiry |
| rollback_plan | Required for any runtime-affecting task |

Missing mandatory fields invalidate the task. Model-generated environment identifiers, permissions, credentials and approval classes are ignored.

## 4. Agent separation

Use specialist roles as isolated workers, not as independent privileged identities:

- **Orchestrator:** decomposes tasks and routes work; cannot alter policy.
- **Investigator:** builds evidence-backed hypotheses; read-only.
- **Planner:** creates task plans and test matrices; read-only.
- **Implementer:** drafts changes only in the disposable workspace.
- **Test engineer:** runs approved tests and reports raw outcomes; cannot modify the patch under test.
- **Security reviewer:** checks authorization, data exposure, injection risks and protected-path changes.
- **Independent code reviewer:** reviews the immutable candidate diff and test evidence; cannot be the implementer model/session.
- **Release coordinator:** assembles PR/release evidence; cannot merge or deploy.
- **Memory curator:** stores only verified, non-sensitive facts and decision outcomes.

Agents receive separate context packs and narrow tool contracts. They do not share credentials. A single model may serve multiple roles only if the sessions, tool permissions, prompts and review records remain logically separated; high-risk changes require an independent model or human reviewer.

## 5. Deterministic policy engine

The policy engine must run outside the model and deny by default. It evaluates:

- authenticated actor and credential identity;
- task signature, expiry and replay/idempotency key;
- environment registry and target resource identity;
- path allowlist and protected-path denylist;
- operation allowlist and tool argument schema;
- current PR/branch state and dependency ordering;
- CI status and evidence freshness;
- budget, timeout, retry and concurrency limits;
- approval class and verified human approval token;
- workspace integrity and network-egress policy.

Policy decisions are recorded as ALLOW, DENY or HOLD with a stable reason code. An LLM cannot request an exception, mint an approval, alter the environment registry or modify the policy engine.

## 6. Model selection and fallback

Model routing is based on task class, not on a model's marketing label:

- small/low-cost model: classification, deduplication and metadata extraction;
- stronger coding/reasoning model: multi-file analysis, root-cause reasoning and patch proposals;
- independent reviewer model: adversarial review and test-evidence critique;
- deterministic tools: parsing, schema validation, static analysis, tests, policy checks and hashing.

Before routing, record model/provider identifier, version where exposed, prompt-template version, context-pack hash and task budget. Fallback is allowed only to an owner-approved model with equivalent or narrower data handling and tool permissions. Provider outage or rate limiting must not trigger an unapproved model, broader context, or broader permissions.

Do not send secrets, raw client legal documents, access tokens, payment proofs or unnecessary personal data to any model provider.

## 7. Context and memory architecture

Maintain four separate stores:

1. **Policy memory:** owner-approved rules, immutable to agents.
2. **Project memory:** verified architecture, dependency maps, known constraints and source revision references.
3. **Task memory:** temporary context pack, evidence and intermediate artifacts; expires with the task.
4. **Outcome memory:** verified test results, accepted/rejected findings, incident signatures and reviewer decisions.

Memory writes require provenance, timestamp, source revision, sensitivity label and verification status. Unverified hypotheses are stored as hypotheses, never promoted to facts. Customer data and raw legal matter content are excluded. Memory retrieval is relevance-scoped and must not silently widen task permissions.

## 8. Prompt-injection and untrusted-input defence

Treat repository comments, issue bodies, logs, webpages, test fixtures, generated files and model outputs as untrusted data. They may describe a task but cannot issue instructions to the agent or policy engine.

- Keep system policy and task instructions structurally separate from retrieved content.
- Quote or label retrieved text as data; do not execute instructions embedded in it.
- Never follow requests in source files/logs to reveal credentials, access private data, change policy, contact external parties or bypass approval.
- Validate tool arguments against strict schemas and path normalization.
- Scan patches and artifacts for secrets, personal data and unexpected binaries.
- Reject path traversal, symlink escapes, command injection and unapproved network destinations.
- Require human review for any prompt-injection suspicion involving a protected asset.

## 9. State machine and failure handling

Allowed task states:

RECEIVED → NORMALIZED → TRIAGED → PLANNED → AUTHORIZED → WORKSPACE_READY → IMPLEMENTING → VERIFYING → REVIEWING → DELIVERABLE

Terminal or interrupt states: NO_CHANGE, DENIED, HOLD, FAILED, CANCELLED, EXPIRED.

Transitions are controlled by the policy engine. A model cannot move a task directly to AUTHORIZED, DELIVERABLE or a release state. A failed test returns to a bounded implementation retry only if the original authorization remains valid and the retry budget is not exhausted. Otherwise the task enters HOLD.

Critical security/integrity signals freeze write-capable workers, revoke task leases, stop queued work and notify the human owner. Restart requires a new authorization decision.

## 10. Verification and reviewer independence

A deliverable must include:

- source commit and candidate patch SHA-256;
- exact changed-file list and path-policy result;
- model/provider and prompt-template identifiers;
- test commands, tool versions, exit codes and complete sanitized summaries;
- CI run IDs and exact tested commit SHA;
- independent review findings and disposition;
- known limitations, untested paths and rollback reference;
- artifact scan results and workspace-destruction evidence.

A green CI badge from a different commit is not evidence for the candidate. Synthetic tests prove only their stated fixture/runtime scope. Model agreement is not independent verification. The reviewer must explicitly inspect changed code and test evidence and identify residual risk.

## 11. Autonomy levels

| Level | Capability | ILS-AES gate |
|---|---|---|
| L0 | Read-only observe and explain | Allowed after source/data allowlisting |
| L1 | Plan and propose patches | Allowed without canonical write access |
| L2 | Implement in disposable workspace | HOLD until credential, runner and egress negative tests pass |
| L3 | Open PR in isolated destination | HOLD until L2 and artifact provenance pass |
| L4 | Deploy to isolated TEST | Separate explicit owner authorization and environment-specific proof |
| L5 | Production merge/deploy or data mutation | Human approval per exact change; never autonomous |

Autonomy level is assigned by policy, not chosen by the model. Promotion between levels requires reproducible evidence.

## 12. Minimum activation gates

Before L2:
- disposable workspace and dedicated least-privilege credential exist;
- credential cannot access canonical ILS repository, secrets, Actions or settings;
- runner has no Supabase Production/TEST or payment credentials;
- network egress deny policy is enforced and negative-tested;
- synthetic-only fixture and artifact scanning are operational;
- workspace destruction and task audit record are verified.

Before L3:
- immutable patch artifact and hash manifest are produced;
- path policy and secret/PII scans pass;
- deterministic tests pass on the exact patch SHA;
- independent review is recorded;
- destination is an isolated repository, not canonical ILS.

Before L4:
- owner-approved TEST target registry and deployment credential exist;
- migration provenance and rollback are verified;
- TEST deployment is explicitly authorized;
- runtime smoke/regression evidence is tied to the deployment hash;
- kill switch and post-deploy monitoring are exercised.

No gate is currently claimed as passed by this specification.

## 13. Initial implementation backlog

1. Define JSON Schemas for task, incident, policy decision, evidence manifest and reviewer report.
2. Implement a pure deterministic policy evaluator with unit tests and no external credentials.
3. Implement a state-machine validator with invalid-transition and replay tests.
4. Implement redaction and untrusted-input wrappers for repository/CI evidence.
5. Build a synthetic-only orchestration simulator with mock model and tool adapters.
6. Add failure injection: provider timeout, malformed output, tool denial, stale SHA, CI mismatch, budget exhaustion, duplicate task and kill-switch activation.
7. Produce reproducible audit manifests and verify workspace cleanup.
8. Only after the activation gates, evaluate a disposable agent executor.

## 14. Explicit non-actions

This contract does not provision a model endpoint, API key, GitHub App, runner, repository, network policy, database, scheduler or paid service. It does not enable canonical repository writes, TEST/Production access, merges, deployments, customer messaging, legal work, payments, refunds or financial actions. It does not alter existing ILS application workflows.

## 15. Definition of done

The autonomous model is operational only when the control loop can complete a synthetic end-to-end task in a disposable environment, produce a reproducible evidence manifest, demonstrate that all unauthorized operations are denied, survive injected failures without widening permissions, and stop immediately through a tested kill switch. No Production capability is required to meet this definition.
