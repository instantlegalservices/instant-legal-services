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

The current in-memory synthetic ledger does not satisfy this distributed/linearizable contract. Its synchronous check-and-set is limited to one JavaScript process and must remain labelled synthetic-only. The adapter exposes a synthetic journal-only `commitUse()` test seam: it rechecks approval scope/revocation/expiry and records a committed operation in its own in-memory journal without invoking an arbitrary callback. The idempotency digest binds the verified approval identity, stable approval-scope fields and canonical operation descriptor; changing wall-clock time alone does not change the digest. Fault injection covers failure before commit and response loss after commit. This is only a single-process semantic simulator: it does not prove cross-process serialization, durable intent/outcome recovery, coordinator-loss handling, trusted time, or production side-effect atomicity.

### 5.2 Durable operation journal and recovery protocol — required design

A future implementation MUST NOT treat a durable intent row as proof that an external side effect has committed. The authority and the side-effect target must share a real conditional commit boundary, or the operation must remain HOLD.

**Stable operation identity:** derive an immutable digest from the verified approval ID, task digest, candidate/source revision, environment, exact resource and operation scope, policy digest/version, and canonical operation descriptor. Canonicalize set-like scope fields (including operation names) in a deterministic order, and exclude transient observation fields such as current time, retry count, transport metadata and request arrival time. Bind the idempotency key to the authority tenant/issuer scope; never accept a caller-selected digest.

**Durable journal record:** at minimum persist operation ID, scoped idempotency key, operation digest, approval/key IDs, task/candidate/policy digests, resource and operation, lease/fencing epoch, authorization snapshot/version, state, created/updated timestamps from the trusted authority, downstream idempotency reference, and a hash-linked audit reference. Sensitive payloads and raw canonical operation descriptors must not be copied into the journal; store bounded references and hashes only.

**State machine:**
- `INTENT`: immutable request and digest durably recorded; no side effect is claimed.
- `COMMITTED`: downstream target has durably confirmed the exact idempotency key and digest committed.
- `ABORTED`: downstream/transaction authority has positively confirmed no side effect occurred and the operation cannot later commit.
- `UNKNOWN`: an observation/result is ambiguous; this is a HOLD state, not permission to retry.

Only `INTENT -> COMMITTED`, `INTENT -> ABORTED`, or `INTENT -> UNKNOWN` are permitted. `UNKNOWN` may be reconciled to `COMMITTED` or `ABORTED` only from authoritative downstream evidence. A terminal state is immutable. Reusing a key with another digest is a conflict. Repeating a key with the same digest returns/reconciles the same operation; it never creates a second operation.

**Commit and revocation ordering:** the final approval/key/revocation/kill-switch/policy/lease/fencing predicate must be checked in the same serializable transaction or conditional protocol that authorizes the downstream commit. The downstream target must enforce the current fencing epoch and idempotency key at its own commit point, or participate in a transaction that gives an equivalent atomic guarantee. A preflight read, a journal insert, an outbox enqueue, or a signed token by itself is not this guarantee. If the target cannot enforce the predicate at commit and cannot join an atomic protocol, the gateway MUST refuse the gated side effect and return HOLD.

**Crash and response-loss recovery:**
1. Persist the immutable intent and idempotency identity.
2. Submit to a downstream operation that atomically checks the fencing epoch and idempotency key/digest with the side effect.
3. Persist the downstream commit receipt and transition to `COMMITTED`; if the response is lost, query by the same key/digest.
4. If the target positively proves no commit, transition to `ABORTED`; if the result cannot be proven, transition to `UNKNOWN` and stop.
5. A restarted worker must reconcile the existing journal record before any dispatch. It must never generate a new key for the same logical operation.

**Coordinator failover:** a new coordinator obtains a monotonically increasing fencing epoch from an authority that survives failover. Every downstream commit rejects stale epochs. A local process lock, lease cache or coordinator-local counter is not a fencing authority. Revocation, kill-switch and epoch updates must be serialized against the downstream commit condition.

**Retention and audit:** retain idempotency tombstones and immutable terminal outcomes for at least the full approval validity, replay horizon, backup/restore horizon and downstream retry horizon; if any horizon is unbounded, retain a compact tombstone indefinitely. Audit records must allow independent verification of intent, authorization predicate version, downstream receipt and reconciliation decision without exposing secrets.

**Required failure-injection evidence:** process termination after intent persistence; termination before downstream commit; downstream commit followed by lost response; duplicate dispatch from two workers; stale coordinator after failover; revocation racing the downstream commit; kill-switch racing the downstream commit; downstream unavailable; audit/journal unavailable; and restoration from a stale backup. For every case, assert the downstream side-effect ledger, journal state, idempotency uniqueness and fencing epoch—not only the API response.

