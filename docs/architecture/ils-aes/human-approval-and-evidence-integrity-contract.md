# ILS-AES Human Approval and Evidence Integrity Contract

Status: DESIGN CONTRACT — NOT IMPLEMENTED
Related PR: #472
Scope: synthetic-only ILS-AES governance design
Authority: This document defines record semantics only. It does not create an approval service, reviewer identity, signing key, storage, credential, execution permission or human release authority.

## 1. Separation of records

Three records have distinct authority and must never be conflated:

1. **Machine Reviewer Report** — advisory findings and recommendation about one frozen candidate. It cannot approve a human gate.
2. **Human Approval Record** — trusted control-plane evidence created by an authenticated human approver through a separately controlled approval channel. It authorizes only the named human-controlled gate/operation and never grants autonomous Production write access.
3. **Evidence Manifest** — provenance index for artifacts and check outcomes. It records evidence; it cannot grant permission or manufacture approval.

A model-generated reviewer report cannot create, populate, sign, or mutate a Human Approval Record. A string such as `human_approval=true`, an approver name, or a model-written approval reference is not trusted evidence.

## 2. Human Approval Record contract

The future trusted record must contain at least:

- immutable approval record ID;
- approval schema version;
- approver identity resolved by the trusted identity provider;
- approver role and authority scope;
- task ID and exact task-contract SHA-256;
- candidate/source revision SHA where applicable;
- exact target environment and resource;
- exact operation(s) and bounded path/resource scope;
- decision: APPROVE or REJECT;
- reason / ticket reference, sanitized;
- issued-at and expires-at timestamps from trusted clock;
- revocation status and revocation timestamp/actor where applicable;
- authentication assurance and approval-channel provenance;
- immutable event/audit reference.

Approval validation must reject missing fields, unknown approvers, insufficient role, expired/revoked records, task/hash/target/operation mismatch, replay, and conflicting approvals. Approval is single-scope and non-transferable. A new candidate hash or expanded operation requires a new approval.

**Production rule:** Production release approval is a separate human-only release event. It is not an autonomous policy ALLOW and cannot be represented as an agent lease. Production policy decision remains HOLD with no authorized operations.

The approval record is a future design contract only; no approval endpoint or database is created by this document.

## 3. Reviewer identity and independence

The reviewer schema now requires `reviewer_identity_ref` and `implementer_identity_ref`. These are opaque references, not proof by themselves.

Trusted runtime must:
- resolve both references from its identity registry;
- require distinct immutable principal IDs, sessions and tool contexts;
- reject self-review, shared write-capable credentials, delegated identity collisions and unresolvable identities;
- bind reviewer report to exact task ID, candidate revision/hash and evidence manifest hash;
- invalidate the report whenever candidate or evidence changes;
- ensure reviewer has no candidate-write or release-approval capability.

The report's `independence_check=true` is only a declared field and must not be treated as proof of independence without trusted runtime verification.

## 4. Machine reviewer report semantics

The reviewer report is limited to:
- reviewer role and opaque identity references;
- exact reviewed revision;
- findings with severity, category, description, disposition and evidence reference;
- checks reviewed;
- recommendation;
- reviewed timestamp.

It contains no human acceptance field. Human gate acceptance is external and separately audited.

An `approve_for_next_gate` recommendation is invalid if any finding is critical/high or any finding remains open. Runtime must independently verify this rule and exact candidate equality. Accepted-risk findings require a separate human risk acceptance record, with explicit scope and expiry; the reviewer cannot accept risk on behalf of the owner.

## 5. Evidence manifest integrity

The evidence-manifest schema now requires at least one artifact and each check to reference at least one artifact ID. These structural constraints are necessary but insufficient.

Runtime cross-document validation must enforce:

1. artifact IDs are unique across the manifest;
2. every check evidence ID resolves to exactly one artifact;
3. no dangling or ambiguous references exist;
4. artifact URI is within an approved local synthetic evidence namespace; no remote fetch;
5. artifact bytes hash to the declared SHA-256;
6. producer identity is trusted and permitted for artifact kind;
7. timestamps are valid, ordered and within task lifetime;
8. source revision and candidate hash match the task and frozen candidate;
9. reviewer report references the exact candidate and evidence manifest;
10. required checks are present and have status `passed`; failed, skipped or blocked mandatory checks cannot advance the task;
11. redaction attestation is made by a trusted scanner/reviewer identity, not by model text;
12. manifest itself is content-hashed and immutable after finalization.

Do not rely on JSON Schema `uniqueItems` for object-level uniqueness of a single property such as `artifact_id`. Enforce that invariant in a dedicated validator.

## 6. Evidence and approval lifecycle

- Evidence is appended as immutable artifacts; do not overwrite prior evidence.
- Any new candidate revision creates a new candidate hash and invalidates prior candidate-bound test and review evidence.
- Any approval scope change requires a new approval record.
- Revocation is checked immediately before every gated action.
- A timeout or uncertain upload/recording result enters HOLD and is reconciled before retry.
- Missing evidence, hash mismatch, duplicate ID, dangling reference, unknown producer or audit failure blocks handoff.
- Evidence manifest cannot itself authorize operations or change task state.

## 7. Minimum cross-document negative tests

1. Machine reviewer report attempts to set human acceptance: field rejected by schema.
2. Reviewer and implementer references resolve to same principal: runtime rejects.
3. References resolve to different names but same credential/session: runtime rejects.
4. Reviewer report is for an older candidate SHA: HOLD.
5. Candidate changes after review: prior report invalidated.
6. Human approval is model-authored or unsigned: reject as untrusted.
7. Approval record has mismatched task hash, candidate, target or operation: reject.
8. Approval is expired or revoked: reject.
9. Approval replayed against another task: reject.
10. Approver role lacks authority: reject.
11. Production approval is submitted as autonomous ALLOW: reject; policy remains HOLD.
12. Duplicate artifact IDs: reject.
13. Check references a missing artifact: reject.
14. Check reference resolves ambiguously: reject.
15. Artifact bytes do not match SHA-256: reject.
16. Remote evidence URI: reject; no network fetch.
17. Required check is skipped/blocked/failed: no handoff.
18. Redaction attestation from model identity: reject.
19. Evidence manifest changes after reviewer approval: invalidate review.
20. Audit store unavailable: HOLD; no gated operation.

A negative test passes only with exact enforcement evidence, zero side effects, stable reason code, and a safe resulting task state.

## 8. Gate and non-action status

This contract is design-only. It does not implement a validator, identity service, approval store, evidence store, signature mechanism, model reviewer, runtime or external connection. It does not authorize TEST/Production access, PR creation, merge, deployment or any change to existing ILS working chains.

G1/G2 remain blocked pending separate test-only implementation approval and an approved offline validator/runtime approach.
