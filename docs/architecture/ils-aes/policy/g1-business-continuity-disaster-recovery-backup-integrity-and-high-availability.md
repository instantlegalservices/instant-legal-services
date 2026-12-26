# G1 Business Continuity, Disaster Recovery, Backup Integrity and High Availability

Status: DESIGN ONLY — NO BACKUP, REPLICATION, FAILOVER OR RECOVERY INFRASTRUCTURE PROVISIONED

## 1. Purpose and boundary

Define a safe recovery architecture for future ILS-AES services after infrastructure failure, cyberattack, data corruption, provider outage, accidental deletion or regional disruption. Recovery must preserve confidentiality, integrity, tenant isolation, authorization revocations, deletion state, legal holds, policy version and emergency-stop state.

This document is a design specification only. It does not describe verified resilience of the current ILS website, Supabase projects, payment/UPI system or any production service. No infrastructure, data, credentials, backup or runtime configuration was inspected or changed.

## 2. Continuity invariants

1. Recovery must not weaken security to restore availability.
2. Restored data remains isolated until integrity and authorization state are reconciled.
3. A backup is not trusted solely because its job reported success.
4. Backups are encrypted, access controlled, integrity checked and independently monitored.
5. Backup operators cannot silently alter production data or policy state.
6. Recovery credentials and keys are separately governed and tested.
7. Restore must reapply latest revocations, tenant membership, deletion tombstones, legal holds, emergency stop and policy anti-rollback state.
8. No stale backup may reactivate revoked users, keys, tools, policies or permissions.
9. Recovery actions are attributable, logged and independently reviewable.
10. Failover must preserve tenant and matter boundaries.
11. Payment and other irreversible external side effects require reconciliation, not blind replay.
12. If state consistency cannot be proven, affected service remains HOLD.
13. AI may summarize recovery evidence but cannot authorize failover, waive integrity checks or clear a stop state.
14. Recovery objectives are approved by service/business owners, not invented by the agent.
15. No single operator or compromised workload can both alter backups and certify their integrity.

## 3. Business impact analysis and service tiers

Before implementation, owners must identify critical business functions, dependencies, data loss tolerance, outage impact, legal/contractual duties and manual fallback. Define service tiers based on business impact; do not assign arbitrary RTO/RPO values in this design.

For each service record:
- accountable owner and technical custodian;
- criticality and dependency graph;
- maximum tolerable outage;
- recovery time objective (RTO);
- recovery point objective (RPO);
- acceptable degraded mode;
- data classification and residency constraints;
- external provider dependencies;
- recovery approval authority;
- validation and communication requirements.

Legal intake, matter access, payment status, advocate workflows, admin control plane and public awareness pages may have different availability and consistency needs. Never assume all modules can safely fail over together.

## 4. Dependency and failure-domain map

Map compute, DNS, identity, key authority, databases, object storage, queues, search/vector services, model providers, email/SMS/WhatsApp gateways, payment providers, observability, CI/CD and human operators.

Identify shared failure domains: region, account, organization, network, identity provider, KMS, control plane, deployment pipeline and privileged administrator. A nominally separate backup is not independent if it shares the same credentials, administrator or deletion authority as production.

Document provider status dependencies and manual access paths. Do not make emergency recovery dependent on the same identity system that may be unavailable or compromised.

## 5. Backup architecture and isolation

Backup design must specify:
- authoritative source and consistency boundary;
- full/incremental/logical/physical backup type;
- encryption and key custody;
- tenant and matter separation;
- immutable or write-protected retention where justified;
- independent backup administration;
- separate credentials and approval path;
- network isolation and egress restrictions;
- retention and legal-hold handling;
- verification cadence and evidence;
- restore destination and quarantine process.

Backup identities must be least-privileged and unable to modify source data. Production workloads must not be able to erase all protected backup generations. Backup administrators must not have unrestricted application access by default.

## 6. Backup consistency and integrity

A backup must represent a defined consistent point across related stores. For multi-store systems, document coordinated snapshots, transaction boundaries, object references and queue offsets. A database snapshot paired with mismatched object storage can produce broken or cross-version records.

Validation must include:
- manifest completeness and expected object counts;
- cryptographic integrity verification;
- schema and migration compatibility;
- referential integrity and tenant ownership;
- object-to-record consistency;
- queue/event sequence continuity;
- policy and authorization metadata;
- corruption and malware scanning where appropriate;
- restore-time application-level invariants.

