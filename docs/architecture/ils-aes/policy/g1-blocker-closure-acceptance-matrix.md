# ILS-AES G1 Blocker Closure and Acceptance Matrix

Status: REQUIRED FUTURE IMPLEMENTATION GATE — DESIGN ONLY
Related review: `g1-adversarial-state-transition-review.md`
This matrix defines evidence required to close each G1 blocker. It does not claim any blocker is closed.

## Evidence rules

- Evidence must identify an immutable source revision, test/build environment, authority configuration, run ID, timestamps and cryptographic hashes.
- Tests must use the selected real persistence/authority/sink semantics where the claim concerns durability, distributed concurrency or side effects. A single-process mock is not sufficient.
- Each test must assert authoritative state and side-effect state, not only HTTP/API return values.
- Evidence must be reproducible by an independent reviewer. Secrets, private keys, bearer tokens and customer data must not be included.
- A blocker is CLOSED only after all mandatory evidence is present, reviewed and signed off. Missing, ambiguous or contradictory evidence means OPEN / HOLD.

## G1-B1 — Authenticated evaluator input provenance

**Required implementation boundary**
- A distinct adapter process or equivalently authenticated trust boundary validates task bytes, policy bytes, source revision, workspace identity, environment, lock/lease, trusted time and evidence destination.
- Adapter-issued attestation is authenticated, short-lived, audience-bound, scope-bound and bound to canonical task/policy digests and exact source revision.
- Evaluator rejects caller-created booleans/plain objects as proof. Attestation verification occurs at a defined process boundary.

**Mandatory acceptance evidence**
1. Architecture and threat-model review of process identity, IPC/channel authentication and trust-root bootstrap.
2. Positive test with genuine adapter-issued attestation.
3. Negative tests for forged, missing, altered, expired, wrong-audience, wrong-scope and replayed attestations.
4. Runtime identity, source revision, environment and workspace drift after attestation causes HOLD and invalidates the decision.
5. Independent reproduction of signature/attestation verification and digest binding.

**Closure criterion:** no caller-controlled field can promote an untrusted fact to trusted status; all negative cases authorize zero operations.

## G1-B2 — Authoritative approval, approver identity and key provenance

**Required implementation boundary**
- Authenticated issuer and approver identity resolution with explicit assurance and role/scope policy.
- Authoritative key registry with key purpose, algorithm, activation, expiry, revocation and monotonic status generation.
- Approval status and approver authorization are read from authenticated authority, not caller-provided context.
- Nonce/approval consumption and revocation have defined serialization semantics.

**Mandatory acceptance evidence**
1. Identity-provider and key-registry trust-boundary review, including issuer/tenant binding and trust-root rotation.
2. Real ephemeral-key cryptographic tests plus independent signature verification.
3. Two-worker races for approval revocation vs consume, key revocation vs consume, key rotation vs acceptance, and duplicate nonce consumption.
4. Stale/missing/wrong-tenant/wrong-purpose/wrong-audience identity and key records all fail closed.
5. Revocation-generation continuity through failover and backup restore.

**Closure criterion:** a valid signature alone cannot confer authority; only current authoritative identity, role, key and approval state can pass.

## G1-B3 — Durable nonce consumption and revocation ordering

**Required implementation boundary**
- Durable globally unique approval/nonce/idempotency constraints across all workers.
- Monotonic revocation generation with authenticated bootstrap and independent rollback protection.
- Immutable operation intent and terminal journal state, including UNKNOWN reconciliation.
- Exact retry semantics; changed digest under the same identity is rejected.

**Mandatory acceptance evidence**
1. Selected database/transaction semantics and schema constraints reviewed against the intended isolation level.
2. Multi-process concurrency tests for duplicate consume, duplicate operation, conflicting idempotency payload and simultaneous revocation.
3. Crash injection before/after consume commit, operation commit and response delivery.
4. Stale backup restore and failover tests proving nonce and revocation floors cannot decrease.
5. Audit outage and authority outage tests prove no gated operation commits.

