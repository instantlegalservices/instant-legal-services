-- Disposable PostgreSQL CI smoke test ONLY.
-- Run after durable-task-queue-reference.sql in a fresh throwaway database.
-- Never run against TEST or production. All inserted rows are rolled back.

begin;

-- Disposable least-privilege role. Transaction rollback removes role and grants.
create role ils_aes_app_test nologin nosuperuser nobypassrls;
grant usage on schema ils_aes_control to ils_aes_app_test;
grant select, insert on ils_aes_control.tasks to ils_aes_app_test;

do $$
declare
  v_tenant uuid := '11111111-1111-4111-8111-111111111111';
  v_task uuid := '22222222-2222-4222-8222-222222222222';
  v_event uuid := '33333333-3333-4333-8333-333333333333';
  v_lease uuid := '44444444-4444-4444-8444-444444444444';
  v_digest bytea := decode(repeat('a', 64), 'hex');
  v_now timestamptz := clock_timestamp();
  v_failed boolean := false;
  v_rls_count integer := 0;
  v_policy_count integer := 0;
begin
  -- Fail-closed singleton must exist and be active on first initialization.
  if (select count(*) from ils_aes_control.control_state) <> 1 then
    raise exception 'CONTROL_STATE_CARDINALITY_INVALID';
  end if;
  if not (select kill_switch_active from ils_aes_control.control_state where singleton) then
    raise exception 'CONTROL_STATE_NOT_FAIL_CLOSED';
  end if;

  -- Every protected table must have RLS enabled; no permissive policy may
  -- accidentally be introduced before an independently reviewed auth design.
  select count(*) into v_rls_count
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'ils_aes_control'
     and c.relkind = 'r'
     and c.relname in ('control_state','tasks','task_events','task_idempotency','task_leases','claim_idempotency','lease_renewal_idempotency')
     and c.relrowsecurity;
  if v_rls_count <> 7 then raise exception 'RLS_NOT_ENABLED_ON_ALL_TABLES'; end if;

  select count(*) into v_policy_count
    from pg_policies
   where schemaname = 'ils_aes_control';
  if v_policy_count <> 0 then raise exception 'UNREVIEWED_RLS_POLICY_PRESENT'; end if;

  insert into ils_aes_control.tasks (
    task_id, tenant_id, task_hash, source_revision, policy_generation, state,
    state_version, payload, payload_digest, max_attempts, expires_at
  ) values (
    v_task, v_tenant, v_digest, repeat('b', 40), 0, 'QUEUED',
    0, '{"kind":"ci-smoke"}'::jsonb, v_digest, 3, v_now + interval '1 hour'
  );

  insert into ils_aes_control.task_events (
    event_id, tenant_id, task_id, previous_version, next_version,
    event_type, actor_principal, reason_code, command_digest,
    event_payload, previous_event_digest, event_digest
  ) values (
    v_event, v_tenant, v_task, -1, 0, 'TASK_ENQUEUED',
    'ci:postgres-smoke', 'SMOKE_TEST', v_digest,
    '{"state":"QUEUED"}'::jsonb, null, v_digest
  );

  insert into ils_aes_control.task_idempotency (
    tenant_id, task_id, idempotency_key, command_digest, event_id
  ) values (v_tenant, v_task, 'smoke-key-001', v_digest, v_event);

  insert into ils_aes_control.task_leases (
    lease_id, tenant_id, task_id, fencing_epoch, worker_principal,
    token_digest, issued_at, expires_at, kill_switch_generation
  ) values (
    v_lease, v_tenant, v_task, 1, 'ci:worker-smoke',
    v_digest, v_now, v_now + interval '30 seconds', 0
  );

  -- Per-task event version uniqueness must reject a duplicate sequence.
  v_failed := false;
  begin
    insert into ils_aes_control.task_events (
      event_id, tenant_id, task_id, previous_version, next_version,
      event_type, actor_principal, reason_code, command_digest,
      event_payload, event_digest
    ) values (
      '55555555-5555-4555-8555-555555555555', v_tenant, v_task, -1, 0,
      'TASK_DUPLICATE', 'ci:postgres-smoke', 'EXPECTED_REJECT',
      v_digest, '{}'::jsonb, v_digest
    );
  exception when unique_violation then
    v_failed := true;
  end;
  if not v_failed then raise exception 'DUPLICATE_EVENT_VERSION_ACCEPTED'; end if;

  -- Append-only trigger must reject UPDATE.
  v_failed := false;
  begin
    update ils_aes_control.task_events set reason_code = 'MUTATED'
      where task_id = v_task and event_id = v_event;
  exception when raise_exception then
    if sqlerrm = 'ILS_AES_EVENT_LOG_APPEND_ONLY' then
      v_failed := true;
    else
      raise;
    end if;
  end;
  if not v_failed then raise exception 'EVENT_MUTATION_ACCEPTED'; end if;

  -- Composite tenant/task foreign keys must reject cross-tenant event linkage.
  v_failed := false;
  begin
    insert into ils_aes_control.task_events (
      event_id, tenant_id, task_id, previous_version, next_version,
      event_type, actor_principal, reason_code, command_digest,
      event_payload, event_digest
    ) values (
      '77777777-7777-4777-8777-777777777777',
      '88888888-8888-4888-8888-888888888888', v_task, 0, 1,
      'CROSS_TENANT_EVENT', 'ci:postgres-smoke', 'EXPECTED_REJECT',
      v_digest, '{}'::jsonb, v_digest
    );
  exception when foreign_key_violation then
    v_failed := true;
  end;
  if not v_failed then raise exception 'CROSS_TENANT_EVENT_ACCEPTED'; end if;

  -- Idempotency primary key must reject duplicate tenant/task/key.
  v_failed := false;
  begin
    insert into ils_aes_control.task_idempotency (
      tenant_id, task_id, idempotency_key, command_digest, event_id
    ) values (v_tenant, v_task, 'smoke-key-001', v_digest, v_event);
  exception when unique_violation then
    v_failed := true;
  end;
  if not v_failed then raise exception 'DUPLICATE_IDEMPOTENCY_ACCEPTED'; end if;

  -- A lease epoch must be unique per task.
  v_failed := false;
  begin
    insert into ils_aes_control.task_leases (
      lease_id, tenant_id, task_id, fencing_epoch, worker_principal,
      token_digest, issued_at, expires_at, kill_switch_generation
    ) values (
      '66666666-6666-4666-8666-666666666666', v_tenant, v_task, 1,
      'ci:worker-other', v_digest, v_now, v_now + interval '30 seconds', 0
    );
  exception when unique_violation then
    v_failed := true;
  end;
  if not v_failed then raise exception 'DUPLICATE_FENCING_EPOCH_ACCEPTED'; end if;