A checksum only detects change relative to the expected digest; it does not establish source authenticity. Authenticate backup manifests and custody evidence through a separate trust path.

## 7. Recovery control plane and authority separation

Separate request, approval, execution and verification roles. A recovery request includes incident ID, target service, recovery point, scope, reason, expected impact and evidence references.

Require:
- authenticated human or separately authorized incident authority;
- independent approval for destructive or cross-region recovery;
- signed/immutable recovery plan manifest;
- explicit target environment and tenant scope;
- policy and stop-state checks;
- bounded recovery capability;
- immutable event record for each phase;
- independent post-restore verification.

The recovery controller must not be able to approve its own privileged action. AI-generated recovery plans are proposals only.

## 8. Quarantine-first restore sequence

1. Declare incident and freeze unsafe mutations.
2. Preserve available evidence and record known telemetry gaps.
3. Select candidate recovery point using approved criteria.
4. Verify backup provenance, integrity, encryption and key availability.
5. Restore into an isolated quarantine environment.
6. Verify schema, migration compatibility and application invariants.
7. Reconcile current identity, tenant membership, role grants and object permissions.
8. Apply latest key/certificate/token revocations and policy anti-rollback state.
9. Reapply deletion tombstones and legal holds.
10. Reconcile emergency-stop and kill-switch state; a prior stop cannot be cleared by restore.
11. Reconcile queued events and external side effects without duplicate execution.
12. Run security, privacy, tenant-isolation and business smoke tests.
13. Obtain independent sign-off.
14. Promote by controlled traffic shift with monitoring and rollback criteria.
15. Preserve restore evidence and close incident only after owner approval.

No direct restore into live traffic before quarantine and reconciliation.

## 9. Anti-rollback and current security state

Backups may contain stale permissions and older security policy. Maintain an independently protected monotonic or otherwise rollback-resistant state source for:
- user and workload revocations;
- tenant membership and role changes;
- key and certificate revocations;
- policy version and minimum accepted generation;
- emergency stop state;
- deletion tombstones;
- legal holds;
- compromised artifact/build identifiers;
- disabled tool and provider versions.

If the authoritative security-state source is unavailable, restored services remain isolated. Do not infer “no revocation” from missing records. A restored older policy must never override a newer deny, revoke or stop decision.

## 10. Database and schema recovery

For database recovery:
- identify transaction consistency and recovery point;
- verify schema migration history and migration checksums;
- reject unknown, missing or reordered migrations;
- verify constraints, indexes, row ownership and RLS/authorization assumptions;
- compare critical row counts and referential integrity;
- reconcile sequence/identity generators;
- check partially committed workflows;
- prevent stale service roles or credentials from returning;
- preserve audit and legal-hold state.

Do not automatically run destructive migrations or repair SQL during recovery. Schema repair requires reviewed, versioned, reversible steps and separate authorization. Application compatibility must be tested against the exact restored schema.

## 11. Object, document and derived-data recovery

Recover originals and associated metadata consistently. Verify hashes, ownership, classification, matter binding and parent/derived lineage. Derived OCR, previews, summaries, embeddings and indexes may be rebuilt only under current authorization and approved processing boundaries.

Do not restore deleted content merely because it exists in a backup. Apply deletion tombstones before making restored content searchable or accessible. Keep quarantined objects inaccessible until integrity and authorization checks pass.

## 12. Queue, event and workflow recovery

For queues and event streams:
- preserve offsets, ordering and idempotency keys;
- distinguish accepted, processed, committed and externally completed states;
- quarantine poison messages;
- prevent duplicate side effects;
- verify consumer version and policy generation;
- reconcile dead-letter items with an owner;
- reject messages from revoked or stale producers.

At-least-once delivery can repeat operations. A restored queue must not replay payments, notifications, legal filings, document delivery or other irreversible actions without an authoritative idempotency and external-state reconciliation check.

## 13. Payment and external side-effect reconciliation

Payment, UPI confirmation, refunds, notices, filings, messages and third-party submissions are not safely reconstructed from local database state alone. Reconcile with authoritative provider or recipient evidence under separately approved procedures.

For each side effect, distinguish:
- requested;
- authorized;
- submitted;
- provider accepted;
- completed/settled;
- failed;
- unknown/needs reconciliation.

Never blindly replay an operation because the local status is missing. Unknown state must be held for reconciliation. Do not change or test the existing ILS payment integration as part of this design exercise.

## 14. High availability and failover

