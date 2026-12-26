# ILS-AES Durable Queue and Recovery — PostgreSQL Reference Design

Status: DESIGN / REVIEW ARTIFACT ONLY — NOT A MIGRATION, NOT DEPLOYED

## Why this is the next boundary

The existing state-machine, workspace, IPC and lease modules are synthetic process-local prototypes. They cannot survive process restart, coordinate multiple workers or establish durable revocation. This design records a PostgreSQL data model for the next review without creating or applying any Supabase migration.

## Reference schema

`durable-task-queue-reference.sql` defines isolated `ils_aes_control` tables for:
- tenant-bound task records with state version, source revision, policy generation, payload digest and bounded attempts;
- append-only task events with per-task version uniqueness and digest-chain fields;
- idempotency keys uniquely scoped to tenant and task;
- task leases with unique fencing epochs, token digests, expiry, kill-switch generation and revocation timestamp;
- singleton persisted kill-switch and minimum policy-generation state;
- claim and tenant lookup indexes.

RLS is enabled with no policies and no grants are issued. Event update/delete is rejected by a trigger. This intentionally leaves the schema inaccessible until a separate authenticated principal/tenant design is approved.

## Required transaction protocol before any adapter implementation

1. **Enqueue:** In one transaction, validate tenant/task identity, insert the task, append version-zero enqueue event and bind the idempotency key. Same key + same command digest returns the original event; same key + different digest rejects.
2. **Claim:** Lock the kill-switch row and one eligible task using `FOR UPDATE SKIP LOCKED`; reject if stopped, expired, over retry budget or policy generation stale. Increment fencing epoch and state version, insert lease and event, and commit atomically. Reveal raw random token only once; persist only its digest.
3. **Renew:** `renew_task_lease(...)` share-locks the control row, locks the task and current lease, and compares tenant, task, worker, token digest, current fencing epoch, unrevoked/unexpired lease, stop generation and policy floor. It extends only forward, never beyond task deadline or the 15-minute maximum TTL, increments state version and appends a renewal event atomically. Wrong token, stale epoch, revoked/expired lease, stop, or policy-floor mismatch returns HOLD/NOT_CURRENT without mutation. The SQL remains invoker-security and PUBLIC EXECUTE is revoked; it is not an authenticated runtime endpoint.
4. **Reclaim:** Expired/revoked lease is never revived. Increment the task fencing epoch before a replacement worker can claim. Stale workers must fail at the side-effect sink.
5. **Transition/commit:** In the same database transaction as every internal side effect, lock task and lease and re-check current epoch, owner, expiry, task hash, source revision, policy generation, cancellation and kill-switch generation. Compare expected state version, append event and mutate state atomically.
6. **Idempotency:** Insert unique idempotency key and event reference in the same transaction as the state transition. Conflict with a different digest is a hard reject.
7. **Stop/revoke:** Increment the persisted kill-switch generation and set active state in a serializable/row-locked transaction. A stop must fence all earlier generations. Clearing stop requires a separately authenticated human approval workflow; no clear function is defined here.
8. **Recovery:** Restore into quarantine. Reconcile the newest stop generation, policy floor, revocations, tenant grants, deletion tombstones, lease epochs, idempotency rows and event-chain continuity before admitting workers.

## External side effects

A database transaction cannot atomically commit a remote payment, email, WhatsApp, legal filing or other provider operation. Use an outbox with provider-supported idempotency and an explicit UNKNOWN/RECONCILIATION_REQUIRED outcome. Never replay a side effect solely because a worker crashed or timed out. Existing ILS UPI payment handling is out of scope and must not be changed by this design.

## Blocking design decisions

- Confirm the actual PostgreSQL/Supabase deployment topology and supported isolation/replication semantics.
- Define authenticated worker principal mapping and tenant authorization without trusting caller-supplied strings.
- Select trusted time source and maximum clock uncertainty.
- Define canonical event serialization and independently verifiable digest-chain format.
- Define retention, legal hold, privacy deletion and backup anti-rollback policy.
- Define transactional sink APIs that enforce fencing at commit time.
- Define operational owners, RTO/RPO and human approval for kill-switch clearing and recovery.
- Run PostgreSQL integration tests for concurrent claim, idempotency races, lease expiry/reclaim, stale-worker commit, kill-switch ordering, response loss, failover and restore.

