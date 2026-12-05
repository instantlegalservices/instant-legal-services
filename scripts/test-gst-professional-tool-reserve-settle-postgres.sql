\set ON_ERROR_STOP on

-- Disposable PostgreSQL 16 integration harness. Never points at a hosted project.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

create schema if not exists auth;
create table auth.users (
  id uuid primary key
);
create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to authenticated;
grant execute on function auth.uid() to authenticated;

create table public.ils_professional_tool_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  profession text not null default 'advocate'
    check (profession in ('advocate','ca','cs','hr','gst_practitioner','assistant_associate')),
  free_limit integer not null default 50 check (free_limit > 0 and free_limit <= 1000),
  free_used integer not null default 0 check (free_used >= 0 and free_used <= free_limit),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.ils_professional_tool_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_slug text not null,
  created_at timestamptz not null default now()
);
alter table public.ils_professional_tool_usage enable row level security;
alter table public.ils_professional_tool_usage_events enable row level security;
revoke all on public.ils_professional_tool_usage from anon, authenticated;
revoke all on public.ils_professional_tool_usage_events from anon, authenticated;

create table public.test_professional_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  profession text not null,
  approved boolean not null default false
);
create or replace function public.ils_professional_member_context()
returns table(is_member boolean, profession text)
language sql stable security definer set search_path = public, pg_temp
as $$
  select
    exists(select 1 from public.test_professional_members m
            where m.user_id = auth.uid() and m.approved) as is_member,
    (select m.profession from public.test_professional_members m
      where m.user_id = auth.uid() and m.approved limit 1) as profession
$$;
revoke all on function public.ils_professional_member_context() from public, anon;
grant execute on function public.ils_professional_member_context() to authenticated;

insert into auth.users(id) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
insert into public.test_professional_members(user_id,profession,approved) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','ca',true),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','gst_practitioner',true);
insert into public.ils_professional_tool_usage(user_id,profession,free_limit,free_used) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','ca',1,0),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','gst_practitioner',3,0);

-- Execute the exact migration under test.
\ir ../supabase/migrations/20261201190000_gst_professional_tool_usage_reserve_settle.sql
\ir ../supabase/migrations/20261205080000_harden_gst_professional_quota_rpc_search_path.sql

create temporary table test_state(k text primary key, v text not null);
grant select, insert, update on table pg_temp.test_state to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);

do $$
declare
  v jsonb;
  reservation_id uuid;
  caught boolean := false;
begin
  v := public.ils_reserve_professional_tool_use(
    'gst-calculator','00000000-0000-4000-8000-000000000001',repeat('a',64));
  if not (v->>'can_execute')::boolean or v->>'status' <> 'reserved' then
    raise exception 'fresh reservation did not grant execution: %',v;
  end if;
  reservation_id := (v->>'reservation_id')::uuid;
  insert into pg_temp.test_state values ('first_reservation',reservation_id::text);

  v := public.ils_reserve_professional_tool_use(
    'gst-calculator','00000000-0000-4000-8000-000000000001',repeat('a',64));
  if coalesce((v->>'can_execute')::boolean,true) or not coalesce((v->>'replayed')::boolean,false) then
    raise exception 'idempotent replay incorrectly permits execution: %',v;
  end if;

  begin
    perform public.ils_reserve_professional_tool_use(
      'gst-calculator','00000000-0000-4000-8000-000000000001',repeat('b',64));
  exception when others then
    caught := sqlerrm = 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST';
  end;
  if not caught then raise exception 'mismatched idempotency key was not rejected'; end if;

  v := public.ils_reserve_professional_tool_use(
    'gst-calculator','00000000-0000-4000-8000-000000000002',repeat('c',64));
  if v->>'code' <> 'FREE_LIMIT_REACHED' then
    raise exception 'active reservation did not count against quota: %',v;
  end if;

  v := public.ils_settle_professional_tool_use(reservation_id,'failed');
  if v->>'status' <> 'failed' or (v->>'used')::integer <> 0 then
    raise exception 'failed settlement consumed quota: %',v;
  end if;

  v := public.ils_reserve_professional_tool_use(
    'gst-calculator','00000000-0000-4000-8000-000000000002',repeat('c',64));
  if not coalesce((v->>'can_execute')::boolean,false) then
    raise exception 'failed reservation did not release quota: %',v;
  end if;
  reservation_id := (v->>'reservation_id')::uuid;
  insert into pg_temp.test_state values ('successful_reservation',reservation_id::text);

  v := public.ils_settle_professional_tool_use(reservation_id,'succeeded');
  if v->>'status' <> 'succeeded' or (v->>'used')::integer <> 1 then
    raise exception 'successful settlement did not consume exactly one use: %',v;
  end if;

  v := public.ils_settle_professional_tool_use(reservation_id,'succeeded');
  if not coalesce((v->>'replayed')::boolean,false) or (v->>'used')::integer <> 1 then
    raise exception 'duplicate successful settlement consumed again: %',v;
  end if;

  v := public.ils_reserve_professional_tool_use(
    'gst-calculator','00000000-0000-4000-8000-000000000003',repeat('d',64));
  if v->>'code' <> 'FREE_LIMIT_REACHED' then
    raise exception 'exhausted quota was not enforced: %',v;
  end if;
end $$;

-- A different authenticated user cannot settle another user's reservation.
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$
declare caught boolean := false; reservation_id uuid;
begin
  select v into reservation_id from pg_temp.test_state where k='first_reservation';
  begin
    perform public.ils_settle_professional_tool_use(reservation_id,'succeeded');
  exception when others then
    caught := sqlerrm = 'RESERVATION_NOT_FOUND';
  end;
  if not caught then raise exception 'cross-user settlement was not rejected'; end if;
end $$;

reset role;
update public.ils_professional_tool_usage set free_limit=3
 where user_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$
declare v jsonb; reservation_id uuid;
begin
  v := public.ils_reserve_professional_tool_use(
    'gst-calculator','00000000-0000-4000-8000-000000000004',repeat('e',64));
  if not coalesce((v->>'can_execute')::boolean,false) then
    raise exception 'could not create expiry test reservation: %',v;
  end if;
  reservation_id := (v->>'reservation_id')::uuid;
  insert into pg_temp.test_state values ('expired_reservation',reservation_id::text);
end $$;

reset role;
update public.ils_professional_tool_reservations
   set expires_at = now() - interval '1 second'
 where id = (select v::uuid from pg_temp.test_state where k='expired_reservation');

set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$
declare v jsonb; reservation_id uuid;
begin
  select test_state.v::uuid into reservation_id from pg_temp.test_state where k='expired_reservation';
  v := public.ils_settle_professional_tool_use(reservation_id,'succeeded');
  if v->>'status' <> 'expired' or (v->>'used')::integer <> 1 then
    raise exception 'expired reservation consumed quota or stayed active: %',v;
  end if;
end $$;

select set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
do $$
declare v jsonb;
begin
  v := public.ils_reserve_professional_tool_use(
    'gst-calculator','00000000-0000-4000-8000-000000000005',repeat('f',64));
  if coalesce((v->>'eligible')::boolean,true) then
    raise exception 'unapproved/non-member user was eligible: %',v;
  end if;
end $$;

reset role;
select 'GST reserve/settle PostgreSQL integration: PASS' as result;
