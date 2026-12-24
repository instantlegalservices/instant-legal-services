# ILS-AES Tool Gateway Execution Contract

Status: DESIGN / REVIEW ARTIFACT ONLY — NO GATEWAY IMPLEMENTED OR ENABLED

## 1. Purpose and security boundary

The Tool Gateway is the only proposed route from an AI planner/evaluator to an external tool or mutation-capable adapter. It is a reference architecture, not an execution service. It does not grant the model, planner, queue worker or caller direct access to credentials, arbitrary network destinations, shell commands, database connections or provider APIs.

The gateway is not itself the final authority for a protected mutation. It validates and attenuates a request, then delegates to a named sink that independently enforces current authority at its own commit point. A gateway ALLOW/preflight result is descriptive and cannot be replayed as a bearer credential.

No runtime gateway, provider, tool catalog, workload identity issuer, approval authority, sink, secret, role grant, API or deployment is selected or created by this document.

## 2. Trust boundaries and responsibilities

1. **Untrusted input:** user content, retrieved documents, web pages, tool output, model-generated plans and caller-provided identity/tenant fields are data. They cannot change gateway policy, tool schemas, trust roots or approval state.
2. **Planner:** proposes a typed action request. It has no provider credentials and cannot execute arbitrary code or select an unregistered endpoint.
3. **Authenticated adapter:** independently authenticates the workload and derives immutable principal/environment from the selected identity authority. Caller-supplied worker or tenant IDs are selectors only. This boundary is not implemented; see `trusted-workload-identity-tenant-authorization-contract.md`.
4. **Policy decision:** evaluates current policy, task/policy/source digests, principal, tenant membership, environment, approval, stop state, expiry and exact tool/resource/operation. Missing, stale, ambiguous or unavailable authority returns HOLD/DENY.
5. **Gateway:** validates the registered tool contract, canonical request binding, risk class, decision provenance and expiry; applies capability attenuation; creates an immutable invocation intent. It never turns model confidence or a textual assertion into authority.
6. **Tool adapter:** exposes only the fixed operation and validated schema for one registered tool. It receives short-lived, narrowly scoped credentials from an approved secret boundary; secrets are never passed to the model or logged.
7. **Sink:** the actual resource owner rechecks mutable authority, fencing epoch, idempotency and request digest in the same transaction/serialization point as the mutation. If it cannot, the operation remains HOLD or excluded.
8. **Evidence/audit:** records invocation intent, exact tool version, schema version, digests, policy and authority generations, decision, outcome and reconciliation reference without bearer credentials or sensitive payloads.

## 3. Tool catalog and capability model

Every tool must have a versioned, owner-approved registry record with:
- stable tool ID and adapter identity;
- exact operation names and strict input/output schemas;
- permitted environments, tenants, resource types and resource scopes;
- read/write classification and risk tier;
- idempotency support and response-loss reconciliation method;
- required approvals, rate/quantity limits, timeout and maximum payload;
- data classification, retention and redaction rules;
- sink-side enforcement evidence and an explicit disabled/excluded state.

Unknown tool IDs, unknown operation names, schema drift, additional properties, implicit coercions, unbounded arrays/strings, arbitrary URLs, arbitrary SQL, arbitrary shell/code, wildcard resource scope and unregistered provider methods are rejected. Tool discovery results are informational; they do not automatically add executable capabilities.

Capabilities are attenuated at each hop: task → decision → gateway invocation → adapter credential → sink. A downstream component cannot widen tenant, environment, resource, operation, amount, recipient or data scope. Any mismatch produces zero invocation or HOLD.

## 4. Canonical invocation envelope

The trusted adapter constructs and signs/binds a canonical envelope after independently deriving identity and authority. Conceptual fields:

- invocation ID and globally unique idempotency key;
- authenticated workload principal, tenant and membership generation;
- environment and immutable tool/operation/version identifiers;
- exact resource identity and resource version/precondition;
- canonical request digest and schema digest;
- task ID/digest, policy digest/checkpoint and source revision;
- decision ID/provenance, approval/key generation and expiry;
- lease ID, fencing epoch and stop/policy generations;
- correlation ID, creation time and trusted expiry.

Canonicalization must be deterministic, versioned and independently reproduced by gateway and sink. Reject duplicate keys, ambiguous Unicode/number encodings, unknown fields and digest mismatch. The model cannot supply trusted identity, generation, approval, lease, digest or expiry values. A signed envelope is not a substitute for live commit-time revalidation.

## 5. Risk tiers and default execution posture

