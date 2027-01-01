-- Static contract test for the customer workspace RPC.
-- Run after the matching migration in an isolated PostgreSQL/Supabase TEST DB.
DO $test$
DECLARE
  v_def text;
  v_oid oid := to_regprocedure('public.ils_customer_portal_matter_workspace()');
BEGIN
  IF v_oid IS NULL THEN
    RAISE EXCEPTION 'customer workspace RPC is missing';
  END IF;

  SELECT lower(pg_get_functiondef(v_oid)) INTO v_def;

  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN
    RAISE EXCEPTION 'customer workspace RPC must remain SECURITY DEFINER';
  END IF;

  IF NOT (SELECT 'search_path=public, pg_temp' = ANY(coalesce(proconfig, ARRAY[]::text[]))
            FROM pg_proc WHERE oid = v_oid) THEN
    RAISE EXCEPTION 'customer workspace RPC search_path contract changed';
  END IF;

  IF position('aa.status in (''assigned'', ''active'')' IN v_def) = 0 THEN
    RAISE EXCEPTION 'assignment status must be an explicit Assigned/Active allowlist';
  END IF;

  IF position('lower(coalesce(ar.status, '''')) = ''approved''' IN v_def) = 0 THEN
    RAISE EXCEPTION 'advocate status approval filter missing';
  END IF;

  IF position('lower(coalesce(ar.verification_status, '''')) = ''approved''' IN v_def) = 0 THEN
    RAISE EXCEPTION 'advocate verification approval filter missing';
  END IF;

  IF position('aa.ended_at is null' IN v_def) = 0 THEN
    RAISE EXCEPTION 'ended assignments must not be exposed';
  END IF;

  IF has_function_privilege('anon', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'anonymous execution must remain blocked';
  END IF;

  IF NOT has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated execution grant is missing';
  END IF;
END;
$test$;
