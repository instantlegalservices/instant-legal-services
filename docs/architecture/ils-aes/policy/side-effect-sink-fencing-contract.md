# ILS-AES Side-Effect Sink Commit-Time Fencing Contract

Status: DESIGN / ACCEPTANCE CONTRACT ONLY — NO SINK IMPLEMENTED OR ENABLED

## Purpose

A queue lease, coordinator check, signed ALLOW decision, or gateway preflight is not authority to mutate a resource. The component that performs the mutation must enforce current authority at the mutation's own serialization/commit point. A stale worker must be unable to commit after lease expiry, reclaim, stop, policy-floor advance, approval/key revocation, or a newer fencing epoch.

No concrete ILS sink has been selected or proven in this repository. This contract deliberately does not claim that a generic wrapper can fence arbitrary downstream providers.

## Sink classes and required treatment

| Sink class | Commit-time enforcement boundary | Autonomous-write disposition until proven |
|---|---|---|
| PostgreSQL row mutation in same database | Same transaction locks authoritative task/lease/control/approval rows, compares current epoch and exact operation/resource digest, then writes target row and receipt | HOLD until transaction procedure, role boundary and race tests exist |
| Separate database/service | Sink-local authoritative fencing floor and idempotency ledger, advanced atomically with target mutation; source lease state must be conveyed through an authenticated monotonic protocol | HOLD until sink authority and cross-system ordering are proven |
| Payment/UPI provider | Provider-supported idempotency plus provider-side status/reconciliation; local preflight cannot make remote commit atomic with lease state | Excluded; existing ILS UPI flow must not be changed |
| Email/WhatsApp/SMS/filing or other external API | Provider idempotency key, request digest, durable outbox, provider result lookup and UNKNOWN reconciliation; no blind retry | Excluded from autonomous writes until provider-specific proof |
| Filesystem/object storage/Git operations | Atomic conditional write/version precondition plus durable fencing/idempotency record at the resource owner | HOLD until storage-specific compare-and-swap and restore tests exist |

## Mandatory commit protocol for an in-database sink

A future database-local sink adapter MUST, inside one transaction:

1. Authenticate the caller through a separately reviewed workload adapter. Never trust caller-supplied worker principal, tenant, GUC, request header or ALLOW boolean.
2. Lock the singleton control row and current task row in the same global lock order used by claim, renewal and reclaim.
3. Lock and verify the exact lease row: tenant, task, lease ID, worker identity, token proof, fencing epoch, stop generation, unrevoked state and expiry using trusted database time.
4. Verify current task state/version, source revision, task/policy digest and policy floor.
5. Re-read approval, approver/key status and revocation generation from their authoritative registry at commit time.
6. Bind the decision to one exact operation, resource identifier, environment, request digest and idempotency key. Reject cross-tenant, cross-resource, cross-operation or cross-environment replay.
7. Insert a unique effect-intent/receipt record and mutate the protected target in the same transaction. Same idempotency key + same digest returns the recorded result; same key + different digest rejects.
8. Append an immutable audit event and commit the target mutation, effect receipt and state transition atomically.

Any missing row, stale replica, unavailable authority, lock timeout, uncertain time, digest mismatch, duplicate conflict, revocation race, unknown transaction outcome or inconsistent receipt MUST produce HOLD/UNKNOWN and zero new mutation. A transaction timeout is not proof of rollback; reconcile by authoritative receipt before retry.

## Serialization and stale-worker proof

- If sink transaction obtains the task/lease locks before a stop/reclaim transaction, the mutation may commit before that later stop/reclaim linearizes. The stop/reclaim must wait and then prevent all subsequent old-epoch commits.
- If stop/reclaim commits first, a delayed old-epoch sink transaction must observe the new generation/epoch and reject.
- A coordinator's in-memory mutex, cached lease, preflight HTTP request, or signed ALLOW token is not commit-time enforcement.
- Every independently mutable sink needs its own authoritative fence. A queue database cannot atomically fence an unrelated provider API.
- Fencing epochs must be monotonic at the sink and survive restart, failover and restore. Restoring a sink snapshot with a lower fence requires quarantine, not automatic service.

