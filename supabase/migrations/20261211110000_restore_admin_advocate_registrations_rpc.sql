-- Restore the admin-only advocate registration read RPC used by admin.html.
-- The helper verifies the current JWT user against ils_admin_users via auth.uid().
CREATE OR REPLACE FUNCTION public.ils_admin_list_advocate_registrations()
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT to_jsonb(ar)
  FROM public.advocate_registrations AS ar
  WHERE auth.uid() IS NOT NULL
    AND public.ils_is_admin()
  ORDER BY ar.created_at DESC
  LIMIT 250;
$function$;

REVOKE ALL ON FUNCTION public.ils_admin_list_advocate_registrations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_list_advocate_registrations() TO authenticated;

COMMENT ON FUNCTION public.ils_admin_list_advocate_registrations()
IS 'Returns a bounded advocate-registration queue only to the authenticated ILS admin recorded by ils_is_admin().';

NOTIFY pgrst, 'reload schema';
