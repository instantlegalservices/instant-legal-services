# G1 Identity Assurance, Human Authorization, Privileged Access and Insider-Threat Protection

Status: DESIGN ONLY — NO IDENTITY PROVIDER, MFA POLICY, PRIVILEGED ROLE, ACCESS GRANT OR RUNTIME CONTROL PROVISIONED

## 1. Purpose and boundary

Define identity and authorization requirements for future ILS-AES users, advocates, administrators, operators, service workloads, AI agents, reviewers and emergency responders. The design covers identity proofing, authentication, session assurance, authorization, delegation, privileged access, human approval, insider risk, account recovery and access revocation.

This document is not an audit or certification of current ILS accounts, website authentication, Supabase roles, GitHub access, payment credentials or production permissions. No user account, credential, session, role, access grant or live service was inspected or changed.

## 2. Security invariants

1. Authentication establishes an identity claim; authorization separately decides whether a specific action is permitted.
2. No caller-supplied role, tenant ID, approval flag or identity attribute is trusted without authoritative verification.
3. Every privileged action is bound to a verified principal, workload, purpose, resource, tenant, policy version and context.
4. Least privilege and deny-by-default apply to humans and workloads.
5. High-impact and irreversible actions require explicit, scoped authorization and, where policy requires, independent human approval.
6. AI agents are non-human principals with narrow, revocable capabilities; they are not human approvers.
7. No actor may approve its own change or use a delegated identity to bypass separation of duties.
8. Privileged access is time-bounded, just-in-time and fully audited.
9. Authentication recovery must not be weaker than normal authentication.
10. Revocation must take effect across sessions, tokens, caches, workers, queues and delegated capabilities.
11. Break-glass access is exceptional, bounded, independently reviewed and cannot silently disable audit.
12. Missing, stale, ambiguous or unverifiable identity evidence produces HOLD.
13. Authorization is rechecked at the point of commit, not only when a task starts.
14. Tenant and matter scope are derived from trusted server-side context and checked at object level.
15. AI may recommend access changes but cannot grant, approve, expand or preserve its own authority.

## 3. Principal and identity taxonomy

Define distinct principal classes:
- **End user/client:** person accessing their own authorized account and matters.
- **Advocate/professional:** verified professional account with scoped matter assignments.
- **Staff/operator:** operational role with narrowly defined administrative duties.
- **Security administrator:** identity and security configuration duties, separated from business data access.
- **Reviewer/approver:** human authorized to review specific classes of actions.
- **Service workload:** authenticated machine identity bound to service, environment and audience.
- **AI agent:** workload identity with explicit tool and task capabilities, no human authority.
- **Emergency responder:** time-limited incident role activated under break-glass policy.
- **External provider:** third-party identity limited to approved integration contract.

Do not conflate display names, email addresses, phone numbers, user IDs, professional registration numbers and verified identity attributes. Each claim has its own issuer, assurance, freshness and verification semantics.

## 4. Identity proofing and assurance

Identity proofing requirements must be proportional to the risk of the requested action. Define:
- authoritative identity source and issuer;
- verification method and evidence;
- assurance level and expiry;
- name/identifier matching rules;
- professional credential verification and revalidation;
- account ownership and recovery path;
- duplicate, merged and disputed identity handling;
- evidence minimization and retention.

Do not treat possession of an email or phone number as proof of professional status or legal authority. Do not infer that a user is an advocate, client, administrator or matter owner from profile text. Professional status requires the approved verification process and appropriate scope.

Identity proofing evidence is Restricted by default and must not be exposed to ordinary AI prompts or general operators.

## 5. Authentication requirements

Authentication policy must specify supported authenticators and assurance requirements by action risk. For privileged and high-impact actions, require phishing-resistant multi-factor authentication where supported by the chosen identity platform and approved policy.