end;
$$;

-- The durable stop row cannot be cleared, deleted or rolled backwards by
-- direct SQL. A future clear path must be separately authenticated and reviewed.
do $$
declare
  v_failed boolean := false;
begin
  update ils_aes_control.control_state
     set kill_switch_generation = kill_switch_generation + 1
   where singleton;

  v_failed := false;
  begin
    update ils_aes_control.control_state
       set kill_switch_generation = 0
     where singleton;
  exception when raise_exception then
    if sqlerrm = 'ILS_AES_KILL_SWITCH_GENERATION_ROLLBACK' then
      v_failed := true;
    else
      raise;
    end if;
  end;
  if not v_failed then raise exception 'KILL_SWITCH_GENERATION_ROLLBACK_ACCEPTED'; end if;

  update ils_aes_control.control_state
     set minimum_policy_generation = minimum_policy_generation + 1
   where singleton;

  v_failed := false;
  begin
    update ils_aes_control.control_state
       set minimum_policy_generation = 0
     where singleton;
  exception when raise_exception then
    if sqlerrm = 'ILS_AES_POLICY_GENERATION_ROLLBACK' then
      v_failed := true;
    else
      raise;
    end if;
  end;
  if not v_failed then raise exception 'POLICY_GENERATION_ROLLBACK_ACCEPTED'; end if;

  v_failed := false;
  begin
    update ils_aes_control.control_state
       set kill_switch_active = false
     where singleton;
  exception when raise_exception then
    if sqlerrm = 'ILS_AES_KILL_SWITCH_CLEAR_REQUIRES_APPROVED_PROTOCOL' then
      v_failed := true;
    else
      raise;
    end if;
  end;
  if not v_failed then raise exception 'KILL_SWITCH_CLEAR_ACCEPTED'; end if;

  v_failed := false;
  begin
    delete from ils_aes_control.control_state where singleton;
  exception when raise_exception then
    if sqlerrm = 'ILS_AES_CONTROL_STATE_DELETE_FORBIDDEN' then
      v_failed := true;
    else
      raise;
    end if;
  end;
  if not v_failed then raise exception 'CONTROL_STATE_DELETE_ACCEPTED'; end if;
