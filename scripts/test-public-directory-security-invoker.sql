-- Disposable PostgreSQL integration test for the public directory hardening migration.
-- Run from repository root as a superuser against an empty PostgreSQL 17 database.

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN;
  END IF;
END
$roles$;

CREATE OR REPLACE FUNCTION public.ils_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(current_setting('request.jwt.claim.is_admin', true), 'false') = 'true';
$$;

CREATE SCHEMA IF NOT EXISTS storage;
CREATE TABLE storage.objects (bucket_id text NOT NULL, name text NOT NULL);
GRANT USAGE ON SCHEMA storage TO anon, authenticated;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON storage.objects TO anon, authenticated;

CREATE TABLE public.advocate_registrations (
  id bigint PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  advocate_name text,
  mobile text,
  email text,
  enrollment_number text,
  state_bar_council text,
  practice_state text,
  district_court text,
  primary_practice_area text,
  years_of_practice integer,
  status text,
  verification_status text,
  admin_notes text,
  profile_photo_url text,
  profile_photo_path text,
  approved_at timestamptz,
  public_profile boolean,
  photo_url text,
  auth_user_id uuid,
  photo_storage_path text,
  enrollment_year integer,
  undertaking_accepted boolean NOT NULL DEFAULT false,
  undertaking_signed_name text,
  undertaking_signed_at timestamptz
);

\i supabase/migrations/20261210181500_restore_advocate_admin_crm_columns.sql

CREATE TABLE public.professional_join_requests (
  id bigint PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  professional_type text NOT NULL,
  full_name text NOT NULL,
  email text NOT NULL,
  mobile text NOT NULL,
  membership_number text,
  certificate_of_practice text,
  state text,
  city text,
  specialization text,
  years_of_experience integer,
  firm_or_organization text,
  photo_storage_path text,
  verification_status text NOT NULL,
  status text NOT NULL,
  public_profile boolean NOT NULL,
  admin_notes text NOT NULL,
  auth_user_id uuid,
  address text,
  extra_skills text,
  registration_verification_reference text,
  registration_verification_notes text,
  registration_verified_at timestamptz,
  registration_verified_by uuid,
  aadhaar_hash text,
  aadhaar_last4 text,
  undertaking_accepted boolean NOT NULL DEFAULT false,
  undertaking_signed_name text,
  undertaking_signed_at timestamptz
);

-- Reproduce the broad legacy ACLs found during the environment audit.
GRANT ALL PRIVILEGES ON TABLE public.advocate_registrations,
  public.professional_join_requests TO anon, authenticated, service_role, PUBLIC;

INSERT INTO public.advocate_registrations
  (id, advocate_name, mobile, email, enrollment_number, state_bar_council,
   practice_state, district_court, primary_practice_area, years_of_practice,
   status, verification_status, admin_notes, public_profile, photo_url,
   profile_photo_url, profile_photo_path, photo_storage_path, enrollment_year)
VALUES
  (1, 'Public Approved Advocate', '9999990001', 'private1@example.test',
   'UP/001', 'UP Bar Council', 'Uttar Pradesh', 'Bareilly',
   'Criminal', 8, 'Approved', 'Approved', 'private admin note', true,
   'https://example.test/photo.jpg', 'https://example.test/profile.jpg',
   'private/one.jpg', 'private/one.jpg', 2016),
  (2, 'Pending Advocate', '9999990002', 'private2@example.test',
   'UP/002', 'UP Bar Council', 'Uttar Pradesh', 'Bareilly',
   'Civil', 3, 'Pending', 'Pending', 'pending admin note', true,
   NULL, NULL, NULL, NULL, 2021),
  (3, 'Private Approved Advocate', '9999990003', 'private3@example.test',
   'UP/003', 'UP Bar Council', 'Uttar Pradesh', 'Bareilly',
   'Family', 5, 'Approved', 'Approved', 'private admin note', false,
   NULL, NULL, NULL, NULL, 2019);

INSERT INTO public.professional_join_requests
  (id, professional_type, full_name, email, mobile, membership_number,
   certificate_of_practice, state, city, specialization, years_of_experience,
   firm_or_organization, photo_storage_path, verification_status, status,
   public_profile, admin_notes, address, extra_skills, aadhaar_hash, aadhaar_last4)
