# Workload Credential Cryptographic Coverage-Gap Matrix

Status: AUDIT / DESIGN MAPPING — NOT CRYPTOGRAPHIC IMPLEMENTATION EVIDENCE

Related: workload-credential-cryptographic-negative-test-vectors.md; workload-credential-witness-trust-root-and-key-ceremony.md; workload-credential-independent-witness-acceptance-contract.md; workload-credential-transition-retry-model.test.cjs; workload-credential-crash-recovery-model.test.cjs; workload-credential-witness-state-machine-model.test.cjs; workload-credential-recovery-gate.test.cjs.

## 1. Audit method

Coverage labels: MODEL-PARTIAL means related decision logic is tested but the attack property is not proven. MODEL-STRUCTURAL means structural input/transition behaviour is tested but caller-supplied evidence is not authenticated. OPEN means no corresponding test was found in the reviewed suites. INFRA-REQUIRED means real cryptographic, persistence, multi-process, witness, trusted-time or commit-sink infrastructure is necessary.

Boolean inputs such as witnessResponseAuthenticated=true and sameIntentBindingVerified=true test only a decision branch. They do not authenticate a signature, verify a digest, establish trust or prove a witness response. Structural string equality is not canonicalization.

## 2. Existing model evidence

| Suite | Current coverage | Not proven |
|---|---|---|
| Transition retry model tests | Exact transition ID/digest retry; changed digest conflict; different ID blocked; malformed, accessor, proxy and extra-field rejection | Digest computation, canonicalization, signature, caller identity, durable idempotency |
| Crash recovery model tests | Crash-stage decisions; same-intent binding branch; witness/ledger/digest boolean conjunction; restore quarantine; stale-coordinator decision | Authenticity of booleans, real crash/restart, independent witness, ledger transaction, sink fence |
| Witness state-machine tests | Transition graph, exact guards, HOLD recovery, RETIRED terminal, hostile guard arrays, interrupted rotation, quarantine requirements | Whether guards are true, signed, fresh, independently approved or persisted |
| Recovery gate tests | Restored/witness tuple equality, behind/ahead/conflict decisions, identity mismatch, malformed/proxy/accessor rejection | Witness authenticity, complete archive, real backup recovery, cryptographic proof |
| Disposable PostgreSQL harness | Reference SQL constraints, transaction races, stale-backup replay demonstration | Independent failure domain, real failover, authenticated witness, distributed commit-time fencing |

## 3. Vector coverage map

### CAN — canonicalization and parser

| Vectors | Coverage | Gap |
|---|---|---|
| CAN-01 duplicate JSON keys | OPEN | Strict raw-byte parser before object materialization |
| CAN-02 equivalent member ordering | OPEN | Canonical byte and digest vectors |
| CAN-03 altered field with retained digest/signature | OPEN | Real signed-envelope mutation test |
| CAN-04 numeric ambiguity/overflow | OPEN | Canonicalizer and schema boundary tests |
| CAN-05 invalid UTF-8/Unicode | OPEN | Raw-byte parser tests |
| CAN-06 Unicode identifier confusion | OPEN | Reviewed identifier profile and cross-implementation tests |
| CAN-07 omitted versus null | MODEL-PARTIAL | Retry model rejects missing structure; null semantics not defined |
| CAN-08 unknown critical extension | MODEL-PARTIAL | Extra fields rejected; no extension registry |
| CAN-09 unexpected field | MODEL-STRUCTURAL | Retry/crash models reject extras; no signed-envelope parser |
| CAN-10 array ordering | OPEN | Ordered/unordered collection canonicalization tests |
| CAN-11 cross-version replay | OPEN | Authenticated protocol-version downgrade tests |
| CAN-12 domain/message type substitution | OPEN | Domain-separated signature tests |

### CTX — identity, scope and authorization

| Vectors | Coverage | Gap |
|---|---|---|
| CTX-01 wrong audience | OPEN | Authenticated audience mismatch |
| CTX-02 cross-tenant substitution | OPEN | Multi-tenant signed-envelope test |
| CTX-03 wrong issuer/key/generation | MODEL-STRUCTURAL | Recovery checks issuer/key identity; no authenticated generation claim |
| CTX-04 authenticated but unauthorized caller | OPEN | Authorization tests using real principal context |
| CTX-05 workload key used as witness key | OPEN | Key-purpose registry test |
| CTX-06 archive key used as response key | OPEN | Key-purpose separation test |
| CTX-07 algorithm/purpose substitution | OPEN | Trusted key registry and algorithm binding |
| CTX-08 consume/revoke operation substitution | OPEN | Signed operation binding |
| CTX-09 cross-resource fencing token | OPEN | Sink resource-scope integration test |
| CTX-10 environment substitution | OPEN | Environment-bound trust-root/audience test |