end;
$$;


-- Exercise the atomic claim function against a queued task. The kill switch
-- must deny first. Only this disposable transaction temporarily disables the
-- monotonic trigger to establish an inactive test fixture; rollback restores
-- the original active fail-closed singleton and all schema state.
do $$
declare
  v_claim record;
  v_failed boolean := false;
  v_lease_count integer;
  v_event_count integer;
begin
  insert into ils_aes_control.tasks (
    task_id, tenant_id, task_hash, source_revision, policy_generation, state,
    state_version, payload, payload_digest, max_attempts, expires_at
  ) values (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '11111111-1111-4111-8111-111111111111',
    decode(repeat('d', 64), 'hex'), repeat('d', 40), 1, 'QUEUED',
    0, '{"kind":"atomic-claim-smoke"}'::jsonb,
    decode(repeat('e', 64), 'hex'), 3, clock_timestamp() + interval '1 hour'
  );

  insert into ils_aes_control.task_events (
    event_id, tenant_id, task_id, previous_version, next_version,
    event_type, actor_principal, reason_code, command_digest,
    event_payload, event_digest
  ) values (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    '11111111-1111-4111-8111-111111111111',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    -1, 0, 'TASK_ENQUEUED', 'ci:queue-smoke', 'SMOKE_ENQUEUE',
    decode(repeat('3', 64), 'hex'), '{"state":"QUEUED"}'::jsonb,
    decode(repeat('4', 64), 'hex')
  );

  select * into v_claim from ils_aes_control.claim_next_task(
    '11111111-1111-4111-8111-111111111111',
    'ci:worker-claim', 'claim-smoke-001',
    decode(repeat('1', 64), 'hex'),
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    decode(repeat('2', 64), 'hex'),
    decode(repeat('3', 64), 'hex'),
    decode(repeat('4', 64), 'hex'),
    interval '30 seconds'
  );
  if v_claim.claim_status <> 'HOLD_KILL_SWITCH_ACTIVE' then
    raise exception 'CLAIM_IGNORED_ACTIVE_KILL_SWITCH';
  end if;

  alter table ils_aes_control.control_state disable trigger control_state_monotonic_update;
  update ils_aes_control.control_state set kill_switch_active = false where singleton;
  alter table ils_aes_control.control_state enable trigger control_state_monotonic_update;

  select * into v_claim from ils_aes_control.claim_next_task(
    '11111111-1111-4111-8111-111111111111',
    'ci:worker-claim', 'claim-smoke-001',
    decode(repeat('1', 64), 'hex'),
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    decode(repeat('2', 64), 'hex'),
    decode(repeat('3', 64), 'hex'),
    decode(repeat('4', 64), 'hex'),
    interval '30 seconds'
  );
  if v_claim.claim_status <> 'CLAIMED'
     or v_claim.fencing_epoch <> 1
     or v_claim.task_state_version <> 1
     or v_claim.replayed then
    raise exception 'ATOMIC_CLAIM_RESULT_INVALID';
  end if;

  select count(*) into v_lease_count
    from ils_aes_control.task_leases
   where task_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  select count(*) into v_event_count
    from ils_aes_control.task_events
   where task_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if v_lease_count <> 1 or v_event_count <> 2 then
    raise exception 'ATOMIC_CLAIM_DID_NOT_COMMIT_ONCE';
  end if;

  -- A retry after an unknown response returns metadata only; the raw token
  -- was never persisted and therefore cannot be disclosed a second time.
  select * into v_claim from ils_aes_control.claim_next_task(
    '11111111-1111-4111-8111-111111111111',
    'ci:worker-claim', 'claim-smoke-001',
    decode(repeat('1', 64), 'hex'),
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    'ffffffff-ffff-4fff-8fff-ffffffffffff',
    decode(repeat('5', 64), 'hex'),
    decode(repeat('6', 64), 'hex'),
    decode(repeat('7', 64), 'hex'),
    interval '30 seconds'
  );
  if v_claim.claim_status <> 'REPLAY_TOKEN_NOT_RETAINED'
     or not v_claim.replayed
     or v_claim.claimed_lease_id <> 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid then
    raise exception 'CLAIM_IDEMPOTENT_REPLAY_INVALID';
  end if;

  select count(*) into v_lease_count
    from ils_aes_control.task_leases
   where task_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if v_lease_count <> 1 then raise exception 'CLAIM_REPLAY_CREATED_SECOND_LEASE'; end if;

  begin
    perform * from ils_aes_control.claim_next_task(
      '11111111-1111-4111-8111-111111111111',
      'ci:worker-claim', 'claim-smoke-001',
      decode(repeat('9', 64), 'hex'),
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      'ffffffff-ffff-4fff-8fff-ffffffffffff',
      decode(repeat('5', 64), 'hex'),
      decode(repeat('6', 64), 'hex'),
      decode(repeat('7', 64), 'hex'),
      interval '30 seconds'
    );
  exception when raise_exception then
    if sqlerrm = 'ILS_AES_CLAIM_IDEMPOTENCY_CONFLICT' then
      v_failed := true;
    else
      raise;
    end if;
  end;
  if not v_failed then raise exception 'CLAIM_IDEMPOTENCY_CONFLICT_ACCEPTED'; end if;