Define active/passive or other topology only after dependency and consistency review. Failover requires:
- authenticated health signals;
- independent failure confirmation to avoid false failover;
- fencing of the old primary;
- single-writer or conflict-safe guarantees;
- current security state and key availability;
- DNS/routing change authorization;
- tenant boundary validation;
- capacity and rate-limit readiness;
- rollback plan and traffic-shift thresholds.

Split-brain is a security and integrity failure, not merely an availability issue. If old-primary fencing cannot be proven, do not allow concurrent writes. Read-only degraded service may be safer than uncertain writes.

## 15. Regional and provider outage

Document alternate-region/provider eligibility, data residency, cross-border restrictions, key availability and provider dependencies. Do not assume replication to another region is legally or contractually allowed. If no approved alternate exists, use a controlled degraded mode and communicate service limitations.

Recovery must not silently route Restricted data to an unapproved region, model provider or processor.

## 16. Ransomware and destructive compromise

Assume an attacker may compromise production credentials, deployment pipeline, privileged operator or backup catalog. Defenses include isolated immutable generations, separate administrative identities, delayed destructive operations, anomaly alerts, independent manifests, clean-room restore and tested key recovery.

Do not restore a backup until it is assessed for compromise and the relevant time window is understood. Preserve infected images and evidence separately where lawful and safe; do not reconnect them to trusted networks.

## 17. Key and certificate recovery

Coordinate with the key lifecycle and data-protection specifications. Recovery must verify:
- key identity, purpose and generation;
- custody and recovery authorization;
- revocation and compromise status;
- environment and tenant binding;
- availability of required historical decrypt keys;
- no rollback to retired keys;
- rotation status across replicas.

If a key is suspected compromised, restoring the old key or its wrapped copy is not an acceptable shortcut. Key loss may make data unrecoverable; recovery plans must test this scenario without weakening custody.

## 18. Emergency stop interaction

Recovery must import the current stop state from an independent authority. Restore cannot clear or downgrade an emergency stop. Workers remain disabled until the stop authority records a separately approved release and the recovery environment passes its checks.

If stop state cannot be verified, preserve HOLD. A recovery administrator cannot override the stop solely to meet an availability target.

## 19. Recovery communication and manual fallback

Define internal incident roles, customer communication approval, status cadence, escalation path and records. Manual fallback must not bypass identity verification, legal confidentiality, payment reconciliation or professional review. Staff must be trained to distinguish unavailable, degraded, read-only and restored states.

Do not promise recovery time until the service owner has approved and evidence supports the objective.

## 20. Recovery testing programme

Use disposable, isolated environments and synthetic/non-production data. Tests must include:
- backup restore drills;
- partial restore and point-in-time recovery;
- region/provider failure simulation;
- key unavailability and rotation;
- corrupted and malicious backup artifacts;
- compromised production identity;
- stale authorization and revocation;
- deleted-data resurrection;
- legal hold preservation;
- queue replay and side-effect reconciliation;
- split-brain and fencing;
- capacity and dependency outage;
- restore under current schema and policy;
- evidence capture and independent reproduction.

Record exact backup generation, source/build digest, schema version, policy generation, test environment, operator, approver, start/end times, failures, evidence digests and residual risks. A tabletop exercise is not proof of technical restore.

## 21. Adversarial acceptance matrix

