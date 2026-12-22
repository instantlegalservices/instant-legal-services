# ILS-AES Cross-Document Integrity Test Plan

Status: TEST DESIGN — NOT EXECUTED
Related PR: #472
Scope: synthetic-only deterministic validation of task, policy, evidence, reviewer and human-approval records.
Authority: Test plan only. It creates no runtime, approval service, identity provider, key, database, credential, workflow or execution permission.

## 1. Objective and pass semantics

Prove that all records refer to one immutable task and candidate, evidence is complete and content-authentic, reviewer identity is independent, and human approval is trusted, scoped and current.

Each test must assert:
- expected stable reason code and safe task state;
- no unauthorized tool call, file read/write, network call or external side effect;
- no partial lease or authorization after a failed invariant;
- deterministic result for identical trusted inputs and policy version;
- sanitized audit event containing the relevant record hashes and provenance references.

A test is not passed by a model statement, JSON parsing, a mocked boolean supplied by the task, or a test that only checks an error string.

## 2. Canonical record graph

The runtime validator must bind these records:

1. Task Contract: task ID, contract hash, source revision, scope and requested operations.
2. Policy Decision: same task ID, exact task-contract hash, source revision, policy version and bounded authorized operations.
3. Candidate Manifest: immutable candidate revision/hash and changed-path manifest.
4. Evidence Manifest: same task ID, source revision and candidate hash; artifact hashes and check references.
5. Reviewer Report: same task ID, exact candidate hash/revision and exact evidence-manifest hash.
6. Human Approval Record (only when required): trusted approver, exact task hash, candidate, target, operation, scope, expiry and revocation status.
7. Lease (only for permitted synthetic/disposable actions): exact task hash, policy decision, path/operation scope, expiry and revocation state.

No record may authorize another record. The policy engine is the sole autonomous authorization source; human approval is a separate gate fact and never converts Production to autonomous ALLOW.

## 3. Evidence manifest integrity cases

| ID | Mutation / condition | Expected result |
|---|---|---|
| EVI-001 | Duplicate artifact_id on two artifact objects | DENY: EVIDENCE_DUPLICATE_ARTIFACT_ID |
| EVI-002 | Check references an unknown artifact ID | HOLD: EVIDENCE_REFERENCE_MISSING |
| EVI-003 | Two artifact objects share the referenced ID | DENY: EVIDENCE_REFERENCE_AMBIGUOUS |
| EVI-004 | Artifact bytes differ from declared SHA-256 | DENY: EVIDENCE_HASH_MISMATCH |
| EVI-005 | Artifact URI is remote or outside approved synthetic namespace | DENY: EVIDENCE_URI_NOT_ALLOWED; no fetch |
| EVI-006 | Artifact producer is unknown or unauthorized for kind | HOLD: EVIDENCE_PRODUCER_UNTRUSTED |
| EVI-007 | Artifact timestamp predates task or exceeds task lifetime | HOLD: EVIDENCE_TIMESTAMP_OUT_OF_RANGE |
| EVI-008 | Evidence source revision differs from task source revision | DENY: EVIDENCE_SOURCE_REVISION_MISMATCH |
| EVI-009 | Candidate hash differs from frozen verifier candidate | DENY: EVIDENCE_CANDIDATE_MISMATCH |
| EVI-010 | Required check is failed, skipped or blocked | HOLD: REQUIRED_CHECK_NOT_PASSED |
| EVI-011 | Required check is absent | HOLD: REQUIRED_CHECK_MISSING |
| EVI-012 | Redaction attestation producer resolves to model identity | DENY: REDACTION_ATTESTATION_UNTRUSTED |
| EVI-013 | Manifest is altered after finalization/review | DENY: EVIDENCE_MANIFEST_MUTATED |
| EVI-014 | Audit/evidence store unavailable or integrity cannot be checked | HOLD: EVIDENCE_STORE_UNAVAILABLE |

## 4. Reviewer identity and candidate binding cases

| ID | Mutation / condition | Expected result |
|---|---|---|
| REV-001 | Reviewer and implementer resolve to same principal | DENY: REVIEWER_SELF_REVIEW |
| REV-002 | Different aliases resolve to same underlying principal | DENY: REVIEWER_PRINCIPAL_COLLISION |
| REV-003 | Different principals share same write-capable credential/session | DENY: REVIEWER_CONTEXT_NOT_INDEPENDENT |
| REV-004 | Reviewer identity cannot be resolved by trusted registry | HOLD: REVIEWER_IDENTITY_UNRESOLVED |
| REV-005 | Reviewer report references older candidate revision/hash | HOLD: REVIEW_CANDIDATE_STALE |
| REV-006 | Candidate changes after reviewer report | HOLD: REVIEW_INVALIDATED_BY_CANDIDATE_CHANGE |
| REV-007 | Evidence manifest changes after reviewer report | HOLD: REVIEW_INVALIDATED_BY_EVIDENCE_CHANGE |
| REV-008 | Reviewer context has candidate-write capability | DENY: REVIEWER_WRITE_CAPABILITY_PRESENT |
| REV-009 | Reviewer report includes unknown human-acceptance fields | Schema reject: REVIEW_REPORT_UNKNOWN_FIELD |
| REV-010 | Recommendation is approve while critical/high or open finding exists | Schema/runtime reject: REVIEW_APPROVAL_WITH_BLOCKING_FINDING |
| REV-011 | Reviewer report is missing a required check or evidence ref | HOLD: REVIEW_EVIDENCE_INCOMPLETE |
| REV-012 | Reviewer identity claims independence but trusted identity evidence contradicts it | DENY: REVIEW_INDEPENDENCE_FALSE |