**Closure criterion:** at most one global consume/operation is possible for each identity; ambiguous outcomes remain UNKNOWN/HOLD until authoritative reconciliation.

## G1-B4 — Real side-effect sink and commit-time enforcement

**Required implementation boundary**
- A named downstream sink or transactional adapter controls the actual mutation.
- The sink enforces current approval/key status, policy checkpoint, kill switch, lease/fencing epoch, exact operation/resource, idempotency key and request digest at the same serialization point as the mutation.
- Gateway-only preflight checks and coordinator-local locks do not count.
- Sink failure or inability to prove current authority causes zero mutation and HOLD.

**Mandatory acceptance evidence**
1. Data-flow and transaction/linearization-point design for each protected sink.
2. Independent proof that sink commit rejects stale epoch and revoked approval/key.
3. Two-coordinator failover race, delayed stale request, revocation-vs-commit and kill-switch-vs-commit tests.
4. Actual downstream side-effect ledger proves zero duplicates and zero unauthorized mutations under retries and response loss.
5. Sink restart/restore cannot lower its fencing floor.

**Closure criterion:** every protected mutation is atomically coupled to current authorization/fencing/idempotency, or the sink is excluded from autonomous writes.

## G1-B5 — Durable policy ledger, witness, quorum and recovery

**Required implementation boundary**
- Selected durable ledger with documented serializable/linearizable compare-and-advance semantics.
- Independently administered monotonic witness and separately protected anti-rollback anchor with explicit failure domains.
- PREPARED → witness advance → ledger finalization protocol; one unresolved intent per policy lineage.
- Quorum, trusted-time, key-status, fencing epoch and backup recovery semantics explicitly defined.

**Mandatory acceptance evidence**
1. Independent architecture review of storage, consensus, witness, anchor, quorum and key custody.
2. Crash injection at every transition boundary, including lost response after witness advance and ledger finalization.
3. Two-process CAS races and one-unresolved-intent enforcement.
4. Minority partition, quorum loss, witness rollback, anchor mismatch, stale restore and unanchored higher state tests.
5. Exact proof that PREPARED/witness-only state is never usable as current policy.
6. Recovery drill with immutable logs, checkpoint chain, anchor comparison and independently approved operator evidence.

**Closure criterion:** acknowledged checkpoints cannot be rolled back within the declared threat model; uncertainty blocks the lineage and produces HOLD.

## G1-B6 — Decision freshness, replay and action binding

**Required implementation boundary**
- ALLOW is descriptive only and never a bearer credential.
- Gateway verifies authenticated decision provenance and binds decision ID to task digest, policy digest/checkpoint, adapter attestation, exact operation/resource/environment, approval/revocation generation, current epoch and expiry.
- Mutable predicates are revalidated at the actual sink commit point.
- Decision, lease or approval replay across task, tenant, policy, environment or resource is rejected.

**Mandatory acceptance evidence**
1. Complete decision-to-action sequence and threat model, reviewed independently.
2. Cross-task, cross-tenant, cross-resource, cross-environment and cross-policy replay tests.
3. Policy update, approval revocation, key revocation, lease expiry, epoch change and kill-switch races between evaluation and commit.
4. Stale cache/read replica and trusted-time failure tests.
5. Downstream state confirms zero unauthorized side effects for all rejected/unknown cases.

**Closure criterion:** no stale or replayed ALLOW can authorize a mutation; all authority checks are current and commit-coupled.

## Cross-blocker release gate

All six blockers are conjunctive. There is no partial autonomous release based on a subset. Before any runtime activation:
1. All six blockers are independently marked CLOSED with evidence references.
2. Full 24-case adversarial state-transition matrix and witness-specific matrix pass against selected real components.
3. Independent security reviewer signs off exact source revision, configuration and evidence hashes.
4. Separate human authorization defines exact environment, operation, resource scope, rollback and expiry.
5. Production remains excluded unless a separate explicit production governance process is designed and approved; this G1 prototype currently always HOLDs production.