### SIG — signature and trust-root

| Vectors | Coverage | Gap |
|---|---|---|
| SIG-01 altered signed bytes; SIG-02 malformed signature | OPEN | Real signature verification |
| SIG-03 unknown key; SIG-04 self-asserted key; SIG-05 fingerprint mismatch | OPEN | Independently trusted key registry and bootstrap |
| SIG-06 revoked/retired/expired key | MODEL-PARTIAL | Lifecycle states exist; cryptographic validity is not enforced |
| SIG-07 old key after rotation | MODEL-PARTIAL | Rotation guard exists; no signed response test |
| SIG-08 algorithm downgrade; SIG-09 wrong purpose | OPEN | Algorithm and purpose enforcement |
| SIG-10 missing proof of possession/approval | MODEL-PARTIAL | Rotation guards exist; evidence is caller-supplied |
| SIG-11 trust-root rollback | OPEN | Independent root-version floor |
| SIG-12 unauthenticated root rotation | MODEL-PARTIAL | State-machine guards only; no ceremony proof |
| SIG-13 cross-tenant/witness signature | OPEN | Trusted identity and audience binding |
| SIG-14 key-revocation race | MODEL-PARTIAL | Lifecycle decisions only; no real concurrent ordering |

### REP — response binding and replay

| Vectors | Coverage | Gap |
|---|---|---|
| REP-01 exact retry | MODEL-STRUCTURAL | Structural ID/digest equality; no durable witness reconciliation |
| REP-02 same ID, changed digest | MODEL-STRUCTURAL | Explicit HOLD conflict; no signed request test |
| REP-03 new ID while unresolved | MODEL-STRUCTURAL | Explicit block; no multi-process persistence test |
| REP-04 stale signed response | OPEN | Signature and checkpoint freshness verification |
| REP-05 response copied to another digest | MODEL-PARTIAL | Crash model accepts caller boolean; no digest verification |
| REP-06 audience/tenant replay | OPEN | Authenticated context binding |
| REP-07 duplicate response ID, altered body | OPEN | Durable response identity collision test |
| REP-08 wrong predecessor | MODEL-PARTIAL | Recovery tuple comparison; no witness CAS verification |
| REP-09 wrong transition ID | MODEL-STRUCTURAL | Retry binding structural check |
| REP-10 committed/unresolved mismatch | OPEN | Typed response schema and consistency test |
| REP-11 lost response | MODEL-STRUCTURAL | Same-intent query decision; no real witness query |
| REP-12 anti-replay lost on restart | INFRA-REQUIRED | Durable anti-replay across restart/restore/failover |

### CHK — checkpoint and monotonicity

| Vectors | Coverage | Gap |
|---|---|---|
| CHK-01 lower sequence | MODEL-STRUCTURAL | Recovery detects restored-behind; no authenticated checkpoint |
| CHK-02 equal sequence, different hash | MODEL-STRUCTURAL | Recovery detects head conflict |
| CHK-03 missing predecessor | OPEN | Authenticated hash-chain verification |
| CHK-04 wrong lineage | MODEL-STRUCTURAL | Recovery identity mismatch |
| CHK-05 key/revocation rollback | MODEL-STRUCTURAL | Recovery detects behind state |
| CHK-06 term/fencing rollback | INFRA-REQUIRED | Independent monotonic term/epoch authority |
| CHK-07 JTI head mismatch | MODEL-STRUCTURAL | Recovery checks head equality |
| CHK-08 duplicate JTI advances twice | INFRA-REQUIRED | Real durable transaction/concurrency test |
| CHK-09 anchor does not confirm witness advance | INFRA-REQUIRED | External anti-rollback anchor and acknowledgement semantics |
| CHK-10 ledger ahead of witness | MODEL-STRUCTURAL | Comparator holds ahead state; incident path unproven |
| CHK-11 witness ahead with complete archive | INFRA-REQUIRED | Authenticated archive and audited recovery |
| CHK-12 witness ahead with missing archive | MODEL-PARTIAL | Contract says HOLD; no archive execution test |
| CHK-13 restored witness below anchor | INFRA-REQUIRED | Independent witness restore/anchor test |
| CHK-14 retired lineage reuse | MODEL-PARTIAL | RETIRED terminal model; no persisted identity registry |

### TIME — lease, trusted time and fencing

