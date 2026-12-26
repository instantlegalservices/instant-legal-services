# ILS-AES G1-B1 Adapter Identity and Workload Attestation Threat Model

Status: DESIGN ONLY — NO WORKLOAD IDENTITY, ATTESTATION SERVICE OR CREDENTIAL PROVISIONED
Related:
- g1-b1-authenticated-adapter-boundary-design.md
- g1-b1-trust-root-key-custody-and-rotation-threat-model.md
Scope: prove that an adapter attestation was issued by the intended, authorized adapter workload running an approved build/configuration.

## 1. Security objective and limits

The evaluator must establish more than possession of a valid signing key. It must establish that the signer is the intended adapter workload, that the workload is running an approved and measured build/configuration, that the workload identity is authorized for the exact evaluator audience and environment, and that the attestation claims were derived from authoritative inputs.

A valid workload identity does not prove that task facts are true. A valid build measurement does not prove that runtime state is uncompromised. A valid adapter signature does not prove the signer followed its validation contract. These claims require separate controls and must not be collapsed into one boolean such as trusted=true.

This is a design-only threat model. No cloud workload identity, SPIFFE/SPIRE, TPM, TEE, confidential-computing service, certificate authority, token issuer or deployment model is selected. No runtime trust is granted.

## 2. Identity claims and evidence classes

A future attestation should distinguish these claim classes:

| Claim | Evidence required | What it does not prove |
|---|---|---|
| Workload principal | Authenticated workload identity from selected identity authority | Build integrity or correctness |
| Workload instance | Unique instance identity and lifecycle/generation | That instance is uncompromised |
| Adapter build | Immutable artifact/build digest and approved provenance | Runtime memory integrity |
| Deployment configuration | Signed/approved configuration digest and environment binding | Correctness of external authorities |
| Runtime measurement | Platform measurement/attestation where selected and justified | Absence of all runtime compromise |
| Issuer authorization | Trust policy binding principal, build, audience, environment and purpose | Truth of arbitrary claims |
| Channel peer | Mutual authentication and channel binding | Authorization for every requested operation |

Do not treat display names, email strings, process IDs, container labels, hostnames, IP addresses, environment variables, repository branch names or caller-supplied certificate subjects as workload identity proof.

## 3. Workload identity lifecycle

The architecture must define a lifecycle with explicit state and monotonic generation:

- PROVISIONING: identity requested but not authorized to attest.
- ACTIVE: identity verified and mapped to an approved workload/build/environment scope.
- SUSPENDED: temporary loss of required assurance or control-plane health; no new attestations.
- REVOKED: identity is no longer authorized; prior unexpired attestations are handled according to explicit revocation policy.
- RETIRED: workload identity permanently closed; identifier cannot be silently reused.

The authority must bind identity to issuer, tenant, workload class, environment, approved adapter build/configuration, evaluator audience, validity and generation. Reusing an identity identifier for a different workload, tenant or environment must be rejected.

A restarted or replaced instance must obtain fresh identity evidence and a new instance generation. Persisted local identity files or cached tokens cannot by themselves re-establish ACTIVE status after restore.

## 4. Build and deployment provenance

Before an adapter workload may attest, an independent verifier must establish:

1. The artifact digest is immutable and matches the reviewed source/build output.
2. Build provenance identifies the source repository, exact commit, build workflow and builder identity.
3. Required tests and policy checks are tied to that exact artifact digest, not merely to a branch name or mutable tag.
4. Deployment configuration is approved, versioned and separately hashed.
5. Runtime workload identity is bound to that artifact and configuration.
6. The environment and evaluator audience are exact and cannot be widened by workload-supplied claims.

A green CI result for a different commit, a mutable container tag, a branch name, or a manually copied build number is insufficient. If artifact provenance is missing, ambiguous or inconsistent, the workload must not receive attestation-signing authority.

## 5. Runtime measurement and platform attestation

If platform measurement (TPM, TEE or equivalent) is selected, the independent review must specify exactly what is measured, who verifies it, freshness/challenge semantics, endorsement and attestation-key trust, revocation, firmware/security-version policy, migration behavior and known limitations.

The verifier must bind a fresh challenge to the exact workload identity, adapter build digest, configuration digest, environment, audience and attestation request. Replayed measurements, stale quotes, cloned instance state, untrusted endorsement chains, downgraded firmware/security versions or measurement-policy mismatch must fail closed.

Do not claim that a container image digest alone proves runtime integrity. Do not claim that a TEE/TPM automatically proves application correctness or external input provenance. If the chosen platform cannot establish the required assurance, document the residual risk and keep the corresponding trust claim out of the authorization decision.

## 6. Authenticated adapter-to-evaluator channel

The channel must provide mutual peer authentication, integrity, confidentiality where sensitive metadata requires it, replay resistance, explicit audience and channel binding. The evaluator must validate the peer identity independently of fields inside the attestation payload.

Required properties:
- evaluator accepts only the configured adapter principal and approved build/configuration scope;
- adapter authenticates the exact evaluator service identity and environment;
- channel credentials are short-lived or revocable under a documented freshness bound;
- connection/session identity is cryptographically bound to the attestation or request context;
- request IDs and attestation IDs have anti-replay semantics across reconnect and failover;
- proxy, sidecar, service-mesh or gateway termination does not erase the identity of the original caller;
- TLS termination and forwarded identity headers are trusted only when an authenticated, explicitly configured proxy boundary proves their provenance;
- network location, IP allowlists and private subnets are supplementary controls, never sole identity proof.

