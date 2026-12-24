# ILS-AES G1-B1 Trust-Root, Key Custody and Rotation Threat Model

Status: DESIGN ONLY — NO KEY, TRUST ROOT, CREDENTIAL OR SERVICE PROVISIONED
Related: g1-b1-authenticated-adapter-boundary-design.md
Scope: adapter attestation issuer trust, bootstrap, signing-key custody, rotation, revocation and recovery.

## 1. Objective and non-claims

A signature is useful only if the verifier can establish who controlled the signing key, what that key was authorized to attest, whether it was valid at the relevant time, and whether its status has been rolled back or revoked.

This document does not select a provider, HSM/KMS, algorithm, deployment, quorum system or root-of-trust model. It does not create keys or authorize runtime use. G1-B1 remains OPEN / HOLD.

## 2. Trust hierarchy and separation of duties

A future design must document a verifiable chain:

1. **Offline or separately protected root authority:** authorizes adapter-attestation issuer keys and trust metadata. Its compromise/recovery process is independent of the adapter workload.
2. **Adapter issuer key:** signs narrowly scoped, short-lived attestations for a specific adapter identity, build/configuration and evaluator audience. It cannot sign policy bundles, human approvals, witness checkpoints or unrelated tokens.
3. **Evaluator trust configuration:** pins an authenticated trust-root version and permitted issuer/key purposes. It must not fetch arbitrary keys from an attestation-controlled URL or accept a key embedded by the caller.
4. **Status/revocation authority:** provides current key status and a monotonic generation or independently verifiable bounded snapshot. A stale status is not equivalent to active.
5. **Audit/recovery authority:** records issuance, activation, rotation, revocation, compromise and recovery events in tamper-evident form under separately controlled access.

Root, adapter signing, policy signing, human approval, witness and TLS/channel keys must be distinct purposes with separate authorization and rotation. Shared infrastructure does not imply shared key material or shared administrators.

## 3. Bootstrap: establish initial trust without circularity

The bootstrap procedure must answer:

- Who is authorized to create and approve the initial root trust metadata?
- How is the root public key or trust configuration delivered to the evaluator through a channel independent of the adapter being authenticated?
- How are fingerprints, key IDs, algorithm identifiers, purpose constraints and validity intervals independently verified?
- How are two-person approval and separation of duties enforced for root activation and recovery?
- How is the initial trust configuration version pinned into a reproducible evaluator build?
- How does the evaluator reject downgrade to an older trust configuration?
- How can a new evaluator image be shown to contain the intended trust root, without trusting a value asserted by the adapter?
- What happens when bootstrap evidence is incomplete or administrators disagree?

**Required invariant:** the adapter cannot establish its own trust by presenting a self-selected public key, certificate, key URL, fingerprint or trust-root version. Initial trust must be anchored outside the adapter's mutable runtime and independently verified.

Missing provenance, fingerprint mismatch, uncertain approver identity, unverified delivery or rollback ambiguity means no attestation is accepted.

## 4. Adapter signing-key custody

The selected custody design must specify:

- whether private keys are non-exportable and what boundary protects them;
- which workload identity may invoke signing, with exact audience and attestation claims;
- how build identity and deployment identity are authenticated before signing is enabled;
- whether signing occurs inside a protected key service or isolated signer process;
- how key-use policy limits message type, schema, environment, TTL, rate and scope;
- how signing requests are authorized, rate-limited and audited;
- how administrators, operators, developers and workloads are separated;
- how backups, replicas, disaster recovery and break-glass access are controlled;
- how signing is disabled when workload integrity, identity, time, revocation or audit is unavailable.

The model, repository, evaluator, CI job and ordinary application process must never receive private key bytes. A key identifier or signing API is not proof that the caller is authorized to use it.

A signer must reject arbitrary bytes unless they conform to the exact versioned attestation schema and issuer policy. It must not act as a generic signing oracle.

## 5. Key-purpose and claim restrictions

Each issuer key record must bind immutable key ID, issuer identity, allowed algorithm/profile, explicit purpose adapter-attestation only, permitted environment and evaluator audience, permitted adapter build/configuration identities, activation and expiry, status and monotonic status generation, maximum attestation TTL, claim profile and trust-root version.

Reject unknown algorithms, algorithm substitution, cross-purpose use, cross-environment use, issuer confusion, audience confusion and unrecognized critical claims. Never negotiate algorithms based on untrusted envelope content.

A key valid for TEST must not be accepted for Production. Production is outside this prototype and remains HOLD regardless of signature validity.

## 6. Rotation protocol

Rotation must be authenticated, monotonic and auditable. It must not reset policy sequence, witness checkpoint, revocation generation, replay floor or coordinator fencing epoch.

1. Create a new key under the approved custody boundary; do not export or copy old private material.
2. Independently approve new key ID, purpose, issuer, audience, environment, algorithm and validity.
3. Publish authenticated trust metadata with a strictly increasing trust configuration generation.
4. Verify new-key possession and signing constraints using a controlled challenge that cannot mint production authorization.
5. Pin the new trust configuration in the evaluator and verify deployment/build evidence.
6. Define a bounded overlap period, if any, with explicit per-key expiry and no ambiguous dual authority.
7. Stop issuing with the old key, revoke it at the authoritative status service and advance status generation.
8. Prove all evaluators have the new trust configuration and reject old-key signatures after revocation.
9. Retain public verification metadata and audit history for historical verification without treating a revoked key as currently authorized.
10. Reconcile caches, replicas and restored instances before re-enabling acceptance.

