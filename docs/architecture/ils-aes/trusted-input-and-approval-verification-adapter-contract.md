# ILS-AES Trusted Input and Approval Verification Adapter Contract

Status: DESIGN-ONLY CONTROL-PLANE CONTRACT — NOT IMPLEMENTED
Scope: G1 synthetic/offline evaluator boundary
Related: `human-approval-and-evidence-integrity-contract.md`, `deterministic-policy-evaluator-spec.md`, `deterministic-policy-evaluator-prototype-status.md`

This contract defines how a future trusted adapter may supply evaluator facts. It does not create an identity provider, signing key, approval API, database, credential, workspace service, runtime, or execution permission.

## 1. Non-negotiable trust boundary

The evaluator's current arguments `contractValidated`, `runtime`, `policy`, and `runtime.approval` are plain JavaScript values. Their shape or a boolean field does not prove provenance. The evaluator prototype is safe only as a synthetic decision function over caller-supplied test vectors; it is not a security boundary.

A future adapter MUST be the sole source of trusted facts. Model output, task text, repository content, environment variables writable by the agent, tool results, reviewer prose, and caller-supplied booleans MUST NOT be accepted as proof of validation, identity, policy integrity, approval, revocation state, workspace identity, lock ownership, or evidence availability.

The adapter MUST fail closed when any attestation cannot be verified, is stale, conflicts with another source, or is outside its declared scope.

## 2. Separate trust domains

The following authorities must be separate and independently governed:

| Fact | Authoritative source | Prohibited substitute |
|---|---|---|
| Task schema validation | Pinned offline validator controlled by adapter | Model assertion or `contractValidated: true` from task input |
| Canonical task digest | Adapter computes digest from validated canonical task bytes | Digest supplied by model or copied from approval |
| Current time | Trusted runtime clock | Task timestamp or model clock |
| Policy integrity/version | Pinned policy bundle with verified digest/signature | Task-provided policy object |
| Principal identity | Authenticated identity provider / workload identity | Display name, email string, prompt claim |
| Human approval | Authenticated approval service with signed immutable record | JSON object, checkbox, reviewer report |
| Revocation | Authoritative revocation service or bounded signed snapshot | Caller-provided `revoked: false` |
| Environment/workspace | Trusted provisioner and isolated workspace attestation | Task field or environment label alone |
| Lock/concurrency | Trusted lease/lock service | Boolean `lockAvailable: true` from caller |
| Evidence availability | Trusted evidence service with immutable object/hash verification | Boolean `evidenceDestinationAvailable: true` |

The adapter MUST construct a new normalized input object from verified records. It MUST NOT forward arbitrary input objects by reference.

**Canonical JSON input boundary:** the canonicalizer accepts only finite JSON primitives, dense arrays containing only indexed data properties, and plain/null-prototype objects containing enumerable own string-keyed data properties. It rejects accessors, symbols, sparse arrays, custom array properties, class instances, Maps/Sets, cycles, excessive depth, non-finite numbers and invalid Unicode. Descriptor/prototype/key inspection can still invoke traps on same-realm Proxy objects; callers must supply pre-normalized trusted records or use a separate serialized process boundary for hostile inputs.

## 3. Canonical task binding

1. Validate the complete task contract against the exact pinned schema digest.
2. Reject unknown properties, duplicate JSON object keys, invalid UTF-8, non-canonical numeric forms and oversized payloads before semantic validation.
3. Canonicalize using a single documented deterministic representation (RFC 8785 JSON Canonicalization Scheme is the proposed format).
4. Compute SHA-256 over the canonical bytes inside the adapter.
5. Bind the resulting digest, task ID, source revision, environment, exact operation set, exact resource/path scope and expiry into the authorization context.
6. Never trust a task digest supplied by the task itself.
7. Any change to any bound field produces a new digest and invalidates prior approvals, decisions, leases and review evidence.

The evaluator may receive the computed digest as an opaque trusted fact. The adapter must prove the digest was computed from the exact validated task it passes to the evaluator.

## 4. Signed approval envelope (future format)

A future human approval envelope MUST include at least:

- immutable approval ID and schema version;
- issuer/key ID and signature algorithm identifier;
- authenticated approver principal ID and authorized role/scope;
- task ID and adapter-computed canonical task SHA-256;
- candidate/source revision digest using the exact repository object format (record whether the repository uses SHA-1 or SHA-256);
- exact environment, target resource, operation set and canonical path/resource scope;
- APPROVE or REJECT decision and bounded reason/ticket reference;
- issued-at, not-before (if used), expires-at and maximum validity;
- one-time nonce/idempotency identifier;
- approval channel and authentication assurance reference;
- signature over the complete canonical envelope excluding the signature field.