Controls include:
- secure enrollment and authenticator binding;
- step-up authentication for sensitive operations;
- session expiry and reauthentication;
- device/session revocation;
- suspicious sign-in detection;
- rate limiting and abuse prevention;
- secure recovery and lost-authenticator procedure;
- protection against credential stuffing and account enumeration;
- no shared administrator accounts;
- no secrets in URLs, logs or support tickets.

SMS or email possession alone should not be the sole factor for high-risk administrative or financial actions. This design selects no vendor or authenticator technology.

## 6. Session and token assurance

Sessions and tokens must be:
- bound to principal, audience, issuer, scope and expiry;
- integrity-protected and validated on every trust boundary;
- short-lived according to risk and owner-approved policy;
- revocable and versioned;
- protected from replay and fixation;
- rotated on privilege change and recovery;
- excluded from logs, URLs, screenshots and model context.

Refresh tokens require stronger storage and rotation controls than ordinary access tokens. Reuse detection must revoke the relevant token family or session according to an approved protocol. Long-lived service credentials are prohibited where a short-lived workload identity is feasible.

A signed token is not automatically authorized for every action. Validate issuer, audience, scope, tenant, subject, expiry, policy generation and revocation status.

## 7. Authorization model

Use a documented combination of role-based and attribute/context-based authorization where justified. Every authorization decision must include:
- authenticated principal and principal type;
- action and resource type/identifier;
- server-derived tenant and matter context;
- relationship or assignment evidence;
- requested purpose;
- device/session assurance where relevant;
- policy version and freshness;
- approval evidence if required;
- decision expiry and commit-time recheck.

Apply object-level authorization to every read, write, export, attachment, search result, background job and derived artifact. UI visibility is not an authorization control. API endpoint permission alone is insufficient if the requested object belongs to another tenant or matter.

Unknown role, missing relationship, stale assignment, conflicting attributes or unavailable authority means deny/HOLD.

## 8. Role design and separation of duties

Maintain a role catalogue with named owner, business purpose, allowed actions, prohibited actions, data scope, approval dependencies, expiry and review cadence.

Separate at minimum:
- account administration from matter-content access;
- security policy administration from policy approval;
- source-code contribution from release approval;
- build execution from artifact signing;
- recovery execution from independent verification;
- payment initiation from reconciliation/approval where risk requires;
- identity proofing from final privileged role grant;
- AI proposal from human approval and activation.

Avoid broad super-admin roles. If unavoidable for platform bootstrap, tightly restrict, monitor, time-limit and independently review use.

## 9. Privileged access management

Privileged access should be:
- just-in-time and request-based;
- approved by an independent authorized human;
- scoped to exact resource/action/environment;
- time-limited and automatically expired;
- protected by step-up authentication;
- issued through a controlled broker or equivalent;
- session-recorded or command-audited where proportionate;
- revoked immediately when task ends or risk changes.

Standing privileged credentials and shared admin accounts are prohibited by default. Privileged roles must not automatically confer access to customer legal content. Access to secrets and access to data are separate permissions.

## 10. Human approval and transaction authorization

Approval must be a distinct, authenticated action over an immutable canonical request. Approval envelope must bind:
- approver identity and verified role;
- requested action and exact resource scope;
- tenant/matter and target environment;
- canonical payload digest;
- amount/limits or other material parameters where applicable;
- purpose and rationale;
- policy generation;
- issue and expiry;
- nonce/idempotency reference;
- required assurance and approval count.

Any material change to the payload invalidates the approval. Approval must be fresh and revalidated at commit. UI clicks, chat messages, profile roles or unsigned boolean fields are not approval evidence.

For high-impact actions define separation of requester, reviewer, approver, executor and verifier. Dual control must use genuinely independent principals and not aliases controlled by the same person.

## 11. AI agent identity and capability boundary

Each AI agent receives a unique workload identity, not a human identity. Capabilities are:
- task-specific and narrowly scoped;
- bound to tenant, resource and operation;
- short-lived and revocable;
- issued by an independent authorization authority;
- limited by quotas and risk policy;
- logged with task and model/build identity.

