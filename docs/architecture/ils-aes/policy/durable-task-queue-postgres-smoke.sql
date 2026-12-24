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
     and c.relname in ('control_state','tasks','task_events','task_idempotency','task_leases')
     and c.relrowsecurity;
  if v_rls_count <> 5 then raise exception 'RLS_NOT_ENABLED_ON_ALL_TABLES'; end if;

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
