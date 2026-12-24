# G1-B1 Canonical Attestation Schema and Cryptographic Verification

Status: DESIGN ONLY — NO SCHEMA IMPLEMENTATION, ALGORITHM OR KEY PROVISIONED

Related design documents:
- g1-b1-authenticated-adapter-boundary-design.md
- g1-b1-trust-root-key-custody-and-rotation-threat-model.md
- g1-b1-adapter-identity-and-workload-attestation-threat-model.md
- g1-b1-authenticated-ipc-channel-binding-and-replay-protection.md

## 1. Security objective and scope

Define how a future evaluator validates an adapter attestation as a cryptographically authenticated, canonical, fresh, correctly scoped statement. Prevent parser differentials, ambiguous encodings, duplicate claims, signature confusion, algorithm downgrade, key substitution, cross-protocol/cross-environment reuse, stale policy claims and claim smuggling.

A valid signature proves only that a holder of a particular signing key authenticated particular bytes. It does not by itself prove that the key is authorized, the adapter is honest, the claims are true, the build is approved, the runtime is uncompromised or the requested operation is safe. Those checks remain separate and mandatory.

This document selects no encoding, signature algorithm, library, key store or identity provider.

## 2. Trust and validation layers

The evaluator must perform these logically distinct checks, in order or in an equivalent dependency-safe sequence:

1. Bounded transport framing and strict parse.
2. Schema version and canonicalization profile allowlist.
3. Exact canonical byte reconstruction and digest verification.
4. Signature verification over the protocol-defined signed bytes.
5. Key lookup from an independently trusted registry, never from an untrusted embedded key alone.
6. Key purpose, issuer, audience, environment, workload and build authorization.
7. Claim schema, type, cardinality, cross-field and semantic validation.
8. Freshness, revocation, trust-generation and anti-rollback checks.
9. Channel binding, request binding and durable replay consumption.
10. Policy evaluation and later commit-time revalidation.

Failure, ambiguity, unsupported critical extension or unavailable authoritative dependency results in REJECT or HOLD according to the failure class. No permissive fallback.

## 3. Attestation envelope model

The future envelope must be a strict versioned structure with an explicitly defined protected header, claims payload and signature representation. The exact wire format remains an architecture decision.

Required protected metadata (conceptual fields, not a selected wire schema):
- protocol identifier and protocol version;
- schema identifier and immutable schema digest;
- canonicalization profile identifier and version;
- signature algorithm identifier from a strict allowlist;
- key identifier and key-purpose identifier;
- issuer and intended evaluator audience;
- tenant and environment;
- issued-at, not-before (if needed), expiry and bounded clock policy;
- unique attestation ID and request ID;
- adapter principal, workload generation, build digest and config digest;
- evaluator principal/build identity where mutual binding requires it;
- task digest, policy digest, resource and operation scope;
- channel-binding digest;
- trust-root and revocation generations;
- critical-extension list.

No field may be silently optional when its absence weakens identity, scope, freshness or replay protection. Optionality must be explicit in a versioned schema with safe semantics.

## 4. Canonicalization and signed-byte rules

Canonicalization must be deterministic and unambiguous. The chosen profile must specify:
- character encoding and invalid-sequence handling;
- object member ordering and duplicate-member rejection;
- number representation, precision and negative-zero handling;
- string escaping, Unicode normalization policy and treatment of unpaired surrogates;
- treatment of null, absent and default-valued fields;
- array ordering semantics;
- binary value encoding;
- exact protected-header/payload serialization;
- domain separation and exact signature input construction.

The verifier must not parse permissively, normalize differently and then verify a signature over a different representation. The signed byte sequence and the evaluated claim object must have a single unambiguous derivation.

Reject duplicate keys even if the parser keeps first or last occurrence. Reject non-finite numbers, overflow, underflow where semantics change, invalid Unicode, unknown critical fields, ambiguous encodings and values outside schema bounds.

