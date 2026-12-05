-- TEST-only hardening: the approval RPC itself must enforce the exact operator role.
CREATE OR REPLACE FUNCTION public.ils_record_synthetic_operator_approval_v1(
  p_request_id uuid, p_binding_id uuid, p_approval_nonce text, p_request_snapshot_hash text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_operator uuid := auth.uid();
  v_binding public.ils_test_synthetic_provision_approval_bindings%ROWTYPE;
  v_request public.ils_test_synthetic_user_provision_requests%ROWTYPE;
BEGIN
  IF v_operator IS NULL THEN RAISE EXCEPTION 'operator_auth_required'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.ils_test_synthetic_provision_operators o
    WHERE o.operator_user_id=v_operator AND o.active=true AND o.role='TEST_PROVISION_OPERATOR'
  ) THEN RAISE EXCEPTION 'test_provision_operator_required'; END IF;

  SELECT * INTO v_binding FROM public.ils_test_synthetic_provision_approval_bindings
  WHERE id=p_binding_id AND request_id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'approval_binding_not_found'; END IF;

  SELECT * INTO v_request FROM public.ils_test_synthetic_user_provision_requests
  WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'provision_request_not_found'; END IF;

  IF v_request.environment <> 'TEST' OR v_request.synthetic_only IS NOT TRUE
     OR v_request.operator_approval_required IS NOT TRUE THEN RAISE EXCEPTION 'unsafe_provision_request'; END IF;
  IF v_binding.authorization_class <> 'EXPLICIT_OPERATOR_APPROVAL' OR v_binding.approval_status <> 'PENDING'
     THEN RAISE EXCEPTION 'approval_not_pending'; END IF;
  IF v_binding.expires_at <= now() THEN RAISE EXCEPTION 'approval_binding_expired'; END IF;
  IF v_binding.approval_nonce <> p_approval_nonce THEN RAISE EXCEPTION 'approval_nonce_mismatch'; END IF;
  IF v_binding.request_snapshot_hash <> p_request_snapshot_hash THEN RAISE EXCEPTION 'request_snapshot_mismatch'; END IF;
  IF v_binding.identity_creation_allowed OR v_binding.jwt_issuance_allowed OR v_binding.password_exposure_allowed
     OR v_binding.real_customer_data_allowed OR v_binding.production_access_allowed
     THEN RAISE EXCEPTION 'unsafe_binding_state'; END IF;
  IF v_request.identity_created OR v_request.jwt_issued OR v_request.password_exposed
     OR v_request.real_customer_data_used OR v_request.production_accessed
     THEN RAISE EXCEPTION 'unsafe_request_state'; END IF;

  INSERT INTO public.ils_test_synthetic_provision_approval_events
    (request_id,binding_id,operator_user_id,authorization_class,request_snapshot_hash,approval_nonce_hash)
  VALUES (p_request_id,p_binding_id,v_operator,'EXPLICIT_OPERATOR_APPROVAL',p_request_snapshot_hash,
          encode(digest(p_approval_nonce,'sha256'),'hex'));

  UPDATE public.ils_test_synthetic_provision_approval_bindings
  SET approval_status='APPROVED',identity_creation_allowed=true,jwt_issuance_allowed=true
  WHERE id=p_binding_id;
  UPDATE public.ils_test_synthetic_user_provision_requests
  SET approval_status='APPROVED',status='READY',blocker_reason='EXPLICIT_OPERATOR_APPROVAL_RECORDED'
  WHERE id=p_request_id;

  RETURN jsonb_build_object('status','APPROVED','request_id',p_request_id,'binding_id',p_binding_id,
    'operator_user_id',v_operator,'identity_creation_allowed',true,'jwt_issuance_allowed',true,
    'password_exposure_allowed',false,'real_customer_data_allowed',false,'production_access_allowed',false);
END;
$function$;
REVOKE ALL ON FUNCTION public.ils_record_synthetic_operator_approval_v1(uuid,uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ils_record_synthetic_operator_approval_v1(uuid,uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ils_record_synthetic_operator_approval_v1(uuid,uuid,text,text) TO service_role;
