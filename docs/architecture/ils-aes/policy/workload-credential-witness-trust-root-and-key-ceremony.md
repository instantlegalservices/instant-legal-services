# Workload Credential Witness Trust Root and Key Ceremony

Status: DESIGN / SECURITY REVIEW CONTRACT ONLY — NOT IMPLEMENTED, NOT DEPLOYED

Related:
- `workload-credential-independent-witness-acceptance-contract.md`
- `workload-credential-witness-protocol-state-machine.md`
- `workload-credential-cryptographic-negative-test-vectors.md`
- `witness-integrity-quorum-and-lease-time-threat-model.md`
- `durable-witness-and-failover-fencing-protocol.md`
- `workload-credential-recovery-gate.md`

## 1. Purpose and non-claims

This contract closes a design gap between the requirement for an authenticated independent witness and the still-unspecified trust bootstrap, signing-key custody, rotation, compromise and recovery procedures.

It does not select an algorithm suite, provider, HSM/KMS, cloud account, region, consensus implementation, operator, trust anchor, key, secret or deployment. It creates no credentials, infrastructure, migration, route, runtime permission or production change. The synthetic comparator and disposable PostgreSQL reference do not implement any item in this document.

No component may treat a self-asserted witness public key, a key returned by the witness it is meant to authenticate, a database row, environment variable, repository file or caller-supplied fingerprint as a trust root without an independently authenticated bootstrap path.

## 2. Trust domains and key separation

The reviewed design must name distinct identities and key purposes. At minimum, do not reuse one key or authority for all of the following:

1. **Bootstrap trust root:** authenticates the initial witness identity and authorized witness signing-key set. Its custody and recovery must be independent of the witness data store.
2. **Witness response-signing key:** authenticates checkpoint and compare-and-advance responses. It must not be used as a workload credential, archive encryption key, TLS key or operator identity key.
3. **Witness request-authentication identity:** authenticates callers allowed to propose scoped transitions. Authorization is distinct from message integrity and must bind exact issuer/key lineage and operation.
4. **Workload credential signing keys:** authenticate workload credentials only; they cannot bootstrap or rotate witness trust.
5. **Archive integrity/authentication keys:** authenticate complete event archive manifests and segments. They must not be derived from caller-controlled database state.
6. **Transport keys:** protect channels but do not independently prove checkpoint freshness or monotonicity.
7. **Operator/approver identities:** authorize administrative ceremonies and recovery approvals; they must not be silently interchangeable with workload identities.

Every key record must bind a stable key ID, public-key fingerprint, algorithm identifier, purpose, issuer/authority, scope, activation and retirement state, validity interval, trust-root version, and predecessor/successor relationship. Algorithm and purpose confusion must be rejected.

## 3. Bootstrap ceremony

Before a witness can be trusted, the system owner must approve and record a bootstrap ceremony with:

- documented identity of the witness service and its administrative boundary;
- independently authenticated trust-root fingerprint and version;
- documented custody and recovery authorities for the root;
- a separately verified out-of-band confirmation channel;
- at least two-person approval for root creation/activation and recovery;
- canonical, signed ceremony manifest containing exact scope, key IDs, algorithms, fingerprints, validity, approvers, timestamp evidence and evidence references;
- immutable audit record distributed to a separately administered evidence domain;
- explicit initial monotonic checkpoint and fencing-epoch values, with proof that the lineage is new and not reused;
- a tested procedure for rejecting unknown, duplicate, substituted, expired or revoked keys.

The witness must not be allowed to declare its own initial trust. A fresh empty database, restored snapshot, newly created endpoint or successful TLS handshake is not sufficient bootstrap evidence.

If the trust-root fingerprint or ceremony evidence cannot be verified, all witness-dependent operations remain HOLD.

## 4. Request and response authentication

Every compare-and-advance request must be authenticated and domain-separated. It must bind at least:

- protocol and message version;
- intended witness identity and audience;
- caller principal and authorized role;
- exact issuer/key lineage and operation type;
- expected prior checkpoint ID, sequence and hash;
- proposed checkpoint tuple and canonical digest;
- stable transition/idempotency ID;
- request creation/expiry constraints where time is used;
- trust-root/key version and algorithm identifier.

