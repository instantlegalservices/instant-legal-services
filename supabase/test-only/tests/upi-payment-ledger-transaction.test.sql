-- Rollback-only integration regression for the TEST UPI ledger RPC.
-- Uses synthetic records, verifies the complete transaction, then ROLLBACKs.
-- Never run against Production. No real UPI payment or persistent paid record is created.

BEGIN;
DO $$
DECLARE
  v_admin uuid;
  v_service uuid;
  v_verified_request uuid := gen_random_uuid();
  v_verified_order uuid := gen_random_uuid();
  v_verified_proof uuid := gen_random_uuid();
  v_rejected_request uuid := gen_random_uuid();
  v_rejected_order uuid := gen_random_uuid();
  v_rejected_proof uuid := gen_random_uuid();
  v_verified_ref text := 'ILSTESTLEDGERV-' || txid_current()::text;
  v_rejected_ref text := 'ILSTESTLEDGERR-' || txid_current()::text;
  v_result jsonb;
  v_payment_id uuid;
  v_payment_count integer;
  v_event_count integer;
  v_entitlement_count integer;
  v_replay_blocked boolean := false;
  v_order_status text;
  v_request_status text;
  v_proof_status text;
BEGIN
  SELECT user_id INTO v_admin
  FROM public.ils_admin_users
  ORDER BY user_id
  LIMIT 1;
  IF v_admin IS NULL THEN
    RAISE EXCEPTION 'TEST_ADMIN_FIXTURE_REQUIRED';
  END IF;

  SELECT id INTO v_service
  FROM public.services
  WHERE status='active'
  ORDER BY id
  LIMIT 1;
  IF v_service IS NULL THEN
    RAISE EXCEPTION 'ACTIVE_SERVICE_FIXTURE_REQUIRED';
  END IF;

  PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_admin,'role','authenticated')::text,true);

  -- Positive path: one verified proof creates exactly one ledger row, event and entitlement.
  INSERT INTO public.service_requests(id,user_id,service_id,status,details)
  VALUES(v_verified_request,v_admin,v_service,'pending',jsonb_build_object('source','rollback-only-upi-ledger-regression','synthetic',true));
  INSERT INTO public.orders(id,order_number,user_id,service_request_id,total,currency,status)
  VALUES(v_verified_order,'ILSTEST-LEDGER-V-'||txid_current()::text,v_admin,v_verified_request,299,'INR','pending');
  INSERT INTO public.order_items(order_id,service_id,quantity,unit_price,line_total)
  VALUES(v_verified_order,v_service,1,299,299);
  INSERT INTO public.payment_proofs(
    id,order_id,user_id,amount,currency,upi_id,transaction_ref,payee_name_claimed,
    screenshot_path,screenshot_sha256,mime_type,file_size_bytes,status
  ) VALUES(
    v_verified_proof,v_verified_order,v_admin,299,'INR','test-only@upi',v_verified_ref,
    'SYNTHETIC TEST ONLY - NOT PAID','rollback-only/'||v_verified_ref,repeat('a',64),'image/png',1,'pending'
  );

  SELECT public.ils_admin_verify_upi_payment_proof(
    v_verified_proof,'verified','Rollback-only synthetic regression; no real UPI payment occurred.'
  ) INTO v_result;
  IF coalesce((v_result->>'ok')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'VERIFY_RPC_DID_NOT_RETURN_OK: %',v_result;
  END IF;

  SELECT id INTO v_payment_id
  FROM public.payments
  WHERE order_id=v_verified_order AND gateway='upi_manual' AND status='paid';
  IF v_payment_id IS NULL THEN RAISE EXCEPTION 'PAYMENT_LEDGER_ROW_MISSING'; END IF;

  SELECT count(*) INTO v_payment_count
  FROM public.payments
  WHERE order_id=v_verified_order AND gateway='upi_manual' AND status='paid';
  SELECT count(*) INTO v_event_count
  FROM public.payment_events
  WHERE payment_id=v_payment_id AND event_type='upi_payment_verified'
    AND data->>'proof_id'=v_verified_proof::text;
  SELECT count(*) INTO v_entitlement_count
  FROM public.entitlements
  WHERE order_id=v_verified_order AND user_id=v_admin AND service_id=v_service AND status='active';
  IF v_payment_count<>1 OR v_event_count<>1 OR v_entitlement_count<>1 THEN
    RAISE EXCEPTION 'LEDGER_ATOMICITY_FAILED payments=% events=% entitlements=%',
      v_payment_count,v_event_count,v_entitlement_count;
  END IF;

  SELECT status INTO v_order_status FROM public.orders WHERE id=v_verified_order;
  SELECT status INTO v_request_status FROM public.service_requests WHERE id=v_verified_request;
  SELECT status INTO v_proof_status FROM public.payment_proofs WHERE id=v_verified_proof;
  IF v_order_status<>'paid' OR v_request_status<>'paid' OR v_proof_status<>'verified' THEN
    RAISE EXCEPTION 'VERIFIED_STATE_TRANSITION_FAILED order=% request=% proof=%',
      v_order_status,v_request_status,v_proof_status;
  END IF;

  -- Replay path: a second decision for the same proof must fail closed.
  BEGIN
    PERFORM public.ils_admin_verify_upi_payment_proof(v_verified_proof,'verified','Replay attempt');
    RAISE EXCEPTION 'VERIFIED_PROOF_REPLAY_NOT_BLOCKED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM<>'PROOF_ALREADY_DECIDED' THEN RAISE; END IF;
    v_replay_blocked:=true;
  END;
  IF NOT v_replay_blocked THEN RAISE EXCEPTION 'VERIFIED_PROOF_REPLAY_NOT_BLOCKED'; END IF;

  -- Negative path: rejected proofs must not create a payment, event or entitlement.
  INSERT INTO public.service_requests(id,user_id,service_id,status,details)
  VALUES(v_rejected_request,v_admin,v_service,'pending',jsonb_build_object('source','rollback-only-upi-ledger-regression','synthetic',true));
  INSERT INTO public.orders(id,order_number,user_id,service_request_id,total,currency,status)
  VALUES(v_rejected_order,'ILSTEST-LEDGER-R-'||txid_current()::text,v_admin,v_rejected_request,299,'INR','pending');
  INSERT INTO public.order_items(order_id,service_id,quantity,unit_price,line_total)
  VALUES(v_rejected_order,v_service,1,299,299);
  INSERT INTO public.payment_proofs(
    id,order_id,user_id,amount,currency,upi_id,transaction_ref,payee_name_claimed,
    screenshot_path,screenshot_sha256,mime_type,file_size_bytes,status
  ) VALUES(
    v_rejected_proof,v_rejected_order,v_admin,299,'INR','test-only@upi',v_rejected_ref,
    'SYNTHETIC TEST ONLY - NOT PAID','rollback-only/'||v_rejected_ref,repeat('b',64),'image/png',1,'pending'
  );

  SELECT public.ils_admin_verify_upi_payment_proof(
    v_rejected_proof,'rejected','Synthetic TEST rejection; no payment occurred.'
  ) INTO v_result;
  IF coalesce((v_result->>'ok')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'REJECT_RPC_DID_NOT_RETURN_OK: %',v_result;
  END IF;
  IF EXISTS(SELECT 1 FROM public.payments WHERE order_id=v_rejected_order)
     OR EXISTS(SELECT 1 FROM public.payment_events pe JOIN public.payments p ON p.id=pe.payment_id WHERE p.order_id=v_rejected_order)
     OR EXISTS(SELECT 1 FROM public.entitlements WHERE order_id=v_rejected_order) THEN
    RAISE EXCEPTION 'REJECTED_PROOF_CREATED_LEDGER_EVENT_OR_ENTITLEMENT';
  END IF;
  SELECT status INTO v_order_status FROM public.orders WHERE id=v_rejected_order;
  SELECT status INTO v_request_status FROM public.service_requests WHERE id=v_rejected_request;
  SELECT status INTO v_proof_status FROM public.payment_proofs WHERE id=v_rejected_proof;
  IF v_order_status<>'pending' OR v_request_status<>'pending' OR v_proof_status<>'rejected' THEN
    RAISE EXCEPTION 'REJECTED_STATE_TRANSITION_FAILED order=% request=% proof=%',
      v_order_status,v_request_status,v_proof_status;
  END IF;

  RAISE NOTICE 'PASS: verified UPI writes one payment/event/entitlement; replay blocked; rejected proof creates no ledger; all rows will be rolled back.';
END;
$$;
ROLLBACK;
