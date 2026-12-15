-- Production reconciliation: the original security-invoker migration is present in the repository and TEST,
-- but Production migration history does not contain it and its public directory views still run as owner.
-- This idempotent replay applies the same reviewed ACL/RLS/view/RPC contract to environments where the
-- original migration was skipped. No application data is rewritten.

-- Restore the public professional directory through SECURITY INVOKER views.
-- Public listing remains limited to approved profiles explicitly opted into public display.
-- Anonymous and non-admin authenticated users receive only public directory columns.
-- Admin CRM reads use explicit SECURITY DEFINER RPCs; admin writes retain RLS-guarded table grants.

DO $migration$
DECLARE
  v_table text;
  v_column text;
  v_privilege text;
  v_relation regclass;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'advocate_registrations',
    'professional_join_requests'
  ] LOOP
    v_relation := to_regclass(format('public.%I', v_table));
    IF v_relation IS NULL THEN
      RAISE EXCEPTION 'Required table public.% is missing; refusing partial directory hardening', v_table;
    END IF;

    EXECUTE format(
      'REVOKE ALL PRIVILEGES ON TABLE public.%I FROM anon, PUBLIC',
      v_table
    );

    -- Table-level REVOKE does not clear column-level grants.
    -- Authenticated users must not retain broad SELECT: RLS filters rows, not columns.
    EXECUTE format('REVOKE SELECT ON TABLE public.%I FROM authenticated', v_table);
    FOR v_column IN
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = v_table
    LOOP
      FOREACH v_privilege IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'REFERENCES'] LOOP
        EXECUTE format(
          'REVOKE %s (%I) ON TABLE public.%I FROM anon, PUBLIC',
          v_privilege, v_column, v_table
        );
      END LOOP;
      EXECUTE format(
        'REVOKE SELECT (%I) ON TABLE public.%I FROM authenticated',
        v_column, v_table
      );
    END LOOP;
  END LOOP;
END
$migration$;

-- Ensure the existing admin-all access contract is present in TEST as well as Production.
-- Production already has these policies; TEST currently has neither.
DO $admin_policies$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'advocate_registrations'
      AND policyname = 'ils_admin_advocate_registrations_all'
  ) THEN
    CREATE POLICY ils_admin_advocate_registrations_all
      ON public.advocate_registrations
      FOR ALL
      TO authenticated
      USING (public.ils_is_admin())
      WITH CHECK (public.ils_is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'professional_join_requests'
      AND policyname = 'ils_admin_professional_join_requests_all'
  ) THEN
    CREATE POLICY ils_admin_professional_join_requests_all
      ON public.professional_join_requests
      FOR ALL
      TO authenticated
      USING (public.ils_is_admin())
      WITH CHECK (public.ils_is_admin());
  END IF;
END
$admin_policies$;

-- Narrow RLS policies: only approved, opted-in profiles can be read through invoker views.
ALTER TABLE public.advocate_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professional_join_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ils_public_directory_select_approved
  ON public.advocate_registrations;
CREATE POLICY ils_public_directory_select_approved
  ON public.advocate_registrations
  FOR SELECT
  TO anon, authenticated
  USING (
    COALESCE(public_profile, false) = true
    AND lower(
      COALESCE(
        NULLIF(trim(verification_status), ''),
        NULLIF(trim(status), ''),
        ''
      )
    ) = 'approved'
  );

DROP POLICY IF EXISTS ils_public_directory_select_approved
  ON public.professional_join_requests;
CREATE POLICY ils_public_directory_select_approved
  ON public.professional_join_requests
  FOR SELECT
  TO anon, authenticated
  USING (
    professional_type IN ('ca', 'cs')
    AND COALESCE(public_profile, false) = true
    AND lower(
      COALESCE(
        NULLIF(trim(verification_status), ''),
        NULLIF(trim(status), ''),
        ''
      )
    ) = 'approved'
  );

-- Grant only columns required by the existing public directory response contract.
GRANT SELECT (
  id,
  advocate_name,
  enrollment_number,
  state_bar_council,
  practice_state,
  district_court,
  primary_practice_area,
  years_of_practice,
  profile_photo_url,
  photo_url,
  verification_status,
  status,
  public_profile,
  created_at
) ON TABLE public.advocate_registrations TO anon, authenticated;