end;
$$;


-- Expired lease recovery must revoke the old lease and advance the fencing
-- epoch before the task can be claimed again.
do $$
declare
  v_reclaim record;
  v_claim record;
  v_old_revoked timestamptz;
  v_state text;
  v_epoch bigint;
  v_version bigint;
  v_event_count integer;
begin
  insert into ils_aes_control.tasks (
    task_id, tenant_id, task_hash, source_revision, policy_generation, state,
    state_version, payload, payload_digest, attempt_count, max_attempts,
    expires_at, current_lease_epoch
  ) values (
    '12121212-aaaa-4aaa-8aaa-121212121212',
    '11111111-1111-4111-8111-111111111111',
    decode(repeat('a', 64), 'hex'), repeat('a', 40), 1, 'LEASED',
    0, '{"kind":"expired-lease-reclaim-smoke"}'::jsonb,
    decode(repeat('b', 64), 'hex'), 1, 3,
    clock_timestamp() + interval '1 hour', 1
  );

  insert into ils_aes_control.task_events (
    event_id, tenant_id, task_id, previous_version, next_version,
    event_type, actor_principal, reason_code, command_digest,
    event_payload, event_digest
  ) values (
    '12121212-bbbb-4bbb-8bbb-121212121212',
    '11111111-1111-4111-8111-111111111111',
    '12121212-aaaa-4aaa-8aaa-121212121212',
    -1, 0, 'TASK_ENQUEUED', 'ci:reclaim-setup', 'SMOKE_ENQUEUE',
    decode(repeat('1', 64), 'hex'), '{"state":"LEASED"}'::jsonb,
    decode(repeat('2', 64), 'hex')
  );

  insert into ils_aes_control.task_leases (
    lease_id, tenant_id, task_id, fencing_epoch, worker_principal,
    token_digest, issued_at, expires_at, kill_switch_generation
  ) values (
    '12121212-cccc-4ccc-8ccc-121212121212',
    '11111111-1111-4111-8111-111111111111',
    '12121212-aaaa-4aaa-8aaa-121212121212',
    1, 'ci:expired-worker', decode(repeat('3', 64), 'hex'),
    clock_timestamp() - interval '2 minutes',
    clock_timestamp() - interval '1 minute', 1
  );

  select * into v_reclaim from ils_aes_control.reclaim_expired_lease(
    '11111111-1111-4111-8111-111111111111',
    '12121212-aaaa-4aaa-8aaa-121212121212',
    'ci:reclaimer',
    '12121212-dddd-4ddd-8ddd-121212121212',
    decode(repeat('4', 64), 'hex'),
    decode(repeat('5', 64), 'hex'),
    interval '0 seconds'
  );

  if v_reclaim.reclaim_status <> 'RECLAIMED'
     or v_reclaim.resulting_state <> 'RETRY_WAIT'
     or v_reclaim.new_fencing_epoch <> 2
     or v_reclaim.new_state_version <> 1
     or v_reclaim.revoked_lease_id <> '12121212-cccc-4ccc-8ccc-121212121212'::uuid then
    raise exception 'EXPIRED_LEASE_RECLAIM_RESULT_INVALID';
  end if;

  select revoked_at into v_old_revoked
    from ils_aes_control.task_leases
   where lease_id = '12121212-cccc-4ccc-8ccc-121212121212';
  select state, current_lease_epoch, state_version
    into v_state, v_epoch, v_version
    from ils_aes_control.tasks
   where task_id = '12121212-aaaa-4aaa-8aaa-121212121212';
  if v_old_revoked is null or v_state <> 'RETRY_WAIT' or v_epoch <> 2 or v_version <> 1 then
    raise exception 'EXPIRED_LEASE_NOT_REVOKED_AND_FENCED';
  end if;

  -- Repeating the recovery call cannot append another event or advance epoch.
  select * into v_reclaim from ils_aes_control.reclaim_expired_lease(
    '11111111-1111-4111-8111-111111111111',
    '12121212-aaaa-4aaa-8aaa-121212121212',
    'ci:reclaimer',
    '12121212-eeee-4eee-8eee-121212121212',
    decode(repeat('6', 64), 'hex'),
    decode(repeat('7', 64), 'hex'),
    interval '0 seconds'
  );
  if v_reclaim.reclaim_status <> 'EMPTY' then
    raise exception 'EXPIRED_LEASE_RECLAIM_NOT_IDEMPOTENT';
  end if;

  select count(*) into v_event_count
    from ils_aes_control.task_events
   where task_id = '12121212-aaaa-4aaa-8aaa-121212121212';
  if v_event_count <> 2 then raise exception 'RECLAIM_REPLAY_APPENDED_EVENT'; end if;

  -- The replacement claim receives a strictly newer epoch than the revoked worker.
  select * into v_claim from ils_aes_control.claim_next_task(
    '11111111-1111-4111-8111-111111111111',
    'ci:replacement-worker', 'reclaim-replacement-001',
    decode(repeat('8', 64), 'hex'),
    '12121212-ffff-4fff-8fff-121212121212',
    '13131313-aaaa-4aaa-8aaa-131313131313',
    decode(repeat('9', 64), 'hex'),
    decode(repeat('a', 64), 'hex'),
    decode(repeat('b', 64), 'hex'),
    interval '30 seconds'
  );
  if v_claim.claim_status <> 'CLAIMED'
     or v_claim.fencing_epoch <> 3
     or v_claim.task_state_version <> 2 then
    raise exception 'RECLAIMED_TASK_REPLACEMENT_CLAIM_INVALID';
  end if;
