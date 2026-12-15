-- Disposable PostgreSQL 16 integration test for Government Route RPC authorization.
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='supabase_admin') THEN CREATE ROLE supabase_admin NOLOGIN; END IF;
END
$roles$;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.ils_admin_users(user_id uuid PRIMARY KEY);
CREATE TABLE public.gov_verifiers(id uuid PRIMARY KEY, user_id uuid UNIQUE NOT NULL, status text NOT NULL);
CREATE TABLE public.gov_service_passports(id uuid PRIMARY KEY, status text NOT NULL, route_confidence text, updated_at timestamptz DEFAULT now());
CREATE TABLE public.gov_service_routes(
  id uuid PRIMARY KEY, service_id uuid NOT NULL REFERENCES public.gov_service_passports(id),
  route_level text NOT NULL, official_domain text, official_service_url text,
  route_status text NOT NULL, updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.gov_route_verification_snapshots(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), route_id uuid NOT NULL REFERENCES public.gov_service_routes(id),
  checked_by uuid, http_status integer, final_url text, redirect_chain jsonb, page_title text,
  official_domain_match boolean, service_identity_match boolean, geography_match boolean,
  authority_match boolean, https_ok boolean, result text, failure_reason text,
  source_snapshot jsonb, next_check_at timestamptz, checked_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);
