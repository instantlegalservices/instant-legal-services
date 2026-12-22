-- Catalog-level regression checks for 20261212193000_harden_upi_payment_proof_production.sql.
-- Run after applying the migration to an isolated TEST project.
DO $test$
DECLARE
  v_submit text;
  v_verify text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='payment_proofs'
      AND policyname='payment_proofs_select_own' AND cmd='SELECT'
  ) THEN RAISE EXCEPTION 'OWNER_ADMIN_SELECT_POLICY_MISSING'; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='payment_proofs' AND cmd='INSERT'
  ) THEN RAISE EXCEPTION 'DIRECT_INSERT_POLICY_STILL_EXISTS'; END IF;

  IF has_table_privilege('authenticated','public.payment_proofs','INSERT') THEN
    RAISE EXCEPTION 'AUTHENTICATED_DIRECT_INSERT_STILL_GRANTED';
  END IF;
  IF has_table_privilege('anon','public.payment_proofs','SELECT') THEN
    RAISE EXCEPTION 'ANON_SELECT_STILL_GRANTED';
  END IF;
  IF NOT has_table_privilege('authenticated','public.payment_proofs','SELECT') THEN
    RAISE EXCEPTION 'AUTHENTICATED_SELECT_REMOVED';
  END IF;

  IF NOT has_function_privilege(
    'authenticated',
    'public.ils_submit_upi_payment_proof(uuid,numeric,text,text,text,text,text,text,integer)',
    'EXECUTE'
  ) THEN RAISE EXCEPTION 'CUSTOMER_SUBMIT_RPC_EXECUTE_MISSING'; END IF;

  IF has_function_privilege(
    'anon',
    'public.ils_submit_upi_payment_proof(uuid,numeric,text,text,text,text,text,text,integer)',
    'EXECUTE'
  ) THEN RAISE EXCEPTION 'ANON_SUBMIT_RPC_EXECUTE_STILL_GRANTED'; END IF;

  SELECT pg_get_functiondef('public.ils_submit_upi_payment_proof(uuid,numeric,text,text,text,text,text,text,integer)'::regprocedure)
    INTO v_submit;
  IF position('storage.objects' in v_submit)=0
     OR position('o.owner=v_user' in v_submit)=0
     OR position('o.owner_id=v_user::text' in v_submit)=0
     OR position('o.archived_at is null' in v_submit)=0
     OR position('o.is_delete_marker is false' in v_submit)=0
     OR position('pg_advisory_xact_lock' in v_submit)=0
     OR position('TRANSACTION_REFERENCE_ALREADY_USED' in v_submit)=0 THEN
    RAISE EXCEPTION 'SUBMIT_RPC_HARDENING_CONTRACT_MISSING';
  END IF;

  SELECT pg_get_functiondef('public.ils_admin_verify_upi_payment_proof(uuid,text,text)'::regprocedure)
    INTO v_verify;
  IF position('PROOF_ORDER_OWNER_MISMATCH' in v_verify)=0
     OR position('PAYMENT_AMOUNT_MISMATCH' in v_verify)=0
     OR position('PAYMENT_CURRENCY_MISMATCH' in v_verify)=0
     OR position('SERVICE_REQUEST_OWNER_MISMATCH' in v_verify)=0
     OR position('INVALID_ORDER_SERVICE_MAPPING' in v_verify)=0
     OR position('payment_events' in v_verify)=0
     OR position('payload' in v_verify)=0
     OR position('ON CONFLICT' in upper(v_verify))=0 THEN
    RAISE EXCEPTION 'ADMIN_VERIFY_HARDENING_CONTRACT_MISSING';
  END IF;

  -- TEST may already have equivalent idempotency indexes under its legacy names.
  -- Accept either the production migration's names or the TEST fixture names.
  IF (to_regclass('public.ils_payments_one_paid_per_order_uidx') IS NULL
      AND to_regclass('public.payments_one_paid_per_order_idx') IS NULL)
     OR (to_regclass('public.ils_entitlements_order_service_uidx') IS NULL
      AND to_regclass('public.entitlements_user_service_order_uidx') IS NULL)
     OR to_regclass('public.ils_payment_proofs_normalized_utr_lookup_idx') IS NULL THEN
    RAISE EXCEPTION 'PAYMENT_HARDENING_INDEX_MISSING';
  END IF;