## Explicit non-claims

This reference file has not been executed against PostgreSQL, Supabase or any live environment. It does not create durable queue functionality, authenticate workers, provide distributed locking, or enforce fencing in an actual side-effect sink. Do not deploy or apply it as-is. A DBA/security review and integration test environment are prerequisites.


## Fail-closed schema review correction

A review found that a singleton control-state table with a `CHECK (singleton)` constraint does not itself guarantee that a row exists. A future claim procedure that locks this row could otherwise encounter an empty control table. The reference SQL now seeds the singleton row at schema initialization with `kill_switch_active = true` and uses `ON CONFLICT DO NOTHING`. The static contract suite checks that the seed occurs after table creation and before task table definition. A real claim procedure must still assert exactly one row and fail closed if it is absent or duplicated/corrupt.

## Static contract suite boundary

`durable-task-queue-reference.test.cjs` checks required SQL/design invariants by source inspection and is included in the offline CI command. It does not parse SQL, run PostgreSQL, prove transaction isolation, simulate row locks, or establish race/failover correctness. Those require a disposable PostgreSQL integration environment and concurrent multi-session tests.


## Disposable PostgreSQL smoke validation

Added `durable-task-queue-postgres-smoke.sql` and a separate CI job named `PostgreSQL reference schema smoke test (disposable only)`. The job starts a disposable PostgreSQL 16.6 CI service, applies the reference schema only to its ephemeral `ils_aes_ci` database, and checks fail-closed singleton seeding, valid task/event/idempotency/lease inserts, duplicate event-version rejection, append-only event mutation rejection, duplicate idempotency rejection and duplicate fencing-epoch rejection. All fixture rows are rolled back.

This is a real PostgreSQL DDL/constraint/trigger smoke test, but it is NOT a concurrency or distributed-systems test. It does not validate `FOR UPDATE SKIP LOCKED` claim procedures because no production claim/transition functions are defined. It does not test replication, failover, crash recovery or stale-worker sink fencing. The PostgreSQL service exists only within CI and no Supabase or production environment is contacted.


### Additional PostgreSQL assertions

The disposable smoke harness now also checks PostgreSQL catalog state: all five protected tables must have row-level security enabled, and no RLS policies may exist yet. This deliberately validates the fail-closed posture rather than inventing tenant policies before a trusted principal-to-tenant identity model exists. It also attempts a cross-tenant event-to-task association and requires the composite foreign key to reject it.

Important limitation: the smoke job connects as the disposable database owner, which bypasses RLS. The catalog checks prove RLS is enabled and no policies exist; they do NOT prove end-user isolation or test a non-owner application role. That requires a separately designed principal/tenant mapping and role-specific integration tests. No grants or RLS policies are introduced by this test.


### CI finding and correction: cross-tenant negative fixture

The first RLS/tenant-assertion run exposed a test-fixture defect, not a schema failure: the cross-tenant event fixture reused event version 0, so PostgreSQL correctly raised the earlier `(task_id, next_version)` unique constraint before reaching the intended composite tenant/task foreign key. The negative test was therefore not isolating the property it claimed to test.

Corrected the fixture to use the next valid event version (previous 0, next 1), so the unique-version constraint no longer masks the cross-tenant foreign-key rejection. Added a static regression assertion for this fixture. Exact-head PostgreSQL CI must pass before treating the revised assertion as verified.


### Non-owner RLS default-deny test

The disposable PostgreSQL smoke harness now creates a transaction-scoped test role with `NOLOGIN`, `NOSUPERUSER` and `NOBYPASSRLS`, grants only schema usage plus SELECT/INSERT on the task table, and switches to that role. It asserts that an existing task is invisible without an RLS policy and that an INSERT is rejected by row-level security. The role and grants are rolled back with the enclosing transaction.

This verifies PostgreSQL's default-deny behavior for this test role in the absence of policies. It is not a tenant-aware authorization implementation: there is deliberately no principal-to-tenant mapping, no application grants beyond this disposable smoke test, and no live role or policy provisioning. A future tenant policy must be independently designed and tested for tenant A/B isolation, forged tenant context, connection-pool context reset and privileged-owner bypass.