The existing synthetic `commitUse()` journal is deliberately narrower: its in-memory `operations` map is the simulated side-effect ledger. It no longer calls a user callback, because arbitrary callback code could re-enter revocation or perform an external write outside the simulator's commit point. Its fault flags model pre-commit uncertainty and lost response after an in-memory commit only. These tests do not establish crash persistence, distributed fencing, a durable journal, or external side-effect atomicity.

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

## Synthetic checkpoint verifier trust boundary

The current `verifySyntheticSignedCheckpoint(envelope, context, keyRegistry)` is a synthetic cryptographic and consistency check. Canonicalizing the supplied `context` protects the parser/input boundary; it does not authenticate the source of `witnessId`, expected sequence, expected epoch, expected digest/version, previous checkpoint hash, or time policy. A caller that can choose those values can construct a matching context for a previously signed checkpoint. Consequently, signature verification plus a caller-supplied context MUST NOT be treated as authoritative replay prevention, current witness-state proof, or authorization to perform a side effect.

Before any real integration, a trusted adapter must obtain witness state from an authenticated authority and bind it to a durable monotonic sequence, epoch and checkpoint head. Acceptance must atomically compare-and-advance that state, with durable idempotency and revocation/key-status enforcement. The authority/provider provenance and failure behaviour require independent security review. The present synthetic verifier intentionally does not implement these facilities and remains offline/test-only.

## Durable witness acceptance protocol — required linearization contract

A future durable checkpoint authority MUST represent each witness/policy pair with one authoritative row (or equivalent linearizable record) containing at least: witness ID, policy ID, current sequence, current epoch, current checkpoint hash, current policy version/digest, authority generation, and status. The key registry/revocation authority must expose a monotonically increasing key-status generation or an equivalent transactionally readable status record. A cached key status or cached witness snapshot is not authoritative for acceptance.

Checkpoint acceptance MUST execute as one serializable transaction or a conditional compare-and-swap protocol with a single documented linearization point:

1. Verify the signature and exact payload schema using the configured key purpose and algorithm. This is preliminary cryptographic validation only.
2. In the authoritative transaction, read the current witness row and key-status/revocation generation. Reject unless witness/policy scope, sequence successor, epoch, policy version/digest, and previous checkpoint hash exactly match current state.
3. Confirm the signing key is active for the checkpoint purpose at the authority's trusted acceptance time, and that the key-status generation has not changed before commit. Key revocation and witness acceptance must serialize against one another; if the store cannot provide this ordering, return HOLD.
4. Atomically compare-and-advance sequence, checkpoint hash, epoch and policy state, conditioned on the exact previously read witness version and key-status generation. A zero-row/failed CAS is a conflict or stale-state rejection, never a reason to retry with relaxed predicates.
5. Persist a unique acceptance/idempotency record bound to witness ID, policy ID, checkpoint ID, payload hash, signing key ID and accepted sequence in the same atomic boundary. Exact retries return the original receipt; reuse of checkpoint ID or idempotency identity with a different payload hash is rejected.
6. Return a receipt only after durable commit. If the response is lost, query by the same acceptance identity. An ambiguous result is UNKNOWN/HOLD; do not advance from a locally cached view.

**Concurrency and recovery invariants:** at most one checkpoint can advance a given witness/policy sequence; two concurrent candidates based on the same predecessor cannot both be accepted. A stale coordinator epoch cannot commit after a newer epoch is installed. A revoked key cannot be accepted after the revocation's defined linearization point. Backup restoration must not lower sequence, epoch, key-status generation or checkpoint head; recovery must reconcile against a separately protected monotonic authority or remain HOLD. Key rotation must define activation, overlap and revocation ordering explicitly; old-key signatures are accepted only if the authoritative key-status policy permits them at the serialized acceptance point.

**Required test matrix:** race two valid checkpoints for the same predecessor; race revocation with acceptance in both serial orders; race key rotation/activation with acceptance; retry exact committed checkpoint after response loss; reuse checkpoint ID with altered payload; failover with stale coordinator epoch; restore a stale witness backup; and make witness/key-status authority unavailable mid-acceptance. Assert durable state, exactly-one acceptance receipt, key status generation, checkpoint head and no unauthorized acceptance. A unit test over caller-constructed context is not evidence for these properties.

This protocol is a design requirement, not an implementation claim. The current synthetic verifier and in-memory witness remain unable to enforce these atomicity or durability guarantees.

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


## 5.3 Authoritative approval and signing-key revocation protocol — required design

