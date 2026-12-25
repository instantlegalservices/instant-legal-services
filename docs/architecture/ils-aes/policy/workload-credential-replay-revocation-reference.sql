-- ILS-AES workload credential replay and key revocation reference.
-- DESIGN / DISPOSABLE-CI ONLY. NOT A SUPABASE MIGRATION. DO NOT APPLY.
-- Caller-supplied claims are NOT authenticated by this SQL. No roles or grants.

create schema if not exists ils_aes_identity;

create table ils_aes_identity.workload_keys (
  issuer_id text not null check (length(issuer_id) between 1 and 256),
  key_id text not null check (length(key_id) between 1 and 256),
  algorithm text not null check (algorithm = 'Ed25519'),
  purpose text not null check (purpose = 'ils-aes-workload-authentication'),
  status text not null check (status in ('active', 'revoked', 'retired')),
  key_generation bigint not null check (key_generation > 0),
  public_key_sha256 bytea not null check (octet_length(public_key_sha256) = 32),
  not_before timestamptz not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (issuer_id, key_id),
  check (expires_at > not_before),
  check (revoked_at is null or revoked_at >= not_before),
  check ((status = 'revoked') = (revoked_at is not null))
);

-- One-time credential IDs are globally unique per issuer. Store only digests
-- and bounded metadata, never bearer credentials or signature bytes.
create table ils_aes_identity.workload_credential_jti (
  issuer_id text not null check (length(issuer_id) between 1 and 256),
  jti text not null check (length(jti) between 1 and 256),
  key_id text not null,
  key_generation bigint not null check (key_generation > 0),
  credential_sha256 bytea not null check (octet_length(credential_sha256) = 32),
  credential_expires_at timestamptz not null,
  consumed_at timestamptz not null default clock_timestamp(),
  primary key (issuer_id, jti),
  foreign key (issuer_id, key_id)
    references ils_aes_identity.workload_keys (issuer_id, key_id)
    on delete restrict
);

create index workload_credential_jti_expiry_idx
  on ils_aes_identity.workload_credential_jti (credential_expires_at);

alter table ils_aes_identity.workload_keys enable row level security;
alter table ils_aes_identity.workload_credential_jti enable row level security;

-- Serializes nonce consumption with key revocation/rotation by locking the
-- exact key row FOR UPDATE before checking status/generation and inserting JTI.
-- Caller must independently verify signature and authenticated adapter identity.
create function ils_aes_identity.consume_workload_credential_jti(
  p_issuer_id text,
  p_key_id text,
  p_key_generation bigint,
  p_jti text,
  p_credential_sha256 bytea,
  p_credential_expires_at timestamptz
)
returns table (consume_status text, consumed_at timestamptz)
language plpgsql
as $$
declare
  v_key record;
  v_now timestamptz;
  v_existing record;
  v_consumed_at timestamptz;
begin
  if p_issuer_id is null or length(p_issuer_id) not between 1 and 256
     or p_key_id is null or length(p_key_id) not between 1 and 256
     or p_key_generation is null or p_key_generation < 1
     or p_jti is null or length(p_jti) not between 1 and 256
     or p_credential_sha256 is null or octet_length(p_credential_sha256) <> 32
     or p_credential_expires_at is null then
    return query select 'DENY_INVALID_INPUT'::text, null::timestamptz;
    return;
  end if;

  select k.* into v_key
    from ils_aes_identity.workload_keys k
   where k.issuer_id = p_issuer_id and k.key_id = p_key_id
   for update;

  if not found then
    return query select 'DENY_KEY_UNKNOWN'::text, null::timestamptz;
    return;
  end if;

  -- Sample time only after acquiring the serialization lock. A timestamp
  -- captured before a long lock wait could otherwise authorize an expired
  -- credential using stale pre-wait time.
  v_now := clock_timestamp();

  if v_key.algorithm <> 'Ed25519'
     or v_key.purpose <> 'ils-aes-workload-authentication'
     or v_key.status <> 'active'
     or v_key.revoked_at is not null
     or v_key.key_generation <> p_key_generation
     or v_now < v_key.not_before or v_now >= v_key.expires_at
     or p_credential_expires_at <= v_now
     or p_credential_expires_at > v_key.expires_at then
    return query select 'DENY_KEY_STALE_OR_INACTIVE'::text, null::timestamptz;
    return;
  end if;

  insert into ils_aes_identity.workload_credential_jti
    (issuer_id, jti, key_id, key_generation, credential_sha256, credential_expires_at)
  values
    (p_issuer_id, p_jti, p_key_id, p_key_generation, p_credential_sha256, p_credential_expires_at)
  on conflict (issuer_id, jti) do nothing
  returning workload_credential_jti.consumed_at into v_consumed_at;

  if found then
    return query select 'CONSUMED'::text, v_consumed_at;
    return;
  end if;

  select j.* into v_existing
    from ils_aes_identity.workload_credential_jti j
   where j.issuer_id = p_issuer_id and j.jti = p_jti;

  if v_existing.credential_sha256 = p_credential_sha256
     and v_existing.key_id = p_key_id
     and v_existing.key_generation = p_key_generation then
    return query select 'DENY_REPLAY'::text, v_existing.consumed_at;
  else
    return query select 'DENY_JTI_COLLISION'::text, v_existing.consumed_at;
  end if;