-- Legacy RPC stubs reproduce the existing signatures so the migration's revokes are exercised.
CREATE FUNCTION public.record_government_route_verification(uuid,integer,text,jsonb,text,boolean,boolean,boolean,boolean,boolean,text,text,jsonb)
RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT gen_random_uuid() $$;
CREATE FUNCTION public.activate_government_route(uuid)
RETURNS TABLE(route_id uuid,route_status text,service_id uuid,service_status text)
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT NULL::uuid,NULL::text,NULL::uuid,NULL::text WHERE false $$;
GRANT EXECUTE ON FUNCTION public.record_government_route_verification(uuid,integer,text,jsonb,text,boolean,boolean,boolean,boolean,boolean,text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.activate_government_route(uuid) TO authenticated;

\i supabase/migrations/20261215100000_harden_government_route_rpc_authorization.sql

-- Verify future functions created by both migration-owner roles do not inherit API execution.
GRANT CREATE ON SCHEMA public TO supabase_admin;
SET ROLE postgres;
CREATE FUNCTION public.default_acl_postgres_probe() RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;
RESET ROLE;
SET ROLE supabase_admin;
CREATE FUNCTION public.default_acl_supabase_admin_probe() RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;
RESET ROLE;
DO $default_acl$
BEGIN
  IF has_function_privilege('anon','public.default_acl_postgres_probe()','EXECUTE')
     OR has_function_privilege('authenticated','public.default_acl_postgres_probe()','EXECUTE')
     OR has_function_privilege('service_role','public.default_acl_postgres_probe()','EXECUTE') THEN
    RAISE EXCEPTION 'postgres-created future function inherited API EXECUTE';
  END IF;
  IF has_function_privilege('anon','public.default_acl_supabase_admin_probe()','EXECUTE')
     OR has_function_privilege('authenticated','public.default_acl_supabase_admin_probe()','EXECUTE')
     OR has_function_privilege('service_role','public.default_acl_supabase_admin_probe()','EXECUTE') THEN
    RAISE EXCEPTION 'supabase_admin-created future function inherited API EXECUTE';
  END IF;
END
$default_acl$;

DO $acl$
BEGIN
  IF has_function_privilege('anon','public.record_government_route_verification(uuid,integer,text,jsonb,text,boolean,boolean,boolean,boolean,boolean,text,text,jsonb)','EXECUTE')
     OR has_function_privilege('authenticated','public.record_government_route_verification(uuid,integer,text,jsonb,text,boolean,boolean,boolean,boolean,boolean,text,text,jsonb)','EXECUTE')
     OR has_function_privilege('service_role','public.record_government_route_verification(uuid,integer,text,jsonb,text,boolean,boolean,boolean,boolean,boolean,text,text,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'legacy evidence RPC remains executable';
  END IF;
  IF has_function_privilege('anon','public.activate_government_route(uuid)','EXECUTE')
     OR has_function_privilege('authenticated','public.activate_government_route(uuid)','EXECUTE')
     OR has_function_privilege('service_role','public.activate_government_route(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'legacy activation RPC remains executable';
  END IF;
  IF has_function_privilege('anon','public.ils_record_government_route_verification(uuid,uuid,integer,text,jsonb,text,boolean,boolean,boolean,boolean,boolean,text,text,jsonb)','EXECUTE')
     OR has_function_privilege('authenticated','public.ils_record_government_route_verification(uuid,uuid,integer,text,jsonb,text,boolean,boolean,boolean,boolean,boolean,text,text,jsonb)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.ils_record_government_route_verification(uuid,uuid,integer,text,jsonb,text,boolean,boolean,boolean,boolean,boolean,text,text, jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'trusted evidence RPC grants are incorrect';
  END IF;
  IF has_function_privilege('anon','public.ils_admin_activate_government_route(uuid,uuid)','EXECUTE')
     OR has_function_privilege('authenticated','public.ils_admin_activate_government_route(uuid,uuid)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.ils_admin_activate_government_route(uuid,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'admin activation RPC grants are incorrect';
  END IF;
END
$acl$;

INSERT INTO auth.users(id) VALUES
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003');
INSERT INTO public.ils_admin_users(user_id) VALUES
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002');
INSERT INTO public.gov_verifiers(id,user_id,status) VALUES
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','ACTIVE');
INSERT INTO public.gov_service_passports(id,status) VALUES ('30000000-0000-4000-8000-000000000001','REVIEW');
INSERT INTO public.gov_service_routes(id,service_id,route_level,official_domain,official_service_url,route_status)
VALUES ('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','STATE','example.gov','https://example.gov/service','REVIEW');

DO $negative$
BEGIN
  BEGIN
    PERFORM public.ils_record_government_route_verification(
      '10000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000001',200,
      'https://example.gov/service','[]'::jsonb,'forged',true,true,true,true,true,'PASS',NULL,'{"forged":true}'::jsonb
    );
    RAISE EXCEPTION 'non-admin actor fabricated a PASS';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM='non-admin actor fabricated a PASS' THEN RAISE; END IF;
    IF SQLERRM<>'ADMIN_REQUIRED' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM * FROM public.ils_admin_activate_government_route(
      '40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003'
    );
    RAISE EXCEPTION 'non-admin actor activated route';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM='non-admin actor activated route' THEN RAISE; END IF;
    IF SQLERRM<>'ADMIN_REQUIRED' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.ils_record_government_route_verification(
      '10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',200,
      'https://example.gov/service','[]'::jsonb,'missing source proof',true,true,true,true,true,'PASS',NULL,
      '{"evidence_flags":{"official_source_identity_match":false}}'::jsonb
    );
    RAISE EXCEPTION 'PASS accepted without official source identity evidence';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM='PASS accepted without official source identity evidence' THEN RAISE; END IF;
    IF SQLERRM<>'PASS_REQUIRES_OFFICIAL_SOURCE_IDENTITY' THEN RAISE; END IF;
  END;
END
$negative$;

-- The verifier's server-side call creates the evidence snapshot.
SET ROLE service_role;
SELECT public.ils_record_government_route_verification(
  '10000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',200,
  'https://example.gov/service','[]'::jsonb,'official page',
  true,true,true,true,true,'PASS',NULL,'{"server_checked":true,"evidence_flags":{"official_source_identity_match":true}}'::jsonb
);
RESET ROLE;

-- A different admin performs activation; the verifier cannot approve their own evidence.
SET ROLE service_role;
SELECT * FROM public.ils_admin_activate_government_route(
  '40000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002'
);
RESET ROLE;

DO $positive$
BEGIN
  IF (SELECT route_status FROM public.gov_service_routes WHERE id='40000000-0000-4000-8000-000000000001') <> 'ACTIVE' THEN
    RAISE EXCEPTION 'authorized activation did not activate route';
  END IF;
  IF (SELECT status FROM public.gov_service_passports WHERE id='30000000-0000-4000-8000-000000000001') <> 'LIVE' THEN
    RAISE EXCEPTION 'authorized activation did not publish passport';
  END IF;
  IF (SELECT count(*) FROM public.gov_route_verification_snapshots) <> 1 THEN
    RAISE EXCEPTION 'unexpected verification snapshot count';
  END IF;
END
$positive$;
\echo PASS: legacy RPCs revoked; fabricated evidence denied; trusted evidence write and independent admin activation verified.
