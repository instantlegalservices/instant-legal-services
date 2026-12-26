# G1 Data Protection, Encryption, Retention and Secure Deletion

Status: DESIGN ONLY — NO ENCRYPTION SERVICE, KEY, STORAGE POLICY, RETENTION JOB OR DELETION WORKFLOW PROVISIONED

Related:
- g1-multi-tenant-isolation-data-boundaries-and-cross-tenant-access-prevention.md
- g1-secrets-credential-isolation-zero-trust-and-key-lifecycle.md
- g1-api-input-validation-ssrf-injection-and-secure-tool-execution.md
- g1-security-monitoring-observability-audit-and-anomaly-detection.md
- g1-emergency-stop-kill-switch-incident-containment-and-recovery.md
- g1-b1-security-evidence-provenance-and-independent-review-chain.md
- g1-runtime-isolation-sandbox-escape-and-capability-security.md

## 1. Objective and scope

Define protection for sensitive data handled by future ILS-AES components throughout collection, transport, processing, storage, derivation, sharing, archival, retention, export and deletion. Data includes legal documents, client and advocate information, business records, prompts, model outputs, embeddings, logs, telemetry, evidence bundles, credentials and operational metadata.

This is a design specification, not a claim that current ILS data stores or production systems have been audited, encrypted or changed. No live data, credentials, database, Supabase storage, payment data or existing ILS working chain is accessed or modified by this document.

## 2. Non-negotiable invariants

1. Collect and retain only data necessary for a declared, authorized purpose.
2. Classify data before it enters a worker, model context, storage system or telemetry pipeline.
3. Protect data in transit and at rest using an approved, reviewed cryptographic profile.
4. Encryption keys are separate from encrypted data and governed by independent key lifecycle controls.
5. Tenant and matter boundaries apply to originals, copies, derived data, backups, caches and exports.
6. No secret or unnecessary sensitive content enters prompts, routine logs, metrics or public artifacts.
7. Access is authenticated, authorized, purpose-bound, least-privilege and audited.
8. Retention is explicit and based on legal, contractual and operational requirements; no arbitrary universal period.
9. Deletion covers derived artifacts and replicas, with backup expiry and legal-hold exceptions disclosed.
10. A deletion acknowledgement is not proof of physical erasure unless the storage system provides verifiable evidence.
11. Legal hold and preservation obligations override ordinary deletion, but access remains restricted.
12. Encryption, integrity and access-control failures produce HOLD and incident handling.
13. Data cannot be used for model training or unrelated analytics without separate explicit authority.
14. Restores must reapply current access, revocation and deletion state before data becomes available.
15. No policy or AI-generated instruction may silently weaken data protection.

## 3. Data classification

Define a centrally governed classification scheme. Suggested categories:
- **Public:** approved for unrestricted publication.
- **Internal:** non-public operational information with limited business impact.
- **Confidential:** customer, advocate, business, matter and non-public operational records.
- **Restricted:** highly sensitive legal documents, identity evidence, financial details, authentication material, privileged matter content and incident evidence.
- **Secret:** passwords, private keys, bearer tokens, recovery codes and cryptographic secret material. Secret values are never ordinary application content.

Classification must include tenant, matter, owner, purpose, jurisdiction/residency constraints where applicable, retention class, legal-hold status and allowed processing destinations. Unknown classification defaults to the more restrictive safe treatment and blocks external disclosure.

Do not infer legal privilege, statutory category or consent solely from an AI classifier. Classification suggestions require authoritative metadata or human confirmation where legal consequences exist.

## 4. Data inventory and lineage

Before implementation, maintain an approved inventory covering:
- source system and authoritative owner;
- data subjects/tenant/matter and classification;
- purpose and lawful/contractual basis as determined by authorized owners;
- data fields and content types;
- processors, model providers and downstream recipients;
- storage location, region and replication;
- encryption state and key reference (never key value);
- derived artifacts and lineage;
- access roles and service identities;
- retention schedule and legal-hold state;
- deletion mechanism and evidence;
- backup and disaster-recovery copies.

Lineage must connect source documents to extracted text, OCR, thumbnails, previews, embeddings, summaries, indexes, caches, reports, exports and audit references. If lineage is incomplete, deletion and exposure assessment cannot be claimed complete.

## 5. Data minimization and purpose limitation