### CI finding and correction: malformed PL/pgSQL dollar quoting

The first non-owner RLS execution attempt failed before reaching the RLS assertions. The smoke SQL had malformed DO block delimiters (`DO $` / `$;`) introduced while adding the role test. PostgreSQL correctly rejected the syntax. Both anonymous blocks now use balanced `DO $$ ... $$;` delimiters, and a static regression test checks exactly two balanced blocks and rejects the malformed opener. The corrected PostgreSQL job must pass before the non-owner RLS behavior is considered verified.


## Caller-controlled tenant context negative test

The disposable PostgreSQL smoke test now sets a transaction-local custom setting named `app.tenant_id` to a synthetic foreign tenant while executing as the non-owner application test role. It then verifies the role still sees zero task rows and cannot insert without an RLS policy. This is a deliberately narrow negative test: it demonstrates that a caller-set GUC alone grants no access under the current no-policy default-deny posture.

It does NOT validate a future trusted tenant context, tenant A/B row-level policy, principal membership, SECURITY DEFINER boundaries, role escalation, FORCE ROW LEVEL SECURITY, connection-pool reuse or production configuration. No tenant policy is added. The static test also requires this spoofing attempt to remain in the smoke harness. Re-run exact-head CI before treating the follow-up as validated.

## Control-state monotonicity hardening

The reference schema now protects the singleton stop/policy-floor row with database triggers:
- direct SQL cannot clear an active kill switch;
- kill-switch and minimum-policy generations cannot move backwards;
- the singleton control row cannot be deleted;
- a future re-enable transition from inactive to active must advance the kill-switch generation.

This is deliberately fail-closed. No kill-switch clear procedure or application grant is provided. A future clear workflow must authenticate a human approver, bind approval to the exact control-state digest and expected generation, and commit the clear plus generation advance through a separately reviewed transaction protocol. The disposable PostgreSQL smoke test exercises each rejection against PostgreSQL itself.

These guards protect against ordinary SQL paths that fire triggers; they are not protection against a superuser or privileged operator disabling/dropping triggers or altering the schema. Independent administration, backup anti-rollback and operational separation remain mandatory.

## Atomic queue-claim reference procedure

The reference SQL now includes claim_next_task(...) and a worker-scoped claim_idempotency table. The procedure:
- serializes reuse of a worker/idempotency key with a transaction-scoped advisory lock;
- returns HOLD when the singleton control row is missing or the kill switch is active;
- takes a shared lock on the stop row before selecting work, so a concurrent stop-row update is ordered after already-running claim transactions;
- selects one eligible task for the requested tenant using FOR UPDATE SKIP LOCKED;
- excludes expired tasks, exhausted attempts, future retries and tasks below the current policy floor;
- increments task state version and fencing epoch, writes the lease, appends the event and records idempotency in the same transaction;
- persists only a caller-supplied token digest, never the raw lease token;
- returns REPLAY_TOKEN_NOT_RETAINED for a repeated successful claim key. This prevents a retry from claiming a second task, but deliberately does not re-disclose the raw token after an ambiguous response. The caller must let the lease expire/reconcile rather than assume it can recover the secret.

The procedure is invoker-security only and explicitly revokes PostgreSQL's default EXECUTE grant from PUBLIC. No application role is granted execution. This is not an authenticated worker service: p_worker_principal and p_tenant_id are still caller-provided parameters and must be bound to a trusted workload identity and server-side tenant membership before any role can invoke the function. The supplied command/event digests are length-checked but not independently recomputed by this reference procedure. Canonical serialization, digest verification and secret generation remain separate required controls.

The disposable PostgreSQL smoke test now exercises the kill-switch HOLD path, a successful atomic claim, state/epoch advancement, single lease/event creation, duplicate request replay without a second lease, and same-key/different-digest rejection. It temporarily disables the monotonic control trigger only inside the rolled-back disposable CI transaction to construct an inactive control-state fixture; this is test-only setup and is not an operational stop-clear path.

## Remaining queue proof before adapter activation

