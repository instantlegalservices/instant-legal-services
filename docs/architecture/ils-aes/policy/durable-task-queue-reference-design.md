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
3. **Renew:** Lock task and lease; compare tenant, task, worker, token digest, current fencing epoch, expiry and kill-switch generation. Renewal cannot exceed task deadline or configured maximum lease TTL.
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