If overlap semantics, status freshness or evaluator convergence cannot be proven, stop attestation acceptance and HOLD. Never extend old-key validity merely to avoid downtime.

## 7. Revocation and compromise response

Treat suspected private-key exposure, signer compromise, unauthorized signing, trust-root compromise, workload identity compromise, unexplained signature volume or audit discontinuity as a security incident.

- Disable affected signing capability and publish revocation through the authoritative status path.
- Advance a monotonic key-status/trust generation protected against rollback.
- Evaluators reject the compromised key even if its signature is cryptographically valid.
- If current revocation status cannot be established, HOLD; do not use stale ACTIVE status beyond a documented bound.
- Invalidate outstanding attestations as required by incident scope. Uncertainty defaults to invalidating all attestations from the affected key.
- Reissue only after independent incident review, new key activation and evaluator trust convergence.
- Preserve forensic logs and public verification metadata; do not retain or expose private key material.
- Never restore a compromised key from backup or silently roll back status generation.

Historical signature validity and current authorization are distinct. A signature may verify mathematically while the key is no longer permitted to authorize new work.

## 8. Anti-rollback and recovery

Trust metadata and key status are security state. They must be protected from stale backup restore, replica lag, administrative rollback and replay.

A future implementation must provide a monotonic trust configuration generation, monotonic key-status/revocation generation, independently protected high-water mark or equivalent anti-rollback mechanism, authenticated version-bound trust metadata, evaluator startup checks against the authoritative current floor, and recovery procedures requiring independent evidence and approval.

If a restored evaluator or registry is behind the protected floor, it must not accept attestations until reconciled. If continuity cannot be proven, remain HOLD. A database backup or adapter-provided version number is not an anti-rollback anchor.

## 9. Threat and failure matrix

| Threat / failure | Required control | Fail-closed outcome |
|---|---|---|
| Adapter supplies its own public key | Independent pinned bootstrap | Reject issuer |
| Root fingerprint substituted | Out-of-band independent verification | HOLD |
| Old trust bundle replayed | Monotonic trust generation | HOLD |
| Wrong-purpose key signs adapter claims | Purpose-bound key policy | Reject |
| TEST key used for Production | Environment-bound issuer policy | HOLD |
| Signing oracle abused by model | Authenticated workload and strict claim schema | Deny signing |
| Private key export or backup leak | Protected custody and audited recovery | Revoke / HOLD |
| Workload identity stolen | Workload attestation and signer-side authorization | Disable issuer |
| Revocation service unavailable | Bounded authenticated status only | HOLD after freshness limit |
| Stale replica says ACTIVE | Monotonic generation and authoritative reads | HOLD |
| Rotation overlap ambiguity | Explicit bounded transition | HOLD |
| Old key used after revocation | Status generation checked by verifier | Reject |
| Clock uncertainty during validity check | Trusted time with bounded uncertainty | HOLD |
| Audit service unavailable | Fail-closed issuance and status change | No signing/acceptance |
| Root compromise | Independent emergency root recovery | Global HOLD |
| Backup restore lowers key status | Independent anti-rollback floor | HOLD |
| Algorithm downgrade/substitution | Pinned algorithm profile | Reject |
| Cross-tenant or audience confusion | Exact issuer/audience/tenant binding | Reject |

## 10. Independent review questions

1. What external fact anchors the evaluator's initial trust?
2. Can the adapter or signer alter the trust configuration it relies on?
3. Who can authorize root, issuer and revocation changes, and are duties separated?
4. Can a workload ask the signer to sign arbitrary claims or bytes?
5. How is workload identity bound to a specific approved build?
6. How quickly do revocation changes reach every verifier, and what happens during partition?
7. Can any backup, restore, stale replica or emergency procedure lower a trust or revocation generation?
8. How is rotation completed without accepting both keys indefinitely?
9. What is the compromise blast radius and emergency stop procedure?
10. What evidence proves the key never left its custody boundary?
11. How are historical signatures verified without re-authorizing revoked keys?
12. Which failures force global HOLD versus scoped HOLD, and how is scope proven?

Any unanswered question blocks B1 closure.

## 11. B1 closure evidence

Required evidence against the selected real implementation:

- approved architecture and trust-domain diagram;
- independently verified bootstrap ceremony and trust fingerprints;
- key custody configuration and access-control review;
- signer authorization tests proving no arbitrary signing;
- key-purpose, audience, environment and build-binding tests;
- rotation and revocation tests across multiple independent verifiers;
- stale-cache, partition, clock uncertainty and backup-restore tests;
- root/issuer compromise tabletop and recovery exercise;
- immutable audit evidence and independent reproduction;
- exact source, configuration and trust-generation identifiers.

A design review or local cryptographic unit test alone cannot close B1.

## 12. Explicit non-actions and current disposition

No vendor, cryptographic algorithm, HSM/KMS, root model, deployment, key or trust registry is selected or provisioned. No service, credential, migration, permission, TEST/Production change or runtime integration is created.

G1-B1 remains **OPEN / HOLD**. All trust-root and custody choices require independent architecture review and separate authorization.
