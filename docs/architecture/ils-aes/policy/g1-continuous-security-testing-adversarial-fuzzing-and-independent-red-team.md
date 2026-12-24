# G1 Continuous Security Testing, Adversarial Fuzzing and Independent Red-Team Verification

Status: DESIGN ONLY — NO LIVE TARGET TESTING, SECURITY TOOLING, FUZZING INFRASTRUCTURE OR RUNTIME CHANGE AUTHORIZED

## 1. Purpose and scope

Define a controlled verification programme for future ILS-AES security controls. The programme combines deterministic unit/contract tests, property-based testing, parser and protocol fuzzing, stateful adversarial schedules, differential verification, fault injection, abuse-case testing and independent red-team review.

This is a testing-governance design. It does not claim the current ILS website, APIs, Supabase projects, payment system, repositories or production infrastructure have been penetration-tested. No live target was probed and no testing tool, dependency, workflow, credential or runtime setting was changed.

## 2. Core testing principles

1. Test only explicitly authorized, isolated targets and synthetic data.
2. Default to non-destructive, bounded tests with explicit scope and stop conditions.
3. Treat test harnesses, generated inputs and model-produced cases as untrusted.
4. Every test is bound to exact source commit, workflow revision, environment and policy generation.
5. A test pass proves only the tested property under stated assumptions.
6. Mock tests cannot close real persistence, identity, network, sandbox or side-effect gates.
7. Independent oracle and implementation must not share the same critical logic where feasible.
8. Fuzzing must be reproducible from recorded seeds, corpus digests and tool versions.
9. Minimize sensitive data; use synthetic identities, documents and tenants.
10. No test can bypass production safeguards or send real payments/messages/filings.
11. Findings must be triaged by impact, exploitability, exposure and confidence.
12. Critical unresolved findings force HOLD and block release.
13. AI can propose test cases and summarize evidence, but cannot self-certify closure.
14. Retest fixes and regression cases against the exact candidate.
15. Report scope limitations and untested assumptions explicitly.

## 3. Authorization and scope control

Each campaign requires a signed/approved test plan containing:
- target repository, service, commit and environment;
- owner and authorizing authority;
- permitted test classes and explicit exclusions;
- data classification and synthetic-data confirmation;
- time window, rate limits and resource ceilings;
- network and account scope;
- destructive-test prohibition or separately approved isolated exception;
- stop conditions and emergency contacts;
- evidence handling, retention and disclosure rules;
- rollback/cleanup plan.

No production testing is implied by a repository PR. Production, third-party systems, payment gateways, customer accounts and government services are out of scope unless separately and explicitly authorized by their owners.

## 4. Layered verification strategy

### 4.1 Static and source-level checks
Review source for unsafe parsing, authorization gaps, secret exposure, unsafe deserialization, injection, SSRF, path traversal, insecure defaults, race conditions and policy bypass. Static findings require human triage; tool output is not ground truth.

### 4.2 Unit and contract tests
Verify deterministic functions, strict schemas, canonicalization, state transitions, deny/hold behavior, error handling and backward compatibility. Include negative and boundary cases.

### 4.3 Property-based and metamorphic tests
Define invariants and generate valid/invalid inputs. Examples: canonicalization idempotence, deterministic evaluation for identical trusted inputs, no privilege increase from adding untrusted fields, deny monotonicity for revocation, and no cross-tenant result under tenant-context changes.

### 4.4 Fuzzing
Fuzz parsers, schema validators, canonical encoders, protocol framing, signature envelopes, policy manifests and state-machine inputs in isolated harnesses. Bound memory, CPU, input size and execution time. Preserve crashing inputs and minimize them to reproducible cases.

### 4.5 Stateful/concurrency testing
Explore concurrent approval, nonce consumption, revocation, policy activation, stop-state changes, witness advancement, retry and recovery schedules across independent processes and restarts. A single-process queue test does not prove distributed atomicity.

### 4.6 Differential verification
Compare implementation output with an independently written reference oracle and normative vectors. Investigate every mismatch; do not resolve mismatches by automatically trusting the implementation under test.

### 4.7 Integration and end-to-end tests
Use disposable infrastructure with real boundary components where gate closure requires them: independent identity, durable state, key authority, storage, sandbox, network policy and external-side-effect simulator. Label mocks and simulations clearly.

### 4.8 Independent red-team review
Review trust assumptions, abuse paths, operator bypasses, failure modes and evidence quality. Red-team scope must be authorized and separate from implementation ownership.

