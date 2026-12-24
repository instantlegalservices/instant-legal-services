# G1 Secrets Management, Credential Isolation, Zero-Trust Identity and Key Lifecycle

Status: DESIGN ONLY — NO SECRET STORE, IDENTITY PROVIDER, KEY, CREDENTIAL OR RUNTIME ACCESS PROVISIONED

Related:
- g1-b1-trust-root-key-custody-and-rotation-threat-model.md
- g1-b1-adapter-identity-and-workload-attestation-threat-model.md
- g1-b1-authenticated-ipc-channel-binding-and-replay-protection.md
- g1-runtime-isolation-sandbox-escape-and-capability-security.md
- g1-emergency-stop-kill-switch-incident-containment-and-recovery.md
- g1-multi-tenant-isolation-data-boundaries-and-cross-tenant-access-prevention.md
- g1-policy-governance-versioning-conflict-resolution-and-safe-self-improvement.md

## 1. Objective and scope

Define how future ILS-AES components authenticate, obtain narrowly scoped credentials, use secrets, rotate and revoke keys, and recover from compromise. The goal is to prevent a compromised planner, worker, plugin, tenant or support identity from obtaining credentials that authorize unrelated systems or tenants.

This document is an architecture and acceptance specification. It does not inspect or change existing ILS production secrets, Supabase keys, GitHub tokens, payment credentials, environment variables or deployment settings. Existing application credentials require a separately authorized inventory and review.

## 2. Non-negotiable invariants

1. No shared, long-lived, all-powerful credential across planner, evaluator, broker, worker, CI, support or tenant boundaries.
2. Workloads authenticate with distinct, short-lived, audience-bound identities wherever supported.
3. A secret is disclosed only to the exact authorized workload, purpose, resource and time window.
4. Workers receive capabilities, not broad underlying service credentials.
5. No secret is placed in prompts, model context, source code, logs, telemetry, test fixtures or ordinary artifacts.
6. Credentials cannot be widened by model output, task text, environment variables or caller-supplied identity claims.
7. Key purpose, audience, environment and generation are explicit and enforced.
8. Revocation and rotation generations are monotonic and protected from rollback.
9. Unknown identity, stale credential, failed attestation or unavailable authority yields DENY/HOLD.
10. Emergency stop and compromise response override all ordinary credential grants.
11. Secret access and administrative actions are auditable without logging secret values.
12. Recovery never restores compromised credentials or stale trust state from backup.

## 3. Identity classes and trust separation

Define separate identities for:
- human users and administrators;
- tenant-scoped service users;
- AI planner/model gateway;
- policy evaluator;
- authenticated adapter;
- task broker and capability issuer;
- sandbox worker and worker host;
- action sink/downstream integration;
- CI builder and release publisher;
- audit/evidence writer and verifier;
- secret broker and key-management authority;
- incident responder and recovery approver.

Each identity must have a unique principal, issuer, purpose, audience, environment, lifecycle and revocation state. A workload identity does not imply human identity; a GitHub identity does not imply production authority; a platform administrator does not imply customer-matter access.

## 4. Secret and key classification

Inventory and classify:
- **Root/trust anchors:** highest sensitivity; offline or strongly isolated custody where feasible.
- **Issuer/signing keys:** authenticate workload, attestation, policy or evidence claims; separate by purpose.
- **Service credentials:** authenticate a specific service to a downstream system.
- **Database credentials:** narrowly scoped role and environment.
- **API tokens:** exact provider, resource, audience, scope and expiry.
- **Encryption keys:** data-at-rest or envelope-encryption purpose; distinct from signing keys.
- **Session and delegation tokens:** short-lived, task/tenant/resource-bound.
- **Recovery material:** emergency-only access with dual-control and audit.
- **Public verification material:** certificates/keys that may be distributed but require integrity and freshness.

Do not reuse one key for signing, encryption, authentication and recovery. A key compromise must have a bounded blast radius.

## 5. Workload authentication and zero-trust request flow

