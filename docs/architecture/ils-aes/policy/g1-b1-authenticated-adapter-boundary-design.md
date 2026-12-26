# ILS-AES G1-B1 Authenticated Adapter Boundary Design

Status: DESIGN ONLY — NO RUNTIME IMPLEMENTATION OR AUTHORITY CREATED
Related: `trusted-input-and-approval-verification-adapter-contract.md`, `g1-blocker-closure-acceptance-matrix.md`
Scope: provenance of facts supplied to the deterministic policy evaluator.

## 1. Security objective

Prevent an untrusted model, task, repository file, tool response, environment variable or caller from asserting that a task is validated, a policy is trusted, an identity is authenticated, a workspace is isolated, a lock is held, an approval is valid or evidence is available.

The evaluator's existing plain JavaScript inputs are test vectors only. No property name, boolean, object shape or successful JSON parse makes a value trusted.

## 2. Proposed trust domains

The future architecture has four logical domains. Their deployment may vary, but the authentication boundary and authority ownership must remain explicit.

1. **Untrusted request domain:** user task, model output, repository content, tool output and caller metadata. Treat all bytes as data. This domain cannot mint attestations or access trust roots.
2. **Adapter validation domain:** independently parses and validates serialized task/policy references, computes canonical digests, queries authoritative identity/environment/workspace/lease/evidence facts, and creates a normalized attestation. It must not accept model-provided trust flags.
3. **Evaluator domain:** verifies adapter attestation using a pinned trust root and evaluates only the normalized, authenticated facts. It has no authority to invent facts or extend scope.
4. **Action gateway / sink domain:** not part of B1 implementation. It must independently verify decision provenance and enforce current authority at commit. An evaluator attestation or ALLOW is not an action credential.

The adapter and evaluator may share a process only if an independent security review proves an equivalent isolation and unforgeable call boundary. A private JavaScript module, closure, naming convention or TypeScript type alone is not a process security boundary.

## 3. Data-flow contract

1. Receive bounded serialized task bytes and an untrusted request identifier.
2. Enforce transport size and encoding limits before parsing.
3. Parse with duplicate-key rejection and strict UTF-8; reject unknown schema version and unsupported fields.
4. Validate against the exact pinned schema digest. Record validator build and schema digest.
5. Canonicalize the validated task using the one pinned canonicalization profile; compute digest internally.
6. Resolve source repository/revision and environment from authenticated provisioner/registry facts, not task claims.
7. Resolve workspace identity and isolation state from the trusted workspace authority. Confirm exact task binding and disposable/in-memory restrictions where required.
8. Resolve lease/lock ownership, resource scope, generation and expiry from its authority. A cached or caller-supplied boolean is not sufficient.
9. Resolve policy bundle identity, version, digest and signature from the pinned policy trust root.
10. Resolve trusted time with provenance and uncertainty bounds. If unavailable or outside bounds, HOLD.
11. Resolve evidence destination identity and immutable-write capability from the evidence authority.
12. Construct a new minimal normalized record from verified fields; never forward the original task or arbitrary nested objects as trusted facts.
13. Authenticate the adapter-to-evaluator channel and send the record with a short-lived attestation.
14. Evaluator verifies issuer, audience, signature, expiry, exact digests, scope, schema/policy versions and anti-replay identity before evaluation.
15. Any missing, conflicting, stale or unverifiable fact produces HOLD and no lease or operation.

## 4. Attestation profile — fields required, algorithm not selected

A future attestation must bind at minimum:

- schema version and attestation type;
- unique attestation ID and one-time/replay-control identity;
- issuer adapter identity, adapter build digest and trust-root/key ID;
- exact evaluator audience and environment;
- issued-at, not-before if used, expiry, maximum TTL and trusted-time profile;
- task ID and adapter-computed canonical task digest;
- pinned schema ID/version/digest;
- policy ID/version/digest/checkpoint;
- repository identity and exact source revision;
- workspace identity, isolation mode and workspace generation;
- authenticated orchestrator/workload principal and identity assurance reference;
- exact operation set and canonical resource/path scope;
- lease/lock identity, generation, owner, scope and expiry;
- evidence destination identity and capability assertion;
- revocation/authority generations and freshness timestamps for each mutable authority;
- explicit limitations and status of each fact.

Do not include raw task content, customer data, credentials, bearer tokens or private keys. Use references and cryptographic digests where possible.

The signature algorithm, key custody, trust-root bootstrap, revocation transport and rotation protocol remain architecture decisions. Do not infer that Ed25519 is approved merely because it is used in the offline prototype.

## 5. Evaluator acceptance rules

The evaluator must reject or HOLD when:

