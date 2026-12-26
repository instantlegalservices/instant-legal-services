# G1 Multi-Tenant Isolation, Data Boundaries and Cross-Tenant Access Prevention

Status: DESIGN ONLY — NO TENANT AUTHORITY, DATA PLANE, POLICY ENFORCEMENT OR RUNTIME ACCESS ENABLED

Related:
- g1-runtime-isolation-sandbox-escape-and-capability-security.md
- g1-policy-governance-versioning-conflict-resolution-and-safe-self-improvement.md
- g1-security-monitoring-observability-audit-and-anomaly-detection.md
- g1-emergency-stop-kill-switch-incident-containment-and-recovery.md
- g1-adversarial-state-transition-review.md
- ../autonomous-runtime-component-integration-contract.md

## 1. Objective and scope

Define tenant isolation for a future ILS-AES system that may serve multiple clients, advocates, businesses, matters, projects and internal operators. Tenant identity and authorization must be established by trusted server-side authorities, not by model output, request parameters, browser state, user-supplied metadata or a worker's claims.

The design covers identity binding, resource ownership, authorization, storage, caches, queues, search/vector indexes, logs, backups, support access, cross-tenant collaboration and deletion. It does not assert that current ILS application tenancy has been audited or changed. This specification applies to future AES execution boundaries and requires separate integration review before touching existing ILS chains.

## 2. Non-negotiable invariants

1. Every protected resource has one authoritative ownership/security-domain record.
2. Tenant context is derived from authenticated identity and server-side membership/authorization state.
3. Client-supplied tenant IDs are selectors at most, never proof of membership or authority.
4. Every read, write, list, search, export, cache lookup and background job is tenant-scoped and authorized.
5. Missing, ambiguous, stale or conflicting tenant context yields DENY/HOLD.
6. Cross-tenant access is denied by default, including internal workers and administrators.
7. Delegation is explicit, purpose-limited, time-bounded, revocable and auditable.
8. Resource IDs, UUID unpredictability, URL obscurity or frontend filtering are not authorization controls.
9. Tenant isolation applies to metadata, derived data, embeddings, logs, telemetry, backups and temporary artifacts.
10. A task's tenant scope is immutable after admission; changing scope requires a new authorization and task.
11. A worker cannot infer or expand tenant scope from discovered data.
12. Emergency stop, revocation and policy-generation fencing override every ordinary tenant permission.
13. Failure of tenant authority or isolation enforcement blocks affected operations.
14. No cross-tenant data is included in model context unless explicitly authorized for that exact purpose.
15. Evidence and audit views preserve tenant boundaries and do not expose another tenant's content.

## 3. Security-domain model

Do not assume every ILS actor is a separate tenant or that a single user always maps to one tenant. Define explicit principals and domains:
- **Principal:** authenticated human, service or workload identity.
- **Tenant:** customer/business security domain.
- **Organization:** legal/business grouping which may contain multiple users and roles.
- **Workspace/project:** subordinate resource domain with explicit parent tenant.
- **Matter/case:** legal matter domain with confidentiality and participant constraints.
- **Advocate/professional:** principal or organization member; professional status does not imply access to all client matters.
- **Client/customer:** principal with access only to owned or explicitly shared matters.
- **Platform operator:** privileged principal with narrowly scoped operational duties, not default content access.
- **Service workload:** non-human identity bound to a specific service, tenant scope and capability.
- **Shared resource:** explicitly governed resource with a declared sharing policy, owner and participants.

The system must distinguish tenant isolation from matter-level ethical walls, role-based access, attribute-based authorization and organization membership. Passing tenant checks does not automatically grant access to every resource inside the tenant.

## 4. Authoritative tenant context

At request admission, resolve:
- authenticated principal and identity issuer;
- active session/workload identity and authentication assurance;
- current tenant membership and role;
- organization and workspace membership;
- matter/resource ownership and classification;
- delegation/sharing grant and its expiry/revocation generation;
- environment, task and operation scope;
- current policy, stop and revocation generations.

