# ILS-AES G1-B1 Authenticated IPC, Channel Binding and Replay Protection

Status: DESIGN ONLY — NO CHANNEL, CERTIFICATE, CREDENTIAL OR SERVICE PROVISIONED
Related:
- g1-b1-authenticated-adapter-boundary-design.md
- g1-b1-trust-root-key-custody-and-rotation-threat-model.md
- g1-b1-adapter-identity-and-workload-attestation-threat-model.md

## 1. Objective

Ensure that evaluator inputs arrive from the intended authenticated adapter over a channel bound to the exact peer identities, environment, audience, request and attestation. Prevent message injection, modification, replay, cross-environment forwarding, proxy identity confusion, stale session reuse and ambiguous reconnect behavior.

Channel authentication is necessary but not sufficient. The evaluator must still validate the attestation, canonical task/policy digests, scope, authority freshness and replay state. A secure channel does not make caller-provided claims true.

## 2. Channel trust model

The future architecture must identify:
- adapter client principal and evaluator server principal;
- identity issuer and trust-root version for each peer;
- exact tenant, environment, service audience and protocol version;
- authorized adapter build/configuration and evaluator build/configuration;
- channel establishment and re-authentication rules;
- proxy, sidecar, gateway and service-mesh termination points;
- revocation authority and maximum credential/status freshness;
- message-level authentication and anti-replay authority.

Do not treat IP allowlists, private network placement, DNS names, process IDs, container labels or forwarded headers as peer identity. They may be supplemental routing controls only.

## 3. Mutual authentication and peer authorization

A future channel must authenticate both ends. The adapter verifies the evaluator identity and audience before sending any trusted record. The evaluator verifies the adapter principal and its current authorization before accepting any attestation.

Peer authentication and peer authorization are separate:
- Authentication answers which principal controls the connection credential.
- Authorization answers whether that principal, build and configuration may send this message type to this evaluator in this environment.
- Attestation verification answers whether the message claims are authentic and correctly bound.
- Replay control answers whether the request/attestation has already been accepted.

All four checks are mandatory. Unknown, expired, revoked, wrong-purpose or wrong-audience credentials fail closed.

## 4. Channel binding

The adapter attestation must be bound to the authenticated channel/session using a protocol-defined exporter or equivalent cryptographic channel-binding value where supported by the selected protocol. The exact method must be specified after protocol selection; do not invent an ad-hoc hash of public connection fields.

Bind at minimum:
- adapter principal and evaluator principal;
- tenant and environment;
- protocol and attestation schema versions;
- channel/session binding identifier;
- request ID and attestation ID;
- task and policy digests;
- exact operation/resource scope;
- adapter and evaluator build/configuration identities;
- trust-root and revocation generations;
- issued-at and expiry.

The evaluator must reject an attestation presented on a different channel, to a different evaluator, tenant or environment, or with changed request/task/policy bindings.

If a proxy terminates the channel, the architecture must establish how original peer identity and channel binding are delegated securely. A forwarded identity header is untrusted unless it is authenticated by a specifically trusted proxy, bound to the upstream session, protected against replay and stripped from all untrusted ingress paths. Prefer end-to-end peer authentication when feasible.

## 5. Message framing and parser boundary

The channel protocol must define a strict versioned message format with:
- bounded frame and total request sizes;
- explicit content type and schema version;
- strict UTF-8 and duplicate-key rejection if JSON is selected;
- canonical representation and digest rules;
- one request per message or explicit framing with unambiguous boundaries;
- rejection of trailing bytes, concatenated messages, unknown critical fields and unsupported versions;
- bounded nesting, array sizes, string lengths and parser work;
- no implicit type coercion or permissive fallback parsing.

The exact byte sequence that is authenticated must be the same byte-derived representation that is validated, canonicalized and evaluated. Never authenticate one representation and evaluate a separately mutable object.

## 6. Replay and idempotency protocol

Every request has a cryptographically unpredictable or authority-issued request identity, a unique attestation ID, and an immutable request digest. The replay authority scopes uniqueness by issuer/tenant and protocol purpose.

Required semantics:
- first valid request atomically reserves/consumes its replay identity before evaluator acceptance;
- exact retry after a lost response returns or reconciles the same outcome, not a second acceptance or operation;
- same request identity with changed bytes/digest is rejected as a conflict;
- concurrent duplicate requests across different evaluator instances have at most one acceptance;
- replay state survives process restart and failover;
- stale backups cannot lower the replay high-water mark;
- unknown reservation/consume outcome causes HOLD until authoritative reconciliation;
- replay retention covers maximum credential/attestation lifetime, retry window, backup restore horizon and any delayed message window. If the replay horizon cannot be bounded, retain a compact tombstone for the required longer period.

A process-local cache, random nonce without durable consumption, timestamp-only check, TCP connection identity or in-memory mutex is not a global replay defence.

## 7. Ordering, revocation and connection lifecycle

Define a linearizable ordering for peer revocation, attestation acceptance and any future action commit. A handshake that completed before revocation must not keep the peer authorized indefinitely.

