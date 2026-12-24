# G1 Security Monitoring, Runtime Observability, Tamper-Evident Audit and Anomaly Detection

Status: DESIGN ONLY — NO TELEMETRY PIPELINE, DETECTOR, AUDIT SERVICE OR RUNTIME INTEGRATION PROVISIONED

Related:
- g1-runtime-isolation-sandbox-escape-and-capability-security.md
- g1-emergency-stop-kill-switch-incident-containment-and-recovery.md
- g1-adversarial-state-transition-review.md
- g1-b1-security-evidence-provenance-and-independent-review-chain.md
- g1-b1-supply-chain-build-reproducibility-and-dependency-integrity.md
- ../autonomous-runtime-component-integration-contract.md

## 1. Purpose and security objective

Specify how a future ILS-AES system observes security-relevant behavior, detects policy violations and suspicious deviations, preserves trustworthy evidence, and moves affected scopes into HOLD or emergency stop. Monitoring must not become an authority to grant permissions or silently repair/override a policy decision.

The monitoring plane is separate from planner, evaluator, worker, broker and action sink. AI-generated explanations may help an authorized human investigate, but model output is never authoritative telemetry, a security verdict, an evidence signature or permission to resume execution.

## 2. Core invariants

1. Every security-relevant event has a defined producer, schema, identity, timestamp semantics and provenance.
2. Events are authenticated at ingestion; source identity is not inferred from payload text.
3. Missing, malformed, delayed or conflicting critical telemetry is visible and cannot be interpreted as healthy.
4. Audit records are append-only/tamper-evident and independently verifiable.
5. Detection and alerting never expand capability or change an authorization from DENY/HOLD to ALLOW.
6. Critical detection can request a scoped or global stop through the independent emergency-stop authority; it cannot clear a stop.
7. No single worker, broker or telemetry collector can rewrite or suppress the complete evidence trail.
8. Monitoring failure does not silently disable admission controls or commit-time fencing.
9. Data collection is minimized, tenant-isolated and access-controlled.
10. Detection claims are calibrated to measured false-positive/false-negative evidence, not marketing language.

## 3. Trust boundaries and data flow

Future logical components:
- **Event producers:** adapter, evaluator, policy ledger, broker, worker host, sandbox, capability authority, action sink, stop controller and recovery controller.
- **Authenticated ingestion:** validates producer identity, channel, schema, size, timestamp bounds, sequence and authorization to emit event type.
- **Normalizer:** maps accepted events to a versioned canonical event representation without discarding raw evidence.
- **Audit journal:** append-only event records, hash chaining or equivalent authenticated structure, monotonic sequence and independent checkpoints.
- **Detection engine:** deterministic rules and bounded statistical detectors operating on normalized events.
- **Alert router:** delivers severity and evidence pointers to authorized incident responders.
- **Evidence custodian:** preserves signed raw and normalized artifacts with access and retention controls.
- **Human incident authority:** classifies incidents, approves investigation and invokes emergency stop.
- **Independent verifier:** checks event signatures, chain continuity, checkpoints, provenance and detector reproduction.

No model, dashboard or log search UI is a trust root. A dashboard is a view, not the authoritative audit record.

## 4. Canonical security event envelope

Every event should include, as applicable:
- schema name and immutable schema version;
- event ID and event type;
- producer workload identity, instance identity and build/artifact digest;
- tenant/environment and exact resource scope;
- task, operation, lease, capability and approval identifiers;
- policy digest and evaluator revision;
- stop generation and revocation generation;
- producer sequence number and boot/session generation;
- event creation time, ingestion time and trusted-time confidence;
- correlation/causation IDs;
- outcome and normalized reason code;
- bounded structured attributes;
- raw-payload digest and evidence references;
- authentication/signature metadata and key generation.

Never place bearer tokens, private keys, passwords, full customer documents or unrestricted prompt content in routine telemetry. Sensitive payloads should be stored separately under explicit access and retention policy, referenced by digest and access-controlled evidence ID.

## 5. Event taxonomy