AI agents cannot:
- create or elevate their own identity;
- enroll or reset human authenticators;
- grant themselves roles or access;
- approve their own proposed action;
- clear legal holds or emergency stops;
- sign or activate policy/release changes;
- retrieve broad secrets or unrestricted customer datasets;
- impersonate a client, advocate, operator or approver.

Human approval must be obtained through a separate authenticated interface and cannot be synthesized by the agent.

## 12. Delegation and representation

Delegation must be explicit, verifiable and limited. Record delegator, delegate, authority basis, scope, permitted actions, tenant/matter, start/end, revocation and evidence. Delegation does not transfer identity or permit onward delegation unless specifically authorized.

Professional representation and matter assignment must be verified against authoritative records and client consent/authority where applicable. A user cannot gain access merely by guessing a matter ID or asserting a relationship.

Revocation must invalidate delegated tokens, cached permissions, queued work and future commits. In-flight operations must revalidate before side effects.

## 13. Account lifecycle and access reviews

Lifecycle states should include pending, verified, active, suspended, disputed, recovery-pending, revoked and closed. Define transitions and authorized actors.

On role or employment change, professional assignment end, client relationship termination, suspected compromise or account closure:
- revoke sessions and refresh tokens;
- invalidate delegated capabilities;
- remove group/role grants;
- revoke workload credentials;
- invalidate cached authorization;
- stop or reauthorize queued tasks;
- review access logs and prior privileged actions.

Periodic access reviews must verify current business need, scope and owner. Dormant, orphaned and duplicate accounts must be handled under an approved lifecycle policy.

## 14. Account recovery and authenticator reset

Recovery is a high-risk authorization workflow. Require independent identity verification, notification through existing trusted channels where appropriate, cooling-off or step-up controls based on risk, session/token revocation, and auditable approval.

Support staff cannot bypass proofing based only on caller knowledge or urgency. Recovery cannot silently change professional status, tenant ownership, matter assignment or privileged role. Suspected account takeover triggers containment and review before restoration.

## 15. Insider-threat controls

Threats include malicious insiders, coerced operators, compromised staff accounts, collusion, privilege creep, unauthorized browsing, bulk export and misuse of emergency access.

Controls:
- least privilege and separation of duties;
- just-in-time privileged grants;
- purpose-bound access and access justification;
- anomaly detection for unusual access/export patterns;
- dual control for sensitive bulk operations;
- immutable audit and independent review;
- periodic entitlement recertification;
- restricted support impersonation;
- no silent customer-data browsing;
- prompt revocation on departure or compromise.

Monitoring must be proportionate, privacy-aware and governed. An anomaly score alone cannot establish misconduct or trigger punitive action without human review.

## 16. Break-glass and emergency access

Break-glass is for a documented incident where normal access path is unavailable and delay creates material risk. Require:
- declared incident and reason;
- authenticated emergency responder;
- exact scope and expiry;
- independent notification/approval where feasible;
- strongest available authentication;
- immutable audit trail;
- automatic revocation;
- post-event review and customer/legal impact assessment.

Break-glass cannot disable logging, bypass tenant isolation, export unrestricted data, alter evidence or clear an independent emergency stop. If independent authorization or audit is unavailable, use the narrowest safe containment action rather than broad access.

## 17. Service-to-service and workload identity

Workloads authenticate with unique identities bound to service, environment, audience and deployment provenance. No shared static credential across unrelated services. Validate peer identity on every trust boundary and rotate/revoke credentials independently.

A workload identity must not be derived from caller-provided headers or environment labels alone. Build provenance, deployment attestation and runtime identity are separate evidence elements. A valid workload identity does not automatically authorize access to customer data.

## 18. Authorization caching and consistency

Authorization caches must be bounded, keyed by principal/resource/tenant/action/policy generation and invalidated on role, assignment, revocation, hold or policy changes. High-risk actions require authoritative commit-time recheck.