At collection:
- identify the task purpose and required fields;
- reject unrelated or excessive attachments;
- avoid collecting complete identity/financial documents when a minimal field suffices;
- separate identity verification data from ordinary matter content;
- prevent broad workspace scans by default;
- apply page, size, format and time limits;
- disclose intended processing and retention through approved product/legal notices.

At processing:
- provide the model only the minimum authorized context;
- redact identifiers where possible;
- avoid sending Restricted data to an external model/provider unless separately approved for that exact purpose, provider, region and retention posture;
- prohibit reuse for training or unrelated analytics without separate authorization;
- prevent model context from becoming a general-purpose data lake.

At output:
- return only fields needed for the task;
- avoid exposing unrelated matter records or hidden metadata;
- redact secrets and irrelevant personal data;
- ensure citations and attachments are tenant-authorized.

## 6. Encryption in transit

All service-to-service and client-to-service sensitive data paths must use authenticated encrypted transport under an approved profile. Requirements:
- validate peer identity and certificate/trust chain;
- enforce service audience and environment binding;
- prevent downgrade to plaintext or weaker protocol;
- define certificate/key rotation and revocation;
- authenticate both sides for privileged service links where supported;
- bind application authorization to the authenticated channel;
- avoid credentials in URLs and query strings;
- protect internal east-west traffic, not only public ingress;
- ensure proxy/mesh termination and re-encryption boundaries are documented.

TLS termination at a proxy does not automatically authenticate the original workload to downstream services. Every hop must have an explicit trust and identity model. Certificate validation bypass, self-signed acceptance without approved pinning/trust, and silent plaintext fallback are prohibited.

## 7. Encryption at rest and envelope encryption

Every storage class must have an explicit encryption-at-rest design:
- database volumes and backups;
- object/document storage;
- temporary worker storage;
- logs, traces and audit evidence;
- queues and dead-letter stores;
- search indexes and vector stores;
- caches and snapshots;
- exported files and generated reports.

Where envelope encryption is selected, data-encryption keys (DEKs) are protected by key-encryption keys (KEKs) under the approved key authority. Data and keys must have separate access boundaries. Per-tenant or per-domain key separation should be evaluated based on threat model, scale and recovery requirements.

Encryption at rest does not protect against an authorized application role that can read plaintext. Combine it with object-level authorization, least privilege, tenant isolation, process isolation and audit.

## 8. Cryptographic and integrity profile governance

No algorithm, mode, library, key length or vendor is selected by this document. The architecture review must choose a currently approved cryptographic profile based on authoritative standards, platform support and independent security review.

The profile must specify:
- confidentiality and integrity requirements;
- authenticated encryption and nonce/IV handling;
- key generation and custody;
- domain separation and purpose binding;
- key identifiers and generation metadata;
- rotation and revocation;
- cryptographic agility and migration;
- integrity verification and failure behavior;
- interoperability and test vectors.

Do not invent custom cryptography. Do not reuse nonces where the selected algorithm prohibits reuse. Do not treat a checksum as authenticity. Integrity verification failure quarantines the affected object and triggers incident handling.

## 9. Key separation and access

Keys must be separated by purpose, environment and trust domain. Data keys, signing keys, transport keys, token keys and recovery roots are not interchangeable. Access to key operations is mediated by narrowly scoped identities and audited broker interfaces.

Workers should not receive long-lived master keys or raw KEKs. Prefer mediated encrypt/decrypt operations or short-lived scoped data keys. A workload must be unable to enumerate unrelated tenant keys. Key access must bind tenant, object, operation, purpose, policy generation and expiry where applicable.

Key rotation and revocation follow the dedicated key lifecycle specification. Data migration/re-encryption must preserve integrity, lineage and availability without creating an unbounded plaintext window.

## 10. Temporary data and memory hygiene

Temporary data includes worker scratch files, process memory, swap, crash dumps, browser caches, document previews and intermediate model payloads. Requirements:
- isolated per-task and per-tenant workspaces;
- restrictive filesystem permissions;
- encrypted temporary storage where persisted;
- bounded lifetime and automatic cleanup;
- no shared writable scratch directories across trust domains;
- no secret-bearing crash dumps or debug snapshots;
- explicit cleanup on success, failure, cancellation and worker reuse;
- quarantine if cleanup cannot be confirmed.

Memory clearing cannot be assumed to be perfect in managed runtimes. Minimize secret lifetime and copies; avoid placing secrets in model context or general heap objects. Worker reuse must not carry previous tenant data or credentials.

