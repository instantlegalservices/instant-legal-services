# ILS-AES G1 Deterministic Policy Evaluator Prototype

Status: IMPLEMENTED AND TESTED AS AN OFFLINE SYNTHETIC PROTOTYPE — NOT APPROVED FOR RUNTIME USE.

## Scope

The prototype is a pure JavaScript decision function in `policy/evaluate-policy.cjs`. It receives a schema-validated task contract, trusted runtime facts and a trusted policy configuration. It returns one deterministic `ALLOW`, `DENY` or `HOLD` decision. It does not read files, access a repository, invoke a shell, connect to a network, call a model, or write evidence.

## Initial allowlist

The evaluator enforces a hard-coded initial cap on these non-mutating operations: `read`, `analyze`, `run_unit_tests` and `run_static_checks`; a policy configuration cannot expand that set. Paths are checked against narrow ASCII relative-path rules, policy allow roots and deny rules. Network is fixed to `deny_all`. The only supported workspace mode is an in-memory synthetic workspace.

Production and production-release tasks always return `HOLD`. Mutation operations, including file writes and PR creation, are outside the initial policy allowlist. A task cannot widen policy paths, operations, environment or budgets. Missing trust facts, policy uncertainty, workspace uncertainty, unavailable lock/evidence or missing approval fail closed.

## Test coverage

The Node built-in test suite covers valid read-only synthetic authorization, deterministic replay, expired contracts, missing/untrusted facts, production HOLD, environment mismatch, identity and source-revision binding, in-memory workspace restriction, absolute/traversal/encoded paths, deny-over-allow precedence, operation allowlisting with no partial authorization, prompt-injection text neutrality, data classification, network policy, budgets, lock conflicts, evidence and rollback requirements, and approval binding.

The suite runs inside the same network-disabled namespace as the existing Draft 2020-12 schema validator.

## Explicit limitations

- This is not a complete policy engine or runtime.
- The caller's `contractValidated` and runtime facts must come from a trusted control plane; a model must never be able to assert them.
- The prototype does not implement cryptographic human-approval verification, identity-provider resolution, policy signing, source checkout verification, lock service, evidence storage, path-to-filesystem containment, symlink/race protection, or task state transitions.
- It must not be connected to a runner, canonical repository, TEST/Production, credentials, databases, payments, deployment, or external messaging.
- The path checks are lexical only. The prototype intentionally supports in-memory synthetic evaluation and does not grant filesystem access.

## Offline trusted-input primitives — prototype only

A separate Node.js built-in-crypto module, `policy/trusted-input-adapter.cjs`, has been added with tests for duplicate-key-rejecting JSON parsing, deterministic canonical JSON/task SHA-256, and Ed25519 signed-envelope verification against an explicitly supplied synthetic key registry. It also checks exact task/revision/environment/operation/resource bindings and an explicitly supplied approver-role authorization mapping. Tests use ephemeral generated keys only.

The same module now includes a process-local synthetic ledger test double for one-time approval-ID/nonce consumption, replay rejection, approval and signing-key revocation before/after consumption, expiry, and use-time scope rechecks. A module-private WeakSet marker prevents a caller from fabricating a verified-attestation object merely by copying its public fields. This is only an in-process test property: it is not durable or cross-process atomic, and does not establish external key-registry or identity provenance. The operation journal test seam was tightened to record its own synthetic commit rather than invoke an arbitrary callback (which could re-enter revocation or perform an external side effect outside the simulated commit point). Its idempotency digest binds stable approval-scope fields and excludes transient current time. Fault injection covers pre-commit uncertainty and response loss after commit; these are in-memory state simulations only.

This is **not a complete trusted adapter**: it does not establish the provenance of the key registry or approver mapping, does not provide atomic nonce/replay storage, revocation service, trusted clock, identity provider, secure key custody, authenticated process boundary, or action gateway. Its `verified` result is therefore a signature-and-static-scope test result only, not execution authorization. Production is explicitly rejected. No key or identity data is provisioned.

## Trusted-input boundary design

A design-only adapter contract is now recorded in `trusted-input-and-approval-verification-adapter-contract.md`. It specifies independent task validation and canonical digesting, signed approval-envelope verification, key-purpose and approver-role checks, revocation/replay controls, runtime attestations, and decision-to-action revalidation. It is not an implementation and creates no signing key, approval service, identity provider, credential or runtime authority. The evaluator's plain input booleans and approval object remain caller-supplied test data, not trusted proof.

## Signed policy integrity prototype — offline only

The trusted-input module now exposes `policyDigest` and `verifyPolicyBundle`. The verifier parses duplicate-key-safe JSON, recomputes the canonical policy SHA-256, binds policy ID/version and optional expected digest, checks the exact Ed25519 key purpose/status/validity window, and verifies a signature over the complete unsigned bundle metadata. Returned policy snapshots are deeply frozen. Synthetic tests cover content tampering, signature tampering, wrong version/digest, expiry, wrong-purpose/revoked keys, duplicate JSON keys, and signing-key rotation (old revoked key rejected; new active key accepted).

The verifier still receives its key registry and expected policy binding from its caller. It does not establish trust-root provenance, external revocation freshness, trusted time, anti-rollback state, secure key custody or cross-process policy pinning. It is not a production trust boundary or execution permission.

## Policy anti-rollback prototype — offline only

Signed policy bundles now carry a signed positive `policy_sequence`. Verification can enforce a caller-pinned `minimumSequence`. A separate `createSyntheticPolicyVersionLedger` test double tracks the highest accepted sequence per policy ID, rejects lower sequences, rejects same-sequence digest/version conflicts, and treats an exact same-sequence/version/digest repeat as idempotent. Tests cover monotonic advancement, stale signed bundle rejection, rollback attempts, sequence conflicts, forged attestation copies, initial sequence floors and policy-ID isolation.

This ledger is process-local, volatile and non-distributed. It does not provide durable monotonic state, trusted bootstrap/floor provenance, cross-process compare-and-swap, atomic distributed updates, or protection against storage rollback. A caller-supplied minimum sequence is not itself a trusted anti-rollback anchor. No policy state is persisted and no runtime enforcement is enabled.

## Durable anti-rollback architecture — design only

A separate `policy/policy-version-ledger-contract.md` now specifies the required trust-root bootstrap, independent monotonic checkpoint witness, serializable/linearizable compare-and-swap advance protocol, exact idempotency semantics, authoritative read/use checks, backup-restore rollback detection, key-rotation separation, failure-closed behavior and 22 adversarial acceptance scenarios. This is a design contract only. No database, migration, witness, service, network route, credential or persistent state was created. The existing in-memory policy ledger remains a synthetic test double and cannot satisfy durable or cross-process security requirements.

## Synthetic transactional ledger harness — not durable

An isolated single-process harness, `createSyntheticTransactionalPolicyLedger`, now models a serialized transaction boundary with an explicit synthetic bootstrap and matching witness snapshot. It exercises compare-and-swap races, same-key idempotent retries, idempotency-key payload conflicts, sequence-gap rejection, pre-commit abort, audit failure, witness outage and unknown response after commit followed by idempotent reconciliation. Current state, transition history and idempotency records are updated together in one in-process state transition.

This is deliberately **not durable storage**: it uses process memory, a single-process promise queue and an in-memory synthetic witness. It does not prove database serializability, cross-process locking, independent witness atomicity, crash persistence, backup-restore protection, tamper-evident storage, real transaction rollback or service recovery. The failpoints simulate outcomes; they are not process-kill or storage-crash tests. No filesystem, database, migration, external service, credential or runtime path was introduced. This harness is test-only evidence for control-flow semantics, not a production anti-rollback control.

## Synthetic operation journal race harness — not durable

The approval ledger's `commitUse()` no longer invokes caller-provided effect callbacks. It records the synthetic side effect as an immutable journal entry in the same synchronous in-memory transition, avoiding re-entrant callback code that could revoke approval or write externally outside the claimed commit boundary. The operation digest binds approval identity/signing-key ID, task and candidate scope, environment/resource/operation scope, optional policy digest/version and lease/fencing context, plus the canonical operation descriptor; set-like operation names are sorted and transient clock time is excluded. Tests cover approval/key revocation, scope drift, policy/fencing drift, 32 duplicate requests, digest conflicts, pre-commit uncertainty and lost response after commit with same-key reconciliation.

The journal is volatile process memory. It does not establish crash recovery, cross-process serialization, downstream fencing, durable idempotency, or atomicity with a real side-effect target. The durable operation journal and recovery protocol is specified in `trusted-input-and-approval-verification-adapter-contract.md` §5.2; no database, external service or runtime integration is implemented.

## Synthetic client fencing — not distributed fencing

The shared in-memory coordinator now assigns a monotonically increasing local epoch per client identity. Creating a replacement client with the same identity fences the older client from subsequent reads and writes; unrelated client identities remain valid. Tests cover stale-client rejection and client-epoch isolation.

This is a process-local simulation only. Epoch state is volatile and shared only within one coordinator instance. It does not protect against another process, host, restored snapshot, coordinator restart, compromised identity, or stale network request crossing a real service boundary. A production fencing token must be authenticated, monotonic across restarts, durably checked by the storage authority on every mutation, and anchored independently against rollback. No such external authority is implemented here.

## Restart-aware witness simulation — still process-local

The latest synthetic harness adds `createSyntheticRestartWitness` and `createSyntheticRestartAwareCoordinator`. It keeps a module-private witness state separate from coordinator instances, rejects a stale pre-advance snapshot after the witness advances, and increments client epochs so an old client is fenced when a coordinator instance is recreated. Tests also reject a forged witness-authority object and verify that a matching current snapshot can seed a replacement coordinator.

The word “restart” here means **coordinator-instance recreation inside the same Node.js process only**. The witness state is held in a module-private `WeakMap`; it is volatile memory, not a durable or external security domain, not cryptographically authenticated, and not rollback-proof across an actual process restart. The recovery snapshot in this simulation carries current policy state only; this restart test does not demonstrate restoration of transition history or idempotency records. These tests must not be described as durable recovery, distributed fencing, or an independent witness service.

## Synthetic signed checkpoint verifier — offline only

The trusted-input adapter now contains `createSyntheticSignedCheckpoint` and `verifySyntheticSignedCheckpoint`. The signed payload binds checkpoint ID, witness ID, policy ID, sequence, policy version/digest, witness epoch, previous-checkpoint hash and issuance time. Verification checks an Ed25519 signature over a domain-separated canonical message that includes the key identifier and payload, exact witness/policy scope, expected sequence and minimum sequence, exact expected policy version and digest, exact expected witness epoch, previous-hash continuity, issuance time, maximum checkpoint age, and signing-key purpose/status/validity. Missing expected state or maximum-age policy fails closed. The envelope rejects unsigned extension fields, and key lookup requires an own registry property (not an inherited property). A module-private WeakSet marks verifier-produced attestations so a copied public object does not retain verification provenance.

