-- Minimal Production reconciliation for the two legacy public-directory views.
-- The existing unified directory already has SECURITY INVOKER and includes Advocate,
-- CA, CS, HR and GST Practitioner profiles. Do not recreate any view or alter its
-- projection/filter: the earlier broad reconciliation candidate would narrow the
-- unified directory to CA/CS and would drop its current response shape.
--
-- This migration changes only the execution identity of the two legacy views.
-- Existing definitions, column order, grants, RLS policies and professional coverage
-- are intentionally preserved.

ALTER VIEW public.approved_advocates_public
  SET (security_invoker = true);

ALTER VIEW public.public_advocate_directory
  SET (security_invoker = true);

-- Keep the complete three-view contract fail-closed.
DO $verify$
DECLARE
  v_view text;
BEGIN
  FOREACH v_view IN ARRAY ARRAY[
    'approved_advocates_public',
    'public_advocate_directory',
    'ils_public_advocate_directory'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = v_view
        AND c.relkind = 'v'
        AND COALESCE(c.reloptions, ARRAY[]::text[]) @> ARRAY['security_invoker=true']
    ) THEN
      RAISE EXCEPTION 'public.% is not SECURITY INVOKER', v_view;
    END IF;
  END LOOP;
END
$verify$;