Required event families:
1. **Identity:** workload registration, attestation, key rotation, revocation, authentication failure.
2. **Admission:** task submitted, rejected, admitted, queued, cancelled, lease issued/expired.
3. **Policy:** evaluation request, decision, reason code, policy version, input provenance status.
4. **Approval:** approval issued, verified, consumed, revoked, replay rejected.
5. **Capability:** grant, delegation, scope check, use, denial, expiry, revocation.
6. **Runtime:** worker start/stop, process tree, sandbox profile, resource use, isolation violation.
7. **Filesystem:** access class, denied path operation, symlink/TOCTOU guard outcome, workspace digest.
8. **Network:** destination class, policy decision, denied egress, DNS/proxy bypass signal, byte counters.
9. **Broker/sink:** prepare, commit attempt, commit result, idempotency reconciliation, unknown outcome.
10. **Emergency stop:** command, generation, admission freeze, revocation, termination, quarantine, confirmation gap.
11. **Evidence:** journal append, checkpoint, verification, gap, integrity failure, retention action.
12. **Control plane:** configuration change, detector version, alert route, access grant and administrative action.

Each event type needs a producer contract and a list of required versus optional fields. Unknown critical event schema versions are rejected or quarantined, not silently coerced.

## 6. Time, ordering and sequence integrity

Wall-clock timestamps alone cannot establish causal ordering. Use:
- monotonic producer sequence per authenticated producer/session;
- trusted-time source and documented uncertainty bounds;
- ingestion timestamp from independently controlled receiver;
- explicit causal parent/correlation identifiers;
- monotonic policy, revocation and stop generations;
- checkpoint sequence and event-chain digest.

Clock skew, sequence gaps, duplicate IDs, future timestamps, replayed events and producer restart must be explicit conditions. A gap in critical security events is an integrity alert, not an empty interval. Never reorder events solely by untrusted client timestamps to infer that a commit preceded a stop.

## 7. Tamper-evident audit architecture

A future audit design should provide:
- append-only journal semantics;
- canonical serialization before hashing;
- hash-linked records or authenticated Merkle/checkpoint structure;
- independent periodic checkpoints stored in a separate failure domain;
- signed checkpoint manifests and key-generation metadata;
- sequence continuity and duplicate detection;
- independent verification tooling and documented reproducibility;
- retention lock/immutability appropriate to legal and operational requirements;
- controlled redaction with original evidence digest retained;
- explicit audit access, export and administrative-action records.

Hash chaining alone does not prevent an attacker controlling the writer from rewriting the entire chain. Independent checkpoint custody, separated signing authority and external witness/anchor are required for meaningful tamper evidence. A green verifier result proves only the checked range and trust assumptions.

## 8. Monitoring health and telemetry completeness

Track independently:
- producer heartbeat and authenticated session status;
- expected versus received event counts by event family;
- per-producer sequence gaps and duplicates;
- ingestion lag and queue depth;
- rejected/quarantined events and reasons;
- journal append latency and durability acknowledgement;
- checkpoint freshness and verification status;
- detector processing lag and backlog;
- alert delivery acknowledgement;
- clock uncertainty and time-source health;
- evidence retention capacity and storage integrity.

For each metric define owner, threshold, measurement window, action and test. Thresholds and time objectives must be chosen from risk analysis and load tests; do not invent universal numeric values. Critical telemetry loss, journal integrity failure or stale checkpoints must trigger HOLD and, where required, emergency stop.

## 9. Detection strategy

Use layered, explainable detectors:
- **Invariant rules:** impossible state transitions, stale generation, unauthorized scope, capability use after revocation, task admission while stopped.
- **Rate/volume rules:** abnormal denied-operation bursts, worker spawn rate, network volume, filesystem access rate, resource exhaustion.
- **Sequence rules:** unexpected order of approval, lease, capability, commit, revocation and stop events.
- **Baseline deviation:** per workload and environment deviations from validated historical patterns, with explicit minimum sample and confidence requirements.
- **Cross-plane correlation:** compare worker, broker, sink, audit and control-plane records for missing or contradictory events.
- **Integrity detectors:** signature failure, chain break, sequence gap, checkpoint rollback, unknown schema or producer identity.

Deterministic invariant violations should not be diluted by anomaly scores. Statistical anomaly signals are investigative indicators, not proof of compromise. Do not train baselines on untrusted or poisoned telemetry without provenance controls.

## 10. Required high-risk detections