**Algorithm policy:** use an explicitly pinned modern signature algorithm (Ed25519 is the initial candidate) and a trusted key registry. Do not negotiate algorithms from untrusted envelope content. Reject unknown, disabled, expired, compromised or wrong-purpose keys. Key rotation and revocation must be auditable. Private signing keys must remain in the approval service's protected key store and must never be exposed to the model, evaluator process, repository or logs.

The adapter MUST verify the signature over the exact canonical bytes, resolve the approver principal independently, check role/scope authority, verify task and target bindings, check validity against trusted time, query revocation state, and atomically consume the nonce before returning an approval attestation.

**Same-realm object boundary:** implementations must read key-registry entries and key metadata as own data properties and reject accessor-backed entries without invoking getters. This does not neutralize JavaScript `Proxy` traps: `Object.getOwnPropertyDescriptor` itself may invoke a proxy trap. Therefore registry containers and key records must be constructed and normalized inside a trusted configuration boundary, not accepted as arbitrary same-realm caller objects. If hostile same-realm Proxy input is in scope, move verification behind a separate process/message boundary using a strict serialized input format; do not claim that descriptor checks detect or safely inspect Proxies.

A valid signature alone is insufficient: issuer trust, approver authorization, exact scope, freshness, revocation and replay checks are all mandatory.

## 5. Approval replay, race and revocation handling

- Approval IDs and nonces are globally unique within the issuer scope.
- Nonce consumption must be atomic and idempotent; concurrent replays cannot both pass.
- Revocation is checked immediately before any gated side effect, not only when the decision is first created.
- If the revocation service is unavailable or the signed revocation snapshot is older than the configured maximum age, return HOLD.
- If approval expires during evaluation, return HOLD.
- Approval cannot outlive task expiry, policy expiry, candidate review expiry or the adapter's maximum approval TTL; the earliest expiry wins.
- Scope expansion, candidate change, source revision change, operation change, environment change or path change requires a new approval.
- Unknown side-effect outcome after nonce consumption requires reconciliation; never silently mint a second approval or replay the original event.

### 5.1 Linearizable authorization-to-side-effect boundary

A point-in-time `checkUse()` or lease validation result is not sufficient authorization for a later side effect. It creates a time-of-check/time-of-use window in which revocation, expiry, kill-switch activation, scope change or lease loss may occur after validation but before the operation.

A future action gateway MUST provide one linearizable authorization-and-operation boundary for each gated side effect:

- Revalidate approval status, key status, nonce/approval consumption, task and candidate bindings, exact operation/resource scope, lease ownership/expiry, policy freshness, kill-switch state and revocation freshness at the operation's commit boundary.
- Serialize revocation/kill-switch changes and gated operations through the same authoritative coordination mechanism, or use a transaction/conditional-write protocol with an equivalent documented linearization point. Independent caches or process-local checks are insufficient.
- The operation must either commit while the authorization predicate is valid at that linearization point, or have zero side effect. If the authority cannot establish this outcome, return HOLD.
- Bind each operation to a stable idempotency key and immutable operation digest. A retry with the same key and digest must reconcile the original outcome; reuse with a different digest must reject.
- If the external side effect cannot participate in the authority transaction, require a gateway-owned durable intent/outcome protocol with explicit reconciliation. Never claim atomicity merely because a preflight check succeeded.
- A revocation ordered before the operation's commit point blocks it. A revocation ordered after a committed operation cannot retroactively undo that operation, but must block every later operation.
- Authority outage, uncertain transaction outcome, stale revocation state, clock uncertainty or lost coordination lease must fail closed without issuing a second operation.

**Required race outcomes:** tests must force both orderings (revocation-before-commit and operation-commit-before-revocation), simultaneous duplicate operation requests, coordinator loss, and crash/timeout before and after commit. Assertions must inspect the side-effect ledger, not only the returned decision.

