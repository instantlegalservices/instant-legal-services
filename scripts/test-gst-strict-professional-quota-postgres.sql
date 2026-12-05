\set ON_ERROR_STOP on
do $$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth;
create table auth.users(id uuid primary key);
create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth,public to authenticated;
grant execute on function auth.uid() to authenticated;
create table public.professional_join_requests(
 id uuid primary key default gen_random_uuid(),
 auth_user_id uuid,
 email text,
 professional_type text,
 status text,
 verification_status text,
 undertaking_accepted boolean,
 created_at timestamptz default now()
);
create table public.advocate_registrations(
 id uuid primary key default gen_random_uuid(),
 auth_user_id uuid,
 email text,
 status text,
 verification_status text,
 undertaking_accepted boolean,
 created_at timestamptz default now()
);
insert into auth.users(id) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
insert into professional_join_requests(auth_user_id,email,professional_type,status,verification_status,undertaking_accepted) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','approved@example.test','ca','approved','approved',true),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','pending@example.test','gst_practitioner','pending','pending',true),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','unverified@example.test','cs','approved','pending',true),
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','undertaking@example.test','hr','approved','approved',false),
 (null,'email-only@example.test','ca','approved','approved',true);
insert into advocate_registrations(auth_user_id,email,status,verification_status,undertaking_accepted) values
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','advocate@example.test','approved','approved',true);
\ir ../supabase/migrations/20261201180000_require_approved_verified_professional_for_free_quota.sql
set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$
declare r record;
begin
 select * into r from public.ils_professional_member_context();
 if not r.is_member or r.profession <> 'ca' then raise exception 'approved verified CA should qualify: %',row_to_json(r); end if;
end $$;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$
declare r record;
begin
 select * into r from public.ils_professional_member_context();
 if r.is_member then raise exception 'pending applicant must not qualify'; end if;
end $$;
select set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
do $$
declare r record;
begin
 select * into r from public.ils_professional_member_context();
 if r.is_member then raise exception 'unverified applicant must not qualify'; end if;
end $$;
select set_config('request.jwt.claim.sub','dddddddd-dddd-4ddd-8ddd-dddddddddddd',false);
do $$
declare r record;
begin
 select * into r from public.ils_professional_member_context();
 if r.is_member then raise exception 'undertaking not accepted must not qualify'; end if;
end $$;
select set_config('request.jwt.claim.sub','ffffffff-ffff-4fff-8fff-ffffffffffff',false);
do $$
declare r record;
begin
 select * into r from public.ils_professional_member_context();
 if r.is_member then raise exception 'email-only/unknown UID must not qualify'; end if;
end $$;
select set_config('request.jwt.claim.sub','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',false);
do $$
declare r record;
begin
 select * into r from public.ils_professional_member_context();
 if not r.is_member or r.profession <> 'advocate' then raise exception 'approved advocate should qualify: %',row_to_json(r); end if;
end $$;
reset role;
select 'GST strict professional eligibility PostgreSQL integration: PASS' as result;