Every response must bind at least:

- witness identity and audience;
- exact request digest and transition ID;
- decision and explicit committed/unresolved state;
- resulting checkpoint tuple, predecessor and hash;
- consensus term and witness/fencing epoch where applicable;
- response ID and anti-replay nonce/sequence;
- signing-key ID, algorithm and trust-root version.

A valid signature alone does not establish freshness, linearizability, quorum commitment, or rollback resistance. The verifier must also check scope, audience, predecessor, operation binding, key status, trust-root version, anti-replay state and the witness's independently anchored monotonic floor.

Unknown response, timeout, duplicate response, stale response, mismatched request digest or uncertain commit status means HOLD and reconciliation by the same transition ID. Never retry an uncertain operation with a new ID.

## 4A. Canonical message and digest contract

The protocol must define one versioned canonicalization profile before any signature or request digest is computed. The profile is a security-critical wire contract, not a serializer convenience.

Minimum requirements:

- Use a reviewed, deterministic canonical encoding with a named version and test vectors. A candidate such as JSON Canonicalization Scheme (RFC 8785) may be evaluated, but adoption requires review of its number, Unicode and interoperability constraints; do not silently assume ordinary JSON.stringify output is canonical.
- Reject duplicate object member names before canonicalization. Reject unsupported values, non-finite numbers, invalid Unicode, ambiguous numeric representations, unexpected fields and unknown critical extensions.
- Define exact UTF-8 encoding, field types, required/optional semantics, array ordering, integer bounds, timestamp format and normalization rules. Do not normalize identifiers differently at different protocol layers.
- Bind a fixed protocol domain separator, message type, schema version, environment/tenant scope, intended witness audience, issuer/key lineage, transition ID, expected predecessor, proposed tuple and evidence-manifest digest into the signed bytes.
- Compute the request digest over the complete canonical request envelope, excluding only the signature field itself. The signature input must include the domain separator and the exact digest/envelope binding; no unsigned security-relevant metadata may influence processing.
- Bind response signatures to the request digest, transition ID, witness identity, response decision, committed/unresolved state, exact predecessor/result checkpoint, witness term, fencing epoch, response ID and trust-root/key version.
- Define whether a signature is over canonical envelope bytes or a fixed digest representation; never allow implementations to choose independently. The algorithm identifier and key purpose are inside the authenticated envelope and must be checked against the trusted key record.
- Keep separate test vectors for semantically equivalent encodings, altered field order, duplicate keys, Unicode edge cases, integer boundaries, omitted/null fields, cross-tenant substitution and cross-protocol replay. Equivalent valid inputs must produce identical canonical bytes; any security-relevant change must change the digest or fail parsing.

A signature over an incomplete payload, a digest computed from a different field set, or a verifier that ignores unknown critical fields is a protocol failure and must produce REJECT/HOLD. No implementation may infer canonicalization from whichever runtime JSON library happens to be installed.

## 5. Rotation protocol

Trust-root and witness signing-key rotation must be separate, explicit, monotonic transitions.

### Witness signing-key rotation

1. Authenticate the current witness and its current anchored checkpoint.
2. Prepare a signed rotation intent binding old key ID, new key ID, algorithm, public-key fingerprint, purpose, scope, activation boundary and predecessor checkpoint.
3. Obtain required independent approvals and verify the new public key through the bootstrap trust domain.
4. Publish a dual-authenticated transition: old key attests to the successor and the new key proves possession, without permitting either key to rewrite prior checkpoints.
5. Advance the independently protected trust-root/key-status floor before the new key is accepted for authoritative responses.
6. Enforce a deterministic activation boundary and reject responses signed by the retired key after that boundary.
7. Preserve old verification material only for bounded audit verification; it must never authorize new advances.
8. Record immutable evidence and test replay of old signed responses after rotation.

If the old key is unavailable or suspected compromised, do not invent a successor transition from the witness's mutable database. Use the independently approved emergency recovery ceremony and keep operations HOLD until identity and continuity are re-established.