GRANT SELECT (
  id,
  professional_type,
  full_name,
  membership_number,
  state,
  city,
  specialization,
  years_of_experience,
  verification_status,
  status,
  public_profile,
  created_at
) ON TABLE public.professional_join_requests TO anon, authenticated;

-- Preserve the exact existing API columns and filtering semantics.
CREATE OR REPLACE VIEW public.approved_advocates_public
WITH (security_invoker = true)
AS
SELECT
  id,
  advocate_name,
  enrollment_number,
  state_bar_council,
  practice_state,
  district_court,
  primary_practice_area,
  years_of_practice,
  profile_photo_url,
  verification_status
FROM public.advocate_registrations
WHERE verification_status = 'Approved'
  AND public_profile = true;

CREATE OR REPLACE VIEW public.public_advocate_directory
WITH (security_invoker = true)
AS
SELECT
  id,
  advocate_name,
  practice_state,
  district_court,
  primary_practice_area,
  years_of_practice,
  photo_url,
  profile_photo_url
FROM public.advocate_registrations
WHERE lower(trim(COALESCE(verification_status, status, ''))) = 'approved'
  AND public_profile = true;

CREATE OR REPLACE VIEW public.ils_public_advocate_directory
WITH (security_invoker = true)
AS
SELECT
  ar.id,
  ar.advocate_name,
  ar.photo_url,
  ar.profile_photo_url,
  ar.enrollment_number,
  ar.state_bar_council,
  ar.practice_state,
  ar.district_court,
  ar.primary_practice_area,
  ar.years_of_practice,
  ar.verification_status,
  ar.status,
  ar.public_profile,
  ar.created_at,
  'advocate'::text AS professional_type
FROM public.advocate_registrations ar
WHERE COALESCE(ar.public_profile, false) = true
  AND COALESCE(
    NULLIF(trim(ar.verification_status), ''),
    NULLIF(trim(ar.status), ''),
    'Pending'
  ) = 'Approved'
UNION ALL
SELECT
  -pj.id AS id,
  pj.full_name AS advocate_name,
  NULL::text AS photo_url,
  NULL::text AS profile_photo_url,
  pj.membership_number AS enrollment_number,
  CASE
    WHEN pj.professional_type = 'ca' THEN 'ICAI'::text
    WHEN pj.professional_type = 'cs' THEN 'ICSI'::text
    ELSE NULL::text
  END AS state_bar_council,
  pj.state AS practice_state,
  pj.city AS district_court,
  pj.specialization AS primary_practice_area,
  pj.years_of_experience AS years_of_practice,
  pj.verification_status,
  pj.status,
  pj.public_profile,
  pj.created_at,
  pj.professional_type
FROM public.professional_join_requests pj
WHERE pj.professional_type IN ('ca', 'cs')
  AND COALESCE(pj.public_profile, false) = true
  AND COALESCE(
    NULLIF(trim(pj.verification_status), ''),
    NULLIF(trim(pj.status), ''),
    'Pending'
  ) = 'Approved';

-- Public views are read-only; do not expose write privileges through view grants.
REVOKE ALL PRIVILEGES ON TABLE
  public.approved_advocates_public,
  public.public_advocate_directory,
  public.ils_public_advocate_directory
FROM anon, authenticated, PUBLIC;

GRANT SELECT ON TABLE
  public.approved_advocates_public,
  public.public_advocate_directory,
  public.ils_public_advocate_directory
TO anon, authenticated;

-- Admin CRM must read private application fields without granting those fields
-- to every authenticated account. SECURITY DEFINER is guarded by the existing
-- authoritative ils_is_admin() membership check and returns only the bounded queue.
CREATE OR REPLACE FUNCTION public.ils_admin_list_advocate_registrations()
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT to_jsonb(ar)
  FROM public.advocate_registrations ar
  WHERE public.ils_is_admin()
  ORDER BY ar.created_at DESC
  LIMIT 250;
$function$;

CREATE OR REPLACE FUNCTION public.ils_admin_list_professional_join_requests(
  p_status text DEFAULT NULL,
  p_search text DEFAULT NULL
)
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT to_jsonb(pj)
  FROM public.professional_join_requests pj
  WHERE public.ils_is_admin()
    AND (p_status IS NULL OR pj.status = p_status)
    AND (
      p_search IS NULL
      OR concat_ws(' ', pj.full_name, pj.email, pj.mobile, pj.professional_type, pj.city)
         ILIKE '%' || p_search || '%'
    )
  ORDER BY pj.created_at DESC
  LIMIT 250;