| Vectors | Coverage | Gap |
|---|---|---|
| TIME-01 trusted time unavailable; TIME-02 rollback; TIME-03 jump | OPEN | Trusted-time integration and controlled clock faults |
| TIME-04 future issue time; TIME-05 maximum TTL | OPEN | Signed lease validity verifier |
| TIME-06 expiry at commit | INFRA-REQUIRED | Sink-side time/epoch check at mutation serialization |
| TIME-07 new epoch while request queued | INFRA-REQUIRED | Multi-process coordinator and real sink race |
| TIME-08 admitted before, serialized after epoch | INFRA-REQUIRED | Commit-sink linearization trace |
| TIME-09 sink cannot prove current epoch | MODEL-PARTIAL | Crash model requires sink check; no sink enforcement |
| TIME-10 sink restart restores old epoch | INFRA-REQUIRED | Durable sink-floor restore test |
| TIME-11 gateway-only check | INFRA-REQUIRED | Architecture-level sink integration proof |
| TIME-12 epoch overflow/malformed | OPEN | Bounded integer and sink validation tests |

## 4. Safe pure-model work

Pure models can add structural checks for exact envelope field sets; typed response decisions (COMMITTED, REJECTED, UNKNOWN); exact response-to-request tuple equality across transition ID, request digest, audience, predecessor and resulting checkpoint; distinct monotonic dimensions; and strict trusted-key metadata shape. They must explicitly disclaim cryptographic verification. Caller-supplied booleans must not be represented as proof.

## 5. Infrastructure-required gaps

Pure JavaScript models cannot close: raw-byte canonicalizer/parser tests; real signing and verification with reviewed algorithms and isolated key custody; authenticated trust-root bootstrap and rotation; durable anti-replay; independent linearizable witness and anti-rollback anchor; authenticated complete event archive; trusted time; quorum/partition/failover and restore tests; commit-sink atomic fencing; independent security review.

## 6. Recommended order

1. Add a pure response-envelope structural binding model, explicitly not a signature verifier.
2. Add a pure monotonic tuple comparator keeping key generation, revocation epoch, JTI sequence, witness term and sink fencing epoch distinct.
3. Add negative tests for unknown decisions, response/request mismatches, missing fields and conflicting tuple dimensions.
4. Add cross-model tests tying retry binding to response-envelope binding and crash decisions.
5. Run exact-head offline CI and disposable PostgreSQL smoke; report exact revision and outcomes.
6. Keep cryptographic, trusted-time, independent-witness and commit-sink vectors OPEN until real infrastructure and independent review exist.

## 7. Gate conclusion

Current suites provide meaningful structural coverage for retry binding, crash decisions, lifecycle transitions and restored-vs-witness tuple comparison. They do not provide cryptographic witness acceptance tests. The negative vectors remain specifications, not executed tests. Most canonicalization, signature, audience, trusted-time, quorum, anti-rollback and commit-sink properties remain OPEN or INFRA-REQUIRED.

G1 remains HOLD. This matrix authorizes no production implementation, credential/key creation, provider selection, migration, merge or autonomous protected action.

## 8. Structural models added after this audit

Two pure models and their tests have since been added:

- `workload-credential-response-envelope-model.cjs`: checks exact request/response field sets, required primitive types, request/response context equality, explicit decision/outcome consistency, checkpoint sequence shape and rejection non-advancement. It returns explicitly structural outcomes only; it does not canonicalize bytes, compute digests, verify signatures, validate key trust, or prove the witness committed anything.
- `workload-credential-monotonic-tuple-model.cjs`: compares issuer/key lineage and five separate non-decreasing dimensions (key generation, revocation epoch, JTI sequence, witness term and fencing epoch). It rejects rollback, same-counter checkpoint equivocation and checkpoint identity/hash reuse on a proposed advance. It does not authenticate either tuple or prove an independent anchor.

Both test files are now included in the offline Node test command in the ILS-AES workflow. Their CI status must be checked against the exact current PR head; the source commits alone are not a PASS.

These additions improve structural coverage for REP binding and CHK monotonic tuple shape. They do not close any SIG cryptographic vector, trusted-time vector, real quorum/restore vector or commit-sink fencing vector. All infrastructure-required gates remain OPEN.


## 9. Follow-up structural conformance and hardening

The response-envelope model now requires a committed response to advance checkpoint sequence by exactly one (with safe-integer overflow rejection), checkpoint ID and checkpoint hash. Rejected responses must preserve the predecessor tuple.

Added `workload-credential-witness-structural-cross-model.test.cjs` to connect retry binding, response-envelope shape, monotonic tuple comparison and crash-recovery decisions. It deliberately demonstrates that a structurally matching response and monotonic candidate still cannot satisfy the crash model's authenticated-witness requirement; without real authentication, recovery remains HOLD. Retry digest conflicts likewise remain HOLD even if a separate envelope is structurally well-formed.

The cross-model suite is included in the offline CI workflow. This is still model-level conformance only; no cryptographic or distributed gate is closed.