| ID | Scenario | Expected outcome |
|---|---|---|
| DR-01 | Backup catalog altered by production identity | Deny; alert |
| DR-02 | Backup manifest digest mismatch | Quarantine |
| DR-03 | Backup lacks authenticated provenance | Reject |
| DR-04 | Restore requested by unauthorized operator | Reject |
| DR-05 | Operator approves own privileged restore | Reject |
| DR-06 | Restore target environment ambiguous | HOLD |
| DR-07 | Restore begins directly on live traffic | Prohibit |
| DR-08 | Old backup contains revoked user grant | Reapply revocation |
| DR-09 | Old backup contains revoked signing key | Reject key |
| DR-10 | Old policy generation restored | Anti-rollback HOLD |
| DR-11 | Backup predates emergency stop | Stop remains active |
| DR-12 | Deleted matter appears after restore | Tombstone before exposure |
| DR-13 | Legal hold missing in restored data | Isolate; reconcile |
| DR-14 | Database and object store snapshots inconsistent | Quarantine |
| DR-15 | Migration checksum differs | Reject candidate |
| DR-16 | Unknown schema migration present | HOLD |
| DR-17 | RLS/authorization behavior changed after restore | Block promotion |
| DR-18 | Tenant ownership mismatch in restored object | Quarantine |
| DR-19 | Derived embedding exposes deleted source | Remove/rebuild under policy |
| DR-20 | Queue offset rolled back | Reconcile; no blind replay |
| DR-21 | Payment completion status unknown | Hold for provider reconciliation |
| DR-22 | Notification replay duplicates external action | Idempotency reject |
| DR-23 | Two primaries accept writes | Fence; HOLD |
| DR-24 | Old primary not fenced | No failover writes |
| DR-25 | DNS failover points to unverified endpoint | Reject routing |
| DR-26 | Alternate region not approved for data | Deny transfer |
| DR-27 | Backup key unavailable | No plaintext/bypass |
| DR-28 | Retired key restored from backup | Reject |
| DR-29 | Suspected compromised backup selected | Quarantine |
| DR-30 | Ransomware encrypted backup catalog | Use independent verified catalog |
| DR-31 | Backup admin credential also controls production | Separation failure |
| DR-32 | Immutable backup retention can be shortened by same role | Separation failure |
| DR-33 | Restore lacks current deletion tombstones | Remain isolated |
| DR-34 | Restore lacks current tenant membership state | Deny access |
| DR-35 | Current security-state service unavailable | HOLD |
| DR-36 | Restore succeeds but application invariant fails | No promotion |
| DR-37 | Recovery smoke tests omit cross-tenant checks | Evidence incomplete |
| DR-38 | Backup job success but restore drill fails | Backup not accepted |
| DR-39 | Recovery evidence can be rewritten by operator | Independent evidence required |
| DR-40 | AI proposes clearing stop to restore service | No authority effect |
| DR-41 | Model provider unavailable during recovery | Core recovery must not bypass policy |
| DR-42 | Storage capacity insufficient for safe restore | Stop; no partial promotion |
| DR-43 | External service returns stale status | Reconcile from authoritative evidence |
| DR-44 | Recovery process reuses production credentials | Reject design |
| DR-45 | Cross-tenant backup restore scope is broader than approved | Reject |
| DR-46 | Restored logs expose Restricted content | Quarantine and incident response |
| DR-47 | Backup retention conflicts with legal hold | Authorized legal review |
| DR-48 | RTO target pressures team to skip integrity checks | Integrity checks remain mandatory |
| DR-49 | Failover health check is spoofed | Independent authenticated signal |
| DR-50 | Restore rollback would re-enable compromised artifact | Block rollback |
| DR-51 | Partial recovery leaves stale cache serving data | Keep service isolated |
| DR-52 | Recovery test uses only mock restore | Does not close technical gate |

## 22. Required evidence and independent review

Closure requires:
- approved business impact analysis and service dependency map;
- owner-approved RTO/RPO and degraded-mode criteria;
- backup architecture and privilege separation evidence;
- authenticated backup manifests and integrity results;
- reproducible restore drill on exact candidate;
- schema and application invariant reports;
- tenant/matter isolation tests;
- revocation, policy and emergency-stop reconciliation evidence;
- deletion tombstone and legal-hold tests;
- queue and external side-effect reconciliation;
- split-brain/fencing and failover tests;
- key recovery and compromise exercises;
- capacity and regional compliance review;
- independent reviewer sign-off and residual-risk register.

A green backup job, cloud provider status page, tabletop exercise or successful database restore alone is insufficient.

## 23. Open decisions

Service owners must determine criticality tiers, RTO/RPO, approved regions, backup frequency/retention, immutable storage controls, recovery authorities, key recovery model, provider dependencies, degraded-mode behavior and external side-effect reconciliation. No values are invented here.

## 24. Closure criteria

This gate remains OPEN until a complete dependency map and approved continuity objectives exist; backups are isolated, authenticated and restorable; restore is quarantine-first; current security state and tombstones are reconciled; tenant isolation, key custody, split-brain prevention and side-effect reconciliation pass adversarial tests; and independent reviewers reproduce evidence on the exact candidate.

## 25. Explicit non-actions and disposition

No backup, replica, failover, recovery controller, region, key, credential, scheduler, migration, monitoring integration or runtime permission is provisioned. No existing ILS data, Supabase project, payment/UPI system, TEST/Production resource or working chain is inspected or changed.

Business continuity, disaster recovery, backup integrity and high availability remain **DESIGN ONLY / OPEN / HOLD**. This document is not evidence that current ILS services have verified backups, recovery objectives or failover capability. G1 autonomous runtime remains prohibited until all applicable gates are implemented, independently verified and separately authorized.