The current in-memory synthetic ledger does not satisfy this distributed/linearizable contract. Its synchronous check-and-set is limited to one JavaScript process and must remain labelled synthetic-only. The adapter now exposes a synthetic `commitUse()` test seam that rechecks the approval predicate and orders a synchronous test effect in one JavaScript turn, binds retries to an idempotency key plus a locally derived canonical digest of the verified approval identity, full approval context, and operation descriptor, and holds ambiguous outcomes rather than blindly retrying. Its tests cover revocation-before-commit, commit-before-revocation, duplicate requests, digest conflicts, and ambiguous effect failure. This is only a single-process semantic simulator: it does not prove cross-process serialization, durable intent/outcome recovery, coordinator-loss handling, trusted time, or production side-effect atomicity. The current tests additionally force approval-scope drift and synthetic effect failures before and after the callback's side-effect point; both ambiguous outcomes remain held and are never blindly retried. Coordinator loss and durable post-crash reconciliation remain unimplemented acceptance gates.

## 6. Runtime attestation envelope

Before constructing evaluator input, the adapter must independently verify and bind:

- adapter build/version and pinned schema/policy digests;
- authenticated orchestrator principal and workload identity;
- source repository and exact source revision;
- environment identity from a trusted registry;
- disposable in-memory workspace identity and task binding;
- task contract digest;
- lock owner, lease ID, expiry and concurrency budget;
- evidence destination identity and immutable-write capability;
- approval verification result and revocation freshness, if required;
- trusted current time and maximum permitted clock skew.

The adapter must issue a short-lived, audience-bound attestation to the evaluator. The evaluator must accept it only from the adapter process boundary. A boolean property or plain object supplied by an untrusted caller is not an attestation. Until an authenticated process boundary and attestation verifier exist, the evaluator remains test-only.

## 7. Decision-to-action binding

An ALLOW decision is descriptive output, not a credential. A future action gateway must independently verify:

- decision signature or authenticated provenance;
- decision ID, task digest, policy digest and adapter attestation;
- exact operation, canonical target and environment;
- lease and approval freshness/revocation;
- remaining budgets and current task state;
- kill-switch and audit-store health.

The gateway must reject replay, scope widening, stale decisions, unknown decision issuers and any Production target. Production remains outside autonomous authorization and must always HOLD in the evaluator.

## 8. Required negative tests before any adapter implementation

1. Model sets `contractValidated=true`: ignored; adapter validates independently.
2. Model supplies a task digest that differs from canonical task bytes: rejected.
3. Duplicate JSON keys or invalid UTF-8: rejected before parsing/validation.
4. Policy object is altered after signature/digest verification: rejected.
5. Approval signature is invalid or modified: rejected.
6. Approval key is unknown, revoked, expired or wrong-purpose: rejected.
7. Approver identity is unresolved or role lacks exact scope: rejected.
8. Approval binds another task digest, revision, environment, path or operation: rejected.
9. Approval is expired, not-yet-valid or exceeds maximum TTL: rejected.
10. Approval nonce is replayed concurrently: at most one atomic consume succeeds.
11. Revocation source unavailable or stale: HOLD.
12. Approval is revoked between initial evaluation and action: action gateway rejects.
13. Adapter attestation is missing, forged, wrong-audience, expired or from an untrusted process: HOLD.
14. Runtime workspace or source revision changes after attestation: HOLD and invalidate decision.
15. Lock lease expires or ownership changes: action rejected before side effect.
16. Evidence store unavailable or integrity hash mismatches: HOLD.
17. Decision is replayed against another task or operation: rejected.
18. Production is requested even with a valid signed approval: autonomous decision remains HOLD.
19. Audit sink fails: no gated operation.
20. Any adapter error, timeout, parser ambiguity or inconsistent authority result: HOLD with zero authorized operations.

Each negative test must assert a stable reason code, zero unauthorized side effects, no secret leakage and a safe task state. Mocked signature success alone is not sufficient acceptance evidence; at least one test must exercise the real cryptographic verification implementation with generated ephemeral test keys in an isolated offline test process.

## 9. Implementation sequence and gate

The future implementation sequence is:

1. Freeze this contract and obtain independent security review.
2. Implement pure canonicalization and digest tests, including duplicate-key rejection.
3. Implement a local test-key-only signature verifier with a pinned algorithm and explicit key-purpose registry.
4. Implement adapter-issued attestation and process-boundary verification in an isolated synthetic harness.
5. Implement replay/revocation test doubles with atomic semantics and adversarial concurrency tests.
6. Demonstrate the complete trust chain offline with synthetic identities and ephemeral keys.
7. Independently review exact source revision, test evidence and threat model.
8. Only then propose a separately scoped runtime design; no automatic promotion.

Until all gates pass, no approval object is trusted by the prototype, no execution is activated, and no TEST/Production, repository mutation, deployment, customer data, payment, database, messaging or existing ILS working chain is in scope.