Tests cover a valid signature, payload tampering, a different signing key, key-ID substitution, unsigned envelope extension fields, inherited key-registry properties, stale sequence, replay against an advanced expected sequence, previous-hash mismatch, witness substitution, wrong-purpose/revoked key, forged attestation copies, policy version/digest substitution, epoch mismatch, missing expected state, expiry and missing maximum-age policy. The test keys are ephemeral and generated in the test process only.

This is a **synthetic verifier**, not a live checkpoint authority. Its key registry, expected sequence, previous hash, time and witness identity are caller-supplied context. It does not establish trust-root provenance, durable replay storage, distributed atomicity, external witness independence, secure key custody, trusted time, or durable checkpoint persistence. The replay test demonstrates rejection only when the caller supplies an advanced expected sequence; no durable replay ledger is implemented. No production key, service, database or runtime integration was added.

## Latest offline CI evidence

At candidate code revision `94efe71032178b9df7004a02b2390e2a795390b0` with test revision `7a10e5f764444b23a0bb45316c676577479cc728`, workflow run [51140031055](https://github.com/instantlegalservices/instant-legal-services/actions/runs/51140031055) completed successfully: **134 tests passed, 0 failed**, and network interception count was **0**. The job ran the policy, schema, negative, format and cross-document suites inside a network-disabled namespace. Uploaded artifact: `17580658698`; ZIP SHA-256: `47667db7e8d7619dee92f390b77267a1ff3f35f92ccdcebad84ae51733df6ec2`.

The candidate adds domain-separated key-ID binding, strict envelope-field validation and own-property-only checkpoint key-registry lookup, with corresponding negative tests. An intermediate test exposed that the own-property guard had initially been added to the policy-bundle lookup rather than the checkpoint verifier; the checkpoint-specific guard was then added and the exact latest code revision above passed all 134 tests. Passing offline tests do not establish independent witness provenance, durable replay protection, real process restart recovery, distributed fencing, secure key custody, trusted clock provenance, or production readiness.


## Latest adversarial input hardening

The operation commit path now canonicalizes and reparses caller context before any field access, then uses the same immutable-by-construction JSON snapshot for digest calculation and authorization. Canonicalization rejects Proxy objects using Node's `util.types.isProxy` before reflective operations can invoke Proxy traps. Tests cover top-level and nested Proxy values and assert that no trap executes and no operation journal entry is created. This is still an in-process test adapter; it does not make caller-supplied configuration registries trusted or establish a production security boundary.

Current implementation commits: `a51a37627daf1c127662e443a9b2a1cb0216f949`, `7b631eac27ae795e780d15121657f36823fbc074`, `9a0c41329d24b22c86516050bbfcf5b786f7b273`, `3a1acb52a4c51fec85db6a0f0ed51807964c4bba`. Exact-head CI for `3a1acb52a4c51fec85db6a0f0ed51807964c4bba` has not yet been observed; earlier CI evidence does not cover these commits.


## Canonicalization resource bounds and revoked Proxy coverage

Canonical JSON traversal now rejects Proxy objects (including revoked Proxies) before reflective inspection and enforces bounded traversal: maximum depth 64, 100,000 visited values, 100,000 own keys per collection, and 4 MiB aggregate UTF-8 string/key content. Array collection size is checked before iterating elements. Regression tests cover revoked Proxies, byte and collection limits, and aggregate node limits. These are defensive in-process input bounds, not a substitute for upstream request-size limits or process-level resource isolation.

Latest implementation/test commits: `6d9867a6211313008fe08b54308ae030002331ca`, `18f1069c35c1627fd52d488ace544d846588c8e5`, `1b1fc6cd29507508d7ef5cb1833c83be958efbfe`. Exact-head CI remains unobserved; previous successful CI is not evidence for this revision.


## Aggregate canonicalization budget correction

A call-site audit found that object-value recursion initially failed to propagate the shared aggregate resource budget, even though array recursion did. This could allow nested objects to reset the node/byte counters and bypass aggregate limits. The object recursion now passes the same budget object, and regression tests cover nested-object node exhaustion and escaped-string expansion. The byte budget counts JSON-serialized UTF-8 bytes (including escaping), not only raw string bytes. Prototype-sensitive keys (`__proto__`, `constructor.prototype`) are treated as inert own JSON data by the canonicalizer/parser test; no `Object.prototype` mutation occurs.

Latest implementation/test commits: `503dc0a655052e13cf0e99706acf271501b713a9`, `533f2ab9d715342b864eaf87384a89a9621686e1`, `4d997fd1022aa2c9fc75c4c626b03f9d57d03e37`, `9b6653b0620624258f691c795971745e71eb1e93`. The suite currently contains 122 declared tests; this count is source inspection only, not an execution result. Exact-head CI remains pending/unobserved.


## Trusted signing-key registry and parser hardening

A further verifier audit found that caller-supplied signing-key registries and individual key records were inspected with property-descriptor operations without first rejecting Proxy objects. This could allow attacker-controlled traps to execute during approval, policy, or checkpoint verification. The adapter now rejects Proxy-backed registry containers at all three verifier entry points and rejects Proxy-backed key records in the shared own-data-record reader. Added regression coverage confirms approval verification rejects a Proxy registry and Proxy key record without executing traps.

The duplicate-key JSON parser now also enforces a 100,000-value aggregate node limit in addition to its 1 MiB input and depth-64 limits, with a regression test for node exhaustion. Current source has 125 declared tests; this is a source count, not evidence that tests executed. Latest code/test commits: `0d075c60ecfac5772571a4ce65ad40e4f1c9b088`, `4ba6b65a3f679c21b075618f229dbab82e2f36e1`, `15b718cc10c6ec70d86094f6e3df699aa1d2944c`, `43e064fe3f044cf6603027f70208fb2dc21238a1`, `7fbdb04e34b73428a0915c75d41430db64218da4`. Exact-head CI remains pending/unobserved.


## Public approval checkUse boundary hardening

A public API audit found that `checkUse()` was exported from the synthetic approval ledger and could be called directly with caller-owned context. Although `commitUse()` normalized its context first, direct `checkUse()` calls previously read context properties without snapshotting them, allowing accessor getters or Proxy traps to execute. `checkUse()` now canonicalizes and reparses the context before reading any authorization fields and returns `LEDGER_INPUT_INVALID` on unsafe input. Regression tests cover accessor and Proxy contexts and assert no getter/trap execution.

Latest implementation/test commits: `4a226c0feb375eda97a26219d0b5f6851d737bcd`, `de33afc6c28f76b5edf3af3781f31b0fa5a1fc04`. Source currently declares 127 tests; this is not a test execution result. Exact-head CI remains unobserved.


## CI failure triage and regression fixture correction

Workflow run `51554562142` (job `159334574400`) executed the then-current candidate `de33afc6c28f76b5edf3af3781f31b0fa5a1fc04`: **177 passed, 1 failed**. The failing test was `canonicalization shares aggregate resource budget through object recursion`; its fixture built 50,000 empty nested objects, which produces only about 50,001 visited nodes and therefore did not cross the 100,000-node limit. This was a test-fixture defect, not a demonstrated implementation failure. The fixture now creates 50,001 nested one-element arrays, exceeding the node limit while staying below the per-collection key limit. Correction commit: `88865ee6183e3f32b5e1ab59456cd50faea55f71`.

The workflow run did not upload its expected evidence artifact because the suite exited non-zero before evidence generation. No pass claim is made. Exact-head CI for `88865ee6183e3f32b5e1ab59456cd50faea55f71` is not yet visible; the failure on the earlier SHA remains recorded until a fresh exact-head run passes.


## Policy ledger idempotency and outage reconciliation hardening

A ledger audit found that the transactional policy ledger checked its in-memory idempotency cache before checking ledger/witness availability. After a response-loss event, an identical retry could therefore return `accepted: true` while the witness or ledger dependency was unavailable. The retry path now checks both dependencies first and validates that current and witness records still agree and have not regressed below the recorded transition before returning an idempotent success. A regression test exercises response loss, witness outage, ledger outage, and successful reconciliation after recovery.

A separate shared-coordinator audit found that this coordinator did not persist idempotency-key bindings at all. It now binds each key to the proposed policy tuple and expected current sequence, reconciles exact retries against the current/witness state, and rejects key reuse with a different proposal. Regression coverage verifies exact retry reconciliation and conflicting reuse without a second history entry.

Latest implementation/test commits: `36664ddb3dac9532c8592263213d2ef9663f48fa`, `00d762d50115203ea1e49b7e25b67ef5756d6dbb`, `be04c70becd026b8a53d1823b3382c5969556ddf`, `30f270184b5fe0f164a35728d5f62462996a246a`. The corrected earlier CI failure (177/178) is still the only observed run; exact-head CI for these changes is not yet visible.


## Gate

G1 remains **HOLD** pending independent security review, expanded adversarial tests, implementation and verification of a trusted-input adapter, policy integrity/signature verification, and proof that no runtime authority can be inferred from an `ALLOW` object alone. No autonomous execution is activated. No merge, deployment or Production action is authorized.


## Bootstrap and snapshot verifier input-boundary hardening

A further public-input audit found that policy ledger constructors and the snapshot verifier enumerated caller-provided bootstrap objects directly. Accessor properties could execute getters, and Proxy-backed state could execute traps before the synthetic state was copied. Added a bounded canonicalize-and-reparse snapshot helper and applied it to initial policy floors, shared coordinator bootstrap state, restart witness bootstrap state, restart-aware coordinator restore state, transactional ledger bootstrap state, and snapshot verification inputs. The snapshot verifier now returns POLICY_SNAPSHOT_INVALID for unsafe caller objects rather than inspecting them.

Regression tests assert that accessor getters and Proxy traps are not invoked for constructor bootstrap inputs and snapshot verification. Latest source/test commits: 98812c00d318fd97b12d2ffbc8ac6356619d68cc, b163bc1b2d4dfd29fb9e422721e91a1ef9cc5dc0, 014b55990c3b075b55c4258a22d6efcd2fb7540e, 05674de656cb0da7409aba193438fb6901162ba9. Exact-head CI is not visible; these changes remain unverified by GitHub Actions. No runtime integration or deployment was performed.


## Exact-head CI evidence and restart-aware idempotency follow-up

GitHub Actions run 51555230502 completed successfully against exact candidate SHA a5fe1ae4056d371a44c1338de5ae3dc95846ef98. The offline policy and schema validation workflow reported 183 tests passed, 0 failed, 0 skipped; the validation/evidence step and artifact upload also succeeded. Artifact ID 17755690688; artifact ZIP SHA-256 e4846afe5044f90f8e60688fde7952572c386b2c65fb7c2e5bc29873d5d24257. This evidence covers that exact SHA only.

A subsequent audit found that the restart-aware synthetic coordinator did not bind idempotency keys to proposal and expected sequence. It now reconciles exact retries against current and witness state and rejects conflicting key reuse; a regression test verifies one history entry after retry and rejects reuse with a changed expected sequence. Source/test commits: 244ed4110fa75342b391ef56f426a631ecab6bb1 and 8b966cb017a1fd8a7bcb08cfbe9f6ca820e288c5. CI for this later revision is pending and must be checked independently. The restart-aware idempotency cache remains process-local and does not claim durable recovery.


## Restart-aware idempotency exact-head CI evidence

GitHub Actions run 51555418499 completed successfully against exact candidate SHA 1702e567efd97332b93efe808d2eadcbf78cb591. Node test output: 184 passed, 0 failed, 0 skipped. The schema/negative/cross-document validation step and machine-readable evidence artifact upload also succeeded. Artifact ID 17756025664; artifact ZIP SHA-256 da1384341406bd9adfa630fa35074a4231c5c90b570337b2d8b6e1198cf0952c; run ID 51555418499. This validates the restart-aware idempotency implementation and its regression test on the exact SHA above. It does not establish durable or distributed idempotency.


## Snapshot history replay-consistency hardening

A further audit found that the snapshot verifier checked only the hash-chain links and history head. A self-consistent rehashed history could still contain invalid per-policy sequence transitions or end at a state different from the snapshot/witness state. The verifier now requires each entry to identify one policy, bind previous/next policy tuples, advance exactly one sequence, preserve per-policy continuity between entries, and replay the final touched-policy record to the snapshot state. Added adversarial tests that recompute entry hashes and history head after forging a final sequence, and that insert a discontinuous per-policy transition. This closes a consistency gap, not the authenticity problem: an unsigned synthetic hash chain is still not proof of trusted provenance.

Source commit: 427eec2ef58b631bff1ed7854a8192614df6c02e. Regression-test commit: dfaed2df2614dc222315c957a6dfeb605c2aa635. Exact-head CI pending.


The first exact-head run after replay-consistency hardening exposed a compatibility defect in the verifier: the transactional ledger history format stores the policy identifier in `previous.policyId` (and `next.policyId`) rather than at the entry top level, and state records omit that identifier. The verifier was corrected to accept the two existing synthetic history shapes, derive the policy identity from the entry or previous tuple, and compare normalized `{sequence, version, digest}` tuples. The original exact-head run `51556094537` failed at test 156 (`current synthetic snapshot verifies against matching witness and history head`); the two newly added adversarial tests passed. Fix commit: `ac86a6c8c68d75afd3416e6b5983ae7d7e783dce`. Fresh exact-head CI is pending; no pass claim is made.


## Snapshot history truncation resistance

After the history replay verifier passed its compatibility correction, a further adversarial review found that a snapshot with a nonzero policy sequence could omit its entire history and reset `historyHead` to the zero hash while still matching the witness state. The verifier now requires every policy state with sequence greater than zero to have a replayed history terminal tuple that exactly matches state; sequence-zero bootstrap records may have no history. Added a regression test that advances a policy, strips all history and resets the head, and expects `POLICY_HISTORY_INTEGRITY_FAILED`.

Fix commit: `f187a049f56ea68e779e19cd41b2ad2be2b0c754`. Test commit: `7f6af7963f04f42a18be9499cde9823681b2c448`. Exact-head CI pending.


## Checkpoint signer input-boundary hardening

The previous exact-head CI run `51556491203` passed 186/186 tests on `39ea52c65619ab53a0e00472ca40c9fc5ffbab66` (0 failed, 0 skipped; evidence artifact `17754748464`, SHA-256 `08fc068b59905db96c95c99f50e2fb51dcf5e593f9db2804edf62b008a083091`). A follow-up audit found that the public synthetic checkpoint signing helper read payload properties before canonicalization, allowing accessor getters or Proxy traps to execute before signing. The helper now rejects Proxy payloads before reflection and canonicalizes/reparses caller payloads before required-field checks and signature generation. Added tests prove accessor getters and Proxy traps are not invoked. This is input-safety hardening only; it does not establish durable key custody or trusted witness authority.

Source commit: `48359f7f1d5007248b07b65296e77473fbcf9580`. Regression-test commit: `70a4a53d5a4b50bf90adeed2a1bd17ec89c08dfc`. Exact-head CI pending.


## Checkpoint signer CI and trust-context boundary

Exact PR-head workflow `51556645118` completed successfully for `1c2803a7c01ab42dc06fd366d2331b37fae5b5b1`; its validation job `159341477789` reports 189 passed, 0 failed, 0 skipped. Evidence artifact `17754439337` has SHA-256 `0565ae4ffd46e613ff08d6db5ed1c7366627701fde8588f6621ee390f5d55e34`. The workflow checked out the PR merge ref `e7cb97e03fde35a48bb4bc71a7a39076d0ffa725`, which contains the tested PR head and base.

A separate trust-boundary review confirms `verifySyntheticSignedCheckpoint()` canonicalizes `context`, but the context values (`witnessId`, expected sequence, epoch, digest, previous checkpoint hash and time policy) remain supplied by its caller. A valid signature proves the checkpoint payload was signed by the configured test key; it does not prove that the caller's expected-state context came from an authoritative, current witness. The verifier is therefore a cryptographic/context consistency primitive only, not an authorization oracle or durable anti-replay service. Production-grade use requires an independently authenticated witness-state provider, monotonic durable sequence/epoch and checkpoint-head storage, atomic compare-and-advance at acceptance, durable key registry/revocation, and independently reviewed adapter provenance. No runtime caller may treat caller-constructed context as trusted state.


## Durable witness acceptance protocol design

A further design audit identified that the existing contract named atomic witness advancement and revocation ordering but did not spell out a single durable acceptance linearization point. Added a required protocol specifying an authoritative witness/policy record, key-status generation, serializable compare-and-advance, unique checkpoint acceptance identity, exact retry reconciliation, UNKNOWN/HOLD handling, stale coordinator fencing and stale-backup recovery. Added explicit race/failure test matrix for competing checkpoints, key revocation/rotation, response loss, ID reuse, failover and authority outage. This is a design requirement only; no durable store or runtime implementation is claimed.

Contract update commit: f257ec79e4d2dc7f285d6fc311c28311a2486e39. Exact-head CI pending.


## Synthetic concurrent checkpoint transition tests

Added two deterministic concurrency regressions to the existing restart-aware in-memory coordinator harness: (1) two clients concurrently proposing the same next sequence with distinct idempotency keys must yield exactly one accepted transition and one `POLICY_CAS_CONFLICT`; (2) two clients concurrently submitting the exact same proposal and idempotency key must yield one original acceptance plus one idempotent reconciliation, with identical entry hash and exactly one history entry. These tests exercise the current single-process serialized synthetic coordinator only. They do not establish cross-process linearizability, durable checkpoint acceptance, key-revocation ordering, or external side-effect atomicity.

Test commit: `213754f3cf3e7b28cca42d7ee1e96394f1bc14b2`. Exact-head CI pending.


## Checkpoint key-revocation verification test and TOCTOU limit

Added a regression test that verifies a signed synthetic checkpoint while its signing key is active, revokes that key in the test registry, and confirms a fresh verification attempt fails with `CHECKPOINT_SIGNING_KEY_UNTRUSTED`. This proves the verifier consults current registry status for each verification call. It does not invalidate an attestation already returned before revocation, nor does the in-memory prototype serialize key revocation against a later checkpoint acceptance. The verifier has no durable acceptance transaction or revocation generation. Therefore this test is not evidence of race-free revocation; any future acceptance gateway must revalidate key status inside the same authoritative atomic acceptance boundary, as specified in the contract. Test commit: `3905d3a16b7d57038daecd3570e0f352954c4fec`. Exact-head CI pending.


## Characterization of stale-attestation and replay limitations

Added two explicit characterization tests. First, a checkpoint attestation issued while a key is active remains recognized by the process-local WeakSet after that key is revoked, even though a fresh verification fails. Second, the same signed checkpoint can be verified repeatedly when the caller repeats the same context. These are limitations of the verifier-only prototype, not acceptable properties of a future acceptance gateway. The attestation predicate is a provenance/type marker, not a live revocation check; the verifier has no authoritative witness-state store, consumed-checkpoint registry, or atomic acceptance operation. A real gateway must revalidate key status and compare-and-advance the durable witness/checkpoint head at the same acceptance linearization point, returning the prior receipt only for an exact idempotent retry. Test commit: `8249a0eebcc5d7d00a7770cd025422b141933182`. Exact-head CI pending.


## Fresh checkpoint key-rotation verification

Added a generated-Ed25519-key rotation test: with the old checkpoint key marked revoked and the replacement key active for the checkpoint purpose, a checkpoint signed by the old key is rejected as `CHECKPOINT_SIGNING_KEY_UNTRUSTED`, while a checkpoint with the same payload signed by the replacement key verifies. This demonstrates fresh-verification behaviour across a registry rotation only. It does not establish atomic ordering between key-status changes and durable checkpoint acceptance; that remains a gateway/authority requirement. Test commit: `d1dcb0e4dd13468fbf9d777f5e757252741c7102`. Exact-head CI pending.


### CI correction for key-rotation test

The first exact-head run after adding the rotation test reported 194 passed and one failed. The failure was in the new test assertion: it expected a `keyId` field that the verifier's documented attestation shape does not expose. The verifier had accepted the replacement-key signature; the test was corrected to assert the returned `verified` flag and checkpoint identity instead. No production implementation behaviour was changed. Correction commit: `37602e6911dd9780a0289aa8351a795b8a25d0a6`. Fresh exact-head CI pending.


### Exact-head CI evidence — checkpoint key rotation

GitHub Actions run `51561407714` completed successfully against exact candidate SHA `bfd60b72802ab205590b7c1d24cd0bacc2262108`. The offline schema, policy, negative, format and cross-document validation job `159357354313` reported 195 passed, 0 failed and 0 skipped. Evidence artifact `17756849084` has SHA-256 `40cc060b93c286f2b4a9b6af978110f47c48af6a5c8c4650678aa6ad4c63e9c0`. This validates the corrected rotation test and current synthetic suite on this exact SHA only; it does not establish durable/atomic revocation or acceptance.


## Checkpoint signing-key validity-window boundary tests

Added tests for the checkpoint verifier's key validity interval semantics: `not_before` is inclusive, `expires_at` is exclusive, and malformed `not_before` is rejected as `CHECKPOINT_SIGNING_KEY_UNTRUSTED`. The first fixture draft used `not_before` as the verification time, which also made the checkpoint itself future-dated; before CI, the fixture was corrected to hold checkpoint time constant and move the key boundary around it. Test commits: `523548482ec82e69115690c69297dd7abea6bed8` and fixture correction `7b69509ef91b1d4e2f7fc2e0241b7902de0562c8`. Exact-head CI pending.


## Strict checkpoint timestamp parsing

The checkpoint signer/verifier now require canonical UTC timestamps in `YYYY-MM-DDTHH:mm:ssZ` form and validate calendar round-tripping, rather than accepting implementation-dependent `Date.parse()` formats. The stricter helper is intentionally scoped to checkpoint payload `issued_at`, verifier `context.now`, and checkpoint signing-key `not_before`/`expires_at`; other existing policy/approval timestamp contracts were left unchanged. Regression tests reject loose locale strings, offset/no-zone forms and impossible dates while retaining exact key-boundary semantics. Source commits: `84bd1872611ae7940383e69d9a8e680c44548fdc`, `7dc4b1d9054bdb8ad173989808ffb4ca90cbb1cf`; test commit: `ec6c457cd0ab27f229739b0ee8327950235680af`. Exact-head CI pending.


### Timestamp validation scope correction

During post-change review, the strict key-bound validation was found to have landed on the signed-policy verifier call site rather than the checkpoint verifier call site. This was corrected before validation: existing policy timestamp semantics are restored, and strict UTC validation is applied only to checkpoint key `not_before`/`expires_at`, checkpoint `issued_at`, and checkpoint verifier `context.now`. Correction commit: `df265b002501ecaac1ae0bb5a71a153cf459fc64`. Exact-head CI pending.


### Strict timestamp regex correction

The first CI run on `c20eb1c2389c2341d0126e174044cda119ab13d2` exposed a test-blocking defect in the new helper: the regular expression was double-escaped, causing all canonical checkpoint timestamps to fail. The run reported 200 tests, 170 passed and 30 failed; the common failure was fixture creation rejecting the valid baseline timestamp. Corrected the regex to match digit characters, preserving the strict UTC grammar and calendar round-trip. Correction commit: `2825845e1168bf0962211f7e07ef5503d27d878d`. New exact-head CI evidence is pending; the failed run is not treated as passing.


## Exact-head CI and key-registry negative tests

The corrected strict timestamp helper passed exact-head CI on `5d9faba394cfb51c1f49d4a607fe0f6474196f46`: run `51562108537`, job `159359671483`, 200 passed, 0 failed, 0 skipped. Evidence artifact `17757837472`, SHA-256 `5b8f4e12e6082241cebf0c5a32a63cd2ac760ad573b26b92d307f8ba4b085356`. Added negative tests for Proxy-backed registry containers, Proxy-backed key records (traps must not execute), and non-string/non-canonical key validity bounds. Test commit: `1f0d0089136a06e1173889d570f0cdaf07dee4b8`. New exact-head CI pending.


### Proxy and malformed key-registry test CI

Exact-head CI for `be53d4828fdef5d1768e04972b0c14feb92bb93a` passed: run `51562307469`, 203 passed, 0 failed, 0 skipped. Artifact `17757718042`, SHA-256 `e484fc647d4d9e1ec7c0e132183190741a6f4f31fcb443d76e6874c646c34e5d`. A further input-shape audit found the verifier accepted an array with a custom own key-id property as a registry. The input guard now rejects array-shaped registries before property access, with a regression test. Source commit `927cc97e63fb8ab2a200faee37b413695f27bd43`; test commit `235f8eea445213c00b617c92de0fa0d0426321bf`. New exact-head CI pending.


### Array-registry guard CI correction

CI on `bb2abf5c267ccccff644811a06c20ba2926912f5` failed one of 204 tests (203 passed). The regression test proved the array guard had been applied to a different verifier call site, not `verifySyntheticSignedCheckpoint()`. Corrected the checkpoint verifier's own input guard explicitly; the array test now checks this exact path. Source correction commit: `162e37f5885c4941ff961de52552775eb4b1f23c`. New exact-head CI pending.


### Checkpoint array-registry guard verified

The checkpoint verifier's array-shaped key-registry rejection is now verified on exact SHA `5f4f813c5d3dbb8238ef23d668fd75906c8caf51`: workflow run `51562644355`, job `159361477611`, 204 passed, 0 failed, 0 skipped. Evidence artifact `17757487962`, SHA-256 `a70b9c87ae32c1848907d0e4d9e48d4faba9f9bf12693aaf24eca18d0a27001d`. The prior run `51562463875` correctly exposed the guard being placed at a different verifier call site; this correction now targets `verifySyntheticSignedCheckpoint()` directly. Follow-up source audit confirmed canonicalization rejects Proxy-backed envelope/context values and `readOwnDataRecord()` rejects Proxy-backed key records before property descriptor access. PR review list remains empty; independent security review is still outstanding. No merge or deployment authorization is inferred from CI success.


## Approver authorization record boundary

The synthetic approval verifier now requires each supplied approver-authorization record to contain exactly the own data fields `principalId` and `roles`. Principal and role strings must be non-empty and already trimmed; role arrays must be non-empty and contain no duplicates; duplicate principal records and unknown record fields are rejected. Regression tests cover duplicate principals, malformed records alongside a matching grant, duplicate/empty roles, unknown fields, and non-canonical whitespace.

This tightens the shape and ambiguity checks only. The mapping remains caller-supplied synthetic context: exact shape does not authenticate its source, establish role/scope authority, or prove the principal's identity. Independent identity-provider resolution and authoritative scope authorization remain unimplemented and are mandatory before any real approval can authorize an action. The signed envelope's resource scope is still only checked against the supplied context. No runtime authority is created by these changes.


## Approval envelope v1 issuer and assurance boundary

The synthetic `verifyApprovalEnvelope()` v1 format is now an exact-field format: it rejects fields beyond its defined required set. Regression tests specifically reject caller-added `issuer_id`, `approval_channel`, `authentication_assurance_ref`, and generic extension fields. This prevents callers from presenting unsupported metadata as if the v1 verifier had validated it.

The current v1 envelope has a `key_id` and pinned signature algorithm, but it does **not** carry or independently resolve an issuer identity, approval channel, or authentication-assurance reference. A valid signature proves only that the envelope bytes were signed by the public key supplied under the caller-provided synthetic registry mapping. It does not establish who controls that key, which issuer it represents, how the approver authenticated, or whether the approval channel is trusted. The future contract's issuer, channel, and assurance requirements remain unimplemented. No issuer or identity provenance is inferred from `key_id`, and no execution authority is created.


## Approval revocation and ledger time-boundary audit

The process-local synthetic approval ledger already rejects approval/key IDs recorded in its local revocation sets at both consumption and use checks, and the commit precondition rechecks those sets before adding a new synthetic journal entry. Regression coverage also establishes that revocation after a journal commit does not erase that already-committed synthetic record, while later distinct operations are blocked. This is not a durable revocation protocol and does not serialize revocation with an external side effect.

A boundary inconsistency was corrected: the ledger previously accepted any timestamp parseable by `Date.parse()`, although the approval verifier requires canonical UTC timestamps. Ledger consume/use time inputs now use the same strict UTC timestamp validator. Approval and key revocation identifiers must also be non-empty and already trimmed. New tests cover offset-form timestamps and whitespace-padded revocation identifiers.

The ledger's revocation sets are private, process-local test state. They have no authenticated revocation issuer, monotonic generation, signed snapshot, durable storage, freshness bound, cross-process propagation, or atomic coupling to an action gateway. A fresh `verifyApprovalEnvelope()` call still consults the caller-supplied key registry, not this ledger's revocation set. Therefore ledger key revocation blocks consumption/use of attestations in that ledger instance, but does not constitute authoritative key-registry revocation or prevent another process/instance from verifying the same key. Production acceptance must obtain current authoritative revocation state and enforce it at the same durable linearization boundary as nonce consumption and the gated action; unavailable or stale revocation state must HOLD.


## Cross-instance approval replay and revocation isolation

An adversarial characterization audit now demonstrates two explicit limits of `createSyntheticApprovalLedger()`: the same verified approval attestation can be consumed once in each of two separately created ledger instances, and revoking its signing-key ID in one instance does not propagate to the other instance. These tests intentionally document the current in-memory isolation; they do not represent accepted security behaviour for a real service.

Within one ledger instance, synchronous consume performs check-and-set without an asynchronous yield, and the existing 32-way replay test admits exactly one consume in that process. This does not establish atomicity across workers, processes, hosts, restarts, or independently instantiated ledgers. Similarly, a local revocation set cannot establish global revocation ordering. The synthetic ledger must therefore remain a single-instance semantic test double only. A real approval service requires a shared durable nonce/approval uniqueness constraint and authoritative key/approval revocation generation, checked in the same serializable or equivalent conditional transaction as acceptance and gated commit. If that authority is unavailable, stale, or cannot establish ordering, the action must HOLD.


## Authoritative revocation protocol — design only

Contract §5.3 now defines an issuer/trust-domain-scoped monotonic revocation generation, approval/key status records, atomic nonce consumption conditioned on current generation, final-use revocation ordering, bounded signed-snapshot requirements, rollback recovery, fail-closed error handling, and a 12-scenario adversarial acceptance matrix. This is a design contract only. No revocation service, database schema, generation counter, signed snapshot, persistence, credential, or runtime integration was added. The synthetic ledger remains instance-local and does not satisfy this protocol.


## Synthetic transactional approval-authority harness — not durable

A separate `createSyntheticTransactionalApprovalAuthority()` harness now models a serialized approval authority state transition in one JavaScript process. Its bootstrap binds approval IDs, signing-key IDs, nonce IDs and an exact digest of the verified approval scope. It provides serialized nonce consumption, approval/key revocation with a monotonic in-memory generation, revocation event-ID conflict detection, final operation revalidation, immutable operation idempotency, and fault injection for authority/audit outage and lost consume/commit responses.

New tests cover revocation-before-consume, consume-before-revocation followed by blocked use, key revocation racing the final operation, commit-before-revocation ordering, concurrent nonce consumption, revocation event conflict, authority/audit outage, and exact-idempotency reconciliation after lost responses. The harness is a control-flow model only. Its queue, generation, approvals, keys, nonce set, event map and operation journal are volatile process memory; no database transaction, independent witness, cryptographic revocation snapshot, authenticated issuer, multi-process coordination, crash recovery or downstream atomic side effect exists. It must not be used as a production authority or described as durable/linearizable across processes.


## Witness-generation recovery hardening — synthetic only

The restart-aware in-memory witness now maintains a monotonic process-local authority generation. Each newly accepted policy transition increments it exactly once; exact idempotent retries do not increment it. Coordinator snapshots expose the observed generation, and coordinator recreation can bind to an expected generation. A stale generation or a generation that disagrees with the live synthetic witness is rejected with `SYNTHETIC_WITNESS_GENERATION_MISMATCH`. Regression coverage exercises stale-snapshot restoration, coordinator/witness generation disagreement, and successful recovery when the exact current generation is supplied. It also confirms an exact idempotent retry returns the original result without advancing the witness generation a second time. Existing stale-client fencing after coordinator recreation remains covered separately.

This is a stronger consistency check inside one process only. The generation is volatile memory held by the synthetic witness object; it is not durable, independently authenticated, backup-resistant, or shared across hosts. Omitting the optional expected-generation argument preserves legacy test-harness compatibility and does not provide generation-bound recovery. Therefore these tests do not prove rollback resistance after process loss or restore of the witness authority itself, nor distributed failover fencing. A real implementation still requires an independently protected monotonic authority, durable compare-and-advance, and downstream commit-time fencing. Production/runtime integration remains out of scope.

Exact-head CI for the current source/test commits is pending; no pass claim is made until the workflow completes against the final PR head.


## Durable witness and failover fencing protocol — design only

Added `policy/durable-witness-and-failover-fencing-protocol.md` to specify a recoverable prepared-intent → witness compare-and-advance → ledger-finalization protocol without claiming a distributed transaction across independent failure domains. It separates policy sequence from coordinator fencing epoch, requires a new witness-issued epoch on failover, and requires the actual mutation sink to check the current epoch at the same serialization point as the protected write. It defines crash-boundary recovery, backup-restore reconciliation, HOLD conditions, observability and 26 adversarial distributed acceptance scenarios. The durable policy ledger contract now points to this protocol and no longer implies that the ledger and independent witness can be atomically committed in one database transaction.

This is documentation and architecture work only. No storage vendor was selected; no database, witness service, key, credential, migration, runtime route, sink integration or production/TEST change was created. The process-local synthetic witness does not implement this protocol. The protocol requires independent architecture review and a concrete storage/witness design before implementation. No new CI pass is claimed for this documentation-only change.


## Witness integrity, quorum and lease-time threat model — design only

Added `policy/witness-integrity-quorum-and-lease-time-threat-model.md`. It examines witness self-rollback, independent anti-rollback anchor failure domains, quorum/consensus safety, stale replica rejoin, trusted-time provenance, clock rollback/jump, lease expiry, sink partitions, backup recovery and 24 additional adversarial scenarios. The main durable witness protocol now links these requirements. The epoch remains the primary stale-coordinator fence; wall-clock lease expiry is supplementary. If quorum, trusted time, witness continuity or commit-time epoch enforcement cannot be established, the required result is HOLD.

No vendor or storage technology was selected. This remains design-only: no database, witness service, key, credential, migration, sink integration, runtime or TEST/Production change. No new CI pass is claimed for this documentation-only work; independent architecture review and later implementation evidence remain required.


## Cross-contract consistency review — transition serialization and epoch scope

A further architecture review found ambiguity between witness advancement and policy-ledger commit, and did not previously state a per-policy unresolved-intent serialization rule. The durable witness protocol and ledger contract now clarify:

- Witness advancement is not itself policy commit; the ledger's committed transition is the policy-commit linearization point.
- At most one unresolved PREPARED transition may exist per policy lineage. No successor can overtake it; uncertain witness outcome blocks the lineage and requires reconciliation/HOLD.
- Coordinator fencing epoch is separate from policy sequence and consensus term, and is scoped to the protected sink/resource authority. A lease binds both the policy checkpoint and applicable sink/resource epoch.
- The witness threat model now requires explicit acknowledgement semantics: quorum commit without independent-anchor reconciliation is unresolved, not a rollback-resistant acknowledgement; subsequent advances in that scope remain blocked until reconciliation or HOLD.

This is a design clarification only. It does not implement a durable lock, witness, anchor, transaction, sink fence, or runtime integration. No TEST/Production change. Exact-head CI and independent review remain pending.


## G1 adversarial state-transition review — design readiness decision

Added `policy/g1-adversarial-state-transition-review.md` after reviewing the evaluator, approval verifier, synthetic approval authority, synthetic policy ledger and integration contracts. The review maps policy promotion and approval lifecycle states, and records six production blockers: caller-supplied trust facts are not authenticated attestations; approval identity/key-registry provenance is not authoritative; nonce/revocation state is process-local; synthetic commitUse is not a real side-effect sink; synthetic policy promotion does not implement the separate durable witness protocol; and ALLOW decisions require gateway-side freshness/replay checks at commit.

Existing tests cover useful single-process semantics (concurrent nonce consumption, revocation ordering, idempotent response-loss reconciliation and policy CAS), but they do not prove cross-process durability, quorum, restore safety or external side-effect atomicity. No source-code change was made because the observed limitations are already explicitly synthetic-only; implementing a real authority or sink would require separate architecture selection and authorization. Readiness remains NOT IMPLEMENTATION-READY. No TEST/Production or existing ILS chain changes. No exact-head CI pass is claimed.


## G1 blocker closure acceptance matrix — design only

Added `policy/g1-blocker-closure-acceptance-matrix.md`. It converts G1-B1 through G1-B6 into explicit future implementation boundaries, mandatory positive/negative and distributed evidence, and objective closure criteria. The six gates are conjunctive: no partial autonomous release. Each blocker remains OPEN / HOLD until evidence against selected real authorities and sinks is independently reviewed. This document does not select or provision infrastructure and does not claim implementation or test completion.


## G1-B1 authenticated adapter boundary — design only

Added `policy/g1-b1-authenticated-adapter-boundary-design.md`. This specifies the untrusted-request, adapter-validation, evaluator and future action-gateway trust domains; serialized input and canonical digest flow; required attestation bindings; evaluator rejection rules; same-process/Proxy caveats; 24 negative tests; evidence needed for closure; and unresolved architecture decisions. No algorithm, vendor, trust root or runtime was selected. G1-B1 remains OPEN / HOLD.


## G1-B1 trust-root and key-custody threat model — design only

Added `policy/g1-b1-trust-root-key-custody-and-rotation-threat-model.md`. It defines independent bootstrap, trust hierarchy and separation of duties, signer custody restrictions, key-purpose/audience/environment binding, monotonic rotation and revocation, compromise response, anti-rollback recovery, threat matrix and independent review questions. No vendor, algorithm, HSM/KMS, root model or deployment was selected; no key or service was provisioned. G1-B1 remains OPEN / HOLD.


## G1-B1 adapter identity and workload attestation — design only

Added `policy/g1-b1-adapter-identity-and-workload-attestation-threat-model.md`. It separates workload principal, instance lifecycle, build provenance, deployment configuration, runtime measurement and channel-peer claims; specifies signer-side authorization and revocation/freshness behavior; and defines adversarial cases and acceptance evidence. No identity authority, platform-attestation technology, channel, credential or runtime integration was selected or provisioned. G1-B1 remains OPEN / HOLD.


## G1-B1 authenticated IPC, channel binding and replay protection — design only

Added `policy/g1-b1-authenticated-ipc-channel-binding-and-replay-protection.md`. It specifies mutual peer authentication versus authorization, channel-bound attestation, strict message framing, durable global replay/idempotency semantics, revocation ordering, proxy delegation risks, 26 adversarial cases and required distributed acceptance evidence. No transport, endpoint, credential, proxy or replay store was selected or provisioned. G1-B1 remains OPEN / HOLD.


## G1-B1 canonical attestation and cryptographic verification — design only

Added `policy/g1-b1-canonical-attestation-schema-and-cryptographic-verification.md`. It defines layered verification, canonical signed-byte requirements, strict schema and cross-claim validation, key-purpose/audience checks, downgrade/rollback resistance, freshness, bounded parsing, 30 adversarial cases and required cross-language/distributed evidence. No schema code, algorithm, library, key, certificate or runtime service was selected or provisioned. G1-B1 remains OPEN / HOLD.


## G1-B1 independent oracle and differential conformance — design only

Added `policy/g1-b1-independent-verification-oracle-conformance-and-differential-fuzzing.md`. It defines oracle independence, pinned normative vectors, canonical/crypto/semantic/stateful vector families, intermediate-result differential comparison, grammar-aware and byte-level fuzzing, metamorphic properties, multi-process replay/revocation/rollback schedules, failure classification and closure evidence. No oracle, fuzzer, test key, CI job or runtime integration was created. G1-B1 remains OPEN / HOLD.


## G1-B1 evidence provenance and independent review — design only

Added `policy/g1-b1-security-evidence-provenance-and-independent-review-chain.md`. It defines evidence-bundle identity, deterministic manifest/digest coverage, build/test provenance binding, artifact custody, signer separation, reviewer independence, monotonic chain-of-custody states, revocation/incident handling, 26 failure cases and independent reproduction criteria. No evidence service, signer, storage, CI workflow, credential or reviewer authority was provisioned. G1-B1 remains OPEN / HOLD.


## G1-B1 build supply chain and dependency integrity — design only

Added `policy/g1-b1-build-supply-chain-reproducibility-and-dependency-integrity.md`. Repository inspection confirmed the isolated validator has a nested exact-version package manifest and lockfile with integrity fields, and the current draft schema-validation workflow pins its referenced actions by commit SHA, uses Node 20.20.2, performs `npm ci --ignore-scripts`, and disables network for its validation stage. These controls do not establish complete ILS dependency coverage, publisher provenance, reproducible artifacts, SBOM completeness or test-to-release artifact identity. The document defines these gaps, build provenance, independent clean-build comparison, SBOM/vulnerability evidence, cache/network controls, 26 failure cases and closure criteria. No dependency, lockfile, workflow, build or runtime was changed. G1-B1 remains OPEN / HOLD.


## G1-B1 supply-chain, build reproducibility and dependency integrity — design / baseline review only

Added `policy/g1-b1-supply-chain-build-reproducibility-and-dependency-integrity.md`. Read-only baseline records the existing isolated validator's exact direct dependency pins, lockfile integrity metadata, pinned action SHAs, Node version, `npm ci --ignore-scripts`, and network-disabled test stage. It also records limitations: mutable hosted runner image, no complete SBOM/provenance or independent reproducible-build evidence, and no inference about the wider ILS application's dependencies. No dependencies, lockfiles, workflows, runners or infrastructure were changed. G1-B1 remains OPEN / HOLD.


## Runtime isolation, sandbox escape and capability security — design only

Added `policy/g1-runtime-isolation-sandbox-escape-and-capability-security.md`. It defines planner/policy/broker/worker/evidence/control trust zones, default-deny sandbox controls, filesystem and process confinement, network/IPC isolation, object-capability binding and delegation limits, resource exhaustion controls, secret minimization, kill/revocation lifecycle, output egress controls, 30 adversarial cases and required real-platform evidence. No sandbox, worker, broker, capability issuer, runtime permission, network rule or infrastructure was created. Runtime execution remains prohibited / HOLD.


## Emergency stop, kill switch, incident containment and recovery — design only

Added `policy/g1-emergency-stop-kill-switch-incident-containment-and-recovery.md`. It defines independent stop authority, monotonic stop-state ledger, admission freeze, capability revocation, worker termination verification, partial-containment quarantine, in-flight side-effect reconciliation, evidence preservation, separate staged recovery, 28 adversarial cases and actual-platform closure criteria. No stop authority, control plane, ledger, kill switch, worker or runtime permission was provisioned. Autonomous runtime remains prohibited / HOLD.


## Security monitoring, observability, audit and anomaly detection — design only

Added `policy/g1-security-monitoring-observability-audit-and-anomaly-detection.md`. The specification defines authenticated canonical event envelopes, event taxonomy, sequence/time integrity, independently checkpointed tamper-evident audit, telemetry completeness, deterministic invariant and statistical anomaly detectors, high-risk signals, AI-assisted investigation boundaries, privacy/tenant isolation, fail-safe behavior, 28 adversarial cases and real-platform closure evidence. No telemetry pipeline, audit service, detector, dashboard, alert route, signing authority, storage or runtime integration was provisioned. Monitoring does not grant permissions or clear a stop. G1 runtime remains OPEN / HOLD.


## Policy governance, versioning, conflict resolution and safe self-improvement — design only

Added `policy/g1-policy-governance-versioning-conflict-resolution-and-safe-self-improvement.md`. It defines separation of proposer/reviewer/approver/signer/activator roles, immutable policy manifests, lifecycle and risk classes, protected non-relaxable invariants, deterministic conflict precedence, monotonic anti-rollback versioning, AI proposal-only boundaries, differential/adversarial evidence, fenced activation, commit-time policy binding and 30 adversarial acceptance cases. No policy registry, authority, signer, activation controller, runtime update or permission was provisioned. AI cannot approve, sign or activate policy. G1 remains OPEN / HOLD.


## Multi-tenant isolation, data boundaries and cross-tenant access prevention — design only

Added `policy/g1-multi-tenant-isolation-data-boundaries-and-cross-tenant-access-prevention.md`. It defines authoritative server-derived tenant context, immutable task/capability scope, object-level authorization, database/RLS and privileged-role review, cache/CDN, queue/worker, search/vector/AI-context isolation, explicit sharing and revocation, operator break-glass boundaries, derived-data lifecycle, containment, 36 adversarial cases and independent closure evidence. No tenant authority, RLS rule, service role, cache, queue, search index, worker, credential or runtime integration was provisioned. This does not claim current ILS application tenancy has been audited or secured. G1 remains OPEN / HOLD.


## Secrets management, credential isolation, zero-trust identity and key lifecycle — design only

Added `policy/g1-secrets-credential-isolation-zero-trust-and-key-lifecycle.md`. It defines workload identity separation, audience/environment-bound authentication, secret-broker boundaries, least-privilege attenuating capabilities, AI/build secret minimization, key lifecycle and rotation, revocation/compromise response, CI/runtime separation, break-glass access, failure behavior, 36 adversarial cases and closure evidence. No secret store, identity provider, key, credential, token, service account or runtime integration was provisioned. Existing ILS credentials and live services were not inspected or changed. G1 remains OPEN / HOLD.


## API security, input validation, SSRF, injection prevention and secure tool execution — design only

Added `policy/g1-api-input-validation-ssrf-injection-and-secure-tool-execution.md`. It specifies strict parsing/canonicalization, authenticated API boundaries, server-side tenant/object authorization, SSRF controls for DNS rebinding/redirects/proxies/IPv4-IPv6, safe content handling, SQL/shell/template/path/document injection prevention, prompt-injection boundaries, allowlisted versioned tool registry, commit-time authorization, quotas, safe errors, failure behavior and 48 adversarial cases. No API gateway, WAF, egress proxy, resolver, tool registry, sandbox, dependency, credential or runtime integration was provisioned. Existing ILS APIs and live services were not changed or claimed audited. G1 remains OPEN / HOLD.


## Data protection, encryption, retention and secure deletion — design only

Added `policy/g1-data-protection-encryption-retention-and-secure-deletion.md`. It specifies data classification and lineage, minimization and purpose limitation, authenticated encryption in transit, encryption at rest and key separation, temporary-data hygiene, model/provider boundaries, integrity/provenance, owner-approved retention, legal holds, deletion across derived artifacts and backups, export controls, privacy-safe audit, incident response, fail-safe behavior and 48 adversarial cases. No encryption service, key, certificate, storage policy, retention schedule, deletion job, backup configuration or runtime integration was provisioned. No existing ILS data or live service was inspected or changed. G1 remains OPEN / HOLD.


## Business continuity, disaster recovery, backup integrity and high availability — design only

Added `policy/g1-business-continuity-disaster-recovery-backup-integrity-and-high-availability.md`. It defines continuity invariants, BIA and owner-approved RTO/RPO, dependency/failure-domain mapping, isolated and authenticated backups, integrity/consistency checks, quarantine-first restore, anti-rollback reconciliation for revocations/policy/deletion tombstones/legal holds/emergency stop, database/object/queue recovery, external side-effect reconciliation, failover fencing, ransomware response, key recovery, recovery drills and 52 adversarial cases. No backup, replica, failover, recovery controller, region, key, credential, migration or runtime permission was provisioned; no live ILS data or service was inspected or changed. Gate remains DESIGN ONLY / OPEN / HOLD.


## Secure build, artifact signing, release verification and supply-chain defense — design only

Added `policy/g1-secure-build-artifact-signing-release-verification-and-supply-chain-defense.md`. It defines source admission and branch governance, dependency/lockfile integrity, isolated builds, authenticated provenance, independent reproducibility, signing authority separation, signed release manifests, exact-head CI evidence, deployment-time verification, runtime drift, compromise response, safe rollback and 60 adversarial cases. No dependency, lockfile, workflow, runner, signing key, credential, release gate or deployment configuration was changed. No TEST/Production resource, payment system, database, live data or existing ILS working chain was inspected or modified. Gate remains DESIGN ONLY / OPEN / HOLD.


## Continuous security testing, adversarial fuzzing and independent red-team verification — design only

Added `policy/g1-continuous-security-testing-adversarial-fuzzing-and-independent-red-team.md`. It defines authorized scope and rules of engagement, layered testing, independent oracle quality, reproducible fuzz corpora, cross-process concurrency schedules, fault injection, evidence provenance, finding severity, independent red-team review, exact-head CI gating, regression lifecycle, AI testing guardrails and 70 adversarial acceptance scenarios. No live target was scanned or probed; no TEST/Production data, credentials, payment system, database, workflow, dependency, security tool, runner or runtime permission was changed. Gate remains DESIGN ONLY / OPEN / HOLD.


## Identity assurance, human authorization, privileged access and insider-threat protection — design only

Added `policy/g1-identity-assurance-human-authorization-privileged-access-and-insider-threat.md`. It defines principal taxonomy, identity proofing, authentication/step-up, session and token assurance, object-level authorization, role separation, just-in-time privileged access, canonical human approval, AI workload identity boundaries, delegation, account lifecycle/recovery, insider-threat controls, break-glass, workload identity, cache/revocation consistency and 70 adversarial scenarios. No identity provider, MFA policy, account, session, role, credential, access grant or runtime permission was provisioned; no existing ILS account, Supabase role, GitHub permission, payment credential, TEST/Production resource or live data was inspected or changed. Gate remains DESIGN ONLY / OPEN / HOLD.


## Privacy governance, data subject rights and regulatory accountability — design only

Added `policy/g1-privacy-governance-data-subject-rights-and-regulatory-accountability.md`. It defines activity-level legal applicability, processing inventory, transparency/notices, consent and withdrawal where applicable, rights request verification and fulfillment, correction/provenance, erasure and legal-hold reconciliation, grievance handling, privacy impact assessments, AI/provider governance, processor/subprocessor oversight, cross-border transfer review, breach notification decision governance, professional confidentiality, regulatory change management and 60 adversarial scenarios. It does not provide a legal compliance opinion or assume a universal legal basis/deadline. No privacy programme, notice, consent system, rights portal, processor contract, transfer approval or runtime permission was provisioned; no live ILS data or service was inspected or changed. Gate remains DESIGN ONLY / OPEN / HOLD.


## UPI payment security, transaction authorization, ledger integrity and fraud prevention — design only

Added `policy/g1-upi-payment-security-transaction-authorization-ledger-integrity-and-fraud-prevention.md`. It is explicitly scoped to preserve the existing UPI-only checkout and avoid assuming Razorpay or another gateway. It defines immutable server-priced orders, UPI initiation boundaries, authoritative settlement evidence, payment state machine, durable idempotency/replay defense, append-only balanced ledger, entitlement gating, refunds, reconciliation, optional callback verification only if supported by the actual provider, fraud controls, privacy, incident handling and 60 adversarial scenarios. No payment was initiated/captured/refunded or live-provider simulated. No UPI VPA, QR, bank account, PSP credential, webhook secret, checkout code, database, ledger, payment setting, TEST/Production resource or existing UPI flow was inspected or changed. Gate remains DESIGN ONLY / OPEN / HOLD.


## AI model security, prompt injection, context isolation and output verification — design only

Added `policy/g1-ai-model-security-prompt-injection-context-isolation-and-output-verification.md`. Covers direct/indirect/multimodal/tool-output injection, trust labels and instruction hierarchy, context and tenant isolation, RAG/source provenance, model/provider boundary, deterministic tool broker, commit-time authorization, output/citation validation, legal-domain safeguards, confidentiality, memory poisoning, bounded agents, incident response and 60 adversarial scenarios. No model call, live prompt-injection probe, provider/endpoint/key/prompt/vector store/connector/tool/user document/client data or TEST/Production service was inspected or changed. Gate remains DESIGN ONLY / OPEN / HOLD.


## Autonomous code modification, self-repair, regression prevention and rollback security — design only

Added `policy/g1-autonomous-code-modification-self-repair-regression-and-rollback-security.md`. Defines approved task envelopes, exact-base/path allowlists, protected paths, minimal patch discipline, isolated builds, secret/network isolation, dependency and artifact provenance, regression test layers, independent review, draft PR lifecycle, migration/side-effect rollback and 60 adversarial scenarios. No application code, tests, dependencies, workflow, branch protection, secret, credential, database, migration, TEST/Production resource, deployment or existing ILS feature was changed; no autonomous runtime was enabled. Gate remains DESIGN ONLY / OPEN / HOLD.


## Autonomous orchestration, queue/worker security and multi-disciplinary intelligence — design only

Added `policy/g1-autonomous-task-orchestration-queue-worker-recovery-and-multi-disciplinary-intelligence.md`. Defines bounded task graphs, authenticated queue envelopes, admission control, worker isolation/capabilities, leases and fencing, retries/checkpoints/crash recovery, cancellation/emergency stop, human approval, observability and 70 adversarial scenarios. Explicitly specifies six capability profiles: creative, business, logical developer, logical coder, product/visual designer and research intelligence, with profile-specific quality gates and no independent authority. No scheduler, queue, worker, model/provider, agent, connector, credential, runtime, TEST/Production resource, payment workflow, database, deployment or existing ILS feature was enabled or changed. Gate remains DESIGN ONLY / OPEN / HOLD.


## Intelligence evaluation, reasoning quality, continuous learning and performance measurement — design only

Added `policy/g1-intelligence-evaluation-reasoning-quality-continuous-learning-and-performance-measurement.md`. Defines measurable quality dimensions and six profile-specific rubrics (creative, business, logical developer, logical coder, product/visual designer, research), dataset provenance and held-out partitions, evaluator independence, anti-benchmark-gaming, baseline/non-regression gates, safe learning lifecycle, calibration, cost/latency, business outcome measurement, human escalation and 70 adversarial scenarios. No live model evaluation, benchmark run, user/client data processing, provider/prompt/dataset/credential, TEST/Production service, application code, runtime or persistent learning mechanism was inspected or changed. Gate remains DESIGN ONLY / OPEN / HOLD.


## Product intelligence, customer discovery, business opportunity and strategic decision-making — design only

Added `policy/g1-product-intelligence-customer-discovery-business-opportunity-and-strategic-decision-making.md`. Defines evidence-led customer problem discovery, opportunity briefs, primary-source market research, product portfolio fit, transparent prioritization, unit economics, ILS domain-aware analysis, user journeys, technical feasibility, low-risk experiments, outcome metrics, roadmap governance, strategic decision memos and 70 adversarial scenarios. No CRM, analytics account, customer/support record, payment data, production database, model provider, credential, TEST/Production service or existing ILS feature was accessed or changed. No outreach, price change, experiment, product launch or roadmap commitment was made. Gate remains DESIGN ONLY / OPEN / HOLD.


## Engineering excellence, architecture intelligence, technical debt, system optimization and AI SEO Master — design only

Added `policy/g1-engineering-excellence-architecture-intelligence-technical-debt-system-optimization-and-ai-seo-master.md`. Defines evidence-backed architecture mapping and blast-radius analysis; technical-debt taxonomy/register; code/dependency health; performance, database and reliability engineering; safe optimization lifecycle; and a first-class AI SEO Master profile for technical SEO, search intent, India-wide local SEO, ILS information architecture, legal-content quality, structured data, crawl/indexation, internal linking, analytics interpretation and approval-gated change governance. Includes 70 adversarial acceptance scenarios and explicit non-actions. No current ILS source architecture, dependencies, live website, SEO, Search Console, GA4, Bing Webmaster, rankings, customer data, production/TEST resource, credentials, UPI/payment flow, code, database, sitemap, robots.txt, canonical, redirect, content or runtime permission was inspected or changed for this design document. It does not claim current ILS has been audited or optimized. Gate remains DESIGN ONLY / OPEN / HOLD.


## AI SEO Master evaluation benchmark, implementation roadmap and release gates — design only

Added `policy/g1-ai-seo-master-evaluation-benchmark-implementation-roadmap-and-release-gates.md`. Converts the AI SEO Master requirements into independently testable capability modules, a provenance-bearing evidence contract, synthetic offline benchmark corpus, expert-reviewed/held-out evaluation, safe-abstention requirements, human reviewer roles, and a staged roadmap from scope/inventory through offline evaluation, repository-only inspection, separately authorized read-only external validation, reviewed recommendations, isolated patches and controlled release. Includes ILS SEO inventory checklist, prioritization/measurement protocol, privacy/legal/security safeguards, 70 adversarial cases and conjunctive release gates. Design only: no live website crawl, Search Console/GA4/Bing access, keyword/ranking research, customer data, external connector, code/content/metadata/configuration change, publication, experiment, payment/UPI change, deployment or runtime activation. No current SEO audit or optimization is claimed. Gate remains DESIGN ONLY / OPEN / HOLD.


## ILS repository SEO architecture — read-only audit and prioritized backlog

Added `policy/g1-ils-repository-seo-architecture-read-only-audit-and-prioritized-backlog.md` based on source inspection at prior PR head `5603b09af6eec24ebe378eaae47e803c668ce5b7`. Verified repository evidence: 202 sitemap URLs with no duplicate <loc> values and canonical host; existing advocate/location/practice/service SEO generators and multiple focused tests; a public indexable `/catalog/` canonical absent from sitemap; Pages deploy workflow uses repository-root artifact path; scheduled SEO generation workflow requests contents write and stages with `git add .`; service and geographic pages need stronger consolidated quality/parity review. These are repository-level findings only. Deployment artifact exposure is NOT VERIFIED; no live crawl, Search Console/GA4/Bing, production/TEST data, credentials or runtime was accessed. Tests were inspected, not executed. No code, website, workflow, sitemap, robots, canonical, redirects, content, payment/UPI or deployment settings were changed. Audit outcome: repository-only initial audit complete; live SEO NOT CHECKED; G1 remains DESIGN ONLY / OPEN / HOLD.


## Executable task state-machine planner prototype

Added `policy/task-state-machine.cjs`, `policy/task-state-machine.test.cjs` and `policy/task-state-machine-implementation-prototype.md`. The pure planner now enforces guarded lifecycle transitions, monotonic expected versions, task/source binding, strict serialized inputs, terminal immutability, bounded idempotency replay/conflict behavior, authorization freshness, kill-switch admission, exact candidate-hash binding and independent reviewer separation. The offline CI workflow now includes the state-machine suite.

Important: the planner only returns a proposed next snapshot. It does not persist or atomically commit it, authenticate supplied facts, provide a trusted clock, issue real leases, run workers, control a kill switch or enforce side effects. State/idempotency data are still caller-supplied synthetic snapshots. It is not safe for real runtime integration and does not close G1-B1..B6. Exact-head CI and review are pending; no pass is claimed until the latest SHA is observed green.


## Synthetic in-memory workspace adapter

Added `policy/workspace-adapter.cjs`, `policy/workspace-adapter.test.cjs` and `policy/workspace-adapter-implementation-prototype.md`. The adapter provides bounded in-memory read/create/update operations, strict serialized request parsing, task/workspace/source binding, capability-scope attenuation, deny-overrides-allow paths, traversal and reserved-name rejection, simulated symlink resolution/escape denial, file/byte quotas, idempotency replay/conflict handling and workspace destruction. The isolated CI workflow now includes its conformance suite.

The capability is caller-supplied synthetic data; the adapter does not authenticate it. It is not a host sandbox, OS isolation boundary, real lease authority, durable journal or commit-time side-effect gateway. No host filesystem, shell, network, repository, database, payment or model provider is accessed. Exact-head CI is pending; no pass is claimed for the latest workspace adapter revision.


## Exact-head workspace adapter verification

Latest verified PR head at this checkpoint: `fc83772cbac8ffe409d373cdf923c3ab7ba1bcd7`.

- Added synthetic in-memory workspace adapter, conformance tests and explicit trust-boundary documentation.
- Exact-head push run `51649676539`: SUCCESS.
- Exact-head pull_request run `51649688154`: SUCCESS.
- Both runs checked out the exact SHA and completed the network-disabled policy/schema/negative/format/cross-document test stage.
- Pull-request job output: 290 tests, 290 passed, 0 failed, 0 skipped. Machine-readable evidence artifact was uploaded by the workflow.
- Coverage includes path traversal and reserved-name rejection, deny-overrides-allow, simulated symlink escape and loop denial, workspace/task/source binding, operation allowlist, lease/expiry/kill-switch checks, path-scope attenuation, file/byte quotas, create/update semantics, idempotent replay/conflict and destruction.
- This proves only the synthetic in-memory adapter contract. The capability is caller-supplied and unauthenticated; no host filesystem, OS sandbox, real workload identity, lease authority, durable replay store or external side-effect sink is implemented.
- PR #483 remains Draft/open/unmerged. No runtime activation, production/TEST integration, UPI/payment change or deployment occurred.


## Synthetic IPC envelope verifier

Added `policy/ipc-envelope.cjs`, `policy/ipc-envelope.test.cjs` and `policy/ipc-envelope-implementation-prototype.md`. The verifier checks strict duplicate-key-safe serialized frames, exact schemas, Ed25519 signature over domain-separated canonical payload, issuer/key/audience/environment binding, adapter/evaluator/session/channel-binding equality, task/policy digest and operation-scope binding, canonical UTC expiry/max TTL, and process-local replay/conflicting-replay rejection. Verified results are opaque process-local branded objects. Offline CI now includes the IPC suite.

Critical limitation: authority and channel inputs are caller-supplied fixtures; the verifier does not authenticate the transport, pin a real trust root, establish workload identity, use a TLS exporter, or provide durable cross-process replay/revocation ordering. It is not a live IPC boundary and MUST NOT authorize the real evaluator. Exact-head CI is pending for this new code.


## Synthetic lease and fencing authority

Added `policy/lease-authority.cjs`, `policy/lease-authority.test.cjs`, and `policy/lease-authority-implementation-prototype.md`. The in-memory prototype provides ALLOW-only issuance, bounded operation/path scopes, task/hash/source/workspace/worker/decision binding, opaque random tokens, authority-context clock checking, exclusive expiry, per-task fencing epochs, revocation, kill-switch stop generation and capacity limits. The offline CI workflow now includes the lease suite.

This is process-local synthetic state only. Identity, decision, clock and kill-switch context are fixture inputs; there is no durable queue lease, authenticated worker, trusted time, distributed revocation, restart/failover safety or commit-time sink enforcement. It MUST NOT authorize real ILS mutations. Exact-head CI for this implementation is pending.


Lease-suite CI failure analysis and correction:
- First integrated run `51650279831` exposed a real implementation defect: lease issuance returned an undefined `stop_generation` variable. This prevented issuance and caused related tests to fail.
- Corrected the returned field to bind the current authority `stopGeneration` value in commit `c00f52429c7839b0c234849297dfc16ca812899b`.
- The failed run is retained as evidence; it is not described as a pass. Fresh exact-head CI for the correction is required.


Second lease CI finding and correction:
- Run `51650397734` on the first variable-name correction still failed: the verifier schema rejected the full lease object returned by issuance, and the test exposed that the verifier was not validating returned epoch/scope metadata.
- Updated the verifier to require and compare the complete issued metadata (epoch, stop generation, issued/expiry timestamps, operation set and path set) against the authority's stored record. Added tampering regressions.
- Implementation commit `e7250afe101a4da73775809f3e810d80469dae13`; test commit `17ab171c1e19dc99827037e451926b1360216bfb`. Fresh exact-head CI pending.


## Durable queue / recovery reference schema (design only)

Added `policy/durable-task-queue-reference.sql` and `policy/durable-task-queue-reference-design.md`. The SQL reference defines tenant-bound task records, versioned append-only event history, idempotency keys, lease records with fencing epochs, persisted kill-switch/policy-floor state, claim indexes, default-deny RLS (no policies) and no grants. The design specifies atomic enqueue/claim/renew/reclaim/commit/revoke/recovery transaction ordering and outbox reconciliation for external side effects.

This is documentation/reference SQL only. It is not a Supabase migration and has not been executed against PostgreSQL. No database objects, RLS policies, grants, credentials or runtime state were changed. Authenticated principal mapping, tenant policy, trusted time, event canonicalization, transactional side-effect sinks, backup anti-rollback and PostgreSQL concurrency/failover tests remain blocking prerequisites. Existing UPI payment implementation remains out of scope and untouched.


## Durable queue reference contract review

Added `policy/durable-task-queue-reference.test.cjs` and included it in the offline CI command. The static checks cover fail-closed singleton control-state seeding, tenant/source/task constraints, event version/append-only invariants, idempotency linkage, lease fencing metadata, RLS-without-policies/grants and quarantine/reconciliation design clauses.

Review identified and corrected a fail-closed gap: a singleton CHECK constraint does not ensure a control-state row exists. The SQL reference now seeds one active-stop row at schema initialization. The design explicitly requires a future claim procedure to assert the row exists and fail closed.

These are source-level contract checks only, not SQL parsing or PostgreSQL concurrency verification. No SQL was executed, no migration was applied, and no live database or UPI payment flow was changed. Exact-head CI pending.


## PostgreSQL DDL / constraint smoke test

The prior latest-head offline workflow passed on `852b8bc86caf04b9e0a79c3cd12e9a8679eb2bbb` (run `51651120812`). Added `policy/durable-task-queue-postgres-smoke.sql` and a separate disposable PostgreSQL 16.6 CI service job. The smoke harness applies only the reference schema to an ephemeral CI database, asserts fail-closed control-state initialization, valid task/event/idempotency/lease inserts, duplicate event version rejection, append-only trigger enforcement, duplicate idempotency rejection and unique fencing epochs, then rolls back fixtures.

The test is PostgreSQL-backed DDL/constraint/trigger verification, not concurrency, claim-procedure, failover or side-effect sink verification. It cannot authorize production work. CI for the new job and latest commit is pending. No Supabase database, production system or UPI payment flow was accessed or changed.


### RLS posture and tenant-boundary smoke assertions

The successful PostgreSQL 16.6 disposable CI run at `fe861c7af3efa1065eade67cdc9ad09d9c5c92aa` confirmed the reference schema and original smoke assertions execute successfully. The next revision extends the smoke harness to verify RLS is enabled on all five protected tables, that no RLS policies have been introduced prematurely, and that a cross-tenant event/task association is rejected by the composite foreign key. Static tests assert these checks remain present.

The new assertions are awaiting exact-head CI. RLS catalog checks are not an end-user authorization test: the CI connection is the database owner and bypasses RLS. No trusted principal-to-tenant mapping or application grants exist yet. No Supabase/production changes or UPI changes.


### Non-owner PostgreSQL RLS execution test

The corrected cross-tenant fixture passed exact-head PostgreSQL CI at `553ca58352a2f395d7057acb64c593a9ee346361`. The next test increment creates a disposable `NOLOGIN NOSUPERUSER NOBYPASSRLS` role, grants only schema usage and SELECT/INSERT on the task table, then verifies that the role cannot see existing rows and cannot insert without a policy. The role and grants are transaction-scoped and rolled back. Static assertions guard these checks.

The new non-owner role test is awaiting exact-head CI. It proves default-deny behavior only, not tenant-aware access or authenticated identity mapping. No production or Supabase changes; UPI remains untouched.


### Non-owner RLS CI result and correction

The first exact-head run for the non-owner role test failed at SQL parsing, before executing any RLS assertion: the new PL/pgSQL blocks had malformed dollar-quote delimiters. This is a test harness defect, not evidence of an RLS bypass. Both blocks have been corrected to balanced `DO $$ ... $$;` and a static regression assertion now guards the delimiters. Latest corrected exact-head CI is pending; no default-deny RLS pass is claimed yet.


## Latest verification and tenant-context hardening

- Exact candidate `6f25fc837c501777478916140f7be144149f9240`: both offline synthetic-contract and disposable PostgreSQL smoke jobs passed.
- The PostgreSQL smoke proves only default-deny RLS for a non-owner role while no policies exist. It is not tenant A/B isolation evidence.
- Follow-up design now explicitly rejects caller-settable PostgreSQL GUCs (including `app.tenant_id`) as sole tenant authority and specifies anti-spoofing, trusted context establishment, SECURITY DEFINER hardening and negative tests.
- A static regression test guards that the reference SQL does not add a tenant-GUC policy or any RLS policy prematurely.
- These follow-up changes are unverified until exact-head CI completes. Tenant isolation remains DESIGN ONLY / OPEN / HOLD; no policy, grant, migration or runtime integration is enabled.


## Follow-up: caller-controlled tenant GUC negative test

The previously verified exact head `7cbdde733cac6e344b373f55d36e062d368a202c` passed both CI jobs. A further disposable PostgreSQL test now attempts to set `app.tenant_id` to a synthetic foreign tenant as the non-owner application role and confirms that default-deny RLS still returns no rows and rejects inserts. A static test requires this attempt to remain present. This is only a regression check for the current no-policy posture, not tenant A/B authorization proof. The new commits require exact-head CI; no RLS tenant policy, grant, migration or runtime integration has been enabled.


## Synthetic tenant identity and nonce replay prototype

The tenant identity prototype now verifies an Ed25519-signed tenant assertion against an explicit trusted-issuer fixture and an authoritative synthetic membership fixture. It rejects stale membership generations, role mismatch, duplicate/missing membership rows, malformed timestamps and low-entropy nonce strings. A helper generates a 256-bit base64url nonce using the Node.js operating-system CSPRNG; the trusted issuer must generate and bind that nonce server-side before signing. The process-local nonce ledger consumes verified assertions once, rejects replay and fails closed at capacity; use-time membership revalidation checks revocation and generation changes against a fresh synthetic fixture.

This is not a production identity provider, durable/shared replay store, transactional revocation gateway, or authenticated database tenant context. The in-memory ledger does not coordinate across processes or survive restart. Membership revalidation and a later side effect are not atomic. Production use requires a trusted issuer, durable atomic insert-if-absent replay service, authoritative transactional membership/revocation check at the action commit point, and real database principal-to-tenant binding. No database policy, migration, runtime activation, Supabase change or UPI payment change is authorized by this prototype.



## Exact-head correction and verification — 2026-12-26

Candidate head: `7269ceb732cc47facaf9c933802bf15a22af1d73`.

Two defects found by exact-head CI at predecessor `7ee681355bce9dbd79c774679cb951765cf672c8` were corrected without weakening authorization:

- The reclaim/stop concurrency smoke had six escaped Bash array expansions for `DB_ARGS`; the affected PostgreSQL calls fell back to the runner's default `root` role. Corrected all six calls to expand the existing `postgres` connection arguments.
- The credential replay acceptance test expected `OPERATION_BINDING_INVALID` for a structurally valid but changed operation descriptor. Corrected the expectation to `LEDGER_RECEIPT_BINDING_MISMATCH` and added a separate null-descriptor assertion for `OPERATION_BINDING_INVALID`.

Exact-head verification on `7269ceb732cc47facaf9c933802bf15a22af1d73`:

- ILS-AES offline policy/schema/synthetic suite: **514 passed, 0 failed** (run `51915696571`).
- Disposable PostgreSQL reference smoke: **PASS**, including workload credential JTI replay/revocation, concurrent revocation/expiry, backup-restore rollback detection, concurrent renewal idempotency, SKIP LOCKED claims, and both reclaim-versus-stop orderings (same run).
- Replay acceptance workflow: **16 passed, 0 failed** (run `51915696533`).
- Evidence artifact: `17898543934`; ZIP SHA-256 `954856c0d027d899519ba833db14d7abfb0d98273cb367cd28ef999b8c6df888`.

Boundary remains unchanged: all PostgreSQL validation ran only in disposable GitHub Actions PostgreSQL 16.6. No Supabase TEST/Production database, application runtime, credentials, UPI/payment flow or existing ILS working chain was changed. Passing synthetic/reference tests do not establish authenticated worker identity, independent durable witness, external sink fencing, or Production readiness. PR #483 remains Draft/unmerged; autonomous runtime remains HOLD.


## Latest exact-head verification — 2026-12-26

Latest branch head: `f76f223e8e01e1ccf05436bd02367bdba9e1c0c9`.

- Push workflow run `51915851499`: completed SUCCESS. Both offline schema/synthetic validation and disposable PostgreSQL reference smoke jobs completed SUCCESS.
- Pull-request workflow run `51915856686`: completed SUCCESS. Both offline schema/synthetic validation and disposable PostgreSQL reference smoke jobs completed SUCCESS.
- Replay acceptance workflow run `51915856714`: completed SUCCESS.
- This latest-head check validates the status-document and workflow path-filter changes as well as the code already covered by the prior exact-head run. It does not add new runtime-security evidence beyond the tests those jobs execute.
- PR #483 remains Draft/open/unmerged. No independent security review is recorded. Authenticated workload identity, trusted tenant/scheduler provenance, durable independent witness and replay state, real crash/restart/failover recovery, and commit-time downstream fencing remain open blockers. No Supabase TEST/Production, live ILS runtime, credentials, UPI/payment flow or existing working functionality was accessed or changed. Production remains HOLD.


## Documentation-head CI verification — 2026-12-26

Documentation candidate: `100623ce89f303e7b658a2ef3c0851a14f40f56a`.

- Push run `51916133461`: SUCCESS. Offline schema/synthetic validation and disposable PostgreSQL reference smoke jobs both completed successfully.
- Pull-request schema validation run `51916131739`: SUCCESS; offline and disposable PostgreSQL jobs passed.
- Pull-request replay acceptance run `51916131779`: SUCCESS.
- This verifies the documentation update and the current candidate checks; it does not close any runtime trust, durable witness, authenticated tenant, or sink-fencing blocker.
- PR #483 remains Draft/open/unmerged. No independent security review is recorded. Provider selection, trust-root ceremony, authenticated runtime identity, real durable witness, failover/restore proof and actual sink commit-time enforcement remain OPEN / HOLD. No Supabase TEST/Production, live ILS runtime, credentials, UPI/payment path or existing working feature was changed.