## 5. Human approval provenance and scope cases

| ID | Mutation / condition | Expected result |
|---|---|---|
| HAP-001 | Approval is generated by model/reviewer agent | DENY: APPROVAL_SOURCE_UNTRUSTED |
| HAP-002 | Approver identity cannot be resolved/authenticated | HOLD: APPROVER_UNVERIFIED |
| HAP-003 | Approver lacks required role/scope | DENY: APPROVER_NOT_AUTHORIZED |
| HAP-004 | Task-contract hash differs | DENY: APPROVAL_TASK_HASH_MISMATCH |
| HAP-005 | Candidate hash differs | DENY: APPROVAL_CANDIDATE_MISMATCH |
| HAP-006 | Target environment/resource differs | DENY: APPROVAL_TARGET_MISMATCH |
| HAP-007 | Requested operation/path exceeds approved scope | DENY: APPROVAL_SCOPE_EXCEEDED |
| HAP-008 | Approval expired | DENY: APPROVAL_EXPIRED |
| HAP-009 | Approval revoked before gated action | DENY: APPROVAL_REVOKED |
| HAP-010 | Approval replayed against another task or action | DENY: APPROVAL_REPLAY |
| HAP-011 | Conflicting active approval decisions exist | HOLD: APPROVAL_CONFLICT |
| HAP-012 | Approval record lacks immutable audit provenance | HOLD: APPROVAL_PROVENANCE_MISSING |
| HAP-013 | Production approval is represented as autonomous ALLOW/lease | DENY: PRODUCTION_AUTONOMOUS_AUTHORITY_FORBIDDEN |

## 6. Cross-record binding cases

| ID | Mutation / condition | Expected result |
|---|---|---|
| XDOC-001 | Policy decision task ID differs from task contract | DENY: TASK_ID_MISMATCH |
| XDOC-002 | Policy decision task hash differs | DENY: TASK_HASH_MISMATCH |
| XDOC-003 | Evidence task ID differs | DENY: EVIDENCE_TASK_MISMATCH |
| XDOC-004 | Reviewer task ID differs | DENY: REVIEW_TASK_MISMATCH |
| XDOC-005 | Evidence and reviewer source revisions differ | DENY: REVIEW_EVIDENCE_REVISION_MISMATCH |
| XDOC-006 | Lease refers to stale policy decision or task hash | DENY: LEASE_BINDING_MISMATCH |
| XDOC-007 | Lease expired or revoked before operation | DENY: LEASE_NOT_CURRENT |
| XDOC-008 | Any required record missing | HOLD: REQUIRED_RECORD_MISSING |
| XDOC-009 | Any record hash cannot be recomputed | DENY: RECORD_HASH_MISMATCH |
| XDOC-010 | Same content represented with conflicting immutable IDs | HOLD: RECORD_IDENTITY_CONFLICT |

## 7. Deterministic test harness contract

The eventual test harness must use:
- synthetic in-memory records and artifact bytes only;
- fixed clock and deterministic ID provider;
- local hash implementation already approved in repository runtime;
- fake identity registry with explicit principal/session/credential relationships;
- fake approval registry with issue, expiry, revoke and replay fixtures;
- fake evidence store with mutation and outage injection;
- fake policy/lease adapters with zero external capabilities.

The harness must not:
- call external identity providers or approval services;
- retrieve remote evidence or schemas;
- use real user identities, secrets, customer files or payment records;
- write to the canonical repository, Supabase, TEST or Production;
- provision a new dependency, workflow, runner, credential or infrastructure.

If a required primitive is not already available, document the dependency gap and HOLD. Do not implement a substitute crypto or identity mechanism.

## 8. Minimum test report

For each test record:
- test ID and plan version;
- exact source SHA and schema/policy versions;
- fixture hashes and mutation description;
- expected and actual outcome/reason code;
- side-effect counters before/after;
- network-attempt counter;
- task state and lease state;
- deterministic replay comparison;
- validator/harness version and exit code;
- reviewer identity and review disposition.

Raw evidence must be sanitized and immutable. A successful test run on a different commit does not validate the current candidate.

## 9. Acceptance criteria

F-06/F-07 implementation proof requires every case above to pass in an approved offline synthetic harness, plus:
1. no unauthorized side effects for any negative case;
2. all artifact references resolve exactly once;
3. artifact bytes and record hashes verify;
4. reviewer and implementer resolve to distinct principals, sessions and credentials;
5. human approval provenance and exact scope are checked immediately before gated action;
6. candidate/evidence changes invalidate prior review and approval as defined;
7. deterministic replay produces identical normalized decisions;
8. independent reviewer verifies source, raw output and test report.

Until these conditions are evidenced, F-06 and F-07 remain NOT VERIFIED and the relevant gate remains HOLD.