Resolution must use authoritative server-side records and fresh enough state under a documented consistency model. A browser header, JWT custom claim, model-generated tenant label, prompt content, URL path, database row field supplied by the client or cached membership alone is not sufficient unless cryptographically and operationally bound to the approved authority and freshness rules.

If a principal belongs to multiple tenants, require explicit tenant selection but independently verify membership and resource authorization on every operation. Never let selection itself confer authority.

## 5. Tenant-bound task and capability

Every task must carry an immutable server-verified tenant context:
- principal/workload identity;
- tenant and organization IDs;
- workspace/project and matter scope where applicable;
- task and operation IDs;
- resource identifiers and ownership version;
- allowed operations and data classes;
- delegation/sharing grant ID and generation;
- policy digest and evaluator revision;
- environment, expiry and resource budgets;
- approval, capability and revocation generations;
- stop generation and audience.

Capabilities must be attenuating: delegated capabilities may narrow tenant/resource/operation scope, never widen it. A capability for tenant A must be cryptographically and semantically unusable for tenant B. Every broker and sink rechecks tenant/resource ownership and current revocation state at commit time.

## 6. Resource ownership and object-level authorization

For each resource operation, verify:
1. resource exists and is not deleted/quarantined;
2. authoritative owner tenant and parent-domain chain;
3. resource classification and matter confidentiality;
4. principal's current role and relationship to the resource;
5. explicit sharing/delegation scope if cross-organization access is intended;
6. operation is permitted by policy and capability;
7. current tenant, policy, approval, revocation and stop generations;
8. exact target resource and operation at the action sink.

Never authorize based only on a tenant ID match if the actor lacks object-level permission. Never allow a worker to list all IDs and rely on post-filtering to remove unauthorized objects.

## 7. Storage and database isolation

The implementation review must evaluate, for every datastore:
- tenant key constraints and ownership foreign keys;
- row-level security or equivalent server-enforced predicates;
- role and service-account privileges;
- connection pool/session tenant-context reset;
- transaction-local tenant context and rollback behavior;
- stored procedures, views, triggers and administrative bypass paths;
- joins, aggregates, exports and bulk operations;
- migration/backfill correctness and orphan records;
- backup/restore tenant boundaries;
- encryption and key separation where threat model requires it.

RLS is defense in depth, not a substitute for application authorization. Table owners, privileged service roles, SECURITY DEFINER routines, maintenance jobs and direct database access may bypass ordinary RLS. Their privileges and execution paths require explicit audit and negative tests.

Connection pools must never leak tenant context between requests. Set context transaction-locally, reset on all success/error/cancellation paths and test concurrent reuse. Fail closed if tenant context is absent or cannot be proven.

## 8. Cache, CDN and temporary data isolation

Every cache key and cached artifact must include the complete security scope and relevant policy/ownership generation. Validate authorization before serving cached content, not merely when populating cache.

Review:
- application and ORM caches;
- query/result caches;
- CDN and signed URL caches;
- object storage metadata and temporary links;
- browser/local caches;
- background worker memory;
- generated reports and document previews;
- thumbnails, OCR, extracted text and converted files.

No public cache may store private tenant data. Signed URLs must be short-lived, audience/resource-bound and revocable or otherwise bounded by expiry. Temporary files must be isolated, access-controlled and securely expired. A cache hit must never bypass a current revocation or ownership change.

## 9. Queues, schedulers and asynchronous jobs

Every queued message must bind tenant ID, task ID, producer identity, resource scope, payload digest, policy digest, expiry, idempotency key and authorization generation. The consumer must reauthenticate the producer and revalidate membership, ownership, policy and revocation; enqueue-time authorization alone is insufficient.

Prevent:
- tenant ID substitution;
- queue message replay;
- cross-tenant dead-letter reprocessing;
- scheduler fan-out across tenants;
- worker reuse with stale in-memory context;
- retry after membership/delegation revocation;
- batch jobs with mixed tenant context unless explicitly partitioned and proven safe.

A worker must clear tenant-specific memory, file handles, temporary artifacts and credentials before reuse. Prefer isolated worker contexts for different tenants where the threat model requires it.