The smoke test is still sequential. It does not yet prove two concurrent sessions cannot claim the same task, that a stop update races safely with a claim, or that a lost database response and worker crash recover correctly across process boundaries. Add concurrent multi-session tests for SKIP LOCKED, advisory-key serialization, stop ordering, lease expiry/reclaim, stale-epoch rejection and database restart before considering a durable queue adapter. Also add authenticated tenant mapping, server-generated secrets, trusted event hashing, renewal/revocation and a sink-side fencing check. No runtime, worker, role grant, RLS policy or Supabase migration is enabled by this reference change.

### CI finding and correction: policy-floor claim fixture

The first PostgreSQL claim-function smoke run returned no claim because an earlier assertion in the same transaction had advanced the minimum policy generation to 1, while the newly added task fixture still used policy generation 0. The function correctly excluded that stale-policy task. The fixture now uses policy generation 1 and a static assertion keeps the test task aligned with the policy floor. This was a test-data correction, not a relaxation of the claim eligibility rule.

### Concurrent multi-session SKIP LOCKED proof

Added a separate CI-only shell harness that seeds one eligible task in the disposable PostgreSQL service, starts worker A in an open transaction, waits until PostgreSQL reports A sleeping after its successful claim while still holding the row lock, then invokes worker B from a distinct database session. Worker B must return EMPTY while A owns the only task. After A commits, the harness checks that exactly one lease and one claim event exist and that the task is LEASED at fencing epoch 1/state version 1.

This exercises the actual PostgreSQL row-lock behavior across two sessions. It is still a narrow single-task claim race test, not a complete distributed worker proof: stop-vs-claim ordering, advisory idempotency races, worker crash/response-loss recovery, lease expiry/reclaim, stale-worker side-effect rejection, replication/failover and authenticated tenant isolation remain open.

## Expired-lease recovery and fencing

Added an invoker-security reference procedure, reclaim_expired_lease(...), which locks the stop/policy row, task row and current lease in a consistent order. It reclaims only the unrevoked lease at the task's current fencing epoch after its expiry. In one transaction it revokes that lease, increments the task fencing epoch and state version, chooses EXPIRED/CANCELLED/FAILED_FINAL/HOLD/RETRY_WAIT from the task deadline, cancellation state, attempt budget, stop state and policy floor, and appends a recovery event. A repeated recovery call sees no current expired unrevoked lease and returns EMPTY rather than advancing the epoch twice. PUBLIC EXECUTE is revoked; no application role can call it.

The disposable PostgreSQL smoke now creates an expired lease, verifies revocation and epoch advancement, repeats the reclaim to prove no duplicate event/epoch change, then claims the retry task and verifies the replacement lease receives the next fencing epoch. This demonstrates database-side stale-lease invalidation and safe retry eligibility in a sequential test.

Important limitation: advancing an epoch and revoking a database lease does not itself stop an already-running worker from calling an external system. Every side-effect sink must independently compare the presented fencing epoch with the authoritative current epoch at commit time. That sink-side enforcement, lease renewal, crash/response-loss recovery, stop-vs-claim ordering and authenticated scheduler identity remain open.

### Stop-versus-claim ordering and claim-ledger RLS coverage

The disposable schema smoke now includes the sixth protected table, claim_idempotency, in the PostgreSQL RLS catalog assertion. It must also have RLS enabled and remain without a permissive policy until trusted identity is designed.

The concurrent two-session harness now extends the worker A/worker B race: while worker A holds the shared control-row lock inside its successful claim transaction, a separate stop-writer session attempts to activate the kill switch and advance its generation. The harness verifies that the stop writer is waiting on a PostgreSQL lock, allows A to commit, waits for the stop update to commit, and then verifies a third worker receives HOLD_KILL_SWITCH_ACTIVE. This tests the intended serialization order: the in-flight claim completes before the stop update, and claims beginning after the stop commit are denied.

This is still a bounded CI test of one task and one stop writer. It does not prove distributed failover, privileged DDL tamper resistance, external sink fencing, or authorization of the stop writer. The stop-writer principal in the disposable harness is the database test owner only.


### Lease-renewal response-loss boundary

The reference renewal procedure writes the lease extension, task state-version increment and renewal event in one transaction. A retry after an unknown response MUST reuse the original event ID. The unique event constraint then aborts the retry transaction, rolling back any second extension/version change; the caller must reconcile by reading the event and current lease state. A caller that invents a new event ID for an ambiguous retry can request another legitimate extension, so stable command identity is a caller contract, not yet enforced by a dedicated renewal-idempotency ledger. The disposable PostgreSQL smoke test covers same-event-ID retry rollback. A durable worker adapter must persist and replay the original command identity and must never interpret a uniqueness error as proof of successful renewal without reconciliation.