- attestation is missing, malformed, unsigned, invalidly signed or issued by an unknown/revoked/wrong-purpose key;
- issuer, audience, environment or evaluator build binding differs;
- attestation is expired, not-yet-valid, over maximum TTL or time validity is uncertain;
- task, schema, policy, repository revision, workspace, identity or scope digest differs from the actual request;
- attestation ID has already been consumed or replay status cannot be checked;
- any authority generation is stale, regressed, unknown or inconsistent;
- required authority is unavailable or a freshness bound is exceeded;
- a caller attempts to supply a trusted field outside the attested normalized record;
- an unknown field, duplicate field, duplicate JSON key or unsupported schema version appears.

The evaluator must not silently downgrade to legacy plain-object trust fields. There is no permissive compatibility mode for production.

## 6. Same-process and serialization caveats

- JavaScript object validation cannot safely neutralize arbitrary hostile same-realm Proxy traps. Do not pass arbitrary objects from an untrusted caller into descriptor/prototype inspection and claim complete proxy safety.
- The security boundary must consume strict serialized bytes across an authenticated process/message boundary, or an independently reviewed equivalent boundary.
- Canonicalization must reject accessors, symbols, sparse arrays, custom prototypes, cycles, invalid Unicode, non-finite numbers and excessive nesting.
- Schema validation, canonicalization and digest calculation must operate on the same immutable byte-derived representation. Avoid validating one object and later hashing or evaluating a mutated object.
- All parser/canonicalizer versions and configuration must be pinned and included in evidence.

## 7. Required negative test catalogue

| ID | Attack / fault | Required result |
|---|---|---|
| B1-01 | Caller sets `contractValidated=true` | Ignore claim; independently validate |
| B1-02 | Caller sets identity/workspace/policy trust booleans | Ignore; resolve from authority |
| B1-03 | Duplicate JSON keys or invalid UTF-8 | Reject before semantic evaluation |
| B1-04 | Task digest differs from canonical bytes | Reject |
| B1-05 | Task changes after digest calculation | Reject / invalidate attestation |
| B1-06 | Forged or unknown adapter signature | HOLD |
| B1-07 | Wrong audience, environment or evaluator build | HOLD |
| B1-08 | Expired, future-dated or excessive-TTL attestation | HOLD |
| B1-09 | Replayed attestation ID | Reject / HOLD |
| B1-10 | Policy or schema digest mismatch | HOLD |
| B1-11 | Repository revision changes after attestation | HOLD |
| B1-12 | Workspace identity or generation changes | HOLD |
| B1-13 | Lease owner/generation/scope changes | HOLD |
| B1-14 | Revocation or authority generation stale | HOLD |
| B1-15 | Identity provider or trust registry unavailable | HOLD |
| B1-16 | Stale cache or replica returns old authority state | HOLD |
| B1-17 | Unknown field attempts to widen operation/resource scope | Reject |
| B1-18 | Oversized/deep/cyclic or malformed input | Reject within bounded resources |
| B1-19 | Adapter/evaluator channel authentication fails | HOLD |
| B1-20 | Adapter restart loses replay/freshness state | HOLD until authoritative reconciliation |
| B1-21 | Clock unavailable or uncertainty exceeds bound | HOLD |
| B1-22 | Evidence destination capability revoked | HOLD |
| B1-23 | Conflicting authority records | HOLD; emit integrity event |
| B1-24 | Attestation copied to another task/tenant/resource | Reject |

## 8. Evidence required for B1 closure

The B1 gate is not closed by this design document. Closure requires:

1. Independent threat-model and process-boundary review.
2. Selected and documented trust-root bootstrap, adapter identity and key-custody model.
3. Reproducible end-to-end positive and negative tests against the actual adapter/evaluator boundary.
4. Cross-process replay and restart tests, not only unit tests.
5. Authority outage, stale replica, clock uncertainty and revocation-generation tests.
6. Exact source revision, build/configuration digests, test run IDs, event traces and independent reproduction.
7. Evidence that every rejected/unknown case produces zero lease issuance and zero downstream operation.

## 9. Open architecture decisions

No vendor or implementation choice is made here. Independent review must decide and justify:

- adapter/evaluator process and deployment isolation;
- authenticated IPC or transport protocol;
- trust-root bootstrap, signing algorithm, key custody and rotation;
- identity and workload attestation source;
- policy/schema pinning and anti-rollback authority;
- trusted time source and uncertainty budget;
- replay state authority and retention;
- freshness bounds for every external authority;
- outage, recovery and incident procedures.

These decisions are prerequisites, not defaults to be guessed by implementation.

## 10. Explicit non-actions and current disposition

This document creates no adapter, process, service, signing key, identity provider, trust root, credential, database, migration, network route, permission or runtime integration. It changes no TEST/Production resource or existing ILS working chain.

G1-B1 remains **OPEN / HOLD**. The evaluator remains an offline synthetic prototype. No autonomous runtime execution is authorized.
