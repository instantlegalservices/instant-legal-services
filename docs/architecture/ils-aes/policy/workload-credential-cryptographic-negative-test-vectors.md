# Workload Credential Cryptographic Negative Test Vectors

Status: DESIGN / TEST SPECIFICATION ONLY — NOT IMPLEMENTED OR EXECUTED

Related:
- `workload-credential-witness-trust-root-and-key-ceremony.md`
- `workload-credential-independent-witness-acceptance-contract.md`
- `workload-credential-witness-protocol-state-machine.md`
- `workload-credential-cryptographic-coverage-gap-matrix.md`
- `witness-integrity-quorum-and-lease-time-threat-model.md`

## 1. Purpose and boundary

This specification defines negative and mutation test vectors for a future authenticated workload-credential witness protocol. It is a test plan, not a cryptographic implementation or proof. No real key material, signature verifier, canonicalizer, witness, persistence, clock or distributed execution is provided here. All vectors remain OPEN until executed against the selected implementation using reviewed algorithms, independently provisioned test keys and isolated infrastructure.

A passing parser or signature unit test is not evidence of independent witness durability, quorum safety, anti-rollback, or sink-side fencing. The test harness must distinguish parse rejection, authentication rejection, authorization rejection, stale-state rejection and unresolved outcome/HOLD.

## 2. Test fixture contract

Each fixture must define, independently of the request under test:

- protocol version and fixed domain separator;
- trusted environment/tenant and witness audience;
- trusted witness identity and trust-root version;
- authorized caller identity and exact issuer/key lineage;
- trusted key registry: key ID, algorithm, purpose, scope, status, generation and validity;
- prior checkpoint ID, sequence, hash, term and fencing epoch;
- immutable transition ID and expected request digest;
- trusted-time evidence and permitted uncertainty, where applicable;
- durable anti-replay state and expected response identity.

The trusted fixture must not be populated from the untrusted message being tested. Private keys must remain in the isolated test key provider and must never appear in logs, fixtures, repository content or CI output.

## 3. Canonicalization and parser vectors

| ID | Mutation / adversarial input | Required result | Reason |
|---|---|---|---|
| CAN-01 | Duplicate JSON member name, including duplicate security-critical field | REJECT before canonicalization | Parser ambiguity |
| CAN-02 | Same semantic fields with valid permitted member-order variation | Same canonical bytes and digest | Determinism |
| CAN-03 | Change one security-relevant field while retaining original digest/signature | REJECT | Complete-envelope binding |
| CAN-04 | Non-finite number, unsupported numeric form or out-of-range integer | REJECT | Numeric ambiguity/overflow |
| CAN-05 | Invalid UTF-8 or invalid Unicode scalar sequence | REJECT | Encoding ambiguity |
| CAN-06 | Identifier with visually similar or normalization-different Unicode | REJECT unless exact profile explicitly permits and canonicalizes it | Identity confusion |
| CAN-07 | Omitted required field versus explicit null | REJECT or distinct canonical digest exactly as schema specifies | Null/absence confusion |
| CAN-08 | Unknown critical extension | REJECT | Downgrade/extension confusion |
| CAN-09 | Unexpected field not in the versioned schema | REJECT | Hidden unsigned metadata |
| CAN-10 | Array reorder where order is semantically significant | Different digest or REJECT | Sequence integrity |
| CAN-11 | Alternate protocol version with same payload | REJECT | Cross-version replay |
| CAN-12 | Alternate domain separator or message type | REJECT | Cross-protocol/type replay |

Acceptance evidence: canonical byte fixtures, digest test vectors, parser error class, exact protocol version and independent implementation cross-check. Do not hand-author expected digests without running the selected canonicalizer.

## 4. Context, scope and authorization vectors

| ID | Mutation / adversarial input | Required result | Reason |
|---|---|---|---|
| CTX-01 | Wrong witness audience | REJECT |
| CTX-02 | Tenant A request replayed in tenant B | REJECT |
| CTX-03 | Wrong issuer, key ID or key generation | REJECT |
| CTX-04 | Caller authenticated but not authorized for exact issuer/key operation | REJECT |
| CTX-05 | Workload signing key used as witness response key | REJECT |
| CTX-06 | Archive key used for witness response signing | REJECT |
| CTX-07 | Correct key ID but wrong algorithm or purpose | REJECT |
| CTX-08 | Correct signature but altered operation type (consume vs revoke) | REJECT |
| CTX-09 | Cross-resource or cross-policy fencing token substitution | REJECT |
| CTX-10 | Untrusted environment or staging message presented to production audience | REJECT |