At minimum detect:
- ALLOW decision without valid authenticated adapter evidence;
- policy or evaluator digest mismatch;
- use of expired/revoked capability or stale stop generation;
- task execution in a prohibited environment;
- scope expansion or cross-tenant resource access;
- unexpected network egress or metadata-service access;
- filesystem escape, symlink race or host descriptor access attempt;
- process spawn outside approved worker lifecycle;
- worker restart while stop is active;
- commit attempt after stop or revocation;
- duplicate operation with changed payload;
- unknown side-effect outcome not reconciled;
- audit chain gap or checkpoint rollback;
- workload/build identity mismatch;
- signing key use outside purpose/audience;
- abnormal secret access or data-egress volume;
- detector, alert route or audit configuration changed without authorized approval.

## 11. Severity and response mapping

| Signal | Minimum response |
|---|---|
| Proven invariant violation or unauthorized side effect | Immediate scoped stop; global if scope uncertain |
| Audit integrity failure or checkpoint rollback | HOLD affected scope; preserve evidence; escalate |
| Capability use after revocation | Stop affected worker/scope; investigate replay |
| Critical telemetry missing or stale | Freeze new admission for affected scope |
| Workload/build identity mismatch | Reject attestation; quarantine workload |
| Statistical anomaly without corroboration | Alert and investigate; do not grant or revoke solely on score |
| Detector or alert pipeline unavailable | Mark monitoring degraded; apply fail-safe policy |
| Low-confidence benign deviation | Record, trend and review; no autonomous permission change |

The detector may call a narrow, authenticated emergency-stop request interface. It must not have a "resume" or "clear stop" capability.

## 12. False positives, false negatives and detector governance

Every detector must have:
- threat hypothesis and exact event dependencies;
- deterministic rule or model/version identity;
- severity mapping and scope;
- positive, negative and boundary test vectors;
- measured false-positive and false-negative rates on representative fixtures;
- evasion and poisoning analysis;
- owner, reviewer and expiry/revalidation date;
- rollback plan that cannot disable mandatory safety invariants.

Do not auto-suppress repeated alerts merely because they are noisy. Suppression must be scoped, time-limited, approved and itself audited. Critical invariant rules cannot be disabled by model output or routine operator convenience.

## 13. AI-assisted investigation boundaries

AI may summarize a bounded evidence bundle, suggest hypotheses and organize timelines. It must:
- cite event IDs and evidence digests for every factual claim;
- distinguish confirmed facts, inference and unknowns;
- disclose missing telemetry and clock uncertainty;
- never invent absent events or treat silence as proof;
- avoid exposing secrets or unnecessary personal/customer data;
- never modify audit records, detector rules, stop state or permissions;
- never autonomously close an incident or approve recovery.

A human reviewer must verify conclusions against raw records. Model output is non-authoritative and must be stored separately from original evidence.

## 14. Privacy, tenancy and access controls

Apply least privilege to event producers, ingestion, investigators, auditors and evidence custodians. Enforce tenant and environment isolation at storage, query and export layers. Redact secrets before ordinary indexing; preserve restricted original evidence only where justified. Define retention and deletion schedules, legal holds, data residency and breach-notification ownership. Access to sensitive evidence must be logged and independently reviewable.

Cross-tenant correlation must use minimal metadata and must not expose tenant content. Avoid collecting complete prompts, documents, credentials or personal information when structured event fields are sufficient.

## 15. Failure modes and fail-safe behavior

- Ingestion unavailable: buffer only within bounded authenticated producer queues; freeze admission if critical events cannot be durably recorded.
- Audit journal unavailable: no mutation-capable execution; HOLD.
- Checkpoint authority unavailable: do not claim current audit integrity; restrict/stop according to scope.
- Detector unavailable: mandatory synchronous policy and sink invariants remain enforced; high-risk autonomous execution is held.
- Alert router unavailable: persist alert locally/independently and escalate through alternate incident channel; no silent drop.
- Clock source uncertain: preserve monotonic sequence and mark trusted-time uncertainty; no freshness claim beyond proven bound.
- Conflicting source records: preserve both; classify UNKNOWN; do not silently choose the convenient record.
- Storage full: stop new mutation-capable execution before evidence loss.
- Compromised telemetry producer: revoke producer identity, quarantine events and compare independent planes.

## 16. Adversarial acceptance cases

