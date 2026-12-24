# G1-B1 Independent Verification Oracle, Conformance and Differential Fuzzing

Status: DESIGN ONLY — NO ORACLE, FUZZER, SCHEMA OR CRYPTOGRAPHIC PROFILE IMPLEMENTED

Related:
- g1-b1-canonical-attestation-schema-and-cryptographic-verification.md
- g1-b1-authenticated-ipc-channel-binding-and-replay-protection.md
- g1-b1-adapter-identity-and-workload-attestation-threat-model.md

## 1. Objective

Define independent evidence that every implementation of the future attestation profile reaches the same security decision for the same canonical input and trusted context. Detect parser differentials, canonicalization disagreement, signature verification inconsistencies, schema drift, policy-relevant coercions and fail-open behavior.

An oracle is a test reference and evidence generator, not a production trust authority. It must not become a single point of runtime authorization or silently define protocol semantics. Normative semantics must come from a reviewed, versioned specification and test vectors.

## 2. Independence and trust boundaries

Separate the following roles:
- Protocol specification owners: define normative byte-level and semantic rules.
- Vector generator: creates deterministic valid and invalid cases from reviewed fixtures.
- Reference verifier: independently implements the specification for test comparison.
- Candidate implementations: production-intended parsers/verifiers under test.
- Test harness: executes vectors, fuzz cases and cross-process scenarios.
- Evidence custodian: records immutable artifact digests and results.
- Independent reviewer: checks oracle independence and reproduces selected results.

The reference verifier must not simply call the same parser, canonicalizer, crypto wrapper or schema validator as the candidate. Shared dependencies must be listed and justified. At least one independent implementation should use a separate implementation path and, where practical, a different language/runtime.

The oracle itself is not infallible. Disagreements are triaged against the normative specification, not resolved by majority vote.

## 3. Normative conformance corpus

Maintain a versioned corpus bound to:
- specification revision and digest;
- schema revision and digest;
- canonicalization profile and test-vector version;
- approved algorithm/key profile once selected;
- trust-root fixture generation;
- expected decision and stable error category;
- exact input byte digest;
- expected canonical byte digest where applicable;
- expected signature verification result;
- expected claim-validation result;
- expected replay-state transition.

Vectors must be deterministic and reproducible. Each vector has a unique ID, provenance, expected outcome and rationale. Expected results are reviewed by two independent reviewers before being designated normative.

Do not include live secrets, customer data, production keys or real credentials. Use generated test keys clearly marked as fixtures and isolated from all runtime trust stores.

## 4. Required vector families

### 4.1 Canonical byte vectors
- member ordering;
- duplicate members;
- absent versus null;
- empty string/array/object;
- integer and decimal boundaries;
- negative zero and exponent notation;
- invalid/non-finite numbers;
- Unicode normalization and combining sequences;
- invalid UTF-8 and unpaired surrogates;
- escaping and binary encoding;
- array ordering;
- trailing bytes and concatenated envelopes.

### 4.2 Cryptographic vectors
- valid signatures;
- bit-flipped payload and signature;
- wrong key and wrong key type;
- wrong algorithm and algorithm identifier tampering;
- signature encoding boundary and malleability cases;
- key purpose, issuer, audience and validity mismatch;
- revoked and unknown key;
- old/new key rotation overlap;
- protocol-domain separation mismatch.

### 4.3 Semantic claim vectors
- task, policy, build and config digest mismatch;
- wrong tenant/environment/audience;
- wrong workload generation;
- widened resource or operation scope;
- contradictory claims across protected header and payload;
- expired/future/stale evidence;
- unknown critical extension;
- unsupported schema version/digest;
- stale trust and revocation generations.

### 4.4 State and replay vectors
- first-seen request;
- exact retry after lost response;
- same request ID with changed digest;
- concurrent duplicate across verifier instances;
- restart and failover;
- stale backup restore;
- replay store unavailable;
- revocation racing acceptance;
- channel binding changed on reconnect.

## 5. Differential test procedure

For every corpus item:
1. Verify fixture integrity and expected specification revision.
2. Feed identical raw bytes and equivalent trusted context to each implementation.
3. Capture parser result, canonical bytes/digest, signature result, claim result, replay result and final decision separately.
4. Compare each intermediate result, not only ALLOW/REJECT.
5. Fail the suite on any unexplained divergence.
6. Preserve the smallest reproducing input and all implementation/build digests.
7. Classify the issue as specification ambiguity, oracle defect, candidate defect or fixture defect.
8. Require specification change and regenerated vectors when semantics change; do not silently update expected outputs.

A decision-only comparison can hide two implementations reaching the same result through different and potentially unsafe interpretations.

## 6. Differential fuzzing strategy

Fuzz raw serialized bytes at the trust boundary, not only already parsed objects. Combine:
- grammar-aware generation from the approved schema;
- mutation of valid signed fixtures;
- byte-level mutation and truncation;
- structure-aware mutation of nested claims;
- Unicode and numeric edge cases;
- cross-field invariant mutation;
- protocol-version and extension mutation;
- stateful sequences for replay, reconnect, revocation and failover.

