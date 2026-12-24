# ILS-AES Workload Adapter Boundary Prototype

Status: SYNTHETIC ORCHESTRATION TEST ONLY — NOT AUTHENTICATED, NOT DEPLOYED

## Scope

`workload-adapter-boundary-prototype.cjs` demonstrates the required order and exact bindings between a credential-verification port, key-status lookup, workload-principal resolution, tenant/action/resource membership lookup and current control-state lookup. It returns an opaque process-local handoff marker only after every injected port agrees.

All ports in its tests are deterministic in-memory test doubles. Dependency injection does not authenticate those ports. The prototype has no identity provider, trust-root bootstrap, cryptographic credential verifier, key custody, authoritative registry, tenant database, trusted clock, durable nonce/replay store, DB session binding, tool catalog, tool dispatch or runtime wiring. The result is explicitly marked `synthetic_injected_ports_only_not_runtime_authority`.

## Port contract demonstrated

- `now()`: returns a strict UTC timestamp from a future trusted clock adapter. The fixture clock is synthetic.
- `verifyCredential(credential, expected)`: returns issuer, subject, audience, environment, key ID, key-status generation and a short validity window. The prototype does not verify a real signature.
- `readKeyStatus(issuerId, keyId)`: returns active status and exact current generation; mismatch/revocation causes HOLD.
- `resolveWorkload(issuerId, subjectId, environment)`: resolves the immutable internal principal, active status, generation and exact environment.
- `resolveMembership(principalId, tenantId, action, resourceType, resourceId)`: resolves one exact active membership scope. No wildcard or broader scope is accepted.
- `readControlState()`: returns current kill-switch and policy-generation state. Stop, generation mismatch, stale floor or malformed state causes HOLD.

The request may contain only credential, audience, environment, requested tenant, exact action/resource, task/policy/request digests, policy generation and idempotency key. It cannot supply principal ID, membership ID, verified/ALLOW booleans or replacement authority callbacks.

All port calls are synchronous in this prototype. Promise/async results are rejected rather than awaited; no asynchronous gap is introduced between checks and handoff. Exceptions, missing/ambiguous/malformed state and every mismatch fail closed. The module exposes only `authorize`; it has no `execute` or `dispatch` method.

## Tests

`workload-adapter-boundary-prototype.test.cjs` covers:
- successful exact-scope handoff and fixed verification order;
- forged handoff and caller-supplied principal/membership/ALLOW fields;
- unknown fields and malformed digests;
- stale/revoked key generation and malformed/expired credential claims;
- wrong environment and inactive workload;
- tenant/action/resource scope substitution and revoked membership;
- kill switch and policy-generation drift;
- invalid clock, unavailable authority and async ports;
- missing/accessor/Proxy-backed dependency ports;
- absence of any tool execution/dispatch method.

These tests prove only the synthetic orchestration contract. They do not prove the identity, key, membership or control ports are trustworthy, nor that the result can safely authorize a database or external side effect.

## Required next gates

1. Select and approve an actual workload identity provider and runtime subject/audience conventions.
2. Implement and independently review the credential-verifying adapter and trust-root/key-status source.
3. Implement authoritative workload registration and tenant/action/resource membership lookup with monotonic generations.
4. Define trusted clock uncertainty, key/membership revocation ordering, durable replay/idempotency and failover/restore semantics.
5. Bind the adapter to a non-spoofable database/service principal; prove pooled-connection isolation and tenant A/B isolation.
6. Revalidate mutable authorization at the real sink commit point.
7. Run negative and concurrent tests against the selected real components and obtain independent security review.

Until then G1-B1/B2/B6 remain OPEN / HOLD; queue procedures remain inaccessible to application roles; no RLS policies, grants, migrations, secrets, Supabase changes or runtime activation are authorized.