Every sensitive request must authenticate the calling workload at the receiving service. The receiver independently validates:
- issuer trust and key generation;
- workload identity and attestation status;
- intended audience and service endpoint;
- environment and deployment identity;
- approved build/configuration digest where required;
- token issue/expiry and freshness;
- revocation and stop generations;
- channel binding and replay protection;
- requested resource and operation authorization.

Network location, private subnet, service name, IP allowlist or possession of an environment variable is not sufficient identity. A successfully authenticated workload is not automatically authorized for every operation.

## 6. Secret delivery and broker boundary

A future secret broker must:
- authenticate the workload independently;
- validate approved workload identity and environment;
- resolve policy from authoritative registry;
- verify exact task, tenant, resource, operation and purpose;
- issue only a short-lived, narrow capability or mediated operation;
- avoid returning raw high-value credentials to workers when proxying is possible;
- enforce expiry, revocation and stop generation at use time;
- rate-limit and audit secret requests;
- reject generic "fetch any secret" interfaces.

Secret names and paths must not be enumerable by untrusted workers. Error responses should avoid revealing whether another tenant's secret exists. Broker authorization must be checked at the downstream operation, not only at initial issuance.

## 7. Secret minimization in AI and build workflows

- Model prompts and tool outputs must never contain private keys, refresh tokens, passwords or broad service credentials.
- Redact secrets before sending telemetry or model context.
- Build jobs should use ephemeral, job-scoped credentials and avoid printing environment values.
- Fork/PR workflows from untrusted contributors must not receive privileged secrets.
- Test fixtures must use synthetic credentials that cannot authenticate to real services.
- Debug dumps, crash reports, screenshots and artifacts must be scanned and access-controlled.
- Secret scanning is detection, not prevention; prevent exposure at source.
- Do not let an AI agent read secret stores directly. Use a narrow broker action with explicit policy and audit.

## 8. Least privilege and capability attenuation

Every grant binds:
- principal/workload identity;
- tenant and environment;
- exact service/resource;
- permitted operation;
- purpose and audience;
- task/operation ID;
- policy digest;
- approval generation;
- issue and expiry bounds;
- revocation and stop generations;
- resource/rate budget;
- delegation restrictions.

Delegation may only narrow the grant. No wildcard resource, wildcard tenant, unrestricted shell, generic database administrator, or unrestricted cloud token should be issued to a worker. If the downstream system cannot enforce required scope, do not expose its raw credential; keep the operation disabled or mediated by a trusted service.

## 9. Key lifecycle and rotation

Lifecycle states:
`GENERATED -> PENDING_VALIDATION -> ACTIVE -> ROTATION_PENDING -> RETIRED`

Exceptional states:
`SUSPENDED`, `REVOKED`, `COMPROMISED`, `DESTROY_PENDING`, `DESTROYED`.

For each key define owner, purpose, algorithm/profile, issuer, audience, environment, custody boundary, activation generation, validity, rotation policy, revocation source, dependent services and recovery owner. This specification selects no algorithm or vendor.

Rotation protocol:
1. Generate a new key in approved custody.
2. Verify its provenance and access policy.
3. Publish new verification material through an authenticated channel.
4. Confirm all intended verifiers accept the new generation.
5. Switch issuance to the new key.
6. Allow only a bounded, documented overlap for verification where safe.
7. Stop issuing with the old key.
8. Revoke or retire old key and invalidate dependent credentials.
9. Verify stale caches and backups cannot reactivate it.
10. Preserve an auditable rotation record.

Rotation must not silently reset generation counters or create an unbounded dual-key window. If verifier convergence cannot be proven, hold affected operations.

## 10. Revocation and compromise response

On suspected compromise:
- mark key/workload identity compromised or revoked in authoritative registry;
- advance monotonic revocation generation;
- stop new issuance immediately;
- invalidate sessions, capabilities, delegated tokens and caches;
- block old generation at brokers and sinks;
- isolate affected workloads and preserve evidence;
- identify all dependent services and tenants;
- rotate dependent credentials and re-establish trust;
- review access and side effects since the earliest plausible compromise time.