A successful channel handshake does not authorize a policy decision. The evaluator still validates all attestation claims and scope.

## 7. Signer authorization policy

The signing authority must enforce a policy independent of the adapter's own request. At minimum it checks:
- authenticated workload principal and instance generation;
- approved adapter build and deployment configuration;
- exact environment and evaluator audience;
- allowed attestation type/schema and claim set;
- maximum TTL and trusted-time status;
- current workload/key revocation generation;
- rate and anomaly limits;
- audit availability and policy version.

The signer must not accept caller-selected issuer, key ID, audience, environment, role, build digest or authority generation as proof. These values must be resolved or verified from the identity and deployment authorities.

If the adapter workload is authorized to sign arbitrary payloads, it becomes a signing oracle. The signer should construct or validate the attestation schema itself and sign only claims that have authenticated provenance.

## 8. Threat and failure matrix

| Threat / failure | Required detection/control | Required result |
|---|---|---|
| Fake process claims adapter name | Authenticated workload identity | Reject |
| Stolen workload token | Short TTL, audience binding, revocation, workload proof | HOLD/revoke |
| Cloned instance identity | Unique instance generation and anti-replay | Reject clone |
| Mutable image tag substituted | Immutable artifact digest | Reject |
| CI provenance from another commit | Exact source/artifact binding | Reject |
| Unapproved build/configuration | Independent deployment policy | HOLD |
| Runtime measurement replay | Fresh verifier challenge and nonce | Reject |
| Stale or downgraded platform measurement | Freshness and security-version policy | HOLD |
| Sidecar strips original identity | Authenticated proxy delegation and channel binding | Reject |
| Forwarded identity header spoofed | Trust only authenticated proxy boundary | Reject |
| Adapter signs caller-chosen claims | Signer-side schema and claim validation | Deny signing |
| Cross-environment token reuse | Exact environment/audience binding | Reject |
| Workload revoked during session | Current generation/status at defined boundary | HOLD |
| Identity authority unavailable | Bounded verified cache only, if independently approved | HOLD after bound |
| Restored instance reuses old identity | Fresh identity generation and anti-rollback | HOLD |
| Host compromise after measurement | Runtime monitoring/short TTL/commit-time checks | Residual risk; HOLD on signal |
| Clock uncertainty | Trusted time and bounded uncertainty | HOLD |
| Identity or build metadata conflict | Independent reconciliation | HOLD |
| Compromised builder | Independent provenance and release controls | Quarantine artifact |
| Audit pipeline unavailable | Fail-closed signer policy | No new attestations |

## 9. Revocation, freshness and failover

Workload identity, build authorization, runtime measurement and signing-key status have distinct lifecycles and generations. They must not be conflated.

A future design must define:
- maximum age for identity and build-provenance assertions;
- maximum age for runtime measurements and revocation status;
- whether status is checked online or via authenticated bounded snapshots;
- how session/channel credentials are invalidated after workload revocation;
- how evaluator caches and replicas learn a newer generation;
- how a failover instance proves it has not restored stale identity or trust state;
- how in-flight attestation requests are ordered against revocation.

If a revocation or freshness check is unavailable beyond the approved bound, the adapter must stop issuing and the evaluator must HOLD. A prior successful handshake must not keep an instance authorized indefinitely.

## 10. Privacy and data minimization

Attestations should expose only stable pseudonymous workload identifiers and the minimum build/configuration/environment claims needed by the evaluator. Avoid hostnames, IP addresses, operator personal data, raw platform quotes or infrastructure topology in general-purpose logs. Keep detailed measurement evidence in a separately access-controlled evidence store and reference it by digest.

Do not include customer task content or sensitive business/legal data in workload identity tokens. Retention, access, deletion and incident disclosure rules must be defined before deployment.

## 11. Required acceptance evidence

G1-B1 cannot close until an actual selected implementation demonstrates:
1. Independent workload identity issuance and evaluator-side verification.
2. Exact artifact/build/configuration-to-workload binding.
3. Mutual channel authentication and protection against spoofed forwarded identity.
4. Fresh challenge and replay rejection for platform measurements, if used.
5. Revocation propagation, stale cache and partition behavior across multiple verifier instances.
6. Instance restart, clone and stale restore rejection.
7. Signer-side rejection of arbitrary claims and wrong audience/environment/purpose.
8. Exact artifact digest, source revision, provenance, configuration, identity generation and test run IDs in reproducible evidence.
9. Independent reviewer reproduction and zero lease/operation for all negative cases.

A successful unit test of a token parser or a single-process mock does not satisfy these criteria.

## 12. Unresolved decisions

Independent architecture review must select and justify:
- workload identity authority and principal naming model;
- whether platform attestation is required and which threat it mitigates;
- build provenance authority and release approval chain;
- deployment configuration attestation;
- channel authentication and proxy delegation model;
- identity/revocation freshness bounds and recovery;
- signer authorization and audit architecture;
- privacy, retention and incident response.

Do not implement guessed defaults. If the threat model cannot be met by the chosen platform, reduce the claimed assurance or keep B1 blocked.

## 13. Explicit non-actions and disposition

No workload identity, token issuer, certificate, runtime measurement service, TEE/TPM integration, signing authority, channel, credential, deployment or permission is provisioned. No TEST/Production resource or existing ILS working chain is changed.

G1-B1 remains **OPEN / HOLD**. This document is a design artifact, not evidence of authenticated adapter identity or runtime integrity.
