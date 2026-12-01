-- ILS professional tool usage reservation + settlement contract.
-- Additive only. Do not wire browser callers until TEST E2E is available.
-- Reservation is atomic per professional account; successful settlement consumes
-- exactly one use. Failed/expired reservations consume none.

create table if not exists public.ils_professional_tool_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key uuid not null,
  request_fingerprint text not null check (request_fingerprint ~ '^[a-f0-9]{64}$'),
  tool_slug text not null check (length(tool_slug) between 1 and 120),
  status text not null default 'reserved'
    check (status in ('reserved', 'succeeded', 'failed', 'expired')),
  reserved_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '20 minutes'),
  settled_at timestamptz,
  unique (user_id, idempotency_key),
  unique (id, user_id)
);

create index if not exists ils_professional_tool_reservations_active_user_idx
  on public.ils_professional_tool_reservations(user_id, expires_at)
  where status = 'reserved';

alter table public.ils_professional_tool_reservations enable row level security;
revoke all on public.ils_professional_tool_reservations from anon, authenticated;

alter table public.ils_professional_tool_usage_events
  add column if not exists reservation_id uuid,
  add column if not exists idempotency_key uuid,
  add column if not exists request_fingerprint text,
  add column if not exists outcome text;

alter table public.ils_professional_tool_usage_events
  drop constraint if exists ils_professional_tool_usage_events_outcome_check;
alter table public.ils_professional_tool_usage_events
  add constraint ils_professional_tool_usage_events_outcome_check
  check (outcome is null or outcome in ('succeeded'));

create unique index if not exists ils_professional_tool_usage_events_reservation_uidx
  on public.ils_professional_tool_usage_events(reservation_id)
  where reservation_id is not null;