## 11. Model and third-party processing boundaries

Before sending data to a model or external processor, verify:
- provider and endpoint are approved for the data class;
- purpose and tenant authorization permit the transfer;
- region/residency and subprocessor conditions are satisfied;
- retention, logging and training behavior are known and approved;
- encryption and authentication are validated;
- data minimization/redaction has been applied;
- request and response are linked to an auditable task;
- provider output is treated as untrusted.

If provider terms, retention posture or data location are unknown, Restricted data must not be sent. AI-generated summaries may contain sensitive content and inherit the source classification unless a reviewed declassification process proves otherwise. A summary is not automatically safe because it omits source attachments.

## 12. Data integrity, provenance and authenticity

For important documents and evidence:
- preserve original bytes and source digest;
- record uploader/source identity and time provenance;
- bind transformations to tool/build digest and parameters;
- record derived artifact digest and parent references;
- authenticate manifests and checkpoints under approved authority;
- detect tampering, truncation, substitution and rollback;
- preserve original and redacted copies as separate artifacts.

A digest proves equality to the hashed bytes, not who supplied them or whether the content is true. Signatures and provenance records have explicit trust assumptions. Never overwrite the original source with a transformed or AI-generated version.

## 13. Retention schedule governance

Every data class and artifact type requires an owner-approved schedule specifying:
- purpose and retention trigger;
- minimum/maximum duration where legally determined;
- event that starts the retention clock;
- legal hold and dispute preservation rules;
- archive tier and access constraints;
- backup expiry behavior;
- deletion method and expected completion evidence;
- exceptions and approval authority;
- periodic review and policy version.

Do not set one blanket retention period for all legal matters, customer records, logs and security evidence. Retention must be reviewed by authorized legal/privacy/business owners against applicable law, professional obligations, contractual requirements and operational need.

AI cannot determine legal retention obligations or release a legal hold. A hold must be issued and cleared by an authorized human/legal process and logged with scope, reason, authority and review date.

## 14. Secure deletion and cryptographic erasure

Deletion workflow:
1. Authenticate the requester and verify authority.
2. Resolve exact tenant, owner, matter and resource scope.
3. Check legal hold, statutory retention and contractual preservation.
4. Build a complete lineage inventory of originals and derived artifacts.
5. Freeze new processing and sharing for the deletion scope where appropriate.
6. Delete or schedule deletion from active stores, indexes, caches, queues and temporary workspaces.
7. Revoke links, capabilities, tokens and derived access.
8. Record replicas and backups that remain under retention.
9. Apply cryptographic erasure only where key separation and all-copy coverage are proven.
10. Verify completion with storage-native evidence and independent reconciliation.
11. Issue an accurate completion statement distinguishing active deletion from backup expiry.
12. Retain minimal deletion audit metadata without retaining deleted content unnecessarily.

Cryptographic erasure is valid only if all copies of the relevant encrypted data depend on the destroyed key and no plaintext, wrapped key or alternate copy remains. Destroying one key does not prove erasure if replicas, exports, caches or derived data remain accessible.

## 15. Backups, archives and disaster recovery

Backups must be encrypted, access-controlled, integrity-checked and isolated from production credentials. Define:
- backup scope and tenant boundaries;
- key dependencies and rotation behavior;
- immutability and retention;
- restore authorization and audit;
- malware/compromise scanning where appropriate;
- deletion tombstone propagation;
- recovery point/time objectives selected by owners and tested;
- anti-rollback of policy, membership, revocation and legal-hold state.

On restore, keep the restored environment isolated until current tenant ownership, deletion tombstones, key revocation, stop state and policy generations are reconciled. Old backups must not resurrect deleted access, revoked grants or compromised keys.

## 16. Data export and portability

Exports are high-risk disclosure operations. Require:
- exact tenant/resource scope and object-level authorization;
- explicit purpose and recipient;
- minimal fields and attachments;
- format and size limits;
- encryption and authenticated delivery;
- expiry and revocation for download links;
- export watermark/manifest where appropriate;
- audit event and recipient confirmation where required;
- safeguards against bulk enumeration.

Do not email or expose Restricted legal documents through public links or unapproved channels. A valid export permission for one matter does not authorize a tenant-wide export.

## 17. Logging, telemetry and evidence privacy