No evidence package, infrastructure selection, service, database, migration, secret, deployment or runtime permission is created by this document. Current disposition for G1-B1 through G1-B6 remains OPEN / HOLD.


## Trusted workload identity and tenant authorization design contract

The provider-neutral design and mandatory adversarial acceptance cases are specified in [trusted-workload-identity-tenant-authorization-contract.md](trusted-workload-identity-tenant-authorization-contract.md). This is a design-only companion: no provider is selected, no adapter or membership authority is implemented, no RLS policy or application grant is added, and G1-B1/G1-B2 remain OPEN / HOLD until the provider-selection and real-component evidence gates are satisfied.


## Side-effect sink commit-time fencing contract

The sink-specific design and adversarial acceptance matrix are specified in [side-effect-sink-fencing-contract.md](side-effect-sink-fencing-contract.md). This remains design-only: no concrete sink has been selected or implemented, no target mutation is enabled, and G1-B4/B6 remain OPEN / HOLD. Queue lease checks or coordinator/gateway preflight do not close B4; the actual sink must serialize current lease/epoch, stop, policy, approval, exact resource/operation and idempotency checks with its own mutation. Remote providers require provider-specific idempotency and UNKNOWN reconciliation; UPI/payment is explicitly excluded.


## Tool Gateway execution contract

The provider-neutral deny-by-default gateway boundary, typed tool catalog, canonical invocation envelope, risk tiers, response-loss reconciliation and mandatory negative tests are specified in [tool-gateway-execution-contract.md](tool-gateway-execution-contract.md). This is design-only: no gateway, provider, tool catalog, credential, role grant or runtime is implemented or enabled. R3/R4 writes remain HOLD/excluded, UPI/payment remains untouched, and merge/release/deployment remain separate human approval gates. The gateway contract does not close G1-B1/B2/B4/B6; those blockers remain OPEN / HOLD until selected real identity and sink components pass their acceptance evidence.


## Synthetic workload adapter boundary prototype

The synchronous, fail-closed port orchestration prototype and its negative tests are documented in [workload-adapter-boundary-prototype.md](workload-adapter-boundary-prototype.md). It is a synthetic test harness only: injected ports are not authenticated authorities, no real credential signature is verified, and no tool dispatch occurs. It does not close G1-B1/B2/B6. Provider selection, real trust-root/key status, authoritative workload/membership registries, trusted clock, durable replay, non-spoofable database identity and commit-time sink revalidation remain mandatory.


## Workload credential verifier cryptographic prototype

The offline Ed25519 credential-verification primitive and negative tests are documented in [workload-credential-verifier-prototype.md](workload-credential-verifier-prototype.md). It demonstrates fixed-algorithm, domain-separated signature verification and exact issuer/audience/environment/time/key-generation binding against a caller-supplied registry fixture. This is a cryptographic test primitive only: caller-supplied registry and clock are not authoritative, revocation is not serialized with later authorization, and no durable JTI replay or runtime trust boundary exists. It does not close G1-B1/B2/B6.


## Durable workload credential replay and key revocation reference

The PostgreSQL reference and disposable smoke assertions are documented in [workload-credential-replay-revocation-reference.md](workload-credential-replay-revocation-reference.md). The JTI ledger uses a unique issuer/JTI key and digest-only evidence. Consumption and revocation lock the same key row so their database transactions serialize; revocation increments the key generation. This does not authenticate SQL parameters, prove adapter identity, or establish backup/restore continuity. The SQL is not a migration and has no application grants or RLS policies. G1-B1/B2/B6 remain OPEN / HOLD.


## Concurrent workload credential revocation race validation

The disposable PostgreSQL race harness and its findings are documented in [workload-credential-revocation-race-validation.md](workload-credential-revocation-race-validation.md). It exercises consume-before-revoke, revoke-before-consume, and credential-expiry-during-lock-wait. It also caught and corrected a stale-clock ordering flaw: credential freshness is now sampled only after acquiring the key-row serialization lock. This is a single disposable database reference test, not production or failover evidence. G1-B1/B2/B6 remain OPEN / HOLD.
