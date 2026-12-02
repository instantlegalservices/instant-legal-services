\set ON_ERROR_STOP on
-- Disposable PostgreSQL integration test for the base quota ledger + six-role compatibility migration.
-- This file never connects to Supabase TEST or Production.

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

create table public.advocate_registrations (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid,
  status text,
  created_at timestamptz not null default now()
);

\ir ../supabase/migrations/20260927081029_professional_tool_free_usage_50.sql
\ir ../supabase/migrations/20261201170000_expand_professional_tool_usage_profession_types.sql
\ir ../supabase/migrations/20261201171000_harden_professional_tool_quota_rpc_anon_acl.sql

insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000004'),
 ('10000000-0000-4000-8000-000000000005'),
 ('10000000-0000-4000-8000-000000000006');

insert into public.ils_professional_tool_usage(user_id, profession)
values
 ('10000000-0000-4000-8000-000000000001','advocate'),
 ('10000000-0000-4000-8000-000000000002','ca'),
 ('10000000-0000-4000-8000-000000000003','cs'),
 ('10000000-0000-4000-8000-000000000004','hr'),
 ('10000000-0000-4000-8000-000000000005','gst_practitioner'),
 ('10000000-0000-4000-8000-000000000006','assistant_associate');

do $quota_test$
declare
  actual_count integer;
  bad_limits integer;
  definition text;
begin
  if has_function_privilege('anon','public.ils_professional_member_context()','EXECUTE')
     or has_function_privilege('anon','public.ils_get_professional_tool_usage()','EXECUTE')
     or has_function_privilege('anon','public.ils_consume_professional_tool_use(text)','EXECUTE') then
    raise exception 'anonymous role must not execute professional quota RPCs';
  end if;
  if not has_function_privilege('authenticated','public.ils_professional_member_context()','EXECUTE')
     or not has_function_privilege('authenticated','public.ils_get_professional_tool_usage()','EXECUTE')
     or not has_function_privilege('authenticated','public.ils_consume_professional_tool_use(text)','EXECUTE') then
    raise exception 'authenticated professional RPC grants are missing';
  end if;

  select count(*) into actual_count
    from public.ils_professional_tool_usage
   where profession in ('advocate','ca','cs','hr','gst_practitioner','assistant_associate');
  if actual_count <> 6 then
    raise exception 'expected all six professional categories to insert; got %',actual_count;
  end if;

  select count(*) into bad_limits
    from public.ils_professional_tool_usage
   where free_limit <> 50 or free_used <> 0;
  if bad_limits <> 0 then
    raise exception 'base quota defaults changed unexpectedly; invalid rows %',bad_limits;
  end if;

  select pg_get_constraintdef(c.oid) into definition
    from pg_constraint c
   where c.conrelid='public.ils_professional_tool_usage'::regclass
     and c.conname='ils_professional_tool_usage_profession_check'
     and c.contype='c';
  if definition is null then raise exception 'profession check constraint missing'; end if;
  if definition not like '%assistant_associate%' or definition not like '%gst_practitioner%' then
    raise exception 'profession constraint does not include all required categories: %',definition;
  end if;
end $quota_test$;

select 'PASS: six professional categories accepted; 50-use default preserved' as integration_result;