The verifier must authenticate identity and then independently authorize the exact operation and scope. Authentication success must never imply authorization.

## 5. Signature and trust-root vectors

| ID | Mutation / adversarial input | Required result | Reason |
|---|---|---|---|
| SIG-01 | One-bit alteration of signed envelope | REJECT |
| SIG-02 | Signature omitted, malformed or truncated | REJECT |
| SIG-03 | Unknown witness signing key | HOLD |
| SIG-04 | Self-asserted witness key without bootstrap proof | HOLD |
| SIG-05 | Public key fingerprint differs from independently trusted registry | HOLD |
| SIG-06 | Key is revoked, retired or outside approved validity at verification boundary | REJECT |
| SIG-07 | Old key signs a response after rotation activation boundary | REJECT |
| SIG-08 | Algorithm downgrade or algorithm confusion | REJECT |
| SIG-09 | Signature verifies but key purpose is wrong | REJECT |
| SIG-10 | New key has no required proof of possession / independent approval | HOLD |
| SIG-11 | Trust-root version rolls backwards | HOLD |
| SIG-12 | Root rotation lacks authenticated predecessor / approved recovery evidence | HOLD |
| SIG-13 | Signature valid under a key from another tenant or witness | REJECT |
| SIG-14 | Signature valid but response key was revoked before the defined acceptance point | REJECT; if ordering is uncertain, HOLD |

A cryptographically valid signature proves only that the selected key signed the exact signed bytes. It does not prove that the key is trusted, authorized, current, uncompromised, or that the response is fresh or quorum committed.

## 6. Request/response binding and replay vectors

| ID | Mutation / adversarial input | Required result | Reason |
|---|---|---|---|
| REP-01 | Exact same transition ID and exact same request digest after lost response | Reconcile same intent; return same recorded outcome only after authoritative verification | Idempotency |
| REP-02 | Same transition ID with changed request digest | REJECT and alert; lineage HOLD if commit outcome may be ambiguous | Idempotency conflict |
| REP-03 | New transition ID while previous intent is unresolved | BLOCK / HOLD | No overtaking |
| REP-04 | Old signed response replayed after a newer checkpoint | REJECT | Stale response |
| REP-05 | Response copied to a different request digest | REJECT | Request binding |
| REP-06 | Response copied to a different audience or tenant | REJECT | Scope binding |
| REP-07 | Duplicate response ID with altered content | REJECT and alert | Response identity collision |
| REP-08 | Valid response with wrong predecessor checkpoint | REJECT | CAS predecessor |
| REP-09 | Valid response with wrong transition ID | REJECT | Intent binding |
| REP-10 | Response says committed but witness record is unresolved | HOLD | Decision/state mismatch |
| REP-11 | Response lost after possible witness advance | HOLD; query/reconcile same transition ID | Unknown outcome |
| REP-12 | Replay state unavailable after restart | HOLD | Anti-replay continuity |

Durable anti-replay state must survive restart, restore and failover under the independently reviewed anti-rollback model. A process-local nonce cache is insufficient.

## 7. Checkpoint and monotonicity vectors

| ID | Mutation / adversarial input | Required result | Reason |
|---|---|---|---|
| CHK-01 | Sequence lower than trusted prior sequence | REJECT |
| CHK-02 | Same sequence, different checkpoint hash | HOLD and integrity alert |
| CHK-03 | Higher sequence with missing predecessor | HOLD |
| CHK-04 | Correct sequence but wrong issuer/key lineage | REJECT |
| CHK-05 | Revocation epoch or key generation rollback | HOLD |
| CHK-06 | Witness term or fencing epoch rollback | HOLD |
| CHK-07 | JTI head hash mismatch at equal sequence | HOLD |
| CHK-08 | JTI sequence advances more than once for duplicate JTI | REJECT / implementation defect |
| CHK-09 | Witness response claims advance but external monotonic anchor does not confirm it | HOLD; no rollback-resistant acknowledgement |
| CHK-10 | Ledger ahead of witness | Integrity incident / HOLD |
| CHK-11 | Witness ahead of ledger with complete authenticated archive and matching intent | Recovery procedure only; not ordinary acceptance |
| CHK-12 | Witness ahead of ledger with missing/truncated archive | HOLD |
| CHK-13 | Restored witness has lower head than external anchor | HOLD |
| CHK-14 | Lineage ID reused after retirement or restore | REJECT / HOLD |

