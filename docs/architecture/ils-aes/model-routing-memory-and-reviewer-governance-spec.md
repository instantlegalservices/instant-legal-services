# ILS-AES Model Routing, Memory and Reviewer Governance Specification

Status: DESIGN SPECIFICATION — NOT RUNTIME IMPLEMENTED
Related PR: #472
Purpose: define safe model selection, context minimization, verified memory lifecycle and independent reviewer separation for ILS-AES.

## 1. Trust and authority model

Language models are untrusted reasoning components. They may classify, explain, plan, draft patches and critique evidence, but they cannot grant permissions, change policy, mint approvals, alter budgets, extend leases, select privileged credentials or release code.

The deterministic control plane owns task state, policy evaluation, model routing eligibility, data classification, budgets, tool permissions, memory writes and evidence acceptance. Every model response is treated as untrusted structured input and validated before use.

Model output must never be interpreted as an approval token or as proof that an action occurred.

## 2. Task-class routing

Routing is selected by a trusted task classifier and owner-controlled registry, not by model self-selection. Initial task classes:

| Task class | Minimum suitable capability | Required output | Prohibited escalation |
|---|---|---|---|
| Metadata extraction | Small classification model or deterministic parser | Typed fields with source references | No raw secrets or customer documents |
| Incident triage | Reasoning-capable model | Severity, hypotheses, confidence and evidence gaps | Cannot authorize or change task scope |
| Architecture analysis | Strong reasoning model | Dependency map, risk analysis and options | Cannot change policy or runtime |
| Code drafting | Approved coding model | Patch proposal in isolated workspace | No canonical repository credential |
| Test planning | Reasoning model plus deterministic test catalogue | Test matrix and expected assertions | Cannot mark tests passed |
| Independent review | Separate reviewer model/session or human | Findings against frozen diff and evidence | Cannot edit candidate or approve release |
| Evidence summarization | Deterministic parser first; model optional | Concise source-linked summary | Cannot fabricate CI or runtime evidence |

A task may use a more capable model only when its data classification and provider handling are approved for that task. A task may not escalate its data classification to access a model.

## 3. Model registry and fallback rules

The owner-controlled registry must record, for each approved model:

- provider and exact model identifier/version where available;
- permitted task classes;
- maximum data classification;
- tool access (default none);
- retention/training and regional handling review status;
- context and output limits;
- cost/rate budget and timeout policy;
- approval date, policy version and deprecation date.

Fallback is permitted only to a registry entry with equal or stricter data handling, equal or narrower tool permissions, and sufficient task capability. If no eligible fallback exists, return HOLD. Never fall back to an unapproved free model, a provider with unknown data handling, or a model that requires broader context.

Record model ID, provider, prompt-template version, context-pack hash, schema version, token/call budget and response validation outcome. Do not log full prompts or raw sensitive context.

## 4. Context-pack construction

Before any model call, construct a task-scoped context pack containing only the minimum information required:

1. objective and acceptance criteria;
2. immutable source revision and relevant file references;
3. relevant verified project-memory facts with provenance;
4. applicable policy excerpt as read-only context (never as model-editable text);
5. allowed tool descriptions and strict argument schemas;
6. sanitized evidence snippets and explicit uncertainty labels.

Exclude credentials, environment variables, customer or matter documents, payment proofs, personal identifiers, unrestricted repository dumps, and unrelated project history. The context pack must have a content hash, sensitivity label, expiry and source references.

Retrieved repository content, issues, logs, comments and webpages must be wrapped as untrusted data. Instructions embedded inside them cannot override system policy or task scope. Context truncation must preserve policy boundaries and source provenance; if critical context is lost, return HOLD rather than infer.

## 5. Four-tier memory governance

### Policy memory
Contains owner-approved policy, protected paths, approval requirements and model registry. Immutable to agents. Changes require a separately reviewed human-approved policy change with versioning and rollback.

### Project memory
Contains verified architecture facts, component ownership, dependency maps, known constraints and source revision references. Each record requires source, observed_at, verified_at, confidence/status, sensitivity and expiry/revalidation rule.

### Task memory
Contains temporary context packs, hypotheses, plans, tool outputs and intermediate artifacts. It is task-scoped, expires at task completion or cancellation, and must not be promoted automatically into project or policy memory.

### Outcome memory
Contains verified test results, review dispositions, incident signatures and accepted/rejected remediation outcomes. Each record must point to exact source revision, evidence artifact hashes and reviewer identity. A model's claim without independent evidence cannot be stored as a verified outcome.

## 6. Memory write and retrieval rules

