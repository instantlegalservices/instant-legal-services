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
  foreign key (tenant_id, task_id)
    references ils_aes_control.tasks (tenant_id, task_id)
    on delete restrict,
  check (expires_at > issued_at),
  check (revoked_at is null or revoked_at >= issued_at)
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