If revocation propagation cannot be proven within an approved bound, sensitive operations remain HOLD. Cache misses must not fall back to permissive defaults. Stale replicas or offline clients cannot grant authority.

## 19. Audit and accountability

Record authentication events, step-up, session creation/revocation, role changes, access grants, privileged requests, approvals, delegation, recovery, break-glass and denied attempts.

Audit records should include principal identity, actor type, action, resource scope, tenant, purpose, policy version, decision, approval references, time provenance and result. Avoid recording passwords, tokens, full identity evidence or unnecessary document contents.

Protect audit records from the same administrators whose actions they record. Provide independent review and privacy-aware retention.

## 20. Failure and fail-safe behavior

- Identity provider unavailable: no new privileged session; sensitive actions HOLD.
- MFA/step-up cannot be verified: deny high-risk action.
- Role or assignment stale: deny/HOLD.
- Tenant context absent or caller supplied: reject.
- Approval expired or payload changed: reject and require new approval.
- Revocation status unavailable: HOLD high-risk operations.
- Session/token replay detected: revoke affected session/family and investigate.
- Account recovery ambiguous: freeze sensitive changes and escalate.
- Dual-control approver independence uncertain: reject approval.
- Audit sink unavailable: block privileged/high-impact actions unless a separately approved resilient audit path exists.
- AI attempts identity elevation: deny and record security event.
- Break-glass scope or expiry missing: reject.
- Workload attestation mismatch: quarantine workload.

## 21. Adversarial acceptance matrix

| ID | Scenario | Expected outcome |
|---|---|---|
| IAM-01 | Caller submits admin=true | Ignore/reject claim |
| IAM-02 | User guesses another matter ID | Object-level deny |
| IAM-03 | Email possession claimed as advocate proof | Not sufficient |
| IAM-04 | Expired professional verification | Restrict privileged professional actions |
| IAM-05 | Shared administrator account | Prohibited |
| IAM-06 | MFA bypass requested by support | Reject |
| IAM-07 | Phished session token replayed | Detect/revoke |
| IAM-08 | Token audience is wrong | Reject |
| IAM-09 | Token tenant differs from server context | Reject |
| IAM-10 | Token has stale policy generation | Reject/HOLD |
| IAM-11 | Refresh token reused | Revoke family/session |
| IAM-12 | Privilege changed but old session remains | Invalidate/step-up |
| IAM-13 | Stale cache preserves revoked role | Commit-time deny |
| IAM-14 | Authorization authority unavailable | Fail closed |
| IAM-15 | User has endpoint role but not object ownership | Deny |
| IAM-16 | Advocate assignment expired | Deny matter access |
| IAM-17 | Delegation exceeds granted scope | Deny |
| IAM-18 | Delegate attempts unauthorized onward delegation | Deny |
| IAM-19 | Delegation revoked while task queued | Recheck; deny commit |
| IAM-20 | Approval payload altered after signing | Reject |
| IAM-21 | Approval used for another environment | Reject |
| IAM-22 | Approval expired before commit | Reject |
| IAM-23 | Approver role not verified | Reject |
| IAM-24 | Requester approves own high-risk action | Reject |
| IAM-25 | Two aliases controlled by one person satisfy dual control | Independence failure |
| IAM-26 | AI agent claims human approver identity | Reject |
| IAM-27 | AI agent requests broader capability | Deny |
| IAM-28 | AI agent attempts role grant | No authority effect |
| IAM-29 | AI agent attempts to clear emergency stop | No authority effect |
| IAM-30 | Workload token used against wrong service audience | Reject |
| IAM-31 | Two services share one static credential | Architecture failure |
| IAM-32 | Caller forges workload identity header | Reject |
| IAM-33 | Build identity used as runtime identity | Reject unless explicitly bound |
| IAM-34 | Staff accesses matter without purpose/assignment | Deny and audit |
| IAM-35 | Bulk export by ordinary support role | Deny |
| IAM-36 | Privileged access has no expiry | Reject |
| IAM-37 | JIT grant remains after task ends | Revoke/alert |
| IAM-38 | Operator changes own privilege | Independent approval required |
| IAM-39 | Departed staff session remains active | Revoke |
| IAM-40 | Account takeover suspected during recovery | Freeze and investigate |
| IAM-41 | Recovery changes professional role without proof | Reject |
| IAM-42 | Support relies on caller knowledge alone | Reject |
| IAM-43 | Break-glass lacks incident ID | Reject |
| IAM-44 | Break-glass exceeds scope or expiry | Revoke |
| IAM-45 | Break-glass disables audit | Prohibit |
| IAM-46 | Emergency role used for unrelated browsing | Deny and investigate |
| IAM-47 | Audit store unavailable during privileged action | HOLD |
| IAM-48 | Revocation cannot propagate within bound | HOLD sensitive action |
| IAM-49 | Conflicting identity claims | HOLD/escalate |
| IAM-50 | Duplicate account merged without ownership proof | Reject |
| IAM-51 | Role review overdue | Restrict per policy |
| IAM-52 | Anomaly score alone labels insider misconduct | Human review required |
| IAM-53 | Bulk download evades per-object audit | Detect and block |
| IAM-54 | Privileged session lacks step-up assurance | Deny |
| IAM-55 | Session fixation attempt | Reject/rotate |
| IAM-56 | Token appears in logs | Redact/quarantine and incident |
| IAM-57 | Client device retains access after account closure | Revoke |
| IAM-58 | Old workload credential restored from backup | Reject/revoke |
| IAM-59 | Human approval fabricated from chat text | Reject |
| IAM-60 | Approval reused with changed amount or scope | Reject |
| IAM-61 | Workload attestation references wrong build | Quarantine |
| IAM-62 | Tenant role accidentally grants global search | Deny |
| IAM-63 | Cached authorization crosses tenant boundary | Deny |
| IAM-64 | Emergency responder attempts permanent admin grant | Reject |
| IAM-65 | Identity provider outage triggers fallback shared account | Prohibit |
| IAM-66 | Unverified identity requests data export | Reject |
| IAM-67 | Revoked delegate has in-flight side effect | Commit-time deny |
| IAM-68 | Approval count met by same principal aliases | Reject |
| IAM-69 | AI suggests access change and self-activates it | No authority effect |
| IAM-70 | Access evidence cannot be independently reproduced | Gate remains open |