Use deterministic seeds for reproducibility and retain every discovered regression as a permanent corpus case. Fuzzing must be resource bounded and isolated from network, production credentials and external side effects.

Mutation of signed bytes should usually invalidate signatures; separately generate validly signed but semantically malicious fixtures using isolated test-only keys to exercise post-signature validation.

## 7. Metamorphic properties

Where the specification says semantics must be invariant, test that:
- permitted canonical-equivalent representations produce exactly the same canonical bytes;
- changing any security-relevant claim changes the digest and invalidates the original signature;
- changing audience, tenant, environment or channel binding cannot preserve acceptance;
- reordering object members does not alter semantics only if canonicalization explicitly permits it;
- array reordering changes semantics when array order is defined as significant;
- adding an unknown critical field always rejects;
- retrying identical request bytes never causes a second acceptance;
- changing bytes under the same request ID is always a conflict;
- increasing a trust/revocation generation cannot be undone by stale state restore;
- expiry cannot be extended by retry or reconnect.

Metamorphic properties must be derived from the normative specification; never infer protocol semantics from convenient test behavior.

## 8. Stateful and distributed oracle tests

A single-process verifier test is insufficient for global replay, revocation and anti-rollback claims.

Required topology:
- at least two independently running verifier processes;
- independently restartable instances;
- shared durable replay/trust authority under test;
- controllable network partition and delayed/reordered messages;
- crash points before and after replay reservation/consumption;
- backup/restore test environment;
- independent audit evidence collection.

Required schedules include simultaneous duplicate requests, response loss after acceptance, process crash between durable state transitions, stale replica reconnect, revocation during handshake, revocation after handshake but before acceptance, and failover while authority status is unknown.

For every ambiguous state, expected behavior is HOLD until authoritative reconciliation. No test harness mock may be described as durable or distributed evidence.

## 9. Oracle integrity and anti-circularity

Protect the oracle and expected corpus against:
- candidate implementation generating its own expected results;
- shared defective canonicalization library;
- mutable fixtures or unpinned dependencies;
- test-only bypass accidentally enabled in candidate;
- fixture signing keys trusted in runtime;
- test harness skipping failed cases;
- nondeterministic tests silently retried until green;
- specification and vector changes without review;
- oracle binary/source mismatch.

Pin source revision, dependency lock, build artifact digest, configuration and vector corpus digest. Require independent approval for normative vector changes. Record skipped, flaky, quarantined and timed-out tests explicitly; never count them as passes.

## 10. Failure classification and release policy

| Classification | Meaning | Required action |
|---|---|---|
| SPEC_AMBIGUITY | Normative behavior is unclear | HOLD; resolve specification and version it |
| ORACLE_DEFECT | Reference result is wrong | HOLD; independently fix and regenerate evidence |
| CANDIDATE_DEFECT | Implementation diverges unsafely | Block candidate; fix and rerun full corpus |
| FIXTURE_DEFECT | Test input/expected result invalid | HOLD affected suite; review fixture |
| ENVIRONMENT_DEFECT | Test execution cannot be trusted | HOLD; repair environment and rerun |
| UNEXPLAINED_DIVERGENCE | Root cause unknown | HOLD; no waiver by majority vote |

No release gate passes with unexplained divergence, skipped security-critical vectors, missing exact-head artifacts or an unreviewed oracle change.

## 11. Required evidence bundle

For a future implementation, archive:
- normative spec/schema/canonicalization digests;
- oracle source and build digests;
- each candidate source/build/config digest;
- corpus and seed digests;
- complete test inventory and counts;
- per-implementation intermediate outputs;
- fuzz duration, resource limits, seeds and coverage metrics;
- crash/partition/replay schedules and traces;
- all failures, skips, flakes and dispositions;
- independent reproduction report;
- signed reviewer approvals and artifact provenance.

Evidence must be reproducible without production secrets or customer data. Redact payloads where necessary while preserving enough fixture data to reproduce the result.

## 12. Closure criteria

G1-B1 cannot close until:
1. Normative schema, canonicalization and crypto profile are selected and approved.
2. Independent reference verifier exists and its dependencies are assessed for independence.
3. Cross-language or otherwise independently implemented conformance suite passes.
4. All security-critical vectors have expected results reviewed and pinned.
5. Differential fuzzing has a documented scope, seed corpus, duration, resource bounds and zero unresolved critical divergence.
6. Stateful distributed replay/revocation/rollback tests pass across independent processes.
7. Negative cases prove no lease or downstream operation.
8. Exact artifacts and test evidence are independently reproduced.
9. No critical/high issue remains open without an explicitly authorized, bounded risk disposition.

No test count alone proves security. Coverage and pass counts must be interpreted alongside threat coverage and evidence quality.

## 13. Explicit non-actions and disposition

No oracle, fuzzer, test key, schema code, crypto profile, CI job, service, credential, runtime integration or production resource is created. No TEST/Production resource or existing ILS working chain is changed.

G1-B1 remains **OPEN / HOLD**. This is a test architecture and acceptance design, not implementation or verification evidence.