$function$;

REVOKE ALL ON FUNCTION public.ils_admin_list_advocate_registrations() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.ils_admin_list_professional_join_requests(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_list_advocate_registrations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.ils_admin_list_professional_join_requests(text, text) TO authenticated;

-- Fail closed if the resulting ACL or view mode differs from the reviewed contract.
DO $verify$
DECLARE
  v_view text;
  v_relation regclass;
  v_column text;
BEGIN
  FOREACH v_view IN ARRAY ARRAY[
    'approved_advocates_public',
    'public_advocate_directory',
    'ils_public_advocate_directory'
  ] LOOP
    v_relation := to_regclass(format('public.%I', v_view));
    IF v_relation IS NULL THEN
      RAISE EXCEPTION 'Expected public directory view public.% was not created', v_view;
    END IF;
    IF NOT EXISTS (
      SELECT 1
      FROM pg_class c
      WHERE c.oid = v_relation
        AND COALESCE(c.reloptions, ARRAY[]::text[]) @> ARRAY['security_invoker=true']
    ) THEN
      RAISE EXCEPTION 'public.% is not SECURITY INVOKER', v_view;
    END IF;
    IF NOT has_table_privilege('anon', v_relation, 'SELECT')
       OR has_table_privilege('anon', v_relation, 'INSERT')
       OR has_table_privilege('anon', v_relation, 'UPDATE')
       OR has_table_privilege('anon', v_relation, 'DELETE') THEN
      RAISE EXCEPTION 'Unexpected anonymous view privileges on public.%', v_view;
    END IF;
  END LOOP;

  IF has_table_privilege('anon', 'public.advocate_registrations', 'SELECT')
     OR has_table_privilege('anon', 'public.professional_join_requests', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous users unexpectedly retain table-level SELECT';
  END IF;

  IF has_table_privilege('authenticated', 'public.advocate_registrations', 'SELECT')
     OR has_table_privilege('authenticated', 'public.professional_join_requests', 'SELECT')
     OR has_column_privilege('authenticated', 'public.advocate_registrations', 'mobile', 'SELECT')
     OR has_column_privilege('authenticated', 'public.professional_join_requests', 'mobile', 'SELECT') THEN
    RAISE EXCEPTION 'Authenticated users unexpectedly retain private table/column SELECT';
  END IF;
  IF NOT has_column_privilege('authenticated', 'public.advocate_registrations', 'id', 'SELECT')
     OR NOT has_column_privilege('authenticated', 'public.professional_join_requests', 'id', 'SELECT') THEN
    RAISE EXCEPTION 'Authenticated public-directory column grants are incomplete';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'advocate_registrations'
      AND policyname = 'ils_admin_advocate_registrations_all'
      AND cmd = 'ALL'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'professional_join_requests'
      AND policyname = 'ils_admin_professional_join_requests_all'
      AND cmd = 'ALL'
  ) THEN
    RAISE EXCEPTION 'Required admin RLS policies are missing';
  END IF;

  -- Explicitly enumerate sensitive and registration-only fields. These must
  -- remain inaccessible to anon even if a future grant is added accidentally.
  FOREACH v_column IN ARRAY ARRAY[
    'mobile', 'email', 'admin_notes', 'auth_user_id',
    'address', 'aadhaar_hash', 'aadhaar_last4',
    'certificate_of_practice', 'firm_or_organization', 'extra_skills',
    'profile_photo_path', 'photo_storage_path', 'enrollment_year',
    'undertaking_accepted', 'undertaking_signed_name', 'undertaking_signed_at'
  ] LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name IN ('advocate_registrations', 'professional_join_requests')
        AND column_name = v_column
    ) THEN
      IF EXISTS (
        SELECT 1
        FROM information_schema.columns c
        WHERE c.table_schema = 'public'
          AND c.table_name IN ('advocate_registrations', 'professional_join_requests')
          AND c.column_name = v_column
          AND has_column_privilege('anon', format('public.%I', c.table_name), c.column_name, 'SELECT')
      ) THEN
        RAISE EXCEPTION 'Anonymous SELECT remains on protected column %', v_column;
      END IF;
    END IF;
  END LOOP;
END
$verify$;
