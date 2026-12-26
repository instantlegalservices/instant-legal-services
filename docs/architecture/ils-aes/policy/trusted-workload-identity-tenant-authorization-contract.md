# ILS-AES Trusted Workload Identity and Tenant Authorization Contract

Status: DESIGN / REVIEW ARTIFACT ONLY — NOT IMPLEMENTED, NOT DEPLOYED

## Decision status

No workload identity provider, issuer, trust root, key custody model, or tenant-membership authority is selected by this repository evidence. Do not infer that GitHub identity, a caller-supplied worker name, a JWT-shaped object, a PostgreSQL custom setting, or a database role name is sufficient proof of a runtime workload identity. Provider selection and threat-model review are explicit prerequisites.

This contract does not authorize a role grant, RLS policy, SECURITY DEFINER function, secret, migration, Supabase change, or worker activation.

## Security objective

A queue operation must derive its worker principal and tenant scope from independently authenticated, current authority. Caller-supplied p_worker_principal and p_tenant_id are untrusted selectors at best; they must never create or widen authority.

Authorization is the conjunction of: valid workload credential; expected issuer and audience; valid time window under trusted clock policy; active key and current key-status generation; active workload registration; active server-side tenant membership; permitted operation/resource scope; and current kill-switch and policy floors. Any missing, stale, ambiguous, unavailable, or contradictory authority state returns HOLD / DENY and authorizes zero queue mutations.

## Trust-boundary protocol (provider-neutral)

1. Credential issuance: a separately governed workload identity authority issues a short-lived credential after authenticating runtime identity. Document issuer, subject format, audience, signing algorithm, key custody, rotation, revocation and clock assumptions before implementation.
2. Verification: a trusted adapter verifies signature and algorithm allowlist, exact issuer, exact audience, subject, not-before/expiry, key validity/revocation generation, and workload/environment binding. Reject algorithm none, algorithm confusion, unknown keys, duplicate/ambiguous claims, malformed encodings and unsupported critical claims. A caller boolean is not evidence.
3. Principal resolution: resolve verified issuer+subject to an internal immutable workload-principal ID using an authoritative registry. Never accept an internal principal ID from the request as proof. Disabled, deleted, expired or unknown registrations fail closed.
4. Tenant authorization: resolve membership server-side from principal registry and authoritative tenant-membership records. Treat requested tenant ID only as a target; authorize only if an active membership grants the exact action and resource scope. Do not rely on token custom claims unless freshness, revocation and serialization semantics are proven.
5. Database context: trusted adapter establishes an unforgeable database authorization context through a reviewed boundary. A caller-set PostgreSQL GUC is not authenticated context. A pooled connection must set context transaction-locally, clear it on every exit path, and prove reset on reuse. If arbitrary SQL callers can impersonate adapter context, do not add tenant RLS policies.
6. Operation binding: bind each queue call to authenticated principal, tenant, task, action, resource, environment, policy generation, lease/fencing epoch and request digest. Re-check mutable membership/revocation at the authoritative transaction boundary, not only at token issuance.
7. Audit: record stable principal and membership IDs, issuer/key IDs, decision, policy/membership generation, correlation ID and reason. Never log bearer credentials, private keys, raw lease tokens or sensitive customer payloads.

## Required logical data model (not SQL)

- Workload registry: immutable principal ID; issuer; subject; expected audience; environment; status; validity window; credential/key generation; created/disabled timestamps.
- Tenant membership: immutable membership ID; principal ID; tenant ID; action/resource scope; status; validity window; monotonic membership generation; grant/revocation provenance.
- Trust/key registry: issuer and key ID; permitted algorithm and purpose; activation/expiry; revocation status; monotonic status generation.
- Authorization decision evidence: principal, tenant, membership and key generations; exact task/action/resource binding; decision time and expiry; correlation and audit references.

Every lookup must be uniquely constrained. Ambiguous duplicate active mappings are an authorization failure. Revocation and membership removal need defined ordering against claims already in flight.