This section makes the revocation authority contract explicit. It is a design requirement; the current synthetic ledger does not implement it.

### Authority state

The authoritative store MUST maintain a monotonically increasing `revocation_generation` scoped to the issuer/trust domain. A committed change to an approval status, signing-key status, issuer trust status, or revocation-policy epoch increments that generation in the same transaction as the corresponding state change. Generation values MUST never be reused or decreased, including after failover or backup restoration. If the authority cannot prove continuity of the generation, it is unavailable for authorization and callers MUST HOLD.

Each approval record MUST bind immutable approval ID, issuer ID, signing-key ID, nonce identity, approval digest, status (ACTIVE/REVOKED/EXPIRED), creation generation and latest status generation. Each signing-key record MUST bind immutable key ID, issuer/trust domain, algorithm, purpose, status (ACTIVE/REVOKED/COMPROMISED/RETIRED), activation/expiry bounds and latest status generation. Revocation records MUST include a unique event ID, target type and ID, issuer/authority identity, reason code, effective time, generation, and a tamper-evident audit reference. Sensitive rationale or personal data must not be placed in broadly readable audit fields.

### Atomic acceptance and use ordering

Approval verification MUST NOT accept a caller-supplied `revoked: false`, cached registry status, or unversioned snapshot as current authority. The adapter must read approval status, key status and generation from the authenticated authority. Nonce/approval consumption MUST be conditionally committed against the exact generation and active approval/key versions read by the verifier. The conditional transaction must also enforce uniqueness of issuer-scoped approval ID and nonce. A concurrent revocation or key-status update must cause one of the competing transactions to lose; it must never allow both a stale acceptance and a revocation to be reported as authoritative.

For every gated operation, the action gateway MUST revalidate the current approval and key status at the same serialized commit boundary as the operation or downstream target's enforced fencing/idempotency condition. If revocation commits first, the operation must not commit. If the operation commits first, later revocation does not retroactively erase that committed operation, but all subsequent operations must be denied. A preflight verification followed by an uncoordinated write is insufficient.

### Signed snapshot alternative

If online authority reads are not available, a bounded signed revocation snapshot may be used only when the trust contract defines issuer, audience, generation, issued-at, expires-at, maximum age, key-status and approval-status coverage, and signature algorithm. The verifier must pin the snapshot signing trust root independently of the snapshot, verify signature and audience, reject rollback below the highest durably observed generation, and reject stale/expired snapshots. The maximum age must be policy-defined and short enough for the risk of the gated operation. The highest accepted generation must be stored in rollback-resistant durable state. A snapshot that omits the relevant issuer, approval, or signing key is not evidence that the omitted item is active.

### Failure and recovery behaviour

- Authority timeout, connection failure, malformed response, invalid signature, unknown issuer, missing record, inconsistent generation, stale snapshot, or unavailable rollback anchor: HOLD.
- Revocation generation rollback, duplicate event ID with different content, or conflicting status at the same generation: integrity failure and HOLD; do not repair by accepting the larger-looking caller value.
- A lost response after an atomic consume/commit must be reconciled using the same immutable idempotency identity. An ambiguous outcome is UNKNOWN/HOLD; never mint a replacement nonce or issue a second side effect.
- Recovery from backup must reconcile generation, approval/key status and operation journal against an independently protected monotonic authority before resuming. If continuity cannot be proven, remain HOLD.
- Key rotation must be an explicit ordered state transition. Old and new keys may overlap only during a bounded, policy-defined interval; revocation of the old key must be ordered against every acceptance and commit using it.

### Minimum adversarial acceptance matrix

A future implementation must exercise, with two or more independent workers and durable state:

1. Approval revocation racing nonce consumption in both commit orders.
2. Signing-key revocation racing nonce consumption in both commit orders.
3. Approval/key revocation racing the final gated operation commit in both commit orders.
4. Two concurrent consumers attempting the same approval ID and nonce.
5. Two distinct approvals attempting the same issuer-scoped nonce.
6. Two independent processes consuming the same signed approval.
7. Key rotation activation and old-key revocation racing acceptance.
8. Stale, expired, malformed and wrong-audience signed revocation snapshots.
9. Authority unavailable before verification, during consumption, and at final use.
10. Restart/failover with a stale cache, stale backup or lower revocation generation.
11. Exact retry after a lost consume/commit response and conflicting reuse of the idempotency identity.
12. Revocation event replay, duplicate event ID with altered content, and out-of-order generations.

For every scenario, assert authoritative approval/key status, generation, nonce uniqueness, durable journal/downstream side-effect state, and whether the outcome is COMMITTED, REJECTED, or UNKNOWN/HOLD. API return values alone are insufficient evidence.