VALUES
  (11, 'ca', 'Public Approved CA', 'ca@example.test', '8888880001',
   'ICAI-001', 'COP-CA-001', 'Uttar Pradesh', 'Bareilly', 'GST', 7,
   'Private Firm', 'private/ca.jpg', 'Approved', 'Approved', true,
   'private CA note', 'private CA address', 'private skills', 'hash1', '1234'),
  (12, 'cs', 'Public Approved CS', 'cs@example.test', '8888880002',
   'ICSI-001', 'COP-CS-001', 'Uttar Pradesh', 'Bareilly', 'Corporate', 6,
   'Private Firm', 'private/cs.jpg', 'Approved', 'Approved', true,
   'private CS note', 'private CS address', 'private skills', 'hash2', '5678'),
  (13, 'gst', 'Other Professional', 'gst@example.test', '8888880003',
   'GST-001', NULL, 'Uttar Pradesh', 'Bareilly', 'GST', 4,
   NULL, NULL, 'Approved', 'Approved', true, 'private note', NULL, NULL, NULL, NULL),
  (14, 'ca', 'Pending CA', 'pending@example.test', '8888880004',
   'ICAI-002', NULL, 'Uttar Pradesh', 'Bareilly', 'Audit', 2,
   NULL, 'private/pending-ca.jpg', 'Pending', 'Pending', true, 'private note', NULL, NULL, NULL, NULL),
  (15, 'hr', 'Public Approved HR', 'hr@example.test', '8888880005',
   'HR-001', NULL, 'Uttar Pradesh', 'Bareilly', 'Payroll & HR', 5,
   'HR Firm', 'private/hr.jpg', 'Approved', 'Approved', true, 'private HR note', NULL, NULL, NULL, NULL),
  (16, 'gst_practitioner', 'Public Approved GSTP', 'gstp@example.test', '8888880006',
   'GSTP-001', NULL, 'Uttar Pradesh', 'Bareilly', 'GST Returns', 5,
   'GST Firm', 'private/gstp.jpg', 'Approved', 'Approved', true, 'private GSTP note', NULL, NULL, NULL, NULL);

\i supabase/migrations/20261210180000_secure_public_professional_directory_invoker.sql

-- Replay the Production reconciliation after the original migration; this must be idempotent.
\i supabase/migrations/20261215110000_reconcile_public_professional_directory_security.sql
\i supabase/migrations/20261219190000_extend_public_professional_profiles_and_photo_access.sql
\i supabase/migrations/20261219200000_restore_public_directory_column_grants.sql
\i supabase/migrations/20261231120000_set_public_directory_views_security_invoker.sql

INSERT INTO storage.objects (bucket_id,name) VALUES
  ('advocate-photo-pending','private/one.jpg'),
  ('advocate-photo-pending','private/ca.jpg'),
  ('advocate-photo-pending','private/cs.jpg'),
  ('advocate-photo-pending','private/hr.jpg'),
  ('advocate-photo-pending','private/gstp.jpg'),
  ('advocate-photo-pending','private/pending-ca.jpg');

DO $minimal_reconciliation$
BEGIN
  IF (SELECT count(*) FROM public.ils_public_advocate_directory) <> 5 THEN
    RAISE EXCEPTION 'minimal invoker migration changed the unified directory population';
  END IF;
  IF (SELECT count(*) FROM public.ils_public_advocate_directory WHERE professional_type = 'hr') <> 1
     OR (SELECT count(*) FROM public.ils_public_advocate_directory WHERE professional_type = 'gst_practitioner') <> 1 THEN
    RAISE EXCEPTION 'minimal invoker migration removed HR or GST Practitioner visibility';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'ils_public_advocate_directory'
      AND column_name = 'photo_storage_path'
  ) THEN
    RAISE EXCEPTION 'minimal invoker migration unexpectedly changed the unified directory projection';
  END IF;
END
$minimal_reconciliation$;

DO $verify_invoker$
BEGIN
  IF (SELECT count(*) FROM public.approved_advocates_public) <> 1 THEN
    RAISE EXCEPTION 'approved_advocates_public did not preserve its approved/public filter';
  END IF;
  IF (SELECT count(*) FROM public.public_advocate_directory) <> 1 THEN
    RAISE EXCEPTION 'public_advocate_directory did not preserve its public filter';
  END IF;
  IF (SELECT count(*) FROM public.ils_public_advocate_directory) <> 5 THEN
    RAISE EXCEPTION 'unified directory must expose one advocate plus approved CA, CS, HR and GST Practitioner profiles';
  END IF;
  IF (SELECT count(*) FROM public.ils_public_advocate_directory WHERE professional_type = 'ca') <> 1
     OR (SELECT count(*) FROM public.ils_public_advocate_directory WHERE professional_type = 'cs') <> 1
     OR (SELECT count(*) FROM public.ils_public_advocate_directory WHERE professional_type = 'hr') <> 1
     OR (SELECT count(*) FROM public.ils_public_advocate_directory WHERE professional_type = 'gst_practitioner') <> 1
     OR (SELECT count(*) FROM public.ils_public_advocate_directory WHERE professional_type = 'advocate') <> 1 THEN
    RAISE EXCEPTION 'unified directory professional type mapping is incorrect';
  END IF;
END
$verify_invoker$;

