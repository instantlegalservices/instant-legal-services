\set ON_ERROR_STOP on
-- Disposable PostgreSQL integration harness for the complete ILS professional quota chain.
-- Never points at Supabase TEST or Production.

do $$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;

create schema if not exists auth;
create table auth.users(id uuid primary key);
create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create or replace function auth.jwt()
returns jsonb language sql stable
as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;

create table public.professional_join_requests (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid,
  email text,
  professional_type text,
  status text,
  verification_status text,
  undertaking_accepted boolean,
  created_at timestamptz not null default now()
);
create table public.advocate_registrations (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid,
  email text,
  status text,
  verification_status text,
  undertaking_accepted boolean,
  created_at timestamptz not null default now()
);

\ir ../supabase/migrations/20260927081029_professional_tool_free_usage_50.sql
\ir ../supabase/migrations/20261201170000_expand_professional_tool_usage_profession_types.sql
\ir ../supabase/migrations/20261201180000_require_approved_verified_professional_for_free_quota.sql
\ir ../supabase/migrations/20261201190000_gst_professional_tool_usage_reserve_settle.sql

insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000004'),
 ('10000000-0000-4000-8000-000000000005'),
 ('10000000-0000-4000-8000-000000000006'),
 ('10000000-0000-4000-8000-000000000007'),
 ('10000000-0000-4000-8000-000000000008'),
 ('10000000-0000-4000-8000-000000000009'),
 ('10000000-0000-4000-8000-000000000010');

insert into public.professional_join_requests(auth_user_id, email, professional_type, status, verification_status, undertaking_accepted) values
 ('10000000-0000-4000-8000-000000000001','ca@example.test','ca','approved','approved',true),
 ('10000000-0000-4000-8000-000000000002','cs@example.test','cs','approved','approved',true),
 ('10000000-0000-4000-8000-000000000003','hr@example.test','hr','approved','approved',true),
 ('10000000-0000-4000-8000-000000000004','gst@example.test','gst_practitioner','approved','approved',true),
 ('10000000-0000-4000-8000-000000000005','associate@example.test','assistant_associate','approved','approved',true),
 ('10000000-0000-4000-8000-000000000006','pending@example.test','ca','pending','pending',true),
 ('10000000-0000-4000-8000-000000000007','unverified@example.test','cs','approved','pending',true),
 ('10000000-0000-4000-8000-000000000008','undertaking@example.test','hr','approved','approved',false),
 (null,'email-only@example.test','ca','approved','approved',true);
insert into public.advocate_registrations(auth_user_id,email,status,verification_status,undertaking_accepted) values
 ('10000000-0000-4000-8000-000000000009','advocate@example.test','approved','approved',true);

do $$
declare
  uid uuid;
  expected_profession text;
  actual record;
  v jsonb;
  reservation_id uuid;
  i integer;
begin
  for i in 1..5 loop
    uid := ('10000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid;
    expected_profession := case i
      when 1 then 'ca' when 2 then 'cs' when 3 then 'hr'
      when 4 then 'gst_practitioner' else 'assistant_associate' end;
    perform set_config('request.jwt.claim.sub',uid::text,false);
    select * into actual from public.ils_professional_member_context();
    if not actual.is_member or actual.profession <> expected_profession then
      raise exception 'approved profession % failed eligibility: %', expected_profession, row_to_json(actual);
    end if;
  end loop;
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000009',false);
  select * into actual from public.ils_professional_member_context();
  if not actual.is_member or actual.profession <> 'advocate' then
    raise exception 'approved advocate failed eligibility: %', row_to_json(actual);
  end if;

  -- Negative onboarding cases: pending, unverified, undertaking false and email-only.
  for i in 6..8 loop
    uid := ('10000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid;
    perform set_config('request.jwt.claim.sub',uid::text,false);
    select * into actual from public.ils_professional_member_context();
    if actual.is_member then raise exception 'ineligible onboarding case % was admitted',i; end if;
  end loop;
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000010',false);
  select * into actual from public.ils_professional_member_context();
  if actual.is_member then raise exception 'email-only registration must not qualify'; end if;

  -- Metadata-only claims never grant free quota.
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000010',false);
  perform set_config('request.jwt.claims','{"app_metadata":{"profession":"ca"}}',false);
  select * into actual from public.ils_professional_member_context();
  if actual.is_member then raise exception 'JWT metadata-only claim must not qualify'; end if;
  perform set_config('request.jwt.claims','{}',false);

  -- The compatibility migration must allow all six professional categories.
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.ils_professional_tool_usage'::regclass
      and conname='ils_professional_tool_usage_profession_check'
      and pg_get_constraintdef(oid) like '%assistant_associate%'
  ) then raise exception 'six-profession quota constraint missing'; end if;

  -- Successful settlement consumes exactly one use; failed settlement consumes none.
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
  v := public.ils_reserve_professional_tool_use(
    'gst-reconciliation','20000000-0000-4000-8000-000000000001',repeat('a',64));
  if not coalesce((v->>'can_execute')::boolean,false) then raise exception 'fresh reservation failed: %',v; end if;
  reservation_id := (v->>'reservation_id')::uuid;
  v := public.ils_settle_professional_tool_use(reservation_id,'failed');
  if v->>'status' <> 'failed' or (v->>'used')::integer <> 0 then
    raise exception 'failed run consumed quota: %',v;
  end if;

  v := public.ils_reserve_professional_tool_use(
    'gst-reconciliation','20000000-0000-4000-8000-000000000002',repeat('b',64));
  if not coalesce((v->>'can_execute')::boolean,false) then raise exception 'retry reservation failed: %',v; end if;
  reservation_id := (v->>'reservation_id')::uuid;
  v := public.ils_settle_professional_tool_use(reservation_id,'succeeded');
  if v->>'status' <> 'succeeded' or (v->>'used')::integer <> 1 then
    raise exception 'successful run did not consume exactly one use: %',v;
  end if;
  v := public.ils_settle_professional_tool_use(reservation_id,'succeeded');
  if not coalesce((v->>'replayed')::boolean,false) or (v->>'used')::integer <> 1 then
    raise exception 'duplicate settlement was not idempotent: %',v;
  end if;
end $$;

select 'PASS: full professional quota migration chain, six roles, strict eligibility, and reservation settlement' as integration_result;