### Trust-root rotation

Root rotation requires an independently authenticated cross-signature or equivalent out-of-band ceremony binding old root, new root, exact scope, version and activation. A root cannot authorize its own replacement. If the old root is compromised or unavailable, use a separately governed recovery authority whose independence was established before the incident. No reset, silent replacement or trust-on-first-use fallback is permitted.

No rotation may reset checkpoint sequence, key generation, revocation epoch, witness term or sink fencing epoch.

## 6. Revocation and compromise response

The design must distinguish routine retirement, suspected compromise, confirmed compromise, lost key, and unavailable trust authority.

- Revocation is monotonic and independently anchored.
- A compromised signing key cannot authorize its own revocation, replacement or backdated validity.
- Suspected compromise triggers HOLD for affected scopes while independent authority determines the last trustworthy checkpoint.
- Revoked keys are rejected for new responses immediately after the revocation transition is committed at the defined authority.
- Previously signed responses must still be checked against current revocation and monotonic floors; signature validity at creation time alone is insufficient.
- If the last trustworthy checkpoint cannot be identified, do not choose the highest database value or most recent timestamp. Remain HOLD.
- Recovery must preserve audit evidence and must not expose private key material to the application database, logs, CI output or ordinary operators.

## 7. Time and certificate validity

If key validity or signed leases depend on time, specify a trusted time authority, maximum uncertainty, skew policy, failure response and evidence. A local wall clock, caller timestamp or database timestamp is not independently trusted time.

If time is unavailable, moves backwards, jumps outside the approved bound or conflicts with signed validity, reject time-dependent authorization and HOLD. Fencing epochs remain primary for stale-coordinator exclusion; time expiry cannot replace sink-side epoch validation.

## 8. Failure and adversarial acceptance matrix

| Scenario | Required result |
|---|---|
| Unknown witness key or untrusted fingerprint | HOLD |
| Witness presents its own unbootstrapped key | HOLD |
| Wrong audience, scope, issuer or key lineage | REJECT |
| Algorithm or purpose substitution | REJECT |
| Valid signature with stale checkpoint/epoch | REJECT |
| Replay of an old signed response | REJECT |
| Same transition ID with a different digest | REJECT and alert |
| Lost response after possible commit | HOLD; reconcile same transition ID |
| Witness key revoked during request | HOLD unless exact ordering proves request committed before revocation |
| Trust-root version rollback | HOLD |
| New key lacks proof of possession or independent approval | HOLD |
| Root rotation lacks authenticated predecessor | HOLD |
| Witness database restored but external trust floor unavailable | HOLD |
| Archive manifest signed by untrusted/retired key | HOLD |
| Clock uncertainty exceeds approved bound | HOLD |
| Key custody or administrative independence cannot be evidenced | HOLD |

The future implementation must exercise these cases with independent processes and actual key material in an isolated environment. Test reports must not include secrets or private keys. Tests must record source revision, public-key fingerprints, trust-root version, request/response digests, transition IDs, checkpoint before/after, verification outcome and evidence hashes.

## 9. Minimum review evidence before implementation

Independent reviewers must receive:

1. trust-domain and administrative failure-domain diagram;
2. root custody, recovery and two-person approval procedure;
3. exact cryptographic algorithm and protocol version proposal, with rationale and migration path;
4. authenticated request/response message schemas and canonicalization rules;
5. key lifecycle state machine and rotation/revocation ordering;
6. anti-replay and idempotency semantics;
7. trusted-time source and uncertainty policy;
8. audit/evidence retention and privacy controls;
9. incident and compromised-root recovery runbook;
10. threat-model review against witness rollback, quorum loss, split brain and stale response replay.

Unanswered questions are blockers. Vendor selection or implementation must not be used to conceal unresolved authority and custody decisions.

## 10. Release gate

This document is a review contract only. G1 remains HOLD until the trust root, key custody, authenticated protocol, independently anchored monotonic state, complete archive, sink-side fencing, real fault-injection evidence and independent security review are implemented and verified. No merge or deployment is authorized by this document.