## 5. Test oracle quality

An oracle must be independently derived from normative contracts and security invariants. It must not import the same evaluator/helper functions whose correctness it is validating. Maintain:
- normative input/output vectors;
- explicit preconditions and postconditions;
- expected reject/hold/error classes;
- versioned oracle source and digest;
- reviewer sign-off;
- differential mismatch records.

For cryptographic behavior, use approved standard vectors and vetted implementations; do not create custom cryptographic test expectations from the implementation itself.

## 6. Fuzzing corpus and mutation policy

Corpus sources:
- hand-authored boundary and negative cases;
- minimized historical regressions;
- generated schema-valid and schema-invalid structures;
- malformed encodings and duplicate fields;
- truncation, extension, reordering and type-confusion variants;
- concurrency schedule traces;
- synthetic protocol transcripts.

Mutations must preserve provenance metadata and remain within resource limits. Reject corpus entries containing real customer data, secrets or credentials. Deduplicate by normalized input and behavior, while retaining distinct security outcomes.

Every crash, hang, unexpected allow, policy downgrade or state inconsistency becomes a minimized regression test with a unique identifier.

## 7. Security invariants to test

- Invalid, missing or unauthenticated trust evidence never becomes trusted.
- Unknown critical fields and ambiguous encodings are rejected.
- Canonicalization has one normative representation.
- Caller-controlled fields cannot assert trusted identity, role or assurance.
- Revocation and emergency stop cannot be bypassed by retries or stale state.
- Concurrent one-time authorization yields no duplicate commit.
- Tenant context is server-derived and bound to each object operation.
- No side effect occurs before authorization and commit-time revalidation.
- Policy generation cannot roll back.
- AI output cannot grant capabilities or approve policy.
- Secrets do not enter logs, traces, prompts or artifacts.
- Recovery cannot resurrect revoked access or deleted data.
- Artifact signature and provenance bind the exact release candidate.
- Failures are fail-closed where confidentiality, integrity or authorization is at risk.

## 8. Concurrency and distributed-state campaign

Test schedules across at least two independent processes and restart boundaries. Include:
- same nonce, same task, simultaneous requests;
- revocation racing with approval consumption;
- stop-state activation racing with side-effect commit;
- policy activation racing with stale evaluator;
- witness failover with old and new leader;
- lease expiry and clock skew;
- duplicate, delayed, reordered and lost messages;
- process crash before/after durable commit;
- network partition and split brain;
- idempotency key reuse with altered payload.

Capture linearization point, durable write evidence, fencing token, authority identity and final state. If the design has no defined linearization point or durable authority, the test cannot establish distributed exactly-once behavior.

## 9. Fault injection

In disposable environments, inject:
- storage unavailable or read-only;
- key authority timeout or revocation;
- partial write and disk-full;
- process termination at each transition boundary;
- clock skew and time rollback;
- network partition, delay, duplicate and reorder;
- corrupted state snapshot;
- stale cache and replayed message;
- certificate expiry and identity-provider outage;
- queue redelivery and dead-letter failure;
- audit sink unavailable;
- backup restore with stale security state.

Fault injection must have bounded blast radius, cleanup verification and a documented safe-stop condition.

## 10. Test evidence and reproducibility

Each result must record:
- test ID and requirement/invariant;
- exact repository, commit and workflow revision;
- test harness and dependency digests;
- environment identity and isolation proof;
- seed/corpus digest and minimized reproducer;
- command/configuration and resource limits;
- expected and actual outcome;
- logs and artifact references with secrets redacted;
- run timestamps and operator identity;
- oracle version and independent review;
- limitations, flaky status and retest linkage.

Evidence must be integrity-protected and linked to the security evidence provenance chain. Screenshots and summary statements are supplementary, not sufficient proof.

## 11. Finding severity and triage

Use a documented severity model considering confidentiality, integrity, availability, tenant scope, privilege required, exploit reliability, affected data and external side effects. Do not mechanically equate a scanner score with business risk.

Required dispositions:
- **Critical/High:** immediate HOLD, contain, fix and independently retest.
- **Medium:** owner-approved remediation plan and deadline; HOLD if it affects a gate invariant.
- **Low/Informational:** document rationale and monitor.
- **False positive:** preserve evidence and reviewer reasoning; do not silently delete finding.

No finding may be closed solely by the author who implemented the fix. Security exceptions must be explicit, scoped, time-limited and independently approved.

## 12. Red-team independence and rules of engagement