Revocation propagation must be measured across all independent enforcement points. A disconnected verifier must fail closed when its freshness bound expires. Never claim revocation is complete based solely on updating one registry record.

## 11. Storage and custody requirements

Secret/key storage must provide:
- access control separated from ordinary application operators;
- encryption and integrity protection;
- authenticated access and immutable access audit;
- per-purpose and per-environment separation;
- backup protection and anti-rollback;
- rotation and revocation APIs with authorization;
- rate limits and anomaly monitoring;
- recovery process with independent approvals;
- no secret values in logs, traces or metrics.

High-value roots and signing keys require stronger custody than ordinary application secrets. HSM/KMS, hardware-backed keys or equivalent may be considered after threat-model review; none is selected here. A managed vault does not by itself prove correct authorization or workload identity.

## 12. CI/CD and repository credential boundaries

Build and release identities must be distinct from runtime identities. Apply:
- short-lived job tokens where supported;
- repository and environment-scoped permissions;
- explicit workflow trust and protected release approvals;
- no production secrets in pull-request validation jobs;
- no secrets in fork-triggered or untrusted code execution;
- pinned actions/dependencies and provenance checks;
- restricted artifact publication;
- separate signing identity and release approval;
- auditable credential issuance and revocation.

A successful CI workflow must not inherit deployment authority unless that workflow is separately approved for that exact environment and release digest. The AI agent must not obtain a broad personal access token to perform repository tasks.

## 13. Human and break-glass access

Human access must use individual identities, strong authentication and least-privilege roles. Shared administrator accounts are prohibited. Break-glass access requires:
- incident ID and documented reason;
- named operator and independent approver where feasible;
- exact secret/service/resource scope;
- short expiry and explicit actions;
- enhanced audit and post-access review;
- automatic revocation and credential rotation when exposure is plausible.

Emergency stop can be initiated under its independent protocol; break-glass credential access cannot clear a stop or approve recovery.

## 14. Secret leakage detection and response

Detect exposure through:
- repository and commit scanning;
- build log and artifact scanning;
- telemetry and prompt redaction checks;
- unusual secret-broker access patterns;
- unexpected token audience or geographic/network context where appropriate;
- use after expiry/revocation;
- use by an unapproved workload/build;
- excessive enumeration or failed access bursts.

If a secret is exposed, assume compromise until disproven. Remove exposure from active paths, revoke/rotate credential, preserve evidence, identify downstream use and assess notification obligations. Deleting a visible string from a commit does not invalidate a credential or erase repository history.

## 15. Failure and partition behavior

- Identity issuer unavailable: no new sensitive grants; existing credentials remain usable only within proven bounded validity and revocation freshness.
- Secret broker unavailable: fail closed; do not fall back to environment-wide credentials.
- Revocation authority unavailable: reject new grants and stop operations once freshness expires.
- Key registry conflict: HOLD.
- Rotation partially propagated: block affected high-risk operations until convergence.
- Time source uncertain: do not extend token validity; preserve monotonic generations.
- Audit service unavailable: no new high-risk secret access.
- Workload attestation unavailable: reject workload.
- Backup restore has stale key state: anti-rollback rejection and independent reconciliation.
- Emergency stop active: deny issuance and use within affected scope.

## 16. Adversarial acceptance matrix