SET ROLE anon;
DO $anon_checks$
BEGIN
  IF (SELECT count(*) FROM public.ils_public_advocate_directory) <> 5 THEN
    RAISE EXCEPTION 'anon cannot read the approved opt-in public directory';
  END IF;
  IF (SELECT count(*) FROM public.ils_public_profile_photo_paths(ARRAY[1,-11,-12,-15,-16]::bigint[])) <> 5 THEN
    RAISE EXCEPTION 'anon photo-path RPC must return only approved public profile paths';
  END IF;
  IF (SELECT count(*) FROM storage.objects) <> 5 THEN
    RAISE EXCEPTION 'anon photo access must include only approved public profile photos';
  END IF;
  IF has_table_privilege(current_user, 'public.advocate_registrations', 'SELECT')
     OR has_table_privilege(current_user, 'public.professional_join_requests', 'SELECT') THEN
    RAISE EXCEPTION 'anon still has table-level SELECT';
  END IF;
  BEGIN
    EXECUTE 'SELECT mobile FROM public.advocate_registrations LIMIT 1';
    RAISE EXCEPTION 'anon unexpectedly read private advocate mobile';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  BEGIN
    EXECUTE 'INSERT INTO public.advocate_registrations (id, advocate_name) VALUES (99, ''forbidden'')';
    RAISE EXCEPTION 'anon unexpectedly inserted an advocate registration';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END
$anon_checks$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.is_admin', 'false', false);
DO $authenticated_checks$
BEGIN
  IF (SELECT count(id) FROM public.advocate_registrations) <> 1 THEN
    RAISE EXCEPTION 'non-admin authenticated user can see non-public advocate rows';
  END IF;
  IF (SELECT count(id) FROM public.professional_join_requests) <> 4 THEN
    RAISE EXCEPTION 'non-admin authenticated user can see non-public or ineligible professional rows';
  END IF;
  BEGIN
    EXECUTE 'SELECT mobile FROM public.advocate_registrations LIMIT 1';
    RAISE EXCEPTION 'non-admin authenticated user unexpectedly read private mobile';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  BEGIN
    EXECUTE 'SELECT admin_notes FROM public.professional_join_requests LIMIT 1';
    RAISE EXCEPTION 'non-admin authenticated user unexpectedly read private admin notes';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  IF (SELECT count(*) FROM public.ils_admin_list_advocate_registrations()) <> 0
     OR (SELECT count(*) FROM public.ils_admin_list_professional_join_requests(NULL, NULL)) <> 0 THEN
    RAISE EXCEPTION 'non-admin authenticated user unexpectedly accessed admin CRM RPCs';
  END IF;
END
$authenticated_checks$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.is_admin', 'true', false);
DO $admin_checks$
DECLARE
  v_mobile text;
BEGIN
  IF (SELECT count(*) FROM public.ils_admin_list_advocate_registrations()) <> 3 THEN
    RAISE EXCEPTION 'admin RPC cannot read all advocate CRM rows';
  END IF;
  IF (SELECT count(*) FROM public.ils_admin_list_professional_join_requests(NULL, NULL)) <> 6 THEN
    RAISE EXCEPTION 'admin RPC cannot read all professional CRM rows';
  END IF;
  SELECT item->>'mobile' INTO v_mobile
  FROM public.ils_admin_list_advocate_registrations() AS item
  WHERE item->>'id' = '1';
  IF v_mobile <> '9999990001' THEN
    RAISE EXCEPTION 'admin RPC cannot read private CRM fields';
  END IF;
  UPDATE public.advocate_registrations
  SET admin_notes = 'admin write verified'
  WHERE id = 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'admin cannot update authorized CRM rows';
  END IF;
END
$admin_checks$;
RESET ROLE;

DO $final_acl$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid = 'public.approved_advocates_public'::regclass
      AND reloptions @> ARRAY['security_invoker=true']
  ) THEN
    RAISE EXCEPTION 'approved_advocates_public is not SECURITY INVOKER';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid = 'public.public_advocate_directory'::regclass
      AND reloptions @> ARRAY['security_invoker=true']
  ) THEN
    RAISE EXCEPTION 'public_advocate_directory is not SECURITY INVOKER';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.advocate_registrations', 'INSERT')
     OR NOT has_table_privilege('service_role', 'public.professional_join_requests', 'INSERT') THEN
    RAISE EXCEPTION 'service_role registration writes were not preserved';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid = 'public.ils_public_advocate_directory'::regclass
      AND reloptions @> ARRAY['security_invoker=true']
  ) THEN
    RAISE EXCEPTION 'unified public directory view is not SECURITY INVOKER';
  END IF;
END
$final_acl$;

\echo 'PASS: public directory migration, anonymous privacy, authenticated RLS, admin CRM, and service-role writes'