## Mandatory negative and race acceptance tests

All tests must assert authoritative database state and queue/side-effect state, not merely response codes.

1. Missing credential, malformed credential, forged signature, unknown issuer/key and disallowed algorithm → zero mutation.
2. Wrong audience, environment or subject; expired or not-yet-valid credential → zero mutation.
3. Revoked/rotated key, stale key-status generation and key-registry outage → zero mutation / HOLD.
4. Forged worker_principal alongside another workload's valid credential → derived principal remains credential-bound; mismatch denied.
5. Caller supplies another tenant ID or tenant without membership → denied; no cross-tenant visibility or mutation.
6. Membership disabled, expired, revoked, narrowed or generation-stale after issuance → denied at claim/commit boundary.
7. Duplicate/ambiguous principal registration or active membership rows → HOLD; never choose arbitrarily.
8. Revocation racing with claim, and membership revocation racing with claim → prove one documented serial order; no post-revocation authorization.
9. Connection-pool reuse after tenant A then tenant B or unauthenticated transaction → no inherited context and no tenant A visibility.
10. Direct SQL caller sets spoofed tenant/principal GUCs → no authority.
11. Database owner, service role, SECURITY DEFINER, trigger and bypass-RLS paths are separately threat-modelled; ordinary application identity cannot impersonate trusted adapter.
12. Authority outage, stale read replica, clock uncertainty, backup restore and failover → HOLD until current trust and membership generations are reconciled.
13. Credential replay across tenant, task, environment, resource, operation or policy generation → rejected.
14. Membership/key revocation after decision but before sink commit → sink rejects; zero side effect.

## RLS and database-role policy

Keep all six queue tables RLS-enabled with no permissive policies and no application grants while trusted database context is unresolved. Do not add policies based solely on current_setting('app.tenant_id'), request headers, caller parameters or unverified token claims. A future policy design must prove non-owner isolation, FORCE ROW LEVEL SECURITY where appropriate, owner/bypass-role separation, SECURITY DEFINER search_path safety, pool reset, tenant A/B isolation and spoofing resistance.

## Provider-selection gate

Before implementation, an architecture decision record must name and justify: workload identity issuer and runtime attestation; trust-root bootstrap, key custody, rotation and emergency revocation; subject and audience conventions; trusted clock and maximum uncertainty; authoritative workload registry and tenant-membership source; adapter-to-database authentication and pool isolation; transaction isolation/linearization point for membership and key revocation; operational owners, audit retention, recovery and independent review.

No provider is selected in this contract. If deployment cannot provide these semantics, retain HOLD and choose a separately reviewed architecture rather than weakening the boundary.

## Exit criteria

This step is not complete until provider selection is approved, an authenticated adapter is implemented in an isolated test environment, all negative/race tests pass against selected real identity and persistence semantics, independent security review signs the exact revision, and separate human authorization approves exact environment and scope. Until then, p_worker_principal and p_tenant_id remain untrusted inputs and queue procedures remain inaccessible to application roles.

## Explicit non-claims

This document does not authenticate a workload, authorize a tenant, provide RLS isolation, implement credential verification, establish trusted time, serialize revocation, or close G1-B1/G1-B2/G1-B6. It is a review contract only.


## Prototype clock limitation — explicit HOLD

The current synthetic tenant identity prototype accepts `context.now` from its caller. Its signature and membership fixture checks therefore do not establish trusted time or real assertion freshness. A caller able to backdate that context can make an otherwise expired assertion appear current to this prototype. A regression test deliberately characterizes this limitation; it is not a production acceptance test and does not convert caller time into trusted time.

A runtime implementation must obtain time from a separately trusted clock boundary, define and enforce maximum clock uncertainty, and fail closed when that authority is unavailable or uncertain. The trusted time source and its failure-domain/rollback assumptions must be selected and independently reviewed before G1-B1/B2 can close. Never reuse this prototype's caller-provided `context.now` as runtime authorization evidence.