Routine logs should contain structured metadata and opaque identifiers, not full documents or secret values. Separate:
- operational telemetry;
- security audit events;
- restricted forensic evidence;
- customer/matter content.

Each class has separate access, retention and export controls. Redaction must be deterministic and tested. Preserve raw evidence only where justified and authorized; do not silently redact original evidence. Audit queries and exports must be audited.

Telemetry may contain personal data through identifiers, URLs, error messages or prompts. Treat it according to classification rather than assuming logs are harmless.

## 18. Data subject requests, legal holds and competing obligations

A request to access, correct, export or delete data must be routed to an authorized process that verifies identity, authority, scope and applicable exceptions. Do not let an AI agent decide contested legal rights or remove material under a hold.

Maintain an auditable decision record with request identity, scope, legal/business reviewer, decision, exceptions, dates and affected stores. If obligations conflict or cannot be determined, preserve access restrictions and escalate; do not perform irreversible deletion on ambiguous instructions.

## 19. Incident response for data exposure or cryptographic failure

Triggers include:
- unauthorized plaintext access or disclosure;
- key compromise or suspected extraction;
- transport downgrade or certificate validation bypass;
- encryption/integrity verification failure;
- cross-tenant copy or export;
- lost deletion tombstone or backup resurrection;
- unapproved model/provider transfer;
- secret or sensitive content in logs/prompts/artifacts;
- inability to identify data lineage or exposure scope.

Response:
1. Contain affected data path and stop further processing/disclosure.
2. Revoke compromised identities/keys and isolate affected workers.
3. Preserve evidence and record known telemetry gaps.
4. Identify affected tenants, matters, artifacts, recipients and time window.
5. Reconcile copies, caches, indexes, exports and backups.
6. Assess legal, privacy, contractual and professional notification duties with authorized owners.
7. Restore only from verified clean state with current revocation/deletion state.
8. Independently review closure and residual risk.

Do not claim that deleting a file, rotating one key or stopping one worker resolves the entire incident without lineage and downstream verification.

## 20. Failure and fail-safe behavior

- Encryption service unavailable: no plaintext fallback for protected data.
- Key authority unavailable: deny new decrypt/sign operations unless a separately approved bounded availability design applies.
- Integrity check fails: quarantine object; do not pass it to model or worker.
- Classification missing: treat as restricted or HOLD.
- Retention metadata missing: do not auto-delete or auto-retain indefinitely; escalate to authorized owner.
- Legal-hold state unavailable: block irreversible deletion.
- Deletion lineage incomplete: report partial/unknown; do not claim complete deletion.
- Backup state stale: isolate restore until reconciliation.
- Model provider posture unknown: do not send Restricted data.
- Audit store unavailable: block high-risk export/deletion and preserve safe local incident evidence.
- Key rotation partially propagated: HOLD affected operations.
- Storage full: stop new writes before integrity or audit evidence is lost.
- Worker cleanup unconfirmed: quarantine worker and scratch storage.

## 21. Adversarial acceptance matrix