END;
$test$;

SELECT 'PASS: UPI proof hardening catalog contract verified' AS result;

-- Synthetic end-to-end UPI proof smoke test for isolated TEST only.
-- All fixtures, trigger side-effects, payments and entitlements are rolled back
-- inside a PL/pgSQL subtransaction. No existing customer/order/proof rows are touched.
DO $test$
DECLARE
  v_admin uuid;
  v_customer uuid;
  v_service uuid;
  v_orders uuid[] := ARRAY[]::uuid[];
  v_requests uuid[] := ARRAY[]::uuid[];
  v_order uuid;
  v_request uuid;
  v_path text;
  v_proof uuid;
  v_result jsonb;
  v_utr text := 'TEST-UTR-REJECT-1234';
  v_i integer;
BEGIN
  BEGIN
    SELECT user_id INTO v_admin FROM public.ils_admin_users LIMIT 1;
    SELECT id INTO v_customer FROM auth.users
      WHERE deleted_at IS NULL AND id IS DISTINCT FROM v_admin
      LIMIT 1;
    SELECT id INTO v_service FROM public.services
      WHERE status='active' ORDER BY created_at LIMIT 1;
    IF v_admin IS NULL OR v_customer IS NULL OR v_service IS NULL THEN
      RAISE EXCEPTION 'TEST_FIXTURE_PREREQUISITES_MISSING';
    END IF;

    -- Create isolated service requests, orders and exactly one order item each.
    FOR v_i IN 1..7 LOOP
      INSERT INTO public.service_requests(user_id,service_id,status,details)
      VALUES(v_customer,v_service,'pending',
        jsonb_build_object('intake_source','upi-hardening-synthetic-test','test_fixture',true))
      RETURNING id INTO v_request;
      INSERT INTO public.orders(order_number,user_id,service_request_id,total,currency,status)
      VALUES('UPI-HARDEN-TEST-'||replace(gen_random_uuid()::text,'-',''),
        v_customer,v_request,299,'INR','pending')
      RETURNING id INTO v_order;
      INSERT INTO public.order_items(order_id,service_id,service_price_id,quantity,unit_price,line_total)
      VALUES(v_order,v_service,NULL,1,299,299);
      v_orders := array_append(v_orders,v_order);
      v_requests := array_append(v_requests,v_request);
    END LOOP;

    -- Valid customer-owned private Storage objects.
    INSERT INTO storage.objects(bucket_id,name,owner,owner_id,metadata)
    VALUES
      ('payment-proofs',v_customer::text||'/'||v_orders[1]::text||'/valid.jpg',
       v_customer,v_customer::text,jsonb_build_object('size','1024','mimetype','image/jpeg')),
      ('payment-proofs',v_customer::text||'/'||v_orders[2]::text||'/rejected.jpg',
       v_customer,v_customer::text,jsonb_build_object('size','1024','mimetype','image/jpeg')),
      ('payment-proofs',v_customer::text||'/'||v_orders[3]::text||'/replay.jpg',
       v_customer,v_customer::text,jsonb_build_object('size','1024','mimetype','image/jpeg')),
      ('payment-proofs',v_customer::text||'/'||v_orders[5]::text||'/wrong-size.jpg',
       v_customer,v_customer::text,jsonb_build_object('size','900','mimetype','image/jpeg')),
      ('payment-proofs',v_customer::text||'/'||v_orders[6]::text||'/archived.jpg',
       v_customer,v_customer::text,jsonb_build_object('size','1024','mimetype','image/jpeg')),
      ('payment-proofs',v_customer::text||'/'||v_orders[7]::text||'/wrong-mime.png',
       v_customer,v_customer::text,jsonb_build_object('size','1024','mimetype','image/png'));

    UPDATE storage.objects
    SET archived_at=now()
    WHERE bucket_id='payment-proofs'
      AND name=v_customer::text||'/'||v_orders[6]::text||'/archived.jpg';

    PERFORM set_config('request.jwt.claim.sub',v_customer::text,true);

    -- Positive submission.
    v_path:=v_customer::text||'/'||v_orders[1]::text||'/valid.jpg';
    v_result:=public.ils_submit_upi_payment_proof(
      v_orders[1],299,'8445609837@axl','TEST-UTR-SUCCESS-1234',
      'Synthetic Test',v_path,repeat('a',64),'image/jpeg',1024
    );
    v_proof:=(v_result->>'proof_id')::uuid;
    IF v_result->>'status'<>'pending' OR v_proof IS NULL THEN
      RAISE EXCEPTION 'VALID_SUBMISSION_FAILED';
    END IF;

    -- A missing object must fail closed.
    BEGIN
      PERFORM public.ils_submit_upi_payment_proof(
        v_orders[4],299,'8445609837@axl','TEST-UTR-MISSING-1234',
        'Synthetic Test',v_customer::text||'/'||v_orders[4]::text||'/missing.jpg',
        repeat('b',64),'image/jpeg',1024
      );
      RAISE EXCEPTION 'EXPECTED_MISSING_OBJECT_REJECTION_NOT_RAISED';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM<>'PAYMENT_PROOF_OBJECT_NOT_FOUND' THEN RAISE; END IF;
    END;

    -- Actual Storage size must match the declared upload size.
    BEGIN
      PERFORM public.ils_submit_upi_payment_proof(
        v_orders[5],299,'8445609837@axl','TEST-UTR-SIZE-1234',
        'Synthetic Test',v_customer::text||'/'||v_orders[5]::text||'/wrong-size.jpg',
        repeat('c',64),'image/jpeg',1024
      );
      RAISE EXCEPTION 'EXPECTED_SIZE_MISMATCH_NOT_RAISED';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM<>'PAYMENT_PROOF_SIZE_MISMATCH' THEN RAISE; END IF;
    END;

    -- Archived objects must not be accepted.
    BEGIN
      PERFORM public.ils_submit_upi_payment_proof(
        v_orders[6],299,'8445609837@axl','TEST-UTR-ARCHIVE-1234',
        'Synthetic Test',v_customer::text||'/'||v_orders[6]::text||'/archived.jpg',
        repeat('d',64),'image/jpeg',1024
      );
      RAISE EXCEPTION 'EXPECTED_ARCHIVED_OBJECT_REJECTION_NOT_RAISED';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM<>'PAYMENT_PROOF_OBJECT_NOT_FOUND' THEN RAISE; END IF;
    END;

    -- MIME metadata must match the declared MIME.
    BEGIN
      PERFORM public.ils_submit_upi_payment_proof(
        v_orders[7],299,'8445609837@axl','TEST-UTR-MIME-1234',
        'Synthetic Test',v_customer::text||'/'||v_orders[7]::text||'/wrong-mime.png',
        repeat('e',64),'image/jpeg',1024
      );
      RAISE EXCEPTION 'EXPECTED_MIME_MISMATCH_NOT_RAISED';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM<>'PAYMENT_PROOF_TYPE_MISMATCH' THEN RAISE; END IF;
    END;

    -- Submit then reject a proof; order/request remain pending and no ledger/entitlement is created.
    v_path:=v_customer::text||'/'||v_orders[2]::text||'/rejected.jpg';
    v_result:=public.ils_submit_upi_payment_proof(
      v_orders[2],299,'8445609837@axl',v_utr,
      'Synthetic Test',v_path,repeat('f',64),'image/jpeg',1024
    );
    v_proof:=(v_result->>'proof_id')::uuid;
    PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
    v_result:=public.ils_admin_verify_upi_payment_proof(v_proof,'rejected','synthetic rejection test');
    IF v_result->>'decision'<>'rejected' THEN RAISE EXCEPTION 'REJECTION_DECISION_FAILED'; END IF;
    IF (SELECT status FROM public.orders WHERE id=v_orders[2])<>'pending'
       OR (SELECT status FROM public.service_requests WHERE id=v_requests[2])<>'pending'
       OR EXISTS(SELECT 1 FROM public.payments WHERE order_id=v_orders[2] AND status='paid')
       OR EXISTS(SELECT 1 FROM public.entitlements WHERE order_id=v_orders[2]) THEN
      RAISE EXCEPTION 'REJECTION_CHANGED_PAID_STATE';
    END IF;

    -- Rejected UTR history cannot be replayed against a different order.
    PERFORM set_config('request.jwt.claim.sub',v_customer::text,true);
    BEGIN
      PERFORM public.ils_submit_upi_payment_proof(
        v_orders[3],299,'8445609837@axl','TESTUTRREJECT1234',
        'Synthetic Test',v_customer::text||'/'||v_orders[3]::text||'/replay.jpg',
        repeat('1',64),'image/jpeg',1024
      );
      RAISE EXCEPTION 'EXPECTED_CROSS_ORDER_UTR_REPLAY_REJECTION_NOT_RAISED';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM<>'TRANSACTION_REFERENCE_ALREADY_USED' THEN RAISE; END IF;
    END;

    -- Admin verifies the valid proof; order/request, ledger, event and entitlement move together.
    PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
    v_result:=public.ils_admin_verify_upi_payment_proof(
      (SELECT id FROM public.payment_proofs WHERE order_id=v_orders[1] AND status='pending'),
      'verified','synthetic successful verification test'
    );
    IF v_result->>'decision'<>'verified' THEN RAISE EXCEPTION 'ADMIN_VERIFY_FAILED'; END IF;
    IF (SELECT status FROM public.orders WHERE id=v_orders[1])<>'paid'
       OR (SELECT status FROM public.service_requests WHERE id=v_requests[1])<>'paid'
       OR (SELECT count(*) FROM public.payments WHERE order_id=v_orders[1] AND status='paid')<>1
       OR (SELECT count(*) FROM public.payment_events e JOIN public.payments p ON p.id=e.payment_id WHERE p.order_id=v_orders[1] AND e.event_type='upi_payment_verified')<>1
       OR (SELECT count(*) FROM public.entitlements WHERE order_id=v_orders[1] AND user_id=v_customer AND service_id=v_service)<>1 THEN
      RAISE EXCEPTION 'SUCCESSFUL_VERIFICATION_ATOMIC_STATE_MISMATCH';
    END IF;

    -- A second decision must fail without duplicating ledger or entitlement rows.
    BEGIN
      PERFORM public.ils_admin_verify_upi_payment_proof(
        (SELECT id FROM public.payment_proofs WHERE order_id=v_orders[1]),
        'verified','duplicate verification test'
      );
      RAISE EXCEPTION 'EXPECTED_DUPLICATE_DECISION_REJECTION_NOT_RAISED';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM<>'PROOF_ALREADY_DECIDED' THEN RAISE; END IF;
    END;

    -- Deliberately abort the inner subtransaction so all synthetic rows and trigger
    -- side-effects are rolled back, even on a successful run.
    RAISE EXCEPTION 'ROLLBACK_SYNTHETIC_UPI_FIXTURES';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM<>'ROLLBACK_SYNTHETIC_UPI_FIXTURES' THEN RAISE; END IF;
  END;

  RAISE NOTICE 'PASS: synthetic UPI submit, storage validation, rejected-UTR replay, admin verify, ledger/event/entitlement and duplicate-decision checks; all fixtures rolled back.';
END;
$test$;
