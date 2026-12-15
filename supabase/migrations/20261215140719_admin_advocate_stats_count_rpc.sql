-- Preserve accurate Admin dashboard advocate totals after private-column SELECT
-- was removed from authenticated users by the public-directory hardening migration.
-- The count is computed inside a narrowly scoped SECURITY DEFINER RPC and returns
-- no registration fields. Non-admin callers receive zero, matching the list RPC contract.

CREATE OR REPLACE FUNCTION public.ils_admin_count_advocate_registrations()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT count(*)::bigint
  FROM public.advocate_registrations
  WHERE public.ils_is_admin();
$function$;

REVOKE ALL ON FUNCTION public.ils_admin_count_advocate_registrations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_count_advocate_registrations() TO authenticated;

DO $verify$
BEGIN
  IF has_function_privilege('anon', 'public.ils_admin_count_advocate_registrations()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous execution unexpectedly granted for advocate count RPC';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.ils_admin_count_advocate_registrations()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated execution missing for advocate count RPC';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'ils_admin_count_advocate_registrations'
      AND p.prosecdef = true
      AND array_to_string(p.proconfig, ',') LIKE '%search_path=public, pg_temp%'
  ) THEN
    RAISE EXCEPTION 'Advocate count RPC is not a pinned SECURITY DEFINER function';
  END IF;
END
$verify$;