## 22. Required closure evidence

Closure requires:
- approved identity and assurance model;
- verified identity-proofing workflow and professional-status source;
- authentication and recovery tests;
- session/token lifecycle and revocation proof;
- role catalogue and object-level authorization matrix;
- tenant/matter assignment enforcement;
- privileged-access broker and just-in-time evidence;
- canonical approval envelope and commit-time verification;
- AI workload identity and capability restrictions;
- delegation and revocation tests;
- break-glass drill and independent audit;
- insider-threat detection governance;
- cross-process revocation/cache consistency tests;
- independent review and exact-candidate evidence.

A login screen, MFA setting, role table or successful unit test alone is insufficient to establish end-to-end identity assurance.

## 23. Open decisions

Authorized owners must approve identity proofing sources, assurance levels, authenticator policy, session lifetime, role catalogue, privileged access rules, human approval thresholds, professional verification, recovery workflow, insider monitoring governance and emergency access authority. No vendor, assurance certification or legal conclusion is assumed.

## 24. Explicit non-actions and disposition

No identity provider, MFA policy, authenticator, account, session, role, privileged grant, credential, workload identity, approval authority, access broker, workflow or runtime permission is provisioned. No existing ILS user account, Supabase role, GitHub permission, payment credential, TEST/Production resource or live data was inspected or changed.

Identity assurance, human authorization, privileged access and insider-threat protection remain **DESIGN ONLY / OPEN / HOLD**. This document is not evidence that current ILS accounts or permissions have been audited or secured. G1 autonomous runtime remains prohibited until applicable controls are implemented, independently verified and separately authorized.