create or replace function public.ils_reserve_professional_tool_use(
  p_tool_slug text,
  p_idempotency_key uuid,
  p_request_fingerprint text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  member record;
  usage_row record;
  reservation_row public.ils_professional_tool_reservations%rowtype;
  slug text := left(trim(coalesce(p_tool_slug, '')), 120);
  active_count integer;
begin
  if uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if slug = '' or p_idempotency_key is null
     or coalesce(p_request_fingerprint, '') !~ '^[a-f0-9]{64}$' then
    raise exception 'INVALID_RESERVATION_INPUT';
  end if;

  select * into member from public.ils_professional_member_context() limit 1;
  if not coalesce(member.is_member, false) then
    return jsonb_build_object('ok', true, 'eligible', false);
  end if;

  insert into public.ils_professional_tool_usage(user_id, profession)
  values (uid, member.profession)
  on conflict (user_id) do nothing;

  select free_limit, free_used, profession
    into usage_row
    from public.ils_professional_tool_usage
   where user_id = uid
   for update;

  update public.ils_professional_tool_reservations
     set status = 'expired', settled_at = now()
   where user_id = uid and status = 'reserved' and expires_at <= now();

  select * into reservation_row
    from public.ils_professional_tool_reservations
   where user_id = uid and idempotency_key = p_idempotency_key
   for update;

  if found then
    if reservation_row.request_fingerprint <> lower(p_request_fingerprint)
       or reservation_row.tool_slug <> slug then
      raise exception 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST';
    end if;
    return jsonb_build_object(
      'ok', reservation_row.status = 'reserved' or reservation_row.status = 'succeeded',
      'eligible', true, 'reservation_id', reservation_row.id,
      'status', reservation_row.status, 'replayed', true, 'can_execute', false,
      'free_limit', usage_row.free_limit, 'used', usage_row.free_used,
      'remaining', greatest(usage_row.free_limit - usage_row.free_used, 0),
      'expires_at', reservation_row.expires_at
    );
  end if;

  select count(*)::integer into active_count
    from public.ils_professional_tool_reservations
   where user_id = uid and status = 'reserved' and expires_at > now();

  if usage_row.free_used + active_count >= usage_row.free_limit then
    return jsonb_build_object(
      'ok', false, 'eligible', true, 'code', 'FREE_LIMIT_REACHED',
      'free_limit', usage_row.free_limit, 'used', usage_row.free_used,
      'reserved', active_count, 'remaining', 0
    );
  end if;

  insert into public.ils_professional_tool_reservations(
    user_id, idempotency_key, request_fingerprint, tool_slug
  ) values (
    uid, p_idempotency_key, lower(p_request_fingerprint), slug
  ) returning * into reservation_row;

  return jsonb_build_object(
    'ok', true, 'eligible', true, 'reservation_id', reservation_row.id,
    'status', reservation_row.status, 'replayed', false, 'can_execute', true,
    'free_limit', usage_row.free_limit, 'used', usage_row.free_used,
    'remaining', greatest(usage_row.free_limit - usage_row.free_used - active_count - 1, 0),
    'expires_at', reservation_row.expires_at
  );
end;
$$;

create or replace function public.ils_settle_professional_tool_use(
  p_reservation_id uuid,
  p_outcome text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  reservation_user uuid;
  reservation_row public.ils_professional_tool_reservations%rowtype;
  usage_row record;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_reservation_id is null or p_outcome is null
     or p_outcome not in ('succeeded', 'failed') then
    raise exception 'INVALID_SETTLEMENT_INPUT';
  end if;

  -- Discover owner without locking, then use consistent lock order:
  -- usage row first, reservation row second (same order as reserve RPC).
  select user_id into reservation_user
    from public.ils_professional_tool_reservations
   where id = p_reservation_id;
  if not found or reservation_user <> uid then
    raise exception 'RESERVATION_NOT_FOUND';
  end if;

  select free_limit, free_used, profession
    into usage_row
    from public.ils_professional_tool_usage
   where user_id = uid
   for update;
  if not found then raise exception 'PROFESSIONAL_USAGE_RECORD_NOT_FOUND'; end if;

  select * into reservation_row
    from public.ils_professional_tool_reservations
   where id = p_reservation_id and user_id = uid
   for update;
  if not found then raise exception 'RESERVATION_NOT_FOUND'; end if;

  if reservation_row.status in ('succeeded', 'failed', 'expired') then
    if reservation_row.status = p_outcome then
      return jsonb_build_object(
        'ok', true, 'status', reservation_row.status, 'replayed', true,
        'used', usage_row.free_used,
        'remaining', greatest(usage_row.free_limit - usage_row.free_used, 0)
      );
    end if;
    raise exception 'RESERVATION_ALREADY_SETTLED';
  end if;

  if reservation_row.expires_at <= now() then
    update public.ils_professional_tool_reservations
       set status = 'expired', settled_at = now()
     where id = p_reservation_id;
    return jsonb_build_object(
      'ok', false, 'status', 'expired', 'replayed', false,
      'used', usage_row.free_used,
      'remaining', greatest(usage_row.free_limit - usage_row.free_used, 0)
    );
  end if;

  if p_outcome = 'succeeded' then
    update public.ils_professional_tool_usage
       set free_used = free_used + 1, updated_at = now()
     where user_id = uid and free_used < free_limit
     returning free_limit, free_used, profession into usage_row;
    if not found then raise exception 'FREE_LIMIT_REACHED_AT_SETTLEMENT'; end if;

    insert into public.ils_professional_tool_usage_events(
      user_id, tool_slug, reservation_id, idempotency_key,
      request_fingerprint, outcome
    ) values (
      uid, reservation_row.tool_slug, reservation_row.id,
      reservation_row.idempotency_key, reservation_row.request_fingerprint, 'succeeded'
    );
  end if;

  update public.ils_professional_tool_reservations
     set status = p_outcome, settled_at = now()
   where id = p_reservation_id
   returning * into reservation_row;

  return jsonb_build_object(
    'ok', true, 'status', reservation_row.status, 'replayed', false,
    'used', usage_row.free_used,
    'remaining', greatest(usage_row.free_limit - usage_row.free_used, 0)
  );
end;
$$;

revoke all on function public.ils_reserve_professional_tool_use(text, uuid, text) from public, anon;
revoke all on function public.ils_settle_professional_tool_use(uuid, text) from public, anon;
grant execute on function public.ils_reserve_professional_tool_use(text, uuid, text) to authenticated;
grant execute on function public.ils_settle_professional_tool_use(uuid, text) to authenticated;

comment on table public.ils_professional_tool_reservations is
  'Private server-side idempotent reservation ledger for professional free tool usage; successful settlement alone consumes one use.';
 then
    raise exception 'INVALID_RESERVATION_INPUT';
  end if;

  select * into member from public.ils_professional_member_context() limit 1;
  if not coalesce(member.is_member, false) then
    return jsonb_build_object('ok', true, 'eligible', false);
  end if;

  insert into public.ils_professional_tool_usage(user_id, profession)
  values (uid, member.profession)
  on conflict (user_id) do nothing;

  select free_limit, free_used, profession
    into usage_row
    from public.ils_professional_tool_usage
   where user_id = uid
   for update;

  update public.ils_professional_tool_reservations
     set status = 'expired', settled_at = now()
   where user_id = uid and status = 'reserved' and expires_at <= now();

  select * into reservation_row
    from public.ils_professional_tool_reservations
   where user_id = uid and idempotency_key = p_idempotency_key
   for update;

  if found then
    if reservation_row.request_fingerprint <> lower(p_request_fingerprint)
       or reservation_row.tool_slug <> slug then
      raise exception 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST';
    end if;
    return jsonb_build_object(
      'ok', reservation_row.status = 'reserved' or reservation_row.status = 'succeeded',
      'eligible', true, 'reservation_id', reservation_row.id,
      'status', reservation_row.status, 'replayed', true,
      'free_limit', usage_row.free_limit, 'used', usage_row.free_used,
      'remaining', greatest(usage_row.free_limit - usage_row.free_used, 0),
      'expires_at', reservation_row.expires_at
    );
  end if;

  select count(*)::integer into active_count
    from public.ils_professional_tool_reservations
   where user_id = uid and status = 'reserved' and expires_at > now();

  if usage_row.free_used + active_count >= usage_row.free_limit then
    return jsonb_build_object(
      'ok', false, 'eligible', true, 'code', 'FREE_LIMIT_REACHED',
      'free_limit', usage_row.free_limit, 'used', usage_row.free_used,
      'reserved', active_count, 'remaining', 0
    );
  end if;

  insert into public.ils_professional_tool_reservations(
    user_id, idempotency_key, request_fingerprint, tool_slug
  ) values (
    uid, p_idempotency_key, lower(p_request_fingerprint), slug
  ) returning * into reservation_row;

  return jsonb_build_object(
    'ok', true, 'eligible', true, 'reservation_id', reservation_row.id,
    'status', reservation_row.status, 'replayed', false,
    'free_limit', usage_row.free_limit, 'used', usage_row.free_used,
    'remaining', greatest(usage_row.free_limit - usage_row.free_used - active_count - 1, 0),
    'expires_at', reservation_row.expires_at
  );
end;
$$;

create or replace function public.ils_settle_professional_tool_use(
  p_reservation_id uuid,
  p_outcome text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  reservation_user uuid;
  reservation_row public.ils_professional_tool_reservations%rowtype;
  usage_row record;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_reservation_id is null or p_outcome is null
     or p_outcome not in ('succeeded', 'failed') then
    raise exception 'INVALID_SETTLEMENT_INPUT';
  end if;

  -- Discover owner without locking, then use consistent lock order:
  -- usage row first, reservation row second (same order as reserve RPC).
  select user_id into reservation_user
    from public.ils_professional_tool_reservations
   where id = p_reservation_id;
  if not found or reservation_user <> uid then
    raise exception 'RESERVATION_NOT_FOUND';
  end if;

  select free_limit, free_used, profession
    into usage_row
    from public.ils_professional_tool_usage
   where user_id = uid
   for update;
  if not found then raise exception 'PROFESSIONAL_USAGE_RECORD_NOT_FOUND'; end if;

  select * into reservation_row
    from public.ils_professional_tool_reservations
   where id = p_reservation_id and user_id = uid
   for update;
  if not found then raise exception 'RESERVATION_NOT_FOUND'; end if;

  if reservation_row.status in ('succeeded', 'failed', 'expired') then
    if reservation_row.status = p_outcome then
      return jsonb_build_object(
        'ok', true, 'status', reservation_row.status, 'replayed', true,
        'used', usage_row.free_used,
        'remaining', greatest(usage_row.free_limit - usage_row.free_used, 0)
      );
    end if;
    raise exception 'RESERVATION_ALREADY_SETTLED';
  end if;

  if reservation_row.expires_at <= now() then
    update public.ils_professional_tool_reservations
       set status = 'expired', settled_at = now()
     where id = p_reservation_id;
    return jsonb_build_object(
      'ok', false, 'status', 'expired', 'replayed', false,
      'used', usage_row.free_used,
      'remaining', greatest(usage_row.free_limit - usage_row.free_used, 0)
    );
  end if;

  if p_outcome = 'succeeded' then
    update public.ils_professional_tool_usage
       set free_used = free_used + 1, updated_at = now()
     where user_id = uid and free_used < free_limit
     returning free_limit, free_used, profession into usage_row;
    if not found then raise exception 'FREE_LIMIT_REACHED_AT_SETTLEMENT'; end if;

    insert into public.ils_professional_tool_usage_events(
      user_id, tool_slug, reservation_id, idempotency_key,
      request_fingerprint, outcome
    ) values (
      uid, reservation_row.tool_slug, reservation_row.id,
      reservation_row.idempotency_key, reservation_row.request_fingerprint, 'succeeded'
    );
  end if;

  update public.ils_professional_tool_reservations
     set status = p_outcome, settled_at = now()
   where id = p_reservation_id
   returning * into reservation_row;

  return jsonb_build_object(
    'ok', true, 'status', reservation_row.status, 'replayed', false,
    'used', usage_row.free_used,
    'remaining', greatest(usage_row.free_limit - usage_row.free_used, 0)
  );
end;
$$;

revoke all on function public.ils_reserve_professional_tool_use(text, uuid, text) from public, anon;
revoke all on function public.ils_settle_professional_tool_use(uuid, text) from public, anon;
grant execute on function public.ils_reserve_professional_tool_use(text, uuid, text) to authenticated;
grant execute on function public.ils_settle_professional_tool_use(uuid, text) to authenticated;

comment on table public.ils_professional_tool_reservations is
  'Private server-side idempotent reservation ledger for professional free tool usage; successful settlement alone consumes one use.';