end;
$$;
 
-- Lease renewal extends only the current lease with matching owner/token/epoch.
do $$
declare
  v_renew record;
  v_expiry timestamptz;
  v_state text;
  v_epoch bigint;
  v_version bigint;
  v_event_count integer;
  v_failed boolean := false;
  v_idempotent record;
  v_replay record;
  v_conflict boolean := false;
begin
  insert into ils_aes_control.tasks (
    task_id, tenant_id, task_hash, source_revision, policy_generation, state,
    state_version, payload, payload_digest, attempt_count, max_attempts,
    expires_at, current_lease_epoch
  ) values (
    '14141414-aaaa-4aaa-8aaa-141414141414',
    '11111111-1111-4111-8111-111111111111',
    decode(repeat('a', 64), 'hex'), repeat('a', 40), 1, 'LEASED',
    0, '{"kind":"lease-renewal-smoke"}'::jsonb,
    decode(repeat('b', 64), 'hex'), 1, 3,
    clock_timestamp() + interval '1 hour', 1
  );

  insert into ils_aes_control.task_events (
    event_id, tenant_id, task_id, previous_version, next_version,
    event_type, actor_principal, reason_code, command_digest,
    event_payload, event_digest
  ) values (
    '14141414-bbbb-4bbb-8bbb-141414141414',
    '11111111-1111-4111-8111-111111111111',
    '14141414-aaaa-4aaa-8aaa-141414141414',
    -1, 0, 'TASK_ENQUEUED', 'ci:renew-setup', 'SMOKE_ENQUEUE',
    decode(repeat('1', 64), 'hex'), '{"state":"LEASED"}'::jsonb,
    decode(repeat('2', 64), 'hex')
  );

  insert into ils_aes_control.task_leases (
    lease_id, tenant_id, task_id, fencing_epoch, worker_principal,
    token_digest, issued_at, expires_at, kill_switch_generation
  ) values (
    '14141414-cccc-4ccc-8ccc-141414141414',
    '11111111-1111-4111-8111-111111111111',
    '14141414-aaaa-4aaa-8aaa-141414141414',
    1, 'ci:renew-worker', decode(repeat('3', 64), 'hex'),
    clock_timestamp(), clock_timestamp() + interval '30 seconds', 1
  );

  select * into v_renew from ils_aes_control.renew_task_lease(
    '11111111-1111-4111-8111-111111111111',
    '14141414-aaaa-4aaa-8aaa-141414141414',
    '14141414-cccc-4ccc-8ccc-141414141414',
    'ci:renew-worker', decode(repeat('3', 64), 'hex'), 1,
    '14141414-dddd-4ddd-8ddd-141414141414',
    decode(repeat('4', 64), 'hex'), decode(repeat('5', 64), 'hex'),
    interval '2 minutes'
  );
  if v_renew.renewal_status <> 'RENEWED'
     or v_renew.fencing_epoch <> 1
     or v_renew.task_state_version <> 1
     or v_renew.lease_expires_at <= clock_timestamp() + interval '30 seconds' then
    raise exception 'LEASE_RENEWAL_RESULT_INVALID';
  end if;

  select l.expires_at, t.state, t.current_lease_epoch, t.state_version
    into v_expiry, v_state, v_epoch, v_version
    from ils_aes_control.task_leases l
    join ils_aes_control.tasks t on t.tenant_id = l.tenant_id and t.task_id = l.task_id
   where l.lease_id = '14141414-cccc-4ccc-8ccc-141414141414';
  if v_expiry <> v_renew.lease_expires_at or v_state <> 'LEASED'
     or v_epoch <> 1 or v_version <> 1 then
    raise exception 'LEASE_RENEWAL_STATE_INVALID';
  end if;

  -- A response-loss retry must reuse the original event ID. The unique event
  -- constraint aborts the entire renewal subtransaction, including its lease
  -- extension and version update; callers must reconcile by event ID.
  v_failed := false;
  begin
    perform * from ils_aes_control.renew_task_lease(
      '11111111-1111-4111-8111-111111111111',
      '14141414-aaaa-4aaa-8aaa-141414141414',
      '14141414-cccc-4ccc-8ccc-141414141414',
      'ci:renew-worker', decode(repeat('3', 64), 'hex'), 1,
      '14141414-dddd-4ddd-8ddd-141414141414',
      decode(repeat('4', 64), 'hex'), decode(repeat('5', 64), 'hex'),
      interval '2 minutes'
    );
  exception when unique_violation then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'LEASE_RENEWAL_RESPONSE_LOSS_RETRY_NOT_REJECTED';
  end if;

  select l.expires_at, t.state_version into v_expiry, v_version
    from ils_aes_control.task_leases l
    join ils_aes_control.tasks t on t.tenant_id = l.tenant_id and t.task_id = l.task_id
   where l.lease_id = '14141414-cccc-4ccc-8ccc-141414141414';
  select count(*) into v_event_count from ils_aes_control.task_events
   where task_id = '14141414-aaaa-4aaa-8aaa-141414141414';
  if v_expiry <> v_renew.lease_expires_at or v_version <> 1 or v_event_count <> 2 then
    raise exception 'LEASE_RENEWAL_RETRY_MUTATED_STATE';
  end if;

  -- Wrong token digest cannot renew and cannot append an event or bump version.
  select * into v_renew from ils_aes_control.renew_task_lease(
    '11111111-1111-4111-8111-111111111111',
    '14141414-aaaa-4aaa-8aaa-141414141414',
    '14141414-cccc-4ccc-8ccc-141414141414',
    'ci:renew-worker', decode(repeat('9', 64), 'hex'), 1,
    '14141414-eeee-4eee-8eee-141414141414',
    decode(repeat('6', 64), 'hex'), decode(repeat('7', 64), 'hex'),
    interval '2 minutes'
  );
  if v_renew.renewal_status <> 'LEASE_NOT_CURRENT' then
    raise exception 'LEASE_RENEWAL_ACCEPTED_WRONG_TOKEN';
  end if;

  select state_version into v_version from ils_aes_control.tasks
   where task_id = '14141414-aaaa-4aaa-8aaa-141414141414';
  select count(*) into v_event_count from ils_aes_control.task_events
   where task_id = '14141414-aaaa-4aaa-8aaa-141414141414';
  if v_version <> 1 or v_event_count <> 2 then
    raise exception 'INVALID_LEASE_RENEWAL_MUTATED_STATE';
  end if;

  -- Idempotent wrapper persists the successful renewal receipt atomically.
  select * into v_idempotent from ils_aes_control.renew_task_lease_idempotent(
    '11111111-1111-4111-8111-111111111111',
    '14141414-aaaa-4aaa-8aaa-141414141414',
    '14141414-cccc-4ccc-8ccc-141414141414',
    'ci:renew-worker', decode(repeat('3', 64), 'hex'), 1,
    'renewal-idem-smoke-001', decode(repeat('8', 64), 'hex'),
    '14141414-ffff-4fff-8fff-141414141414',
    decode(repeat('9', 64), 'hex'), decode(repeat('a', 64), 'hex'),
    interval '2 minutes'
  );
  if v_idempotent.renewal_status <> 'RENEWED'
     or v_idempotent.replayed
     or v_idempotent.task_state_version <> 2 then
    raise exception 'LEASE_RENEWAL_IDEMPOTENT_FIRST_RESULT_INVALID';
  end if;

  select * into v_replay from ils_aes_control.renew_task_lease_idempotent(
    '11111111-1111-4111-8111-111111111111',
    '14141414-aaaa-4aaa-8aaa-141414141414',
    '14141414-cccc-4ccc-8ccc-141414141414',
    'ci:renew-worker', decode(repeat('3', 64), 'hex'), 1,
    'renewal-idem-smoke-001', decode(repeat('8', 64), 'hex'),
    '14141414-ffff-4fff-8fff-141414141414',
    decode(repeat('9', 64), 'hex'), decode(repeat('a', 64), 'hex'),
    interval '2 minutes'
  );
  if v_replay.renewal_status <> 'REPLAY' or not v_replay.replayed
     or v_replay.lease_expires_at <> v_idempotent.lease_expires_at
     or v_replay.task_state_version <> v_idempotent.task_state_version then
    raise exception 'LEASE_RENEWAL_IDEMPOTENT_REPLAY_INVALID';
  end if;

  select l.expires_at, t.state_version into v_expiry, v_version
    from ils_aes_control.task_leases l
    join ils_aes_control.tasks t on t.tenant_id = l.tenant_id and t.task_id = l.task_id
   where l.lease_id = '14141414-cccc-4ccc-8ccc-141414141414';
  select count(*) into v_event_count from ils_aes_control.task_events
   where task_id = '14141414-aaaa-4aaa-8aaa-141414141414';
  if v_expiry <> v_idempotent.lease_expires_at or v_version <> 2 or v_event_count <> 3 then
    raise exception 'LEASE_RENEWAL_IDEMPOTENT_REPLAY_MUTATED_STATE';
  end if;

  begin
    perform * from ils_aes_control.renew_task_lease_idempotent(
      '11111111-1111-4111-8111-111111111111',
      '14141414-aaaa-4aaa-8aaa-141414141414',
      '14141414-cccc-4ccc-8ccc-141414141414',
      'ci:renew-worker', decode(repeat('3', 64), 'hex'), 1,
      'renewal-idem-smoke-001', decode(repeat('b', 64), 'hex'),
      '14141414-ffff-4fff-8fff-141414141414',
      decode(repeat('9', 64), 'hex'), decode(repeat('a', 64), 'hex'),
      interval '2 minutes'
    );
  exception when raise_exception then
    if sqlerrm = 'ILS_AES_RENEW_IDEMPOTENCY_CONFLICT' then
      v_conflict := true;
    else
      raise;
    end if;
  end;
  if not v_conflict then
    raise exception 'LEASE_RENEWAL_IDEMPOTENCY_CONFLICT_ACCEPTED';
  end if;

  select l.expires_at, t.state_version into v_expiry, v_version
    from ils_aes_control.task_leases l
    join ils_aes_control.tasks t on t.tenant_id = l.tenant_id and t.task_id = l.task_id
   where l.lease_id = '14141414-cccc-4ccc-8ccc-141414141414';
  select count(*) into v_event_count from ils_aes_control.task_events
   where task_id = '14141414-aaaa-4aaa-8aaa-141414141414';
  if v_expiry <> v_idempotent.lease_expires_at or v_version <> 2 or v_event_count <> 3 then
    raise exception 'LEASE_RENEWAL_IDEMPOTENCY_CONFLICT_MUTATED_STATE';
  end if;
end;
$$;

-- Exercise RLS as a non-owner, non-BYPASSRLS role with explicit table privileges.
set local role ils_aes_app_test;
do $$
declare
  v_visible integer;
  v_denied boolean := false;
begin
  -- A caller may set a custom GUC, but no policy may treat it as authority.
  perform set_config('app.tenant_id', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
  select count(*) into v_visible from ils_aes_control.tasks;
  if v_visible <> 0 then raise exception 'APP_ROLE_CAN_READ_WITHOUT_TENANT_POLICY'; end if;

  begin
    insert into ils_aes_control.tasks (
      task_id, tenant_id, task_hash, source_revision, policy_generation, state,
      state_version, payload, payload_digest, max_attempts, expires_at
    ) values (
      '99999999-9999-4999-8999-999999999999',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      decode(repeat('c', 64), 'hex'), repeat('c', 40), 0, 'QUEUED',
      0, '{"kind":"rls-deny-test"}'::jsonb, decode(repeat('c', 64), 'hex'),
      1, clock_timestamp() + interval '1 hour'
    );
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then raise exception 'APP_ROLE_CAN_INSERT_WITHOUT_TENANT_POLICY'; end if;
end;
$$;
reset role;

rollback;