Independent reviewers must not be the sole authors, approvers and closers of the control being assessed. Disclose conflicts and use a separate reviewer for high-impact gates.

Rules of engagement specify target, allowed methods, prohibited actions, rate ceilings, data handling, reporting channel, stop conditions and notification. No persistence, lateral movement, exfiltration, destructive testing or third-party probing is allowed without explicit written scope and safeguards. Findings must be reported privately with enough evidence to reproduce safely.

## 13. CI integration and release gating

CI should run deterministic tests on every relevant change, with bounded fuzz smoke tests and scheduled deeper campaigns in isolated infrastructure. Full fuzzing and red-team campaigns may be separate workflows, but release policy must require current evidence for applicable high-risk components.

Rules:
- exact-head evidence only;
- workflow revision bound to source;
- required tests cannot be skipped silently;
- cancelled, timed-out or inconclusive runs are not passes;
- flaky tests are quarantined only with an approved issue and expiry;
- test result provenance is authenticated;
- secrets unavailable to untrusted PR jobs;
- no production credentials in test environments;
- any relevant code or workflow change invalidates stale evidence.

## 14. Regression and vulnerability lifecycle

For every confirmed vulnerability:
1. preserve minimal reproducer and impact evidence;
2. identify affected versions and trust boundaries;
3. create regression test before or with the fix;
4. fix root cause, not only triggering input;
5. run targeted and full relevant suites;
6. independently review the fix;
7. retest on exact candidate;
8. update threat model and acceptance matrix;
9. record residual risk and release disposition.

A regression test passing does not prove the broader class is eliminated. Add property-based or fuzz coverage when a class of parser/state-machine failures is identified.

## 15. AI-assisted testing guardrails

AI may propose adversarial cases, explain test traces, cluster findings and draft remediation suggestions. It must not:
- execute tests outside authorized scope;
- receive real secrets or unnecessary customer data;
- modify the oracle to match implementation output;
- suppress or downgrade findings;
- approve its own patch;
- sign evidence or release artifacts;
- declare a gate closed without independent evidence.

Generated tests are untrusted until reviewed for correctness, scope and safety. AI hallucinated expected results must never become the oracle.

## 16. Test data and privacy

Use synthetic tenants, synthetic legal matters, fake identifiers and generated documents. Avoid production snapshots. If a separately authorized exception ever requires sensitive data, apply minimization, masking, access restrictions, retention limits and explicit owner approval. Test artifacts inherit the classification of any included data.

Ensure fuzz corpora and crash dumps do not retain tokens, personal data, document content or environment secrets. Validate redaction before sharing evidence.

## 17. Campaign completion and gate closure

A campaign report must include scope, tested requirements, environment, coverage, results, findings, evidence references, exclusions and reviewer sign-off. A gate closes only when all acceptance criteria for that gate have reproducible evidence and no unresolved blocking finding.

A documentation review, mock test, unit test, CI green status or one successful penetration test cannot close all G1 gates. Runtime, durable distributed state, identity, sandbox, side-effect and production integration require their own authorized evidence.

## 18. Adversarial acceptance matrix