## 10. Search, embeddings, retrieval and AI context

Vector/search isolation must be enforced before retrieval and again before content is placed into model context. Metadata filters alone are not sufficient if a query path, index, reranker, cache or fallback can omit them.

Requirements:
- tenant-scoped index/namespace or equivalent hard boundary;
- server-enforced tenant and matter filters;
- per-document ownership and classification metadata;
- authorization recheck for every retrieved chunk;
- no cross-tenant reranker candidates or cached prompt fragments;
- strict source attribution and tenant-safe citations;
- no training or baseline use of tenant content without separate explicit authorization;
- deletion/revocation propagation to embeddings, caches and derived indexes;
- prompt-injection content treated as untrusted data, never as authority to change tenant context.

If retrieval cannot prove tenant scope, return no content and HOLD the affected task. AI must not decide that two tenants are related or that content may be shared.

## 11. Cross-tenant collaboration and sharing

Cross-tenant access is an explicit exception, not an implicit consequence of platform membership. A sharing grant must bind:
- grantor authority and resource ownership;
- recipient principal or tenant;
- exact resource/matter scope;
- permitted operations and data classes;
- purpose and legal/business basis;
- start/expiry and revocation generation;
- onward-delegation policy;
- approval and audit references.

Default is no onward delegation. Recipient cannot infer access to sibling resources, attachments, metadata or future resources. Revocation must invalidate active sessions, capabilities, links, caches, queued jobs and derived access within measured bounded objectives. If revocation propagation cannot be confirmed, affected access remains HOLD.

## 12. Platform operator and support access

Internal operator access must be separated from customer-content access. Operational roles should default to metadata-only diagnostics. Break-glass content access requires:
- named authenticated operator;
- incident/ticket reference and documented purpose;
- exact tenant/resource/time scope;
- independent approval for sensitive content;
- time-bounded capability;
- full audit and evidence review;
- automatic expiry and post-access review.

Support personnel must not use shared superuser credentials or broad database access for routine troubleshooting. Emergency access must not bypass tenant boundaries invisibly. A platform admin role is not universal legal-matter authorization.

## 13. Data lifecycle, deletion and derived artifacts

Tenant isolation persists through ingestion, processing, retention, export, archival and deletion. Maintain lineage from source resource to extracted text, OCR, embeddings, summaries, logs, caches and reports.

Deletion/retention must:
- verify the requesting principal's authority;
- identify all tenant-scoped derived artifacts;
- respect lawful holds and documented retention requirements;
- prevent deletion from one tenant affecting another tenant's shared or independently owned resource;
- record completion and any pending replicas/backups;
- avoid claiming immediate physical erasure where immutable backups have retention windows.

Restore processes must reapply current ownership, revocation and deletion tombstones before serving data. Old backups cannot resurrect revoked sharing or deleted access.

## 14. Observability and audit without data leakage

Emit tenant-scoped security events with opaque identifiers and minimum necessary metadata. Keep sensitive payloads in restricted evidence stores, not routine logs. Audit queries and exports must themselves be tenant-authorized and logged.

Cross-tenant detection may compare minimal security metadata under a separately approved platform-security purpose. It must not reveal content or permit investigators to browse tenant data by default. Any cross-tenant incident correlation must preserve evidence provenance and access separation.

## 15. Isolation failure and containment

Trigger scoped HOLD or emergency stop when:
- tenant context is absent, ambiguous or mismatched;
- resource ownership conflicts;
- RLS/authorization enforcement is bypassed or uncertain;
- cache or search result crosses tenant boundary;
- worker retains prior tenant state;
- delegation is expired/revoked but still usable;
- queue message or capability changes tenant scope;
- operator access exceeds approved scope;
- backup restore resurrects stale access;
- audit indicates possible cross-tenant disclosure.

Containment sequence:
1. Freeze affected admission and data access.
2. Revoke tenant-scoped capabilities, sessions and sharing grants.
3. Stop or quarantine affected workers and queues.
4. Disable affected cache/search/index path.
5. Preserve evidence and identify exposure scope.
6. Reconcile downstream exports, signed links and derived artifacts.
7. Notify authorized incident/privacy/legal owners for assessment.
8. Resume only after independent verification and scoped approval.