- New requests re-check current peer/key/workload status within the approved freshness bound.
- Revocation invalidates sessions/tokens according to a documented policy and prevents new attestation acceptance.
- In-flight requests are either ordered before revocation and fully validated under explicit rules, or rejected; ambiguous ordering means HOLD.
- Reconnect obtains fresh peer identity and channel binding. Old session IDs and cached credentials cannot be transplanted.
- Failover evaluator instances use the same durable replay authority and trust-generation floor.
- Clock uncertainty, status authority outage or replay store outage beyond approved bounds causes HOLD.
- No fallback to unauthenticated local IPC or weaker transport is allowed.

## 8. Proxy and service-mesh threat cases

If a proxy or service mesh is selected, independently review:
- which component terminates mutual authentication;
- how workload identity is propagated and cryptographically protected;
- whether the proxy can forge or substitute source principal, audience or environment;
- how upstream and downstream channel bindings are related;
- whether headers are stripped at every untrusted ingress;
- how proxy compromise, stale sidecar credentials and control-plane partition behave;
- whether authorization is repeated at evaluator ingress rather than assumed from network topology.

A proxy assertion must be a signed/authenticated delegation with exact scope and freshness, not a plain header. If original peer identity cannot be established, reject.

## 9. Failure and attack matrix

| ID | Attack / failure | Required outcome |
|---|---|---|
| IPC-01 | Unauthenticated client connects | Reject |
| IPC-02 | Fake adapter principal | Reject |
| IPC-03 | Adapter connects to wrong evaluator/audience | Reject |
| IPC-04 | Evaluator presents wrong identity | Adapter aborts before sending |
| IPC-05 | Cross-tenant/environment forwarding | Reject |
| IPC-06 | Attestation copied to another TLS/session channel | Reject |
| IPC-07 | Message bytes modified in transit | Authentication failure |
| IPC-08 | Duplicate or replayed request | Same outcome or reject; never second acceptance |
| IPC-09 | Concurrent replay to two evaluator replicas | At most one global acceptance |
| IPC-10 | Same request ID with changed digest | Conflict / reject |
| IPC-11 | Replay after evaluator restart | Reject/reconcile from durable state |
| IPC-12 | Replay after stale backup restore | HOLD; replay floor cannot decrease |
| IPC-13 | Expired/revoked peer credential | Reject |
| IPC-14 | Stale revocation cache | HOLD after freshness bound |
| IPC-15 | Proxy forges forwarded identity | Reject |
| IPC-16 | Sidecar credential is stale or revoked | HOLD |
| IPC-17 | Truncated/concatenated/oversized frame | Reject within bounded resources |
| IPC-18 | Duplicate JSON keys or invalid UTF-8 | Reject |
| IPC-19 | Unknown critical field or protocol downgrade | Reject |
| IPC-20 | Channel reconnect reuses old binding | Reject |
| IPC-21 | Replay authority unavailable | HOLD |
| IPC-22 | Clock unavailable or uncertain | HOLD |
| IPC-23 | Revocation races message acceptance | Defined linearization or HOLD |
| IPC-24 | Audit record unavailable | No acceptance |
| IPC-25 | Evaluator failover loses replay state | No service until reconciled |
| IPC-26 | TLS termination hides original peer | Reject unless authenticated delegation proves it |

## 10. Required implementation evidence

B1 closure requires tests against the selected real channel and replay authority, with at least two independent evaluator processes:

1. Mutual authentication positive and negative tests for both peers.
2. Channel-binding mismatch, cross-audience, cross-tenant and cross-environment tests.
3. Message tamper, truncation, concatenation, parser differential and resource-exhaustion tests.
4. Concurrent replay and changed-payload conflict tests across instances.
5. Restart, failover and stale-backup replay-floor tests.
6. Credential/key/workload revocation and stale-cache partition tests.
7. Proxy/sidecar identity delegation and spoofing tests if such components exist.
8. Lost-response reconciliation proving no second acceptance.
9. Audit outage and replay-store outage tests proving fail-closed behavior.
10. Exact source/build/configuration/trust generation, test traces and independent reproduction.

API response assertions alone are insufficient. Evidence must include authoritative replay records, channel peer identities, attestation digest, accepted/rejected event, and proof that rejected cases issued no lease and caused no downstream operation.

## 11. Open architecture decisions

Independent review must select and justify:
- IPC/transport protocol and channel-binding mechanism;
- peer identity authority and mutual authentication profile;
- direct end-to-end channel versus authenticated proxy delegation;
- message serialization/canonicalization profile;
- durable replay/idempotency authority and retention;
- credential and revocation freshness bounds;
- reconnect, failover and recovery semantics;
- audit and incident response.

No transport, protocol or vendor is selected by this document. Do not implement guessed defaults.

## 12. Explicit non-actions and disposition

No IPC endpoint, network route, certificate, credential, proxy, service mesh, replay database, service, permission or runtime integration is created. No TEST/Production resource or existing ILS working chain is changed.

G1-B1 remains **OPEN / HOLD**. This design is not evidence that a channel or replay defence is implemented.