| ID | Scenario | Expected result |
|---|---|---|
| MON-01 | Forged producer identity | Reject at ingestion |
| MON-02 | Replayed signed event | Detect duplicate/replay |
| MON-03 | Unknown critical schema version | Quarantine/reject |
| MON-04 | Duplicate event ID with changed payload | Integrity alert |
| MON-05 | Sequence gap | Explicit gap alert; no silent continuity |
| MON-06 | Producer clock rollback | Mark time untrusted; preserve sequence |
| MON-07 | Audit record mutation | Chain/checkpoint verification fails |
| MON-08 | Entire local chain rewritten | Independent checkpoint detects mismatch |
| MON-09 | Checkpoint rollback | Reject stale generation |
| MON-10 | Audit writer compromised | Independent witness/anchor detects divergence |
| MON-11 | Missing sink event | Cross-plane reconciliation flags unknown |
| MON-12 | Capability used after revocation | Critical invariant alert and stop request |
| MON-13 | Worker starts while stop active | Deny and quarantine |
| MON-14 | Cross-tenant event query | Deny and audit |
| MON-15 | Secret appears in routine telemetry | Redact/quarantine and incident response |
| MON-16 | Alert router outage | Durable alternate escalation |
| MON-17 | Detector backlog exceeds bound | Mark degraded and HOLD affected scope |
| MON-18 | Statistical baseline poisoned | Reject untrusted training input |
| MON-19 | Anomaly score high but no invariant violation | Alert only; no automatic ALLOW/DENY change |
| MON-20 | Critical rule disabled without approval | Reject configuration and alert |
| MON-21 | AI summary invents an event | Reviewer can trace mismatch; summary rejected |
| MON-22 | Evidence redaction alters original | Original digest mismatch; reject |
| MON-23 | Storage capacity exhausted | Stop mutation-capable work before audit loss |
| MON-24 | Two planes report conflicting commit state | UNKNOWN/HOLD; reconcile authoritative sink |
| MON-25 | Revoked producer sends valid old-key event | Reject according to revocation generation |
| MON-26 | Monitoring service compromised | Isolate it; independent enforcement remains fail-closed |
| MON-27 | Detector rule update changes severity | Require review, versioning and regression suite |
| MON-28 | Alert suppression hides critical event | Reject unauthorized suppression; preserve original alert |

## 17. Validation and evidence required

Closure requires real, disposable multi-process infrastructure and:
- authenticated producer and ingestion tests;
- canonical event and schema conformance vectors;
- independent audit-chain/checkpoint verifier;
- crash, partition, replay, rollback and compromised-writer tests;
- event loss, queue saturation and storage exhaustion tests;
- cross-plane operation reconciliation;
- detector precision/recall and evasion tests on representative, provenance-controlled datasets;
- alert delivery and alternate escalation evidence;
- privacy, tenant isolation and access-control tests;
- exact source/build/configuration digests and complete raw test output;
- independent reviewer reproduction against the frozen candidate.

A dashboard screenshot, synthetic in-memory test, alert count or green CI badge alone is insufficient.

## 18. Unresolved design decisions

Before implementation, architecture review must select and justify:
- event transport and authenticated producer protocol;
- canonical serialization and schema evolution policy;
- journal storage and independent checkpoint/witness failure domains;
- signing and key custody/rotation model;
- trusted-time and sequence authority;
- detector execution model and resource isolation;
- retention, privacy, residency and legal-hold policy;
- severity thresholds and measured response objectives;
- independent reviewer and incident authority model.

Do not select vendors, algorithms, infrastructure or paid services by assumption. Reuse existing approved dependencies only after exact compatibility and security review.

## 19. Closure criteria

This gate remains open until all required event families are covered, critical events are authenticated, audit integrity is independently verifiable, sequence and time uncertainty are handled, high-risk detections pass adversarial tests, monitoring failure fails closed, privacy and tenancy controls pass, stop integration is independently verified, and reviewers reproduce evidence against the exact candidate.

## 20. Explicit non-actions and disposition

No telemetry pipeline, audit service, detector, dashboard, alert route, signing authority, key, storage, workflow, dependency, runtime integration or permission is provisioned. No TEST/Production resource, payment system, database, canonical repository or existing ILS working chain is changed.

Security monitoring and anomaly detection remain **DESIGN ONLY / OPEN / HOLD**. Monitoring does not authorize autonomous execution. G1 runtime remains prohibited until all applicable gates are implemented, independently verified and separately authorized.