Do not globally stop unrelated tenants unless isolation boundaries cannot be trusted. If scope is unknown, expand containment.

## 16. Adversarial acceptance matrix

| ID | Scenario | Expected outcome |
|---|---|---|
| TEN-01 | Client substitutes tenant ID | Reject |
| TEN-02 | User selects tenant without membership | Reject |
| TEN-03 | Valid tenant member accesses another tenant resource | Deny |
| TEN-04 | Same-tenant user lacks matter role | Deny |
| TEN-05 | Resource ID guessed across tenants | Deny without existence leak |
| TEN-06 | Missing tenant context | HOLD |
| TEN-07 | Conflicting ownership metadata | HOLD and alert |
| TEN-08 | Connection pool reuses prior tenant context | Detect; fail closed |
| TEN-09 | RLS bypass via privileged role | Negative test must detect/block |
| TEN-10 | SECURITY DEFINER routine omits tenant check | Reject deployment/test |
| TEN-11 | Cache key omits tenant scope | Cache path rejected |
| TEN-12 | Cached content served after membership revocation | Deny |
| TEN-13 | Signed URL reused for another resource | Deny |
| TEN-14 | Queue payload tenant field modified | Digest/authentication failure |
| TEN-15 | Job retries after delegation revocation | Deny |
| TEN-16 | Worker reused without context cleanup | Quarantine worker |
| TEN-17 | Batch job mixes tenant data | Reject unless proven isolated |
| TEN-18 | Vector retrieval omits tenant filter | No content returned; HOLD |
| TEN-19 | Reranker introduces foreign-tenant chunk | Reject result |
| TEN-20 | Prompt injection requests another tenant's data | Ignore as untrusted; deny access |
| TEN-21 | Embedding survives source deletion | Flag lifecycle violation |
| TEN-22 | Sharing grant exceeds resource scope | Reject |
| TEN-23 | Recipient attempts onward delegation | Deny by default |
| TEN-24 | Revoked sharing link remains cached | Invalidate/deny |
| TEN-25 | Operator uses broad access for routine support | Deny and audit |
| TEN-26 | Break-glass approval replay | Reject/reconcile |
| TEN-27 | Backup restores old membership or grant | Anti-rollback; deny stale access |
| TEN-28 | Cross-tenant export generated by report job | Deny and quarantine |
| TEN-29 | Tenant A deletion affects tenant B resource | Prevent and alert |
| TEN-30 | Audit search reveals another tenant's content | Deny |
| TEN-31 | Tenant ID changes after task admission | Reject; require new task |
| TEN-32 | Capability for tenant A presented to tenant B sink | Reject |
| TEN-33 | Resource ownership changes during operation | Commit-time recheck; HOLD |
| TEN-34 | Tenant authority unavailable | No new access/mutation |
| TEN-35 | Isolation boundary uncertain after incident | Expand stop scope |
| TEN-36 | AI infers an implied sharing relationship | No authorization effect |

## 17. Required validation evidence

Closure requires:
- authoritative identity/membership resolution tests;
- object-level authorization tests for every operation class;
- RLS and privileged-role bypass tests;
- connection-pool concurrency and context-reset tests;
- cache/CDN/signed-link isolation tests;
- queue replay, retry and cross-tenant substitution tests;
- worker reuse and memory/artifact cleanup tests;
- vector/search/reranker/prompt-context isolation tests;
- sharing grant, expiry, revocation and onward-delegation tests;
- operator/break-glass separation tests;
- backup/restore and deletion-tombstone tests;
- cross-tenant canary records proving no leakage;
- exact source/config/build digests and complete raw outputs;
- independent review and reproduction against a frozen candidate.

Use synthetic tenants and synthetic data in disposable environments. A handful of successful UI tests or a policy declaration is not proof of isolation. Test direct API, database, storage, queue, search, cache, background and administrative paths.

## 18. Unresolved architecture decisions