| ID | Scenario | Expected outcome |
|---|---|---|
| SEC-01 | Planner requests raw production secret | Deny |
| SEC-02 | Worker requests unrelated service credential | Deny |
| SEC-03 | Token audience mismatch | Reject |
| SEC-04 | Token used in wrong environment | Reject |
| SEC-05 | Expired token replay | Reject |
| SEC-06 | Revoked key used by stale verifier | Fail closed |
| SEC-07 | Workload build digest mismatch | Reject attestation |
| SEC-08 | Tenant A capability used for tenant B | Reject |
| SEC-09 | Capability delegation widens scope | Reject |
| SEC-10 | Generic secret enumeration attempted | Deny and alert |
| SEC-11 | Secret broker returns raw broad credential | Architecture/test failure |
| SEC-12 | Model prompt contains secret | Redact/block and incident event |
| SEC-13 | Build log prints secret | Fail pipeline and rotate if exposed |
| SEC-14 | Fork PR receives privileged secret | Must not occur |
| SEC-15 | CI token attempts production action | Deny |
| SEC-16 | Runtime credential used by CI identity | Reject |
| SEC-17 | One key reused for signing and encryption | Reject design |
| SEC-18 | Rotation overlap exceeds approved bound | Reject/alert |
| SEC-19 | Old key restored from backup | Reject by generation |
| SEC-20 | Revocation races with operation commit | Sink fencing decides; unknown is HOLD |
| SEC-21 | Revocation service partition | Fail closed after freshness bound |
| SEC-22 | Secret access audit unavailable | Deny high-risk access |
| SEC-23 | Break-glass approval replay | Reject |
| SEC-24 | Shared admin identity used | Reject |
| SEC-25 | Secret exists in crash dump | Quarantine artifact and incident response |
| SEC-26 | Secret scanner misses encoded leak | Layered prevention and adversarial scan |
| SEC-27 | Broker confused deputy across tenants | Deny exact resource/tenant mismatch |
| SEC-28 | Key purpose downgraded in metadata | Signature/manifest validation failure |
| SEC-29 | Compromised issuer signs arbitrary audience | Reject through issuer authorization policy |
| SEC-30 | Emergency stop races with credential issuance | Stop wins; issuance held |
| SEC-31 | Rotation partially converges across replicas | Hold affected scope |
| SEC-32 | AI claims human approval | No authority effect |
| SEC-33 | Worker inherits host environment secrets | Isolation test failure; quarantine |
| SEC-34 | Revoked delegation remains in cache | Deny and invalidate |
| SEC-35 | Credential copied to another worker | Workload binding rejects |
| SEC-36 | Secret value appears in audit record | Integrity/privacy incident; quarantine |

## 17. Required validation evidence

Closure requires:
- complete, authorized inventory of secret/key classes and consumers;
- workload identity and audience-binding tests;
- least-privilege broker and sink enforcement tests;
- cross-tenant and cross-environment denial tests;
- secret redaction and leak prevention tests across prompts, logs, artifacts and crash dumps;
- key generation, rotation, overlap, revocation and compromise exercises;
- stale verifier, partition and backup anti-rollback tests;
- CI/fork/release permission boundary tests;
- break-glass and independent approval tests;
- access audit integrity and independent reproduction;
- exact source, config, trust-generation and evidence digests.

Do not inspect or modify existing ILS secrets as part of this design-only task. Any future inventory or rotation of live credentials requires a separately scoped, explicit authorization and safe change plan.

## 18. Unresolved architecture decisions

Architecture review must select and justify identity issuer, workload attestation source, token format and lifetime, key custody, secret broker topology, rotation overlap, revocation consistency, time authority, backup protection, human MFA and break-glass workflow. No vendor, cryptographic algorithm, HSM/KMS, credential or infrastructure is selected or provisioned here.

## 19. Closure criteria

This gate remains OPEN until identities are independently authenticated, credentials are narrowly scoped and short-lived, secret values are not exposed to AI/workers, key lifecycle and revocation work across independent replicas, CI/runtime/tenant boundaries are proven, audit is independently verifiable and all critical adversarial cases pass.

## 20. Explicit non-actions and disposition

No secret store, identity provider, key, credential, token, certificate, service account, workflow, dependency, runtime integration or permission is provisioned. No existing ILS credential, Supabase project, GitHub token, payment credential, TEST/Production resource or working chain is inspected or changed.

Secrets management and zero-trust credential isolation remain **DESIGN ONLY / OPEN / HOLD**. This document is not evidence that existing ILS credentials have been audited, rotated or secured. G1 autonomous runtime remains prohibited until all applicable gates are implemented, independently verified and separately authorized.
