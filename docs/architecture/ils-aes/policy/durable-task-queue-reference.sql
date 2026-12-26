-- ILS-AES PostgreSQL durable queue reference schema.
-- DESIGN ARTIFACT ONLY. NOT A SUPABASE MIGRATION. DO NOT APPLY.
-- No roles, grants, credentials, extensions, policies or live objects are provisioned here.

create schema if not exists ils_aes_control;

create table ils_aes_control.control_state (
  singleton boolean primary key default true check (singleton),
  kill_switch_active boolean not null default true,
  kill_switch_generation bigint not null default 0 check (kill_switch_generation >= 0),
  minimum_policy_generation bigint not null default 0 check (minimum_policy_generation >= 0),
  updated_at timestamptz not null default clock_timestamp()
);

-- Fail closed on a fresh schema: the singleton stop row must exist before any claim.
insert into ils_aes_control.control_state (singleton, kill_switch_active, kill_switch_generation, minimum_policy_generation)
values (true, true, 0, 0)
on conflict (singleton) do nothing;

create table ils_aes_control.tasks (
  task_id uuid primary key,
  tenant_id uuid not null,
  task_hash bytea not null check (octet_length(task_hash) = 32),
  source_revision text not null check (source_revision ~ '^(?:[a-f0-9]{40}|[a-f0-9]{64})$'),
  policy_generation bigint not null check (policy_generation >= 0),
  state text not null check (state in (
    'QUEUED', 'LEASED', 'RUNNING', 'VERIFYING', 'RETRY_WAIT',
    'WAITING_HUMAN_APPROVAL', 'SUCCEEDED', 'FAILED_FINAL',
    'CANCEL_REQUESTED', 'CANCELLED', 'EXPIRED', 'QUARANTINED',
    'RECOVERY_REQUIRED', 'HOLD'
  )),
  state_version bigint not null default 0 check (state_version >= 0),
  payload jsonb not null,
  payload_digest bytea not null check (octet_length(payload_digest) = 32),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  max_attempts integer not null check (max_attempts between 1 and 20),
  next_attempt_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  current_lease_epoch bigint not null default 0 check (current_lease_epoch >= 0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (tenant_id, task_id),
  check (expires_at > created_at),
  check (attempt_count <= max_attempts)
);

create index tasks_claimable_idx
  on ils_aes_control.tasks (next_attempt_at, created_at)
  where state in ('QUEUED', 'RETRY_WAIT');

create index tasks_tenant_state_idx
  on ils_aes_control.tasks (tenant_id, state, updated_at desc);

create table ils_aes_control.task_events (
  event_sequence bigint generated always as identity primary key,
  event_id uuid not null unique,
  tenant_id uuid not null,
  task_id uuid not null,
  previous_version bigint not null check (previous_version >= -1),
  next_version bigint not null check (next_version = previous_version + 1),
  event_type text not null check (event_type ~ '^[A-Z][A-Z0-9_]{1,63}$'),
  actor_principal text not null check (length(actor_principal) between 1 and 256),
  reason_code text not null check (length(reason_code) between 1 and 128),
  command_digest bytea not null check (octet_length(command_digest) = 32),
  event_payload jsonb not null,
  previous_event_digest bytea check (previous_event_digest is null or octet_length(previous_event_digest) = 32),
  event_digest bytea not null check (octet_length(event_digest) = 32),
  occurred_at timestamptz not null default clock_timestamp(),
  unique (task_id, next_version),
  unique (task_id, event_id),
  foreign key (tenant_id, task_id)
    references ils_aes_control.tasks (tenant_id, task_id)
    on delete restrict
);

create table ils_aes_control.task_idempotency (
  tenant_id uuid not null,
  task_id uuid not null,
  idempotency_key text not null check (length(idempotency_key) between 1 and 128),
  command_digest bytea not null check (octet_length(command_digest) = 32),
  event_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (tenant_id, task_id, idempotency_key),
  foreign key (tenant_id, task_id)
    references ils_aes_control.tasks (tenant_id, task_id)
    on delete restrict,
  foreign key (task_id, event_id)
    references ils_aes_control.task_events (task_id, event_id)
    on delete restrict
);

create table ils_aes_control.task_leases (
  lease_id uuid primary key,
  tenant_id uuid not null,
  task_id uuid not null,
  fencing_epoch bigint not null check (fencing_epoch > 0),
  worker_principal text not null check (length(worker_principal) between 1 and 256),
  token_digest bytea not null check (octet_length(token_digest) = 32),
  issued_at timestamptz not null,
  expires_at timestamptz not null,
  kill_switch_generation bigint not null check (kill_switch_generation >= 0),
  revoked_at timestamptz,
  unique (task_id, fencing_epoch),
  unique (tenant_id, task_id, lease_id),
  foreign key (tenant_id, task_id)
    references ils_aes_control.tasks (tenant_id, task_id)
    on delete restrict,
  check (expires_at > issued_at),
  check (revoked_at is null or revoked_at >= issued_at)
);

-- A claim key is scoped to the authenticated worker principal, not to a task.
-- It prevents response-loss retries from silently claiming a second task.
create table ils_aes_control.claim_idempotency (
  worker_principal text not null check (length(worker_principal) between 1 and 256),
  idempotency_key text not null check (length(idempotency_key) between 1 and 128),
  request_digest bytea not null check (octet_length(request_digest) = 32),
  tenant_id uuid not null,
  task_id uuid not null,
  lease_id uuid not null,
  event_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (worker_principal, idempotency_key),
  foreign key (tenant_id, task_id, lease_id)
    references ils_aes_control.task_leases (tenant_id, task_id, lease_id)
    on delete restrict,
  foreign key (task_id, event_id)
    references ils_aes_control.task_events (task_id, event_id)
    on delete restrict
);

create index task_leases_current_idx
  on ils_aes_control.task_leases (tenant_id, task_id, fencing_epoch desc);

-- Event history is append-only for ordinary application roles. Privileged database
-- owners can still alter DDL; independent backup/audit custody remains necessary.
create function ils_aes_control.reject_event_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'ILS_AES_EVENT_LOG_APPEND_ONLY';
end;
$$;

create trigger task_events_no_update
before update or delete on ils_aes_control.task_events
for each row execute function ils_aes_control.reject_event_mutation();

-- RLS is enabled with no policies: default deny until a separately reviewed
-- principal/tenant authorization design is supplied. No grants are issued here.
alter table ils_aes_control.control_state enable row level security;
alter table ils_aes_control.tasks enable row level security;
alter table ils_aes_control.task_events enable row level security;
alter table ils_aes_control.task_idempotency enable row level security;
alter table ils_aes_control.task_leases enable row level security;
alter table ils_aes_control.claim_idempotency enable row level security;

-- The control row is the durable stop/policy floor. Until a separately
-- authenticated human-clear protocol exists, direct SQL must never clear the
-- kill switch or roll either monotonic generation backwards.
create function ils_aes_control.enforce_control_state_monotonicity()
returns trigger
language plpgsql
as $$
begin
  if old.singleton is distinct from new.singleton then
    raise exception 'ILS_AES_CONTROL_SINGLETON_IMMUTABLE';
  end if;
  if new.kill_switch_generation < old.kill_switch_generation then
    raise exception 'ILS_AES_KILL_SWITCH_GENERATION_ROLLBACK';
  end if;
  if new.minimum_policy_generation < old.minimum_policy_generation then
    raise exception 'ILS_AES_POLICY_GENERATION_ROLLBACK';
  end if;
  if old.kill_switch_active and not new.kill_switch_active then
    raise exception 'ILS_AES_KILL_SWITCH_CLEAR_REQUIRES_APPROVED_PROTOCOL';
  end if;
  if not old.kill_switch_active and new.kill_switch_active
     and new.kill_switch_generation <= old.kill_switch_generation then
    raise exception 'ILS_AES_KILL_SWITCH_REENABLE_REQUIRES_NEW_GENERATION';
  end if;
  return new;
end;
$$;

create trigger control_state_monotonic_update
before update on ils_aes_control.control_state
for each row execute function ils_aes_control.enforce_control_state_monotonicity();

create function ils_aes_control.reject_control_state_delete()
returns trigger
language plpgsql
as $$
begin
  raise exception 'ILS_AES_CONTROL_STATE_DELETE_FORBIDDEN';
end;
$$;

create trigger control_state_no_delete
before delete on ils_aes_control.control_state
for each row execute function ils_aes_control.reject_control_state_delete();

-- Atomic, tenant-scoped queue claim reference procedure.
-- DESIGN ONLY: no EXECUTE privilege is issued; PUBLIC execution is revoked below.
-- Worker identity and tenant membership MUST be authenticated by a separately
-- reviewed adapter before this function can be exposed to any application role.
create function ils_aes_control.claim_next_task(
  p_tenant_id uuid,
  p_worker_principal text,
  p_idempotency_key text,
  p_request_digest bytea,
  p_lease_id uuid,
  p_event_id uuid,
  p_token_digest bytea,
  p_command_digest bytea,
  p_event_digest bytea,
  p_lease_ttl interval
)
returns table (
  claim_status text,
  claimed_task_id uuid,
  claimed_tenant_id uuid,
  claimed_lease_id uuid,
  fencing_epoch bigint,
  lease_expires_at timestamptz,
  task_state_version bigint,
  replayed boolean
)
language plpgsql
as $$
declare
  v_control record;
  v_existing record;
  v_task record;
  v_now timestamptz;
  v_expires_at timestamptz;
  v_epoch bigint;
  v_next_version bigint;
  v_previous_event_digest bytea;
begin
  if p_tenant_id is null
     or p_worker_principal is null
     or length(p_worker_principal) not between 1 and 256
     or p_idempotency_key is null
     or length(p_idempotency_key) not between 1 and 128
     or p_request_digest is null or octet_length(p_request_digest) <> 32
     or p_lease_id is null or p_event_id is null
     or p_token_digest is null or octet_length(p_token_digest) <> 32
     or p_command_digest is null or octet_length(p_command_digest) <> 32
     or p_event_digest is null or octet_length(p_event_digest) <> 32
     or p_lease_ttl is null
     or p_lease_ttl < interval '1 second'
     or p_lease_ttl > interval '15 minutes' then
    raise exception 'ILS_AES_CLAIM_INPUT_INVALID';
  end if;

  -- Serialize concurrent uses of the same worker/idempotency key. Hash
  -- collisions can only cause extra serialization, never skip this check.
  perform pg_advisory_xact_lock(
    hashtextextended(p_worker_principal || ':' || p_idempotency_key, 0)
  );

  select * into v_existing
    from ils_aes_control.claim_idempotency
   where worker_principal = p_worker_principal
     and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.request_digest <> p_request_digest then
      raise exception 'ILS_AES_CLAIM_IDEMPOTENCY_CONFLICT';
    end if;
    return query
      select 'REPLAY_TOKEN_NOT_RETAINED'::text, v_existing.task_id,
             v_existing.tenant_id, v_existing.lease_id, l.fencing_epoch,
             l.expires_at, t.state_version, true
        from ils_aes_control.task_leases l
        join ils_aes_control.tasks t
          on t.tenant_id = l.tenant_id and t.task_id = l.task_id
       where l.tenant_id = v_existing.tenant_id
         and l.task_id = v_existing.task_id
         and l.lease_id = v_existing.lease_id;
    return;
  end if;

  -- A shared lock orders claims before a concurrent stop-row update. Once a
  -- stop update commits, later claims observe the new active generation.
  select kill_switch_active, kill_switch_generation, minimum_policy_generation
    into v_control
    from ils_aes_control.control_state
   where singleton = true
   for share;

  if not found then
    return query select 'HOLD_CONTROL_STATE_MISSING'::text, null::uuid, null::uuid,
      null::uuid, null::bigint, null::timestamptz, null::bigint, false;
    return;
  end if;
  if v_control.kill_switch_active then
    return query select 'HOLD_KILL_SWITCH_ACTIVE'::text, null::uuid, null::uuid,
      null::uuid, null::bigint, null::timestamptz, null::bigint, false;
    return;
  end if;

  v_now := clock_timestamp();

  select t.* into v_task
    from ils_aes_control.tasks t
   where t.tenant_id = p_tenant_id
     and t.state in ('QUEUED', 'RETRY_WAIT')
     and t.next_attempt_at <= v_now
     and t.expires_at > v_now
     and t.attempt_count < t.max_attempts
     and t.policy_generation >= v_control.minimum_policy_generation
   order by t.next_attempt_at, t.created_at, t.task_id
   limit 1
   for update skip locked;

  if not found then
    return query select 'EMPTY'::text, null::uuid, null::uuid,
      null::uuid, null::bigint, null::timestamptz, null::bigint, false;
    return;
  end if;

  v_epoch := v_task.current_lease_epoch + 1;
  v_next_version := v_task.state_version + 1;
  v_expires_at := least(v_now + p_lease_ttl, v_task.expires_at);

  update ils_aes_control.tasks
     set state = 'LEASED',
         state_version = v_next_version,
         current_lease_epoch = v_epoch,
         attempt_count = attempt_count + 1,
         updated_at = v_now
   where tenant_id = p_tenant_id and task_id = v_task.task_id;

  insert into ils_aes_control.task_leases (
    lease_id, tenant_id, task_id, fencing_epoch, worker_principal,
    token_digest, issued_at, expires_at, kill_switch_generation
  ) values (
    p_lease_id, p_tenant_id, v_task.task_id, v_epoch, p_worker_principal,
    p_token_digest, v_now, v_expires_at, v_control.kill_switch_generation
  );

  select event_digest into v_previous_event_digest
    from ils_aes_control.task_events
   where tenant_id = p_tenant_id and task_id = v_task.task_id
   order by next_version desc
   limit 1;

  insert into ils_aes_control.task_events (
    event_id, tenant_id, task_id, previous_version, next_version,
    event_type, actor_principal, reason_code, command_digest,
    event_payload, previous_event_digest, event_digest
  ) values (
    p_event_id, p_tenant_id, v_task.task_id, v_task.state_version, v_next_version,
    'TASK_LEASED', p_worker_principal, 'ATOMIC_WORKER_CLAIM', p_command_digest,
    jsonb_build_object('state', 'LEASED', 'lease_id', p_lease_id,
      'fencing_epoch', v_epoch, 'lease_expires_at', v_expires_at),
    v_previous_event_digest, p_event_digest
  );

  insert into ils_aes_control.task_idempotency (
    tenant_id, task_id, idempotency_key, command_digest, event_id
  ) values (
    p_tenant_id, v_task.task_id, p_idempotency_key, p_command_digest, p_event_id
  );

  insert into ils_aes_control.claim_idempotency (
    worker_principal, idempotency_key, request_digest,
    tenant_id, task_id, lease_id, event_id
  ) values (
    p_worker_principal, p_idempotency_key, p_request_digest,
    p_tenant_id, v_task.task_id, p_lease_id, p_event_id
  );

  return query select 'CLAIMED'::text, v_task.task_id, p_tenant_id,
    p_lease_id, v_epoch, v_expires_at, v_next_version, false;
end;
$$;

-- PostgreSQL makes EXECUTE available to PUBLIC by default. Keep this reference function
-- closed until a reviewed authenticated adapter and role grants exist.
revoke all on function ils_aes_control.claim_next_task(
  uuid, text, text, bytea, uuid, uuid, bytea, bytea, bytea, interval
) from public;

-- Expired-lease recovery fences the old worker before returning the task to
-- retry, terminal, cancellation or HOLD state. No raw lease token is accepted.
create function ils_aes_control.reclaim_expired_lease(
  p_tenant_id uuid,
  p_task_id uuid,
  p_actor_principal text,
  p_event_id uuid,
  p_command_digest bytea,
  p_event_digest bytea,
  p_retry_backoff interval
)
returns table (
  reclaim_status text,
  reclaimed_task_id uuid,
  reclaimed_tenant_id uuid,
  resulting_state text,
  new_fencing_epoch bigint,
  new_state_version bigint,
  revoked_lease_id uuid
)
language plpgsql
as $$
declare
  v_control record;
  v_task record;
  v_lease record;
  v_now timestamptz;
  v_new_epoch bigint;
  v_new_version bigint;
  v_result_state text;
  v_previous_event_digest bytea;
begin
  if p_tenant_id is null or p_task_id is null
     or p_actor_principal is null
     or length(p_actor_principal) not between 1 and 256
     or p_event_id is null
     or p_command_digest is null or octet_length(p_command_digest) <> 32
     or p_event_digest is null or octet_length(p_event_digest) <> 32
     or p_retry_backoff is null
     or p_retry_backoff < interval '0 seconds'
     or p_retry_backoff > interval '15 minutes' then
    raise exception 'ILS_AES_RECLAIM_INPUT_INVALID';
  end if;

  select kill_switch_active, kill_switch_generation, minimum_policy_generation
    into v_control
    from ils_aes_control.control_state
   where singleton = true
   for share;

  if not found then
    return query select 'HOLD_CONTROL_STATE_MISSING'::text, p_task_id, p_tenant_id,
      null::text, null::bigint, null::bigint, null::uuid;
    return;
  end if;

  select t.* into v_task
    from ils_aes_control.tasks t
   where t.tenant_id = p_tenant_id
     and t.task_id = p_task_id
     and t.state in ('LEASED', 'RUNNING', 'VERIFYING', 'CANCEL_REQUESTED')
   for update;

  if not found then
    return query select 'EMPTY'::text, p_task_id, p_tenant_id,
      null::text, null::bigint, null::bigint, null::uuid;
    return;
  end if;

  select l.* into v_lease
    from ils_aes_control.task_leases l
   where l.tenant_id = p_tenant_id
     and l.task_id = p_task_id
     and l.fencing_epoch = v_task.current_lease_epoch
     and l.revoked_at is null
   order by l.issued_at desc
   limit 1
   for update;

  if not found then
    return query select 'EMPTY'::text, p_task_id, p_tenant_id,
      null::text, null::bigint, null::bigint, null::uuid;
    return;
  end if;

  -- Sample trusted database time only after task and lease locks are held.
  v_now := clock_timestamp();

  if v_lease.expires_at > v_now then
    return query select 'EMPTY'::text, p_task_id, p_tenant_id,
      null::text, null::bigint, null::bigint, null::uuid;
    return;
  end if;

  v_new_epoch := v_task.current_lease_epoch + 1;
  v_new_version := v_task.state_version + 1;

  if v_task.expires_at <= v_now then
    v_result_state := 'EXPIRED';
  elsif v_task.state = 'CANCEL_REQUESTED' then
    v_result_state := 'CANCELLED';
  elsif v_task.attempt_count >= v_task.max_attempts then
    v_result_state := 'FAILED_FINAL';
  elsif v_control.kill_switch_active
     or v_task.policy_generation < v_control.minimum_policy_generation then
    v_result_state := 'HOLD';
  else
    v_result_state := 'RETRY_WAIT';
  end if;

  update ils_aes_control.task_leases
     set revoked_at = v_now
   where lease_id = v_lease.lease_id;

  update ils_aes_control.tasks
     set state = v_result_state,
         state_version = v_new_version,
         current_lease_epoch = v_new_epoch,
         next_attempt_at = case
           when v_result_state = 'RETRY_WAIT'
             then least(v_now + p_retry_backoff, expires_at)
           else next_attempt_at
         end,
         updated_at = v_now
   where tenant_id = p_tenant_id and task_id = p_task_id;

  select event_digest into v_previous_event_digest
    from ils_aes_control.task_events
   where tenant_id = p_tenant_id and task_id = p_task_id
   order by next_version desc
   limit 1;

  insert into ils_aes_control.task_events (
    event_id, tenant_id, task_id, previous_version, next_version,
    event_type, actor_principal, reason_code, command_digest,
    event_payload, previous_event_digest, event_digest
  ) values (
    p_event_id, p_tenant_id, p_task_id, v_task.state_version, v_new_version,
    'TASK_LEASE_RECLAIMED', p_actor_principal, 'EXPIRED_LEASE_RECLAIMED',
    p_command_digest,
    jsonb_build_object('state', v_result_state,
      'revoked_lease_id', v_lease.lease_id,
      'previous_fencing_epoch', v_task.current_lease_epoch,
      'new_fencing_epoch', v_new_epoch,
      'kill_switch_generation', v_control.kill_switch_generation),
    v_previous_event_digest, p_event_digest
  );

  return query select 'RECLAIMED'::text, p_task_id, p_tenant_id,
    v_result_state, v_new_epoch, v_new_version, v_lease.lease_id;
end;
$$;

-- No application role can execute this design function until identity,
-- scheduler authorization and sink-side fencing have been independently reviewed.
revoke all on function ils_aes_control.reclaim_expired_lease(
  uuid, uuid, text, uuid, bytea, bytea, interval
) from public;



-- Lease renewal reference procedure. Renewal is allowed only for the current,
-- unrevoked, unexpired lease with matching worker, token digest, fencing epoch
-- and stop generation. This function remains inaccessible to application roles.
create function ils_aes_control.renew_task_lease(
  p_tenant_id uuid,
  p_task_id uuid,
  p_lease_id uuid,
  p_worker_principal text,
  p_token_digest bytea,
  p_expected_fencing_epoch bigint,
  p_event_id uuid,
  p_command_digest bytea,
  p_event_digest bytea,
  p_lease_ttl interval
)
returns table (
  renewal_status text,
  renewed_task_id uuid,
  renewed_tenant_id uuid,
  renewed_lease_id uuid,
  fencing_epoch bigint,
  lease_expires_at timestamptz,
  task_state_version bigint
)
language plpgsql
as $$
declare
  v_control record;
  v_task record;
  v_lease record;
  v_now timestamptz;
  v_new_expiry timestamptz;
  v_next_version bigint;
  v_previous_event_digest bytea;
begin
  if p_tenant_id is null or p_task_id is null or p_lease_id is null
     or p_worker_principal is null
     or length(p_worker_principal) not between 1 and 256
     or p_token_digest is null or octet_length(p_token_digest) <> 32
     or p_expected_fencing_epoch is null or p_expected_fencing_epoch < 1
     or p_event_id is null
     or p_command_digest is null or octet_length(p_command_digest) <> 32
     or p_event_digest is null or octet_length(p_event_digest) <> 32
     or p_lease_ttl is null
     or p_lease_ttl < interval '1 second'
     or p_lease_ttl > interval '15 minutes' then
    raise exception 'ILS_AES_RENEW_INPUT_INVALID';
  end if;

  -- Share-lock the stop/policy row so a concurrent stop is ordered against
  -- renewal exactly as it is against claim. Stop wins for later renewals.
  select kill_switch_active, kill_switch_generation, minimum_policy_generation
    into v_control
    from ils_aes_control.control_state
   where singleton = true
   for share;

  if not found then
    return query select 'HOLD_CONTROL_STATE_MISSING'::text, p_task_id, p_tenant_id,
      p_lease_id, null::bigint, null::timestamptz, null::bigint;
    return;
  end if;
  if v_control.kill_switch_active then
    return query select 'HOLD_KILL_SWITCH_ACTIVE'::text, p_task_id, p_tenant_id,
      p_lease_id, p_expected_fencing_epoch, null::timestamptz, null::bigint;
    return;
  end if;

  -- Lock task and lease first. A timestamp sampled before either lock can
  -- become stale while waiting, allowing an already-expired lease to renew.
  -- The stop row remains share-locked above, preserving stop-vs-renew ordering.
  select t.* into v_task
    from ils_aes_control.tasks t
   where t.tenant_id = p_tenant_id and t.task_id = p_task_id
   for update;

  if not found then
    return query select 'LEASE_NOT_CURRENT'::text, p_task_id, p_tenant_id,
      p_lease_id, p_expected_fencing_epoch, null::timestamptz, null::bigint;
    return;
  end if;

  if v_task.current_lease_epoch <> p_expected_fencing_epoch
     or v_task.policy_generation < v_control.minimum_policy_generation
     or v_task.state not in ('LEASED', 'RUNNING', 'VERIFYING') then
    return query select 'LEASE_NOT_CURRENT'::text, p_task_id, p_tenant_id,
      p_lease_id, v_task.current_lease_epoch, null::timestamptz, v_task.state_version;
    return;
  end if;

  select l.* into v_lease
    from ils_aes_control.task_leases l
   where l.tenant_id = p_tenant_id
     and l.task_id = p_task_id
     and l.lease_id = p_lease_id
     and l.worker_principal = p_worker_principal
     and l.fencing_epoch = p_expected_fencing_epoch
     and l.token_digest = p_token_digest
     and l.kill_switch_generation = v_control.kill_switch_generation
     and l.revoked_at is null
   for update;

  if not found then
    return query select 'LEASE_NOT_CURRENT'::text, p_task_id, p_tenant_id,
      p_lease_id, v_task.current_lease_epoch, null::timestamptz, v_task.state_version;
    return;
  end if;

  -- Sample trusted database time only after all serialization locks are held.
  v_now := clock_timestamp();
  if v_task.expires_at <= v_now or v_lease.expires_at <= v_now then
    return query select 'LEASE_NOT_CURRENT'::text, p_task_id, p_tenant_id,
      p_lease_id, v_task.current_lease_epoch, null::timestamptz, v_task.state_version;
    return;
  end if;

  v_new_expiry := least(v_now + p_lease_ttl, v_task.expires_at);
  if v_new_expiry <= v_lease.expires_at then
    return query select 'LEASE_RENEWAL_NOT_EXTENDED'::text, p_task_id, p_tenant_id,
      p_lease_id, p_expected_fencing_epoch, v_lease.expires_at, v_task.state_version;
    return;
  end if;

  v_next_version := v_task.state_version + 1;
  update ils_aes_control.task_leases
     set expires_at = v_new_expiry
   where lease_id = p_lease_id;

  update ils_aes_control.tasks
     set state_version = v_next_version, updated_at = v_now
   where tenant_id = p_tenant_id and task_id = p_task_id;

  select event_digest into v_previous_event_digest
    from ils_aes_control.task_events
   where tenant_id = p_tenant_id and task_id = p_task_id
   order by next_version desc
   limit 1;

  insert into ils_aes_control.task_events (
    event_id, tenant_id, task_id, previous_version, next_version,
    event_type, actor_principal, reason_code, command_digest,
    event_payload, previous_event_digest, event_digest
  ) values (
    p_event_id, p_tenant_id, p_task_id, v_task.state_version, v_next_version,
    'TASK_LEASE_RENEWED', p_worker_principal, 'CURRENT_LEASE_RENEWAL',
    p_command_digest,
    jsonb_build_object('state', v_task.state, 'lease_id', p_lease_id,
      'fencing_epoch', p_expected_fencing_epoch,
      'lease_expires_at', v_new_expiry,
      'kill_switch_generation', v_control.kill_switch_generation),
    v_previous_event_digest, p_event_digest
  );

  return query select 'RENEWED'::text, p_task_id, p_tenant_id,
    p_lease_id, p_expected_fencing_epoch, v_new_expiry, v_next_version;
end;
$$;

revoke all on function ils_aes_control.renew_task_lease(
  uuid, uuid, uuid, text, bytea, bigint, uuid, bytea, bytea, interval
) from public;


-- Successful lease renewals have a durable idempotency receipt. This ledger is
-- separate from task_idempotency (which is task-command scoped) and is keyed
-- by the worker principal plus caller-persisted renewal key. The request digest
-- is caller-supplied and compared, not independently recomputed by this SQL.
create table ils_aes_control.lease_renewal_idempotency (
  worker_principal text not null check (length(worker_principal) between 1 and 256),
  idempotency_key text not null check (length(idempotency_key) between 1 and 128),
  request_digest bytea not null check (octet_length(request_digest) = 32),
  tenant_id uuid not null,
  task_id uuid not null,
  lease_id uuid not null,
  token_digest bytea not null check (octet_length(token_digest) = 32),
  expected_fencing_epoch bigint not null check (expected_fencing_epoch > 0),
  event_id uuid not null,
  command_digest bytea not null check (octet_length(command_digest) = 32),
  event_digest bytea not null check (octet_length(event_digest) = 32),
  lease_ttl interval not null check (lease_ttl between interval '1 second' and interval '15 minutes'),
  renewal_status text not null check (renewal_status = 'RENEWED'),
  lease_expires_at timestamptz not null,
  task_state_version bigint not null check (task_state_version > 0),
  created_at timestamptz not null default clock_timestamp(),
  primary key (worker_principal, idempotency_key),
  foreign key (tenant_id, task_id, lease_id)
    references ils_aes_control.task_leases (tenant_id, task_id, lease_id)
    on delete restrict,
  foreign key (task_id, event_id)
    references ils_aes_control.task_events (task_id, event_id)
    on delete restrict
);

alter table ils_aes_control.lease_renewal_idempotency enable row level security;

-- Idempotent renewal wrapper: serialize a worker key before entering the
-- existing control -> task -> lease lock order. A successful renewal and its
-- replay receipt commit in the same transaction. Only successful mutations
-- are memoized; non-mutating HOLD/NOT_CURRENT results may be retried later.
create function ils_aes_control.renew_task_lease_idempotent(
  p_tenant_id uuid,
  p_task_id uuid,
  p_lease_id uuid,
  p_worker_principal text,
  p_token_digest bytea,
  p_expected_fencing_epoch bigint,
  p_idempotency_key text,
  p_request_digest bytea,
  p_event_id uuid,
  p_command_digest bytea,
  p_event_digest bytea,
  p_lease_ttl interval
)
returns table (
  renewal_status text,
  renewed_task_id uuid,
  renewed_tenant_id uuid,
  renewed_lease_id uuid,
  fencing_epoch bigint,
  lease_expires_at timestamptz,
  task_state_version bigint,
  replayed boolean
)
language plpgsql
as $$
declare
  v_existing record;
  v_renewal record;
begin
  if p_tenant_id is null or p_task_id is null or p_lease_id is null
     or p_worker_principal is null
     or length(p_worker_principal) not between 1 and 256
     or p_token_digest is null or octet_length(p_token_digest) <> 32
     or p_expected_fencing_epoch is null or p_expected_fencing_epoch < 1
     or p_idempotency_key is null
     or length(p_idempotency_key) not between 1 and 128
     or p_request_digest is null or octet_length(p_request_digest) <> 32
     or p_event_id is null
     or p_command_digest is null or octet_length(p_command_digest) <> 32
     or p_event_digest is null or octet_length(p_event_digest) <> 32
     or p_lease_ttl is null
     or p_lease_ttl < interval '1 second'
     or p_lease_ttl > interval '15 minutes' then
    raise exception 'ILS_AES_RENEW_IDEMPOTENCY_INPUT_INVALID';
  end if;

  -- Hash collisions only serialize unrelated keys; they cannot merge their
  -- ledger identities because the table primary key remains authoritative.
  perform pg_advisory_xact_lock(hashtextextended(
    p_worker_principal || ':' || p_idempotency_key, 0
  ));

  select * into v_existing
    from ils_aes_control.lease_renewal_idempotency
   where worker_principal = p_worker_principal
     and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.request_digest <> p_request_digest
       or v_existing.tenant_id <> p_tenant_id
       or v_existing.task_id <> p_task_id
       or v_existing.lease_id <> p_lease_id
       or v_existing.token_digest <> p_token_digest
       or v_existing.expected_fencing_epoch <> p_expected_fencing_epoch
       or v_existing.event_id <> p_event_id
       or v_existing.command_digest <> p_command_digest
       or v_existing.event_digest <> p_event_digest
       or v_existing.lease_ttl <> p_lease_ttl then
      raise exception 'ILS_AES_RENEW_IDEMPOTENCY_CONFLICT';
    end if;

    return query select 'REPLAY'::text, v_existing.task_id, v_existing.tenant_id,
      v_existing.lease_id, v_existing.expected_fencing_epoch,
      v_existing.lease_expires_at, v_existing.task_state_version, true;
    return;
  end if;

  select * into v_renewal from ils_aes_control.renew_task_lease(
    p_tenant_id, p_task_id, p_lease_id, p_worker_principal,
    p_token_digest, p_expected_fencing_epoch, p_event_id,
    p_command_digest, p_event_digest, p_lease_ttl
  );

  if v_renewal.renewal_status = 'RENEWED' then
    insert into ils_aes_control.lease_renewal_idempotency (
      worker_principal, idempotency_key, request_digest,
      tenant_id, task_id, lease_id, token_digest, expected_fencing_epoch,
      event_id, command_digest, event_digest, lease_ttl,
      renewal_status, lease_expires_at, task_state_version
    ) values (
      p_worker_principal, p_idempotency_key, p_request_digest,
      p_tenant_id, p_task_id, p_lease_id, p_token_digest, p_expected_fencing_epoch,
      p_event_id, p_command_digest, p_event_digest, p_lease_ttl,
      v_renewal.renewal_status, v_renewal.lease_expires_at,
      v_renewal.task_state_version
    );
  end if;

  return query select v_renewal.renewal_status, v_renewal.renewed_task_id,
    v_renewal.renewed_tenant_id, v_renewal.renewed_lease_id,
    v_renewal.fencing_epoch, v_renewal.lease_expires_at,
    v_renewal.task_state_version, false;
end;
$$;

revoke all on function ils_aes_control.renew_task_lease_idempotent(
  uuid, uuid, uuid, text, bytea, bigint, text, bytea, uuid, bytea, bytea, interval
) from public;