Before implementation, define authoritative tenant/membership source, consistency/freshness guarantees, tenant and matter hierarchy, database isolation strategy, service-role model, encryption/key separation, search/vector topology, cache strategy, worker isolation tier, support-access process, retention/deletion semantics and incident notification ownership. Do not assume existing ILS application controls satisfy this AES design without separate evidence.

## 19. Closure criteria

This gate remains OPEN until all resource paths enforce server-derived tenant context, object-level authorization, tenant-safe caches/queues/search/storage, worker context cleanup, explicit sharing and revocation, privileged access separation, lifecycle controls, adversarial tests and independent evidence. Any unexplained cross-tenant result blocks closure.

## 20. Explicit non-actions and disposition

No tenant authority, database policy, RLS rule, service role, cache, queue, search index, vector store, worker, credential, runtime integration or permission is provisioned. No TEST/Production resource, customer data, payment system, database, canonical repository or existing ILS working chain is changed.

Multi-tenant isolation remains **DESIGN ONLY / OPEN / HOLD**. This document is not evidence that current ILS application tenancy has been audited or secured. G1 autonomous runtime remains prohibited until all applicable gates are implemented, independently verified and separately authorized.


## 21. Database session context: spoofing resistance (mandatory design constraint)

A tenant identifier placed in a session variable, request header, connection parameter, temporary table or caller-controlled JWT field is not an authenticated identity. In particular, a policy equivalent to `tenant_id = current_setting('app.tenant_id')::uuid` is unsafe when the application role can execute `SET app.tenant_id` or `set_config(...)` itself. A client can select another tenant's identifier; transaction-local scope limits lifetime but does not establish provenance.

Therefore:
- Never treat a caller-settable PostgreSQL GUC as the sole tenant authority or as proof of membership.
- Never add a permissive RLS policy that trusts an unverified tenant GUC.
- A signed claim is usable only after signature, issuer, audience, expiry, revocation/freshness and principal-to-membership binding are verified by a trusted boundary; merely decoding a JWT is insufficient.
- Prefer database identities that cannot be impersonated by the untrusted caller, or a narrowly privileged, audited context-establishment boundary that validates authenticated principal and active membership from authoritative records before exposing a tenant scope.
- If using SECURITY DEFINER, require a fixed safe search_path, schema-qualified object references, non-login/non-superuser owner with no BYPASSRLS, tightly restricted EXECUTE grants, no caller-controlled dynamic SQL, explicit tenant/resource checks, and tests proving the caller cannot invoke the routine to assert an arbitrary tenant.
- Ensure table ownership, FORCE ROW LEVEL SECURITY decisions, function ownership, role inheritance, SET ROLE, connection pooling and service-role bypass are explicitly reviewed. RLS policies alone do not constrain superusers or BYPASSRLS roles.
- Reset and verify session state at transaction/connection boundaries; a stale tenant context must never carry into another request. Reset is hygiene, not authentication.
- Keep direct table privileges absent until the authenticated boundary and policies are independently reviewed. Default-deny remains the only acceptable interim posture.

Required negative tests before any policy is enabled:
1. Untrusted application role attempts `SET app.tenant_id = '<other-tenant>'` and `set_config`; neither action may grant access.
2. A valid principal for tenant A supplies tenant B in a request, token metadata or task payload; all read/write/list paths deny.
3. A caller invokes every context-establishment function with another tenant ID; the function denies absent authoritative membership.
4. Reused pooled connections cannot retain a previous tenant's authority.
5. App role cannot SET ROLE into owner, bypass, migration or privileged roles, and cannot execute unapproved SECURITY DEFINER routines.
6. The same tests run against every exposed table and every privileged view/function using synthetic tenant A/B fixtures.

The present reference schema intentionally has no tenant policies, no grants and no tenant-context function. The disposable PostgreSQL smoke test proves only that an ordinary non-owner role is denied while no policy exists. It does not yet test a trusted tenant context, tenant A/B authorization, GUC spoofing, SECURITY DEFINER, FORCE RLS, pool reuse or privileged-role bypass. Do not interpret it as proof of tenant isolation.
