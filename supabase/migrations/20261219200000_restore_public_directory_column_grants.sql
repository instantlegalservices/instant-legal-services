-- Restore the reviewed invoker-view ACL contract in environments where the
-- original 20261210180000 directory-hardening migration was not applied.
-- This is additive to the existing registration tables and preserves admin writes.

DO $migration$
DECLARE
  v_table text;
  v_column text;
  v_privilege text;
  v_relation regclass;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['advocate_registrations','professional_join_requests'] LOOP
    v_relation := to_regclass(format('public.%I', v_table));
    IF v_relation IS NULL THEN
      RAISE EXCEPTION 'Required table public.% is missing; refusing partial directory ACL hardening', v_table;
    END IF;
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM anon, PUBLIC', v_table);
    EXECUTE format('REVOKE SELECT ON TABLE public.%I FROM authenticated', v_table);
    FOR v_column IN
      SELECT column_name FROM information_schema.columns
      WHERE table_schema='public' AND table_name=v_table
    LOOP
      FOREACH v_privilege IN ARRAY ARRAY['SELECT','INSERT','UPDATE','REFERENCES'] LOOP
        EXECUTE format('REVOKE %s (%I) ON TABLE public.%I FROM anon, PUBLIC',v_privilege,v_column,v_table);
      END LOOP;
      EXECUTE format('REVOKE SELECT (%I) ON TABLE public.%I FROM authenticated',v_column,v_table);
    END LOOP;
  END LOOP;
END
$migration$;

GRANT SELECT (
  id, advocate_name, enrollment_number, state_bar_council, practice_state,
  district_court, primary_practice_area, years_of_practice, profile_photo_url,
  photo_url, verification_status, status, public_profile, created_at
) ON TABLE public.advocate_registrations TO anon, authenticated;

GRANT SELECT (
  id, professional_type, full_name, membership_number, state, city,
  specialization, years_of_experience, verification_status, status,
  public_profile, created_at
) ON TABLE public.professional_join_requests TO anon, authenticated;

DO $verify$
BEGIN
  IF has_table_privilege('anon','public.advocate_registrations','SELECT')
     OR has_table_privilege('anon','public.professional_join_requests','SELECT')
     OR has_table_privilege('authenticated','public.advocate_registrations','SELECT')
     OR has_table_privilege('authenticated','public.professional_join_requests','SELECT')
  THEN
    RAISE EXCEPTION 'Public directory source tables must not have table-level SELECT';
  END IF;

  IF has_column_privilege('anon','public.professional_join_requests','email','SELECT')
     OR has_column_privilege('anon','public.professional_join_requests','mobile','SELECT')
     OR has_column_privilege('anon','public.professional_join_requests','admin_notes','SELECT')
     OR has_column_privilege('anon','public.professional_join_requests','auth_user_id','SELECT')
     OR has_column_privilege('anon','public.professional_join_requests','photo_storage_path','SELECT')
  THEN
    RAISE EXCEPTION 'Anonymous access remains on protected professional fields';
  END IF;

  IF NOT has_column_privilege('anon','public.professional_join_requests','specialization','SELECT')
     OR NOT has_column_privilege('anon','public.advocate_registrations','advocate_name','SELECT')
  THEN
    RAISE EXCEPTION 'Public directory column grants are incomplete';
  END IF;

  IF NOT has_table_privilege('authenticated','public.professional_join_requests','UPDATE')
     OR NOT has_function_privilege('authenticated','public.ils_admin_list_professional_join_requests(text,text)','EXECUTE')
  THEN
    RAISE EXCEPTION 'Existing Admin professional review access was not preserved';
  END IF;
END
$verify$;
