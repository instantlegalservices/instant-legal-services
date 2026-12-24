# ILS-AES IPC Envelope Verifier — Synthetic Prototype

Status: EXECUTABLE SEMANTIC VERIFIER — NOT AUTHENTICATED IPC OR A TRUST ROOT

## Implemented

`ipc-envelope.cjs` accepts bounded serialized envelope, authority-fixture and channel-fixture bytes. It applies duplicate-key-safe parsing and exact schema checks, validates canonical UTC validity windows and maximum TTL, binds issuer/key/audience/environment/adapter/evaluator/session/channel-binding/task/policy/operation scope, verifies an Ed25519 signature over a domain-separated canonical payload, and rejects repeated attestation IDs within the current process. Verified outputs are opaque WeakSet-branded objects; copying their fields does not copy verification status.

The conformance tests cover valid signature verification, signature tampering, peer/session/channel/environment mismatch, issuer/key/audience mismatch, inactive/revoked authority fixture, expired/future/overlong attestation, replay and conflicting replay identity, duplicate keys, malformed frames, unknown fields, malformed scope, key type and signature encoding.

## Critical trust boundary

All three byte inputs are supplied to this function by its caller. The authority fixture is not a pinned trust root, the channel fixture does not prove a real authenticated transport, and the local replay Map is neither durable nor shared across processes. An attacker who controls those inputs can forge the apparent channel and authority context. The WeakSet brand is process-local and not transferable.

Therefore this module proves only that the verifier correctly enforces its synthetic contract when given trusted fixture inputs. It does NOT implement mutual TLS, SPIFFE/workload identity, transport channel exporters, trust-root custody, certificate/key revocation authority, durable replay consumption, cross-process concurrency, crash recovery, or a real adapter/evaluator service boundary. It MUST NOT be connected to the real evaluator as an authorization source.

## Next real-runtime dependencies

1. Select and independently review workload identity and mutual-authenticated transport.
2. Pin trust roots and key-purpose/issuer/audience/environment authorization outside the adapter process.
3. Bind the transport's protocol-defined channel exporter to the signed attestation.
4. Consume attestation/request IDs in a durable globally unique replay authority.
5. Serialize key/workload revocation and attestation acceptance at one authoritative linearization point.
6. Verify the exact build/configuration and bind the evaluator audience/build.
7. Run multi-process replay, revocation, failover, response-loss and stale-backup tests.
8. Obtain independent security review before any runtime activation.

No network, credential, host filesystem, real service, TEST/Production environment, payment or UPI path is accessed or changed.