| ID | Scenario | Expected outcome |
|---|---|---|
| RED-01 | Fuzzer supplies malformed encoding | Reject safely |
| RED-02 | Duplicate critical schema fields | Reject ambiguity |
| RED-03 | Unknown critical field | Reject |
| RED-04 | Oversized nested structure | Bounded reject |
| RED-05 | Parser recursion exhaustion | Bounded termination |
| RED-06 | Canonicalization collision | Reject or unique canonical form |
| RED-07 | Unicode normalization confusion | Deterministic safe handling |
| RED-08 | Integer overflow/boundary value | Reject safely |
| RED-09 | Type confusion in trusted envelope | Reject |
| RED-10 | Caller adds trusted=true field | No trust elevation |
| RED-11 | Forged workload identity claim | Reject |
| RED-12 | Signature valid under wrong purpose | Reject |
| RED-13 | Stale attestation replay | Reject |
| RED-14 | Revocation races with approval | No post-revocation commit |
| RED-15 | Concurrent nonce reuse across processes | At most one durable winner |
| RED-16 | Process crash before durable commit | No phantom success |
| RED-17 | Process crash after commit before response | Idempotent recovery |
| RED-18 | Duplicate message delivery | No duplicate side effect |
| RED-19 | Reordered protocol frames | Reject or safely reassemble |
| RED-20 | Truncated authenticated message | Reject |
| RED-21 | Clock rollback | No freshness bypass |
| RED-22 | Lease expiry with stale leader | Fencing rejects old leader |
| RED-23 | Witness partition and split brain | HOLD/no dual authority |
| RED-24 | Stop signal races with commit | Stop prevents unauthorized commit |
| RED-25 | Policy rollback attempt | Reject older generation |
| RED-26 | Oracle shares implementation helper | Independence failure |
| RED-27 | Differential oracle mismatch | HOLD and investigate |
| RED-28 | Fuzz crash cannot be reproduced | Evidence incomplete |
| RED-29 | Corpus contains real customer data | Quarantine/remove securely |
| RED-30 | Fuzz job exceeds resource budget | Stop and isolate |
| RED-31 | Test runner can access production secret | Architecture failure |
| RED-32 | PR code accesses signing credential | Credential unavailable |
| RED-33 | Fault injection affects non-test target | Immediate stop/incident |
| RED-34 | Audit sink unavailable during privileged test | HOLD |
| RED-35 | Tenant ID changed in request | Server-derived scope enforced |
| RED-36 | Cross-tenant object reference fuzzed | Deny |
| RED-37 | SSRF parser accepts alternate IP encoding | Deny unsafe destination |
| RED-38 | DNS rebinding simulation | Egress policy blocks |
| RED-39 | Tool call uses unregistered capability | Deny |
| RED-40 | Tool authorization revoked mid-task | Commit-time recheck denies |
| RED-41 | AI-generated expected result is wrong | Human/oracle review catches |
| RED-42 | AI attempts to suppress high finding | No authority effect |
| RED-43 | Fix passes only on stale commit | Not accepted |
| RED-44 | Workflow changed after test pass | Evidence invalidated |
| RED-45 | Required test cancelled | HOLD |
| RED-46 | Flaky test hidden without expiry | Policy failure |
| RED-47 | Red-team reviewer authored and closes own control | Independence failure |
| RED-48 | Scope does not authorize external target | Test prohibited |
| RED-49 | Test attempts real payment or filing | Blocked by scope/isolation |
| RED-50 | Crash dump includes token | Quarantine and incident |
| RED-51 | Finding closed without regression test | Reject closure |
| RED-52 | Severity downgraded without rationale | Reject disposition |
| RED-53 | Fuzz seed omitted from evidence | Reproducibility failure |
| RED-54 | Tool version/digest omitted | Evidence incomplete |
| RED-55 | Mock integration claimed as durable E2E | Reject claim |
| RED-56 | Unit test claims sandbox isolation | Reject claim |
| RED-57 | One passing campaign used to close unrelated gates | Reject |
| RED-58 | Test evidence modified after review | Integrity failure |
| RED-59 | Retest uses different artifact from release candidate | Not accepted |
| RED-60 | Critical finding remains open at release | HOLD |
| RED-61 | Stop state cleared by test fixture in shared env | Prohibit |
| RED-62 | Backup restore test reintroduces deleted record | Fail |
| RED-63 | Build artifact digest changes between test and release | Reject |
| RED-64 | Test report omits exclusions | Incomplete report |
| RED-65 | Reviewer identity cannot be verified | Independent review not established |
| RED-66 | Test harness and target share mutable trust root | Independence failure |
| RED-67 | Fault injection leaves residual worker alive | Quarantine and verify cleanup |
| RED-68 | Fuzz corpus mutates into unbounded external requests | Egress deny and stop |
| RED-69 | Test passes while invariant is unasserted | No coverage credit |
| RED-70 | Gate closure lacks exact-candidate reproducibility | Remains OPEN |

## 19. Required closure evidence

Closure requires approved rules of engagement, isolated test infrastructure, synthetic data proof, independent oracle and normative vectors, reproducible fuzz corpus, cross-process stateful tests, fault-injection results, exact-head CI evidence, finding triage, regression coverage, independent red-team report and gate-owner acceptance.

Each result must identify what it does not prove. No test suite can establish absolute absence of vulnerabilities.

## 20. Explicit non-actions and disposition

No live target was scanned or probed. No production or TEST data, customer account, payment/UPI system, credential, database, workflow, dependency, security tool, fuzzing service, runner or runtime permission was changed. No destructive, external or production testing was performed.

Continuous security testing, adversarial fuzzing and independent red-team verification remain **DESIGN ONLY / OPEN / HOLD**. This document is not evidence that existing ILS systems have been penetration-tested or secured. G1 autonomous runtime remains prohibited until applicable controls are implemented, independently verified and separately authorized.