Do not assume generic JSON.stringify output is a cross-language canonicalization standard. Do not perform undocumented Unicode normalization or numeric coercion.

## 5. Signature and key verification

The verifier must:
- select algorithms only from a locally configured allowlist bound to protocol version and key purpose;
- reject algorithm identifiers such as "none", unknown algorithms, deprecated algorithms and algorithm/key-type mismatch;
- reject key identifiers not found in the trusted registry;
- ignore/reject embedded public keys or certificates as trust anchors unless independently validated to an authorized root;
- validate issuer, key status, purpose, audience, environment and validity interval;
- enforce exact signature length/encoding and reject malleable or non-canonical signature encodings where applicable;
- apply domain separation so signatures from another protocol, message type or purpose cannot be reused;
- avoid algorithm negotiation controlled solely by the message sender;
- prevent a signing endpoint from becoming a generic signing oracle.

Key rotation must be monotonic and linked to the approved trust-root generation. Old keys may be accepted only within a deliberately bounded overlap and only for claims issued within their authorized interval. Revoked or compromised keys must not be resurrected by stale caches or backup restore.

## 6. Claim validation and semantic consistency

Every claim must be validated for exact type, format, length, range, cardinality and allowed values. Unknown non-critical fields may be ignored only if the schema explicitly permits this and they cannot influence policy. Unknown critical fields always reject.

Cross-field invariants include:
- issuer must match the authorized key record;
- key purpose must match attestation type;
- audience must equal the exact evaluator service;
- tenant/environment must match authenticated channel context;
- adapter principal/workload generation must match workload identity evidence;
- build/config digests must match independently approved provenance;
- task digest must match the evaluator's independently derived canonical task;
- policy digest/version must match the active approved policy lineage;
- operation/resource scope must be no broader than the authenticated task authorization;
- issue/expiry times must satisfy freshness and maximum lifetime;
- channel-binding digest must match the live authenticated channel;
- nonce/request/attestation IDs must satisfy durable replay state;
- trust and revocation generations must not be below the evaluator's accepted high-water marks.

A validly signed but internally contradictory envelope is invalid. Do not resolve conflicts by choosing whichever field is more permissive.

## 7. Time, freshness and anti-rollback

Use an authoritative time source with a documented maximum uncertainty. Define maximum attestation lifetime, future clock skew, revocation-status age and build/workload evidence age. A timestamp is not a substitute for a unique replay identity.

If time uncertainty exceeds the approved bound, status cannot be refreshed, or a required generation cannot be reconciled, HOLD. Do not extend expiry during retries.

The evaluator must persist monotonic trust-root, key-status, workload-generation, schema and policy high-water marks. Restoring an older snapshot must not lower these marks. Recovery requires authenticated reconciliation with the authoritative source before accepting requests.

## 8. Schema evolution and downgrade resistance

- Every schema version has an immutable digest and explicitly defined semantics.
- Evaluator configuration lists supported versions and minimum acceptable version.
- Sender cannot choose a weaker legacy profile by negotiation.
- Unknown critical extension, duplicate version declaration or version/schema-digest mismatch rejects.
- New fields cannot change the meaning of old fields without a new version.
- Deprecation and retirement are monotonic and auditable.
- Cross-version translation is prohibited at the trust boundary unless separately specified, proven lossless for security semantics and independently reviewed.

## 9. Parser and resource-exhaustion controls

Before expensive cryptographic work, enforce bounded message size, nesting depth, field count, string/binary lengths and parser CPU/memory budgets. Bound certificate-chain depth and key lookup work if those are part of the selected profile.

Reject truncated messages, trailing bytes, concatenated envelopes, duplicate headers, invalid encoding and ambiguous framing. Do not log raw sensitive payloads on parse or signature failure. Rate-limit unauthenticated parsing without creating a bypass path for authenticated peers.

## 10. Threat and failure matrix