## Required adversarial acceptance cases

| Case | Interleaving | Required result |
|---|---|---|
| stale worker delayed | epoch 7 reclaimed to 8 before old request reaches sink | old epoch 7 rejected; zero mutation |
| reclaim races commit | old sink transaction and reclaim contend on authoritative task/lease lock | exactly one linearization order; if reclaim commits first, old mutation rejected |
| stop races commit | kill switch generation advances while old mutation attempts | no mutation after stop transaction commits |
| approval revocation races commit | approval/key revoked before sink serialization point | reject; zero mutation |
| replay changed payload | same idempotency key with different request digest | hard conflict; zero second mutation |
| response lost after commit | sink committed but caller received no response | receipt lookup returns original result; no second mutation |
| response lost before commit | transaction rolled back or outcome unknown | authoritative reconciliation; never assume rollback from timeout |
| stale cache/replica | stale authority view says old lease is valid | sink reads authoritative source or HOLD |
| tenant/resource substitution | valid decision replayed for another tenant/resource/environment | reject; zero mutation |
| sink restart/restore | sink fence/receipt ledger older than acknowledged high-water mark | quarantine and reconcile; no writes |
| audit/authority unavailable | commit cannot append receipt/audit or verify authority | transaction aborts; zero mutation |
| provider lacks idempotency | remote API times out after request | UNKNOWN; no blind retry |

## External side-effect protocol

A remote provider call cannot be atomically committed with a PostgreSQL lease transaction. A future integration must use a durable outbox with immutable operation intent, provider-supported idempotency, request digest, attempt journal and authoritative provider reconciliation. If the provider cannot offer idempotency or queryable outcome, that operation is not eligible for autonomous execution. Never retry solely because the worker crashed, timed out or lost its response.

UPI/payment processing is explicitly out of scope. Existing ILS UPI payment functionality must remain untouched.

## Current evidence and blockers

- Queue claim, reclaim and renewal are reference SQL only; their worker/tenant parameters are not authenticated.
- Queue renewal now has a separate reference-only `lease_renewal_idempotency` ledger and a disposable PostgreSQL two-session same-key replay test. This does not provide an authenticated principal, a deployed adapter, or sink-local idempotency/fencing.
- A synthetic same-process wrapper now composes the in-memory lease authority with a private in-memory workspace (`fenced-workspace-sink.cjs`). It verifies current lease state immediately before the workspace mutation without an asynchronous yield and tests revocation, stop, expiry, scope, replay and changed-payload denial.
- This is not a durable or independent sink: no real protected target, provider integration, sink-local persistent fencing floor, authenticated principal, independent receipt ledger, cross-process transaction or restore/failover proof exists.
- CI validates only the synthetic linearization demonstration and the queue reference suite. It does not prove G1-B4 for any real sink.
- G1-B4 and G1-B6 remain OPEN / HOLD. All six G1 blockers remain conjunctive.

## Exit criteria before implementation

1. Inventory and owner approval for each exact protected sink/resource and its environment.
2. Select sink transaction and authoritative identity/approval sources; document lock order and isolation/linearization point.
3. Independent threat-model review covering provider failure, replay, races, crash, restore and privileged bypass.
4. Implement only one narrowly scoped sink adapter behind deny-by-default authorization.
5. Prove two-coordinator delayed stale request, reclaim-vs-commit, stop-vs-commit, revocation-vs-commit, duplicate/replay, response-loss and sink restore behavior using the real sink.
6. Verify rejected requests caused zero target mutations and committed requests have exactly one durable receipt.
7. Independent security review and separate human approval before any runtime enablement.

No provider, sink, database migration, grant, secret, deployment, API or runtime permission is selected or created by this contract.


### Synthetic workspace-generation binding

The current synthetic lease authority additionally binds a positive `workspace_generation` in its stored lease record and verification payload. The fenced workspace wrapper compares it with the immutable workspace snapshot generation before mutation; an older/different generation is denied. Tests cover tampered lease metadata and cross-generation sink rejection. This is process-local synthetic state only and does not satisfy durable sink fencing or G1-B4.