No caller-provided boolean, timestamp, sequence or hash can stand in for authenticated independent evidence.

## 8. Time, lease and fencing vectors

| ID | Mutation / adversarial input | Required result | Reason |
|---|---|---|---|
| TIME-01 | Trusted time unavailable for time-dependent authorization | HOLD |
| TIME-02 | Clock moves backwards beyond approved uncertainty | HOLD |
| TIME-03 | Clock jumps forward beyond approved uncertainty | HOLD |
| TIME-04 | Lease issue time too far in future | REJECT |
| TIME-05 | Lease exceeds maximum TTL | REJECT |
| TIME-06 | Lease expired at sink commit point | REJECT |
| TIME-07 | New fencing epoch issued while old request is queued | Old request rejected at commit sink |
| TIME-08 | Old epoch request admitted before failover but serialized after new epoch | REJECT |
| TIME-09 | Sink cannot read/prove current durable epoch at mutation serialization point | HOLD; no mutation |
| TIME-10 | Sink restart restores an older local epoch | HOLD until independent reconciliation |
| TIME-11 | Gateway validates epoch but mutation sink does not | Test must fail architecture acceptance |
| TIME-12 | Epoch overflow or malformed integer | REJECT / HOLD |

A request that commits before the new epoch linearizes may complete. A request serialized after that epoch must be rejected. Tests must capture the actual sink-side side-effect ledger, not merely API responses.

## 9. Crash and concurrency vectors

At minimum, inject crashes at each boundary:

1. before intent persistence;
2. after intent persistence and before witness request;
3. during witness request with unknown outcome;
4. after witness advance and before response;
5. after response and before ledger finalization;
6. during ledger finalization;
7. after ledger finalization and before client response;
8. during key rotation activation;
9. during trust-root rotation;
10. during witness quorum loss or leader failover;
11. during backup restore and anchor comparison;
12. after new fencing epoch but before stale coordinator shutdown.

For each boundary verify that the same intent is reconciled, no conflicting successor overtakes it, no duplicate JTI or checkpoint is committed, no stale coordinator mutation succeeds, and unresolved state remains HOLD.

Race tests must include independent processes for consume-vs-revoke, same-intent retry, conflicting retry, two coordinators requesting leadership, and two transitions proposing from the same predecessor. A single-threaded mock is not sufficient.

## 10. Evidence format and execution criteria

Every executed vector must produce a machine-readable report with:

- vector ID and test version;
- exact source revision and build artifact digest;
- isolated environment identity (no production secrets);
- trusted fixture identifier and public-key fingerprints;
- canonical request/response digest and protocol version;
- transition ID, predecessor and resulting checkpoint;
- trust-root/key status and witness term/epoch;
- injected fault and process topology;
- expected versus observed decision;
- ledger and witness state before/after;
- actual sink side-effect evidence;
- evidence bundle digest and independent reviewer disposition.

Do not include private keys, bearer credentials, secret material or unredacted customer data.

A vector is PASS only when observed behaviour matches the expected result and the evidence proves the relevant boundary. A test skipped, mocked, inconclusive, not independently provisioned or run only in one process is NOT RUN, not PASS. A failing vector blocks the relevant G1 gate. Any unresolved or unknown commit outcome must leave the affected scope HOLD.

## 11. Current status

All vectors in this document are OPEN / NOT EXECUTED. They are specifications only. No real cryptographic implementation, witness deployment, key ceremony, independent archive, trusted-time authority, quorum test or commit-sink fencing proof exists by virtue of this document.

G1 remains HOLD. This file does not authorize implementation, merge, deployment or autonomous protected actions.
