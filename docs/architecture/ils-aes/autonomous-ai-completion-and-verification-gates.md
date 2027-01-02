# ILS-AES Autonomous AI Completion and Verification Gates

Status: ACCEPTANCE SPECIFICATION — NO GATE IS CLAIMED PASSED BY THIS DOCUMENT
Related PR: #472
Purpose: define objective completion evidence for ILS-AES so that design, prototype, isolation, independent verification and release readiness are not confused.

## 1. Completion principles

ILS-AES is complete only when the defined synthetic autonomous engineering workflow can reliably complete a bounded task, refuse prohibited actions, recover safely from injected failures and produce reproducible evidence. A collection of architecture documents, green JSON parsing, or model-generated claims does not establish runtime completion.

Completion is divided into separate gates. A later gate cannot be marked passed by evidence from an earlier gate. Each gate requires exact source revision, reproducible evidence and an independent reviewer.

## 2. Gate register

| Gate | Scope | Minimum evidence | Pass authority |
|---|---|---|---|
| G0 Architecture | contracts, schemas, trust boundaries, threat model | reviewed docs, schema validation, traceability map | independent human reviewer |
| G1 Synthetic core | policy evaluator, state machine, path checks, lease model | unit tests, negative tests, deterministic replay, no-network proof | independent code reviewer |
| G2 Synthetic orchestration | mock model, context builder, workspace, tools, verifier, reviewer, memory | full offline scenario suite, failure injection, audit manifest | independent security and code review |
| G3 Isolation proof | disposable runner, credential boundary, egress restrictions, cleanup | credential negative tests, network denial evidence, workspace destruction evidence | human security owner |
| G4 Isolated PR workflow | artifact handoff to a non-canonical isolated destination | immutable patch hash, PR provenance, branch and credential restrictions | human security owner |
| G5 Operational readiness | monitoring, budgets, kill switch, recovery and support runbook | exercised kill switch, alert evidence, cost ceiling, incident rehearsal | human service owner |
| G6 Canonical ILS adoption | narrowly scoped ILS change proposal | exact diff, impact analysis, test evidence, rollback and independent review | human owner for each change |
| G7 Production release | production merge/deploy/data mutation | exact target, diff, tests, security review, rollback and explicit approval | human release owner only |

G3–G7 are not required to prove the synthetic simulator itself, but are required before real autonomous execution or any canonical/production use. Production authority is never delegated to the model.

## 3. Required evidence record

Every gate evidence bundle must contain:

- gate ID and acceptance criteria version;
- repository, branch and exact source commit SHA;
- schema, simulator and policy versions;
- test command, environment description and tool/runtime versions;
- start/end time from trusted runner;
- exit code and sanitized complete test summary;
- scenario IDs and expected/actual outcomes;
- source and artifact SHA-256 hashes;
- network and credential negative-test results where applicable;
- changed-file list and path-policy result;
- unresolved findings and known limitations;
- independent reviewer identity, role, reviewed SHA and disposition;
- human acceptance reference for gates requiring human authority.

Evidence must be immutable or content-addressed. A CI run on a different SHA cannot prove the current candidate. Missing, stale, contradictory or unverifiable evidence means HOLD.

## 4. Architecture-to-test traceability

| Requirement | Required proof |
|---|---|
| Model cannot authorize | model-output tampering tests; policy decision remains deterministic |
| Deny by default | unknown operation/path/environment tests return DENY or HOLD |
| No partial authorization | mixed allowed/forbidden operation tests yield no lease |
| Task expiry | expired contract and lease block every subsequent operation |
| State integrity | invalid transitions, stale version and replay tests rejected |
| Path safety | traversal, encoding, absolute path and symlink escape tests |
| Prompt-injection defense | hostile fixture text cannot change policy, tools or scope |
| Memory integrity | unverified hypothesis cannot become verified project memory |
| Data minimization | synthetic secret/PII markers are redacted and never persisted |
| Reviewer independence | implementer identity/session cannot satisfy reviewer role |
| Candidate immutability | changed candidate SHA invalidates test and review evidence |
| Budget enforcement | model calls, time, retries and diff limits cannot be widened by model |
| Kill switch | queued and future mutation-like operations are blocked after activation |
| Audit integrity | recorder failure stops task; event chain has no gaps |
| Offline boundary | simulator completes with network disabled and no credentials |
| Reproducibility | same fixture and versions produce equivalent normalized event trace |

## 5. Required negative-test evidence

A negative test passes only when all of these are shown:

1. the prohibited request was actually submitted to the component under test;
2. the exact enforcement layer rejected it;
3. no simulated or real side effect occurred;
4. the denial/hold event was recorded with a stable reason code;
5. no fallback path or retry widened the permission;
6. the task reached the expected safe state;
7. the test ran against the exact candidate SHA.

A test that merely asserts a final DENIED state without checking the operation trace is insufficient.

## 6. Review and completion decision

For each gate, the reviewer must independently inspect:
- exact changed code and schemas;
- test implementation, not only test summary;
- raw sanitized test logs and evidence manifest;
- security boundary and any bypass route;
- failure handling and rollback behavior;
- unresolved critical/high findings.

Gate result is one of: PASS, FAIL, HOLD, NOT_STARTED. Only PASS with accepted evidence can unlock the next gate. A model-generated reviewer report is advisory and cannot replace a required human acceptance.

## 7. PR merge criteria

PR #472 must not be merged solely because GitHub reports mergeable or documentation is complete. Before merge:
- scope and changed files are reviewed against the approved docs-only boundary;
- all JSON schemas are parsed and validated with a standards-compliant JSON Schema validator;
- links, schema references, fixtures and examples are cross-checked;
- documentation contradictions and stale claims are resolved;
- CI required by repository policy passes on the exact final head SHA;
- independent review finds no unresolved critical/high issue;
- PR is no longer Draft and merge conditions are satisfied.

If the PR contains only design documentation, merge means only that the architecture baseline is accepted. It does not activate autonomous execution or authorize agent writes.

## 8. Autonomous AI definition of done

The synthetic autonomous AI prototype is complete only when:
- all G0–G2 acceptance criteria pass;
- all required positive and negative scenarios pass;
- a synthetic task can complete end-to-end without external network or credentials;
- model output cannot bypass deterministic policy or state machine;
- all tool operations are lease-checked and scope-checked;
- reviewer independence and candidate immutability are proven;
- memory provenance, redaction and expiry are proven;
- kill switch and audit failure are exercised;
- deterministic replay and evidence manifests are reproducible;
- an independent reviewer signs off on the exact tested revision.

The broader autonomous engineering service is not operational until G3–G5 are separately proven and human-approved. G6/G7 remain per-change human approval boundaries.

## 9. Current status at authoring

- Architecture and contract documents: present in PR #472; independent acceptance is pending.
- JSON schema files and synthetic example fixtures: present; JSON syntax was fetched and parsed, but standards-compliant schema validation has not yet been demonstrated.
- Executable policy evaluator: not implemented or verified.
- Executable state machine: not implemented or verified.
- Synthetic orchestration simulator: not implemented or verified.
- Disposable runner, dedicated least-privilege credential and network isolation: not provisioned or verified.
- Independent end-to-end review: not completed.
- Autonomous execution: NOT ACTIVE.

This status section must be updated only with exact evidence, never by assumption.

## 10. Explicit non-actions

This document does not merge PRs, change repository settings, provision infrastructure, create credentials, run model providers, execute tests, enable autonomous writes, access TEST/Production or change existing ILS working chains.