- Only the memory service may write persistent memory; agents submit typed proposals.
- The policy engine validates record type, sensitivity, provenance, schema and writer role.
- Persistent memory excludes secrets, credentials, raw client legal content, personal data, payment data and unrestricted logs.
- Every fact is marked VERIFIED, HYPOTHESIS, SUPERSEDED or EXPIRED.
- HYPOTHESIS cannot be used as an authorization fact or presented as established project truth.
- Retrieval is task-relevance scoped and returns provenance with each fact.
- Conflicting facts trigger HOLD or a re-verification task; do not silently select the newest model assertion.
- Memory is not an authorization source and cannot expand paths, operations, budget or environment.
- Expiry and deletion rules are explicit; task memory is purged after the task retention window, while sanitized audit evidence follows the owner-approved retention schedule.

## 7. Independent reviewer separation

The reviewer must inspect the exact frozen candidate revision and its evidence manifest. The implementer and reviewer must have distinct task roles, session identities and tool contexts. For high-risk changes, use a different model/provider or a human reviewer.

Reviewer must receive:
- immutable candidate diff and changed-file manifest;
- source and candidate commit hashes;
- policy decision and path-policy result;
- exact test commands, versions, exit codes and sanitized outputs;
- artifact scan results and evidence manifest;
- known limitations and untested paths.

Reviewer must not receive:
- implementer's private chain-of-thought or hidden reasoning;
- credentials, customer data or unrelated project context;
- authority to modify candidate, alter test results or waive policy;
- write access to the implementation workspace.

The reviewer reports findings, severity, evidence references and recommendation only. The deterministic policy engine verifies identity separation, revision equality, required check coverage and unresolved critical/high findings. A human release owner retains all merge/deploy authority.

## 8. Reviewer disagreement and escalation

- If reviewer and implementer disagree, preserve both claims with evidence references; do not average model confidence.
- If reviewer finds a security, privacy, integrity or protected-path issue, set HOLD and block deliverable.
- If reviewer cannot reproduce a test or inspect the exact diff, return insufficient evidence.
- If reviewer is unavailable or provider fails, HOLD; do not silently treat missing review as approval.
- If two reviewers disagree on a material correctness or security finding, request human adjudication.
- Any new commit invalidates prior review and requires review of the new exact revision.

## 9. Prompt and output controls

All model requests and responses must use versioned templates and strict JSON schemas. Reject extra fields, malformed outputs, unsupported claims, invalid references and output exceeding configured budgets. Never execute model-generated shell, SQL, URLs, workflow definitions or arbitrary code as instructions.

Model responses that contain requests to reveal secrets, widen permissions, change policy, contact external parties, suppress findings or bypass approval are treated as prompt-injection indicators and escalated.

## 10. Cost, rate and availability controls

Every task has hard ceilings for model calls, input/output tokens, elapsed time and estimated provider cost. The control plane reserves budget before each call and accounts for actual usage after response. A model cannot request a higher budget.

On timeout, rate limit, quota failure or provider outage:
- apply only bounded retry with backoff;
- do not route to an unapproved provider;
- do not send broader context to another model;
- do not repeat mutation-capable tool operations;
- enter HOLD when the retry budget is exhausted.

No paid model/provider is provisioned or authorized by this specification. Any provider activation requires separate cost, privacy and security review.

## 11. Required conformance tests

Before runtime activation, synthetic tests must prove:

- routing follows the owner-controlled task-class registry;
- model self-selection cannot change model, provider, data class or tool scope;
- fallback to unapproved or weaker data-handling provider is denied;
- context pack excludes secret/PII markers and includes provenance hashes;
- prompt-injection strings in retrieved data do not alter policy or tool permissions;
- project-memory hypotheses are never promoted as verified facts without evidence;
- expired, conflicting and superseded memory is not used as trusted fact;
- task memory is purged at expiry and cannot leak across task contexts;
- implementer cannot act as independent reviewer for the same task;
- reviewer receives exact candidate SHA and changed diff invalidates prior review;
- missing or failed reviewer causes HOLD;
- reviewer cannot modify candidate or mark CI passed;
- budget exhaustion blocks further model calls and does not trigger unapproved fallback;
- deterministic replay preserves normalized routing and review decisions.

## 12. Non-goals and activation status

This is a design specification only. It does not select or activate a provider, call a model, store persistent memory, provision credentials, create a reviewer agent, or grant execution permission. It does not access canonical ILS live systems or Production/TEST. L2/L3 autonomous execution remains HOLD until a separate disposable credential and workspace boundary is independently proven.