This does not implement downstream sink fencing. Every external side-effect sink must still atomically compare the supplied fencing epoch with authoritative current lease state at its own commit point.


## Side-effect sink fencing contract

See [side-effect-sink-fencing-contract.md](side-effect-sink-fencing-contract.md) for the commit-time enforcement boundary, sink-class dispositions, external-provider outbox/reconciliation requirements and adversarial acceptance matrix. This is a design contract only. No sink has been selected or implemented. A queue lease or preflight authorization is not sufficient: each protected sink must atomically enforce current authority with its own target mutation. Until then, protected autonomous writes remain HOLD; existing UPI/payment remains out of scope.


### Durable lease-renewal idempotency ledger

Added a reference-only `lease_renewal_idempotency` ledger and `renew_task_lease_idempotent(...)` wrapper. The wrapper serializes each `(worker_principal, idempotency_key)` with a transaction-scoped advisory lock, then calls the existing renewal procedure using the established control → task → lease lock order. On successful renewal, it stores the exact result receipt in the same transaction. If the database commits but the response is lost, an identical retry returns `REPLAY` with the original expiry and task version; it does not extend the lease or append another event. Reuse of the key with a changed request digest or changed bound argument (including token digest, lease, epoch, event identity, command/event digests or TTL) raises `ILS_AES_RENEW_IDEMPOTENCY_CONFLICT` and creates no second effect.

Only successful `RENEWED` outcomes are memoized. Non-mutating `HOLD`, `LEASE_NOT_CURRENT` and `LEASE_RENEWAL_NOT_EXTENDED` outcomes are not stored, so a later retry with the same key may be evaluated again if the underlying state changes. The table is RLS-enabled and remains without policies or application grants. PUBLIC EXECUTE is revoked on the wrapper; the existing direct renewal function remains revoked as well.

The disposable PostgreSQL smoke test verifies first renewal, exact replay with the original receipt, changed-digest conflict, and unchanged lease expiry/task version/event count after replay or conflict. It also checks the new ledger is included in the default-deny RLS catalog assertion.

**Limits:** `p_worker_principal`, request digest, command digest and event digest are still caller-supplied; this SQL compares supplied digests but does not independently canonicalize/recompute them. A worker adapter must persist the same idempotency key and exact request envelope before sending, and must reconcile an unknown transaction outcome by retrying the identical envelope. The ledger is reference SQL, not deployed. It does not establish authenticated worker identity, tenant membership, trusted token generation, external sink fencing, database failover/restore durability or runtime authorization.


A separate disposable two-session harness now races the same renewal idempotency envelope: session A obtains the advisory transaction lock, renews and holds its transaction open; session B submits the identical envelope and must wait. After A commits, B must return `REPLAY` with the identical expiry receipt. The harness asserts exactly one ledger row, one `TASK_LEASE_RENEWED` event and one task-version increment. This proves the narrow same-key serialization path in the CI PostgreSQL instance; it is not a database failover, authenticated principal or cross-system sink proof.


### Reclaim-versus-stop two-session ordering

The disposable concurrency harness now tests both serialization orders between expired-lease reclaim and kill-switch activation using independent PostgreSQL sessions and observed lock waits:

- **Reclaim first:** reclaim holds the shared control-row lock while the stop writer is observed waiting. Reclaim advances the task fencing epoch, revokes the expired lease and moves the eligible task to RETRY_WAIT. The stop then commits; subsequent claims remain blocked.
- **Stop first:** the stop writer holds the exclusive control-row lock while reclaim is observed waiting. After stop commits, reclaim reads the active kill-switch state, revokes the expired lease, advances the epoch and places the task in HOLD.

Both scenarios assert exactly one task-version advance and the old lease's revocation. These are narrow transaction-ordering tests against the disposable PostgreSQL CI instance. They do not authenticate the stop/reclaim principals, prove cross-region failover, or establish commit-time fencing at an external sink. Exact-head CI is required before treating the new race tests as verified.