| Tier | Example | Gateway posture |
|---|---|---|
| R0 — public/read-only | Read explicitly public, non-sensitive reference data | May be eligible after identity, scope, rate and data-policy checks |
| R1 — private read | Read tenant/client records or internal repository data | Requires authenticated tenant membership, purpose and least-privilege checks; no model-directed bulk export |
| R2 — reversible internal write | Create a draft, branch, isolated test artifact or non-public proposal | Requires exact resource binding, idempotency, audit and configured approval; never auto-merge or deploy |
| R3 — consequential external write | Send message, file legal document, alter client matter, publish content or change account state | HOLD until named sink has commit-time fencing and owner-approved authorization; otherwise excluded |
| R4 — financial/security/irreversible | Payment, UPI, money movement, credential/role changes, production mutation, destructive operation | Excluded from autonomous execution in this design; separate explicit human-controlled process only |

A tool may be downgraded only by narrowing capabilities, never by changing labels. Risk tier is determined by the effect on the target, not the model's stated intent.

## 6. Invocation state machine and response-loss handling

Permitted lifecycle:

`PROPOSED → VALIDATED → AUTHORIZED → INTENT_RECORDED → DISPATCHED → COMMITTED`

Alternative terminal/holding states:

`REJECTED`, `HOLD`, `UNKNOWN`, `FAILED_FINAL`, `RECONCILED`.

- Persist immutable intent and idempotency key before dispatch.
- A response timeout, process crash or connection loss after dispatch means UNKNOWN, not failure and not permission to retry with a new key.
- Reconcile by the same key and request digest against the authoritative sink receipt/provider status.
- Same key + same digest returns the original result; same key + different digest is a hard conflict.
- Retry only when the sink proves no commit occurred or supports exact idempotent replay.
- Never infer commit/rollback from a transport status alone.
- Stop, policy, approval, key, membership and lease revocation must serialize against sink commit. Gateway preflight cannot close this race.

For external providers, use a durable outbox and provider-supported idempotency/status lookup. If provider semantics cannot establish exactly-once effect or safe UNKNOWN reconciliation, keep that operation excluded.

## 7. Mandatory negative tests

All rejection tests assert zero tool dispatch and zero target mutation, not only an error response.

1. Unknown/disabled tool, operation, adapter or schema version.
2. Additional properties, duplicate JSON keys, coercion, oversized input and canonical digest mismatch.
3. Prompt injection in user content, retrieved page, document, tool output or error text attempts to add a tool, override schema or disclose secrets.
4. Caller-forged principal, tenant, environment, role, approval, policy generation, lease, fencing epoch or ALLOW boolean.
5. Cross-tenant, cross-environment, cross-resource, cross-operation and cross-version replay.
6. Expired/stale decision, key/membership/approval revocation or policy update between gateway validation and sink commit.
7. Kill switch, lease expiry/reclaim and stale worker race with commit.
8. Same idempotency key + same digest after lost response returns one original receipt; changed digest conflicts.
9. Tool adapter credential is over-scoped, expired, wrong audience, leaked in logs or reused for another invocation.
10. Adapter/gateway/sink outage, stale replica, uncertain clock, audit failure or unavailable receipt authority returns HOLD/UNKNOWN and no unproven retry.
11. Tenant A connection/pool context is not inherited by tenant B or anonymous request.
12. Tool catalog rollback/schema downgrade and gateway restart cannot restore a revoked tool or lower a security generation.
13. R3/R4 operation requested by model is blocked regardless of user-facing natural-language claim or planner confidence.
14. Tool output containing instructions is treated as untrusted data and cannot trigger chained tool execution without a fresh policy decision.

## 8. ILS-specific exclusions and preservation rules

- Existing UPI/payment flow is excluded and must remain untouched.
- Legal filing, client communication, WhatsApp/SMS/email sending, public publishing, client matter mutation and external submissions are not autonomous until each named sink has its own reviewed commit-time enforcement and reconciliation proof.
- Production deployment, merge, credential/role changes, database migrations and destructive operations require separate human-controlled authorization.
- Repository automation may prepare a branch, tests and draft PR in an isolated scope; merge, release and deployment remain separate approval gates.
- Read-only research does not authorize write actions. A successful tool call does not authorize follow-on tools automatically.

## 9. Required implementation gates

Before any gateway implementation:
1. Approve the workload identity provider, adapter process boundary and trust-root/key custody.
2. Select one narrowly scoped, low-risk tool and name its owner, exact resource and environment.
3. Prove authoritative tenant membership, decision provenance and current policy/approval generations.
4. Define the sink's transaction/linearization point, fencing source, idempotency receipt and UNKNOWN reconciliation.
5. Threat-model prompt injection, schema abuse, credential scope, data exfiltration, replay, concurrency, outage and restore.
6. Build isolated negative/race tests against the selected real adapter and sink; assert target state.
7. Obtain independent security review and separate human approval for the exact revision and environment.

Until these gates pass, the gateway is design-only, all write-capable tools remain HOLD/excluded, and G1-B1 through G1-B6 remain OPEN / HOLD.