end;
$$;

-- A revocation update takes the same row lock as JTI consumption. Whichever
-- transaction obtains the lock first defines the serial order. Revocation
-- increments the generation so a stale signed credential cannot be consumed.
create function ils_aes_identity.revoke_workload_key(
  p_issuer_id text,
  p_key_id text,
  p_expected_generation bigint
)
returns table (revoke_status text, new_generation bigint, revoked_at timestamptz)
language plpgsql
as $$
declare
  v_key record;
  v_now timestamptz;
begin
  if p_issuer_id is null or length(p_issuer_id) not between 1 and 256
     or p_key_id is null or length(p_key_id) not between 1 and 256
     or p_expected_generation is null or p_expected_generation < 1 then
    return query select 'DENY_INVALID_INPUT'::text, null::bigint, null::timestamptz;
    return;
  end if;

  select k.* into v_key
    from ils_aes_identity.workload_keys k
   where k.issuer_id = p_issuer_id and k.key_id = p_key_id
   for update;

  if not found then
    return query select 'NOT_FOUND'::text, null::bigint, null::timestamptz;
    return;
  end if;
  if v_key.status <> 'active' or v_key.key_generation <> p_expected_generation then
    return query select 'STALE_OR_ALREADY_REVOKED'::text, v_key.key_generation, v_key.revoked_at;
    return;
  end if;

  v_now := clock_timestamp();
  update ils_aes_identity.workload_keys
     set status = 'revoked',
         key_generation = key_generation + 1,
         revoked_at = v_now,
         updated_at = v_now
   where issuer_id = p_issuer_id and key_id = p_key_id
  returning workload_keys.key_generation, workload_keys.revoked_at
       into v_key.key_generation, v_key.revoked_at;

  return query select 'REVOKED'::text, v_key.key_generation, v_key.revoked_at;
end;
$$;

-- Defense in depth for privileged mistakes: key identity/material and lifecycle
-- are immutable after enrolment; terminal keys cannot be reactivated. This does
-- not replace the independent witness (a database owner/superuser can still
-- bypass triggers or restore an old backup).
create function ils_aes_identity.guard_workload_key_lifecycle()
returns trigger
language plpgsql
as $guard_key$
begin
  if new.issuer_id <> old.issuer_id
     or new.key_id <> old.key_id
     or new.algorithm <> old.algorithm
     or new.purpose <> old.purpose
     or new.public_key_sha256 <> old.public_key_sha256
     or new.not_before <> old.not_before
     or new.expires_at <> old.expires_at then
    raise exception 'WORKLOAD_KEY_IDENTITY_IMMUTABLE' using errcode = '23514';
  end if;

  if old.status in ('revoked', 'retired') then
    if new.status <> old.status
       or new.key_generation <> old.key_generation
       or new.revoked_at is distinct from old.revoked_at then
      raise exception 'WORKLOAD_KEY_TERMINAL_STATE_IMMUTABLE' using errcode = '23514';
    end if;
  elsif old.status = 'active' then
    if new.status = 'active' then
      if new.key_generation <> old.key_generation or new.revoked_at is not null then
        raise exception 'WORKLOAD_KEY_ACTIVE_GENERATION_IMMUTABLE' using errcode = '23514';
      end if;
    elsif new.status in ('revoked', 'retired') then
      if new.key_generation <> old.key_generation + 1 then
        raise exception 'WORKLOAD_KEY_TERMINAL_TRANSITION_MUST_ADVANCE_GENERATION' using errcode = '23514';
      end if;
    else
      raise exception 'WORKLOAD_KEY_STATUS_TRANSITION_INVALID' using errcode = '23514';
    end if;
  else
    raise exception 'WORKLOAD_KEY_STATUS_INVALID' using errcode = '23514';
  end if;

  return new;
end;
$guard_key$;

create trigger workload_keys_lifecycle_guard
before update on ils_aes_identity.workload_keys
for each row execute function ils_aes_identity.guard_workload_key_lifecycle();

-- Consumed JTI rows are append-only in this reference. Retention/deletion
-- requires a separately reviewed archive+independent-witness protocol.
create function ils_aes_identity.reject_workload_jti_mutation()
returns trigger
language plpgsql
as $guard_jti$
begin
  raise exception 'WORKLOAD_JTI_LEDGER_APPEND_ONLY' using errcode = '23514';
end;
$guard_jti$;

create trigger workload_credential_jti_no_update_delete
before update or delete on ils_aes_identity.workload_credential_jti
for each row execute function ils_aes_identity.reject_workload_jti_mutation();

create trigger workload_credential_jti_no_truncate
before truncate on ils_aes_identity.workload_credential_jti
for each statement execute function ils_aes_identity.reject_workload_jti_mutation();

revoke all on schema ils_aes_identity from public;
revoke all on all tables in schema ils_aes_identity from public;
revoke all on all functions in schema ils_aes_identity from public;

comment on schema ils_aes_identity is
  'Reference-only workload credential replay/revocation primitives; no app grants or policies.';
