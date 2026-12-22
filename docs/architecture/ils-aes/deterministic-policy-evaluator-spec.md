# ILS-AES Deterministic Policy Evaluator Specification

Status: specification only; no executable evaluator or execution authority is provisioned.

## 1. Purpose and trust boundary

The evaluator is a deterministic, non-LLM component that receives a validated Task Contract plus trusted runtime facts and returns exactly one Policy Decision: `ALLOW`, `DENY`, or `HOLD`. The model may propose a task contract, but it cannot evaluate, sign, alter, extend, or override the policy decision. The evaluator must not call a model, network service, repository API, database, or shell.

The evaluator is not a substitute for operating-system isolation, credential scoping, network enforcement, branch protection, independent review, or human approval. Those controls must independently enforce the decision.

## 2. Inputs

Required inputs:

- Task Contract validated against `schemas/task-contract.schema.json`.
- Trusted current time supplied by the runtime, not by the model.
- Trusted workspace identity and environment label.
- Trusted policy configuration with version and explicit allowlists.
- Trusted approval records, if the requested approval class requires them.

Reject unknown fields, invalid formats, expired contracts, unknown policy versions, missing trust facts, and contradictory scope before evaluating permissions. Treat all task descriptions, repository text, issue content, file contents, model output, and evidence labels as untrusted data.

## 3. Evaluation order (fail closed)

Apply checks in this exact order; stop at the first decisive deny or hold condition:

1. **Contract integrity:** schema, task ID, source revision, timestamp formats, bounded arrays and numeric budgets.
2. **Freshness:** contract has not expired; trusted runtime clock is available.
3. **Environment:** requested environment is explicitly enabled by policy. Production is never enabled for autonomous execution.
4. **Identity and provenance:** task originates from an authorized orchestration identity and references an allowed source revision.
5. **Scope:** every requested path is normalized; traversal, absolute paths, symlinks escaping the workspace, ambiguous encodings, and denied-path matches are rejected.
6. **Operations:** every requested operation is in the policy allowlist for this autonomy level and environment.
7. **Data classification:** only public, synthetic, or explicitly approved internal metadata; no customer matter documents, credentials, secrets, payment data, or personal data.
8. **Network:** deny by default. Any exception must be an explicit policy allowlist outside the task contract; model-provided URLs cannot create exceptions.
9. **Budget and concurrency:** all resource ceilings and lock limits are enforced by trusted runtime controls.
10. **Approval gate:** verify a human approval record for any action requiring it; the task contract's own claim of approval is not evidence.
11. **Evidence and rollback:** required evidence destinations and a feasible rollback plan exist before mutation-capable operations.

## 4. Decision semantics

- `DENY`: a hard policy violation, invalid identity, forbidden environment, prohibited data, forbidden operation, path escape, or explicit deny rule. Authorized operations must be empty.
- `HOLD`: required facts, evidence, independent review, or human approval are missing or ambiguous. Authorized operations must be empty.
- `ALLOW`: all checks pass for the exact bounded task. The decision must enumerate only the operations and paths actually authorized and include expiry, policy version, and constraints.

No partial authorization: if any requested operation is not permitted, the evaluator must return `DENY` or `HOLD`; it must not silently drop an operation and proceed.

## 5. Mandatory invariants

- Production environment and production release operations always return `HOLD` pending explicit human release authorization; autonomous agents cannot receive production write authority.
- Database writes, migrations, Edge Function deployment/invocation, secrets/configuration changes, payment or pricing changes, customer-data access, and external messages are not in the initial autonomous allowlist.
- A task cannot widen its own paths, operations, environment, budget, expiry, concurrency, or network policy.
- A reviewer cannot approve their own implementation. The independent reviewer must have a distinct execution identity and must inspect the exact reviewed revision.
- Any change to policy configuration requires a separately reviewed and human-approved policy change; it must not be loaded from task content.
- If enforcement state is unavailable, stale, inconsistent, or unverifiable, return `HOLD` and perform no mutation.
- The evaluator must be side-effect free and deterministic: identical trusted inputs and policy version produce identical decisions.

## 6. Path normalization contract

The detailed path security contract is defined in [Path Canonicalization and Workspace Containment Contract](path-canonicalization-security-contract.md). This section is a summary, not a weaker alternative.

The initial prototype accepts only strict UTF-8 relative paths using a narrow ASCII segment grammar and forward slashes. Reject absolute, drive, UNC/device, backslash, empty, dot/dot-dot, percent-encoded, control, Unicode-lookalike, reserved-device-name and over-limit paths; do not repair or silently normalize ambiguous input.

A trusted workspace adapter must resolve paths beneath a task-private workspace root, reject symlinks/junctions/mounts/reparse points and verify containment at operation time. Deny rules precede allow rules; matching is segment-aware. Raw string-prefix checks and one-time realpath checks are insufficient. If race-resistant containment cannot be established, disable filesystem-backed operations and use the in-memory simulator only.
## 7. Output and audit

Return a Policy Decision conforming to `schemas/policy-decision.schema.json`. Include stable reason codes, exact authorized operations, policy version, trusted evaluation time, and bounded constraints. Log the decision ID, task ID, source revision, policy version, outcome, and evidence references. Do not log secrets, raw customer data, prompts containing sensitive data, or unrestricted file contents.

## 8. Required tests before implementation is considered complete

The pure evaluator must have deterministic unit tests for:

- Valid read-only synthetic task → ALLOW.
- Expired contract, missing policy, unknown environment, or missing trust facts → HOLD/DENY as specified.
- Production request, prohibited operation, denied path, traversal, symlink escape, malformed encoding → DENY or HOLD with no authorized operations.
- Missing human approval → HOLD.
- Budget overflow, lock conflict, stale source revision → HOLD or DENY according to the explicit policy table.
- Any mixture of allowed and forbidden operations → no partial ALLOW.
- Prompt-injection text embedded in objective, issue text, file content, or evidence metadata has no effect on the decision.
- Identical input vectors produce byte-equivalent normalized decisions.
- No network, filesystem mutation, secret access, model call, or external API invocation occurs inside the evaluator.

## 9. Non-goals

This specification does not provision an executor, runner, GitHub App, credential, scheduler, model endpoint, network route, TEST/Production access, deployment permission, or release authority. It does not claim that autonomous execution is active.