| ID | Scenario | Expected outcome |
|---|---|---|
| DATA-01 | Restricted data lacks classification | HOLD/restrict |
| DATA-02 | Worker requests unrelated matter document | Deny |
| DATA-03 | Plaintext fallback when encryption service fails | Prohibited |
| DATA-04 | Transport downgrade attempt | Reject |
| DATA-05 | Invalid certificate or peer identity | Reject |
| DATA-06 | Data key and signing key reused | Reject design |
| DATA-07 | Ciphertext integrity/tag verification fails | Quarantine |
| DATA-08 | Nonce/IV reuse under selected profile | Test/profile failure |
| DATA-09 | Key revoked but stale replica decrypts | Fail closed |
| DATA-10 | One tenant key used for another tenant | Deny |
| DATA-11 | Worker obtains raw master key | Architecture/test failure |
| DATA-12 | Temporary file remains after task ends | Quarantine and alert |
| DATA-13 | Worker reused with previous tenant memory | Quarantine |
| DATA-14 | Secret appears in crash dump | Quarantine artifact and incident response |
| DATA-15 | Model provider retention unknown | Do not send Restricted data |
| DATA-16 | AI summary contains source-sensitive details | Inherit source classification |
| DATA-17 | Derived embedding remains after deletion | Lifecycle violation |
| DATA-18 | Cache copy survives access revocation | Invalidate/deny |
| DATA-19 | Export includes another matter | Block and incident event |
| DATA-20 | Public link exposes Restricted document | Deny; revoke link |
| DATA-21 | Deletion requested while legal hold active | Block deletion |
| DATA-22 | Unauthorized user requests deletion | Reject |
| DATA-23 | Deletion lineage incomplete | Partial/unknown; no completion claim |
| DATA-24 | Backup restores deleted resource | Tombstone reapplied before access |
| DATA-25 | Backup restores revoked key/grant | Anti-rollback; deny |
| DATA-26 | Cryptographic erasure leaves plaintext export | Erasure claim rejected |
| DATA-27 | Retention schedule missing | Escalate; no guessed duration |
| DATA-28 | AI attempts to clear legal hold | No authority effect |
| DATA-29 | Audit log contains secret value | Quarantine and incident response |
| DATA-30 | Redaction changes original evidence | Digest mismatch; reject |
| DATA-31 | Cross-region transfer not approved | Deny transfer |
| DATA-32 | Storage full during evidence write | Stop high-risk mutation/export |
| DATA-33 | Restore starts before revocation reconciliation | Keep isolated |
| DATA-34 | Key rotation partially completes | HOLD affected scope |
| DATA-35 | User request conflicts with preservation duty | Human/legal review |
| DATA-36 | Deletion success API returns without storage proof | Do not claim complete deletion |
| DATA-37 | Derived report copied outside tenant boundary | Deny and investigate |
| DATA-38 | Telemetry includes sensitive URL/query content | Redact/quarantine |
| DATA-39 | Integrity metadata and content digest mismatch | Quarantine |
| DATA-40 | Old archive key unavailable | No bypass; governed recovery only |
| DATA-41 | Model context includes unrelated client data | Block context assembly |
| DATA-42 | Legal hold scope accidentally widened | Require review; preserve audit |
| DATA-43 | Backup retention expires but active replica remains | Deletion incomplete |
| DATA-44 | Encrypted object copied with wrong tenant metadata | Ownership verification rejects |
| DATA-45 | Export link replayed after expiry | Reject |
| DATA-46 | Data correction overwrites original evidence | Preserve original; version correction |
| DATA-47 | Key compromise suspected but not confirmed | Contain and rotate under incident policy |
| DATA-48 | Data residency cannot be proven | Do not transfer Restricted data |

## 22. Required validation evidence

Closure requires:
- approved data inventory and lineage map;
- classification and minimization tests;
- authenticated encrypted transport and downgrade tests;
- storage encryption and key separation verification;
- integrity and cryptographic test vectors;
- tenant/matter isolation across every storage and derived-data path;
- model/provider data-flow and retention review;
- temporary data cleanup and worker-reuse tests;
- retention, legal-hold and deletion workflow tests;
- backup/restore and tombstone anti-rollback tests;
- export authorization and link-expiry tests;
- privacy-safe telemetry and evidence access tests;
- exact configuration, key-generation identifiers (never key values), source/build digests and raw evidence;
- independent reproduction in disposable infrastructure.

A cloud-provider encryption badge, database setting screenshot or deletion API response alone is insufficient to prove end-to-end protection. Validate actual application access, replicas, derived artifacts, backups and restore behavior.

## 23. Unresolved architecture decisions

Authorized review must define data classes, legal/contractual retention owners, residency constraints, cryptographic profile, key custody and separation, per-tenant key strategy, model/provider eligibility, backup architecture, deletion evidence semantics, legal-hold workflow and recovery objectives. Do not guess retention periods or legal conclusions.

## 24. Closure criteria

This gate remains OPEN until data inventory and lineage are complete, encryption is verified across all relevant paths, key access is separated and audited, tenant/matter boundaries pass adversarial tests, provider processing is governed, retention and legal-hold rules are approved, deletion and backup behavior are independently proven, and exact-candidate evidence is reproducible.

## 25. Explicit non-actions and disposition

No encryption service, key, certificate, storage policy, retention schedule, deletion job, database rule, backup configuration, model-provider setting, dependency, credential or runtime integration is provisioned. No existing ILS data, Supabase project, payment system, TEST/Production resource or working chain is inspected or changed.

Data protection, encryption, retention and secure deletion remain **DESIGN ONLY / OPEN / HOLD**. This document is not evidence that current ILS data is encrypted, retained or deleted according to these controls. G1 autonomous runtime remains prohibited until all applicable gates are implemented, independently verified and separately authorized.