| ID | Threat / failure | Required outcome |
|---|---|---|
| ATT-01 | Duplicate JSON/object keys | Reject |
| ATT-02 | Different parser interpretations | Reject; canonical bytes mismatch |
| ATT-03 | Invalid UTF-8 or ambiguous Unicode | Reject |
| ATT-04 | Numeric overflow or non-finite number | Reject |
| ATT-05 | Absent versus null ambiguity | Reject unless schema defines distinction |
| ATT-06 | Unknown critical claim | Reject |
| ATT-07 | Unknown schema version/digest | Reject |
| ATT-08 | Schema downgrade request | Reject |
| ATT-09 | Algorithm "none" or unapproved algorithm | Reject |
| ATT-10 | Algorithm/key-type confusion | Reject |
| ATT-11 | Signature over alternate serialization | Reject |
| ATT-12 | Untrusted embedded key substitution | Reject |
| ATT-13 | Wrong key purpose/issuer | Reject |
| ATT-14 | Wrong evaluator audience | Reject |
| ATT-15 | Cross-tenant/environment claim | Reject |
| ATT-16 | Expired or future-dated attestation | Reject |
| ATT-17 | Stale/revoked key status | Reject or HOLD if authority unavailable |
| ATT-18 | Stale workload/build evidence | HOLD |
| ATT-19 | Task/policy digest mismatch | Reject |
| ATT-20 | Resource/operation scope widening | Reject |
| ATT-21 | Channel-binding mismatch | Reject |
| ATT-22 | Replay ID reuse | Reconcile exact retry or reject |
| ATT-23 | Stale trust-generation after restore | HOLD |
| ATT-24 | Oversized/deeply nested payload | Reject within bounded resources |
| ATT-25 | Signature malleability/non-canonical encoding | Reject |
| ATT-26 | Signing service asked to sign arbitrary claims | Deny and audit |
| ATT-27 | Conflicting duplicate claim across header/payload | Reject |
| ATT-28 | Required trust/status authority unavailable | HOLD |
| ATT-29 | Unsupported extension changes interpretation | Reject |
| ATT-30 | Valid signature but false/unproven semantic claim | Reject/HOLD pending independent evidence |

## 11. Required test and evidence plan

A future implementation must provide:
1. Cross-language canonicalization test vectors with exact bytes and digests.
2. Positive/negative signature vectors for each approved algorithm/key type.
3. Duplicate-key, Unicode, numeric, null/absent and parser differential fuzz tests.
4. Algorithm confusion, downgrade, key substitution and wrong-purpose tests.
5. Wrong issuer/audience/tenant/environment/channel-binding tests.
6. Claim cross-field invariant and scope-widening tests.
7. Key rotation, revocation, stale cache and rollback tests across independent evaluator processes.
8. Schema upgrade/downgrade and unknown critical extension tests.
9. Resource-bound tests for malformed/oversized/deep inputs.
10. Signing-oracle abuse and signer authorization tests.
11. Durable replay tests linked to exact attestation bytes.
12. Independent reproduction with exact source, build, schema digest, trust generation and test artifact IDs.

Evidence must preserve exact canonical bytes or privacy-safe test vectors, digest, signature verification result, resolved trusted key record, schema digest, claim validation outcomes and replay record. Negative cases must prove no lease or downstream operation was issued.

## 12. Unresolved decisions

Independent architecture review must choose and justify:
- serialization and canonicalization standard;
- signature algorithm and key type;
- signature container and certificate/registry profile;
- trust-root and key discovery/rotation mechanism;
- exact claim schema and versioning authority;
- time and revocation status authority;
- cross-language conformance suite;
- privacy-safe audit evidence and retention.

No defaults should be inferred from this document. If a platform cannot meet a required property, reduce the assurance claim or keep B1 blocked.

## 13. Explicit non-actions and disposition

No schema code, cryptographic library, algorithm, key, certificate, trust registry, service, credential, database, migration, permission or runtime integration is created. No TEST/Production resource or existing ILS working chain is changed.

G1-B1 remains **OPEN / HOLD**. This specification is not evidence of implemented cryptographic verification.
