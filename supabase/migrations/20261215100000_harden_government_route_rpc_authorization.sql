-- Close caller-forgeable Government Route evidence RPCs.
-- The Edge Function authenticates the user and validates official pages; only service_role
-- may cross this database boundary. Actor identity is supplied by that trusted server path.
CREATE OR REPLACE FUNCTION public.ils_record_government_route_verification(
  p_actor_user_id uuid,
  p_route_id uuid,
  p_http_status integer,
  p_final_url text,
  p_redirect_chain jsonb,
  p_page_title text,
  p_official_domain_match boolean,
  p_service_identity_match boolean,
  p_geography_match boolean,
  p_authority_match boolean,
  p_https_ok boolean,
  p_result text,
  p_failure_reason text DEFAULT NULL,
  p_source_snapshot jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_id uuid;
  v_route public.gov_service_routes%ROWTYPE;
  v_host text;
  v_official_host text;
BEGIN
  IF p_actor_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.ils_admin_users a WHERE a.user_id = p_actor_user_id
  ) THEN RAISE EXCEPTION 'ADMIN_REQUIRED'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.gov_verifiers v
    WHERE v.user_id = p_actor_user_id AND v.status = 'ACTIVE'
  ) THEN RAISE EXCEPTION 'ACTIVE_VERIFIER_REQUIRED'; END IF;
  SELECT * INTO v_route FROM public.gov_service_routes r WHERE r.id = p_route_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROUTE_NOT_FOUND'; END IF;
  IF p_result NOT IN ('PASS','FAIL','UNCERTAIN') THEN RAISE EXCEPTION 'INVALID_RESULT'; END IF;
  IF p_redirect_chain IS NOT NULL AND jsonb_typeof(p_redirect_chain) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_REDIRECT_CHAIN';
  END IF;
  IF p_source_snapshot IS NOT NULL AND jsonb_typeof(p_source_snapshot) <> 'object' THEN
    RAISE EXCEPTION 'INVALID_SOURCE_SNAPSHOT';
  END IF;
  IF p_result = 'PASS' THEN
    IF p_http_status IS NULL OR p_http_status < 200 OR p_http_status >= 300 THEN
      RAISE EXCEPTION 'PASS_REQUIRES_2XX_HTTP_STATUS';
    END IF;
    IF coalesce(p_https_ok,false) IS NOT TRUE
       OR coalesce(p_official_domain_match,false) IS NOT TRUE
       OR coalesce(p_service_identity_match,false) IS NOT TRUE
       OR coalesce(p_geography_match,false) IS NOT TRUE
       OR coalesce(p_authority_match,false) IS NOT TRUE THEN
      RAISE EXCEPTION 'PASS_REQUIRES_ALL_VERIFICATION_FLAGS';
    END IF;
    IF p_final_url IS NULL OR p_final_url !~* '^https://[^/?#[:space:]]+' THEN
      RAISE EXCEPTION 'PASS_REQUIRES_HTTPS_FINAL_URL';
    END IF;
    v_host := lower(substring(p_final_url from '^https://([^/:?#]+)'));
    v_official_host := lower(trim(v_route.official_domain));
    IF v_official_host IS NULL OR v_official_host = ''
       OR NOT (v_host = v_official_host OR v_host LIKE '%.' || v_official_host) THEN
      RAISE EXCEPTION 'FINAL_URL_OFFICIAL_DOMAIN_MISMATCH';
    END IF;
    IF v_route.official_service_url !~* '^https://[^/?#[:space:]]+' THEN
      RAISE EXCEPTION 'OFFICIAL_ROUTE_MUST_USE_HTTPS';
    END IF;
    v_host := lower(substring(v_route.official_service_url from '^https://([^/:?#]+)'));
    IF NOT (v_host = v_official_host OR v_host LIKE '%.' || v_official_host) THEN
      RAISE EXCEPTION 'ROUTE_URL_OFFICIAL_DOMAIN_MISMATCH';
    END IF;
    IF coalesce(p_source_snapshot,'{}'::jsonb) = '{}'::jsonb THEN
      RAISE EXCEPTION 'PASS_REQUIRES_SOURCE_SNAPSHOT';
    END IF;
    IF coalesce(p_source_snapshot #>> '{evidence_flags,official_source_identity_match}','false') <> 'true' THEN
      RAISE EXCEPTION 'PASS_REQUIRES_OFFICIAL_SOURCE_IDENTITY';
    END IF;
  END IF;
  INSERT INTO public.gov_route_verification_snapshots(
    route_id,checked_by,http_status,final_url,redirect_chain,page_title,
    official_domain_match,service_identity_match,geography_match,authority_match,
    https_ok,result,failure_reason,source_snapshot,next_check_at
  ) VALUES (
    p_route_id,p_actor_user_id,p_http_status,p_final_url,
    coalesce(p_redirect_chain,'[]'::jsonb),p_page_title,
    p_official_domain_match,p_service_identity_match,p_geography_match,
    p_authority_match,p_https_ok,p_result,p_failure_reason,
    coalesce(p_source_snapshot,'{}'::jsonb),
    CASE WHEN p_result='PASS' THEN now()+interval '7 days' ELSE now()+interval '1 day' END
  ) RETURNING id INTO v_id;
  RETURN v_id;
END;
$function$;

-- Retain old signatures for compatibility visibility, but make them non-callable by API roles.
REVOKE ALL ON FUNCTION public.record_government_route_verification(uuid,integer,text,jsonb,text,boolean,boolean,boolean,boolean,boolean,text,text,jsonb) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.activate_government_route(uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.ils_record_government_route_verification(uuid,uuid,integer,text,jsonb,text,boolean,boolean,boolean,boolean,boolean,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_record_government_route_verification(uuid,uuid,integer,text,jsonb,text,boolean,boolean,boolean,boolean,boolean,text,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.ils_admin_activate_government_route(
  p_route_id uuid,
  p_actor_user_id uuid
) RETURNS TABLE(route_id uuid, route_status text, service_id uuid, service_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_route public.gov_service_routes%ROWTYPE;
  v_service public.gov_service_passports%ROWTYPE;
  v_snap public.gov_route_verification_snapshots%ROWTYPE;
  v_final_host text;
  v_official_host text;
BEGIN
  IF p_actor_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.ils_admin_users a WHERE a.user_id=p_actor_user_id
  ) THEN RAISE EXCEPTION 'ADMIN_REQUIRED'; END IF;
  SELECT * INTO v_route FROM public.gov_service_routes WHERE id=p_route_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROUTE_NOT_FOUND'; END IF;
  SELECT * INTO v_service FROM public.gov_service_passports WHERE id=v_route.service_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SERVICE_NOT_FOUND'; END IF;
  SELECT s.* INTO v_snap FROM public.gov_route_verification_snapshots AS s
    WHERE s.route_id=v_route.id ORDER BY s.checked_at DESC,s.created_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'NO_VERIFICATION_SNAPSHOT'; END IF;
  IF v_snap.result <> 'PASS'
     OR coalesce(v_snap.https_ok,false) IS NOT TRUE
     OR coalesce(v_snap.official_domain_match,false) IS NOT TRUE
     OR coalesce(v_snap.service_identity_match,false) IS NOT TRUE
     OR coalesce(v_snap.geography_match,false) IS NOT TRUE
     OR coalesce(v_snap.authority_match,false) IS NOT TRUE
     OR v_snap.http_status IS NULL OR v_snap.http_status < 200 OR v_snap.http_status >= 300
     OR v_snap.checked_by IS NULL
     OR v_snap.checked_by = p_actor_user_id
     OR coalesce(v_snap.source_snapshot,'{}'::jsonb)='{}'::jsonb
     OR coalesce(v_snap.source_snapshot #>> '{evidence_flags,official_source_identity_match}','false') <> 'true'
     OR jsonb_typeof(v_snap.redirect_chain)<>'array' THEN
    RAISE EXCEPTION 'VERIFICATION_GATE_FAILED_OR_SEPARATION_OF_DUTIES_REQUIRED';
  END IF;
  IF v_snap.next_check_at IS NOT NULL AND v_snap.next_check_at < now() THEN
    RAISE EXCEPTION 'VERIFICATION_EXPIRED';
  END IF;
  IF v_route.official_domain IS NULL OR v_route.official_service_url IS NULL
     OR v_route.official_service_url !~* '^https://[^/?#[:space:]]+' THEN
    RAISE EXCEPTION 'OFFICIAL_ROUTE_INCOMPLETE';
  END IF;
  IF v_snap.final_url IS NULL OR v_snap.final_url !~* '^https://[^/?#[:space:]]+' THEN
    RAISE EXCEPTION 'VERIFICATION_FINAL_URL_INVALID';
  END IF;
  v_official_host := lower(trim(v_route.official_domain));
  v_final_host := lower(substring(v_snap.final_url from '^https://([^/:?#]+)'));
  IF v_official_host IS NULL OR v_official_host=''
     OR NOT (v_final_host=v_official_host OR v_final_host LIKE '%.'||v_official_host) THEN
    RAISE EXCEPTION 'VERIFICATION_FINAL_DOMAIN_MISMATCH';
  END IF;
  v_final_host := lower(substring(v_route.official_service_url from '^https://([^/:?#]+)'));
  IF NOT (v_final_host=v_official_host OR v_final_host LIKE '%.'||v_official_host) THEN
    RAISE EXCEPTION 'ROUTE_URL_DOMAIN_MISMATCH';
  END IF;
  UPDATE public.gov_service_routes SET route_status='ACTIVE',updated_at=now() WHERE id=v_route.id;
  UPDATE public.gov_service_passports
    SET status='LIVE',
        route_confidence=CASE WHEN v_route.route_level='NATIONAL' THEN 'NATIONAL' ELSE 'EXACT' END,
        updated_at=now()
    WHERE id=v_service.id;
  RETURN QUERY SELECT v_route.id,'ACTIVE'::text,v_service.id,'LIVE'::text;
END;
$function$;
REVOKE ALL ON FUNCTION public.ils_admin_activate_government_route(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_admin_activate_government_route(uuid,uuid) TO service_role;

-- PostgreSQL grants EXECUTE on new functions to PUBLIC globally by default.
-- A per-schema REVOKE cannot cancel a global default grant, so revoke PUBLIC globally
-- for both migration-owner roles, then remove schema-specific API-role defaults.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
