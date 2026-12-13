-- TEST-PROJECT ONLY. Never run against Production.
-- Rollback-only integration of the website's real UPI proof RPCs with the
-- challan ₹29 credit and ₹220 balance redemption path.
--
-- Requires:
--   - UPI proof hardening migration 20261212193000
--   - Challan migrations 20261213000100, 20261213100000, 20261213120000
--   - Existing isolated TEST admin/customer auth fixtures
--   - Private payment-proofs bucket
--
-- This deliberately inserts synthetic Storage metadata and synthetic UPI
-- proof references. It does not upload a real file or transfer money.
-- All auth, CRM, order, storage metadata, proof, payment, event, entitlement,
-- credit and trigger writes are rolled back in a PL/pgSQL subtransaction.

DO $challan_upi_e2e$
DECLARE
  v_admin uuid;
  v_customer uuid;
  v_crm bigint;
  v_service_29 uuid;
  v_price_29 uuid;
  v_service_249 uuid;
  v_price_249 uuid;
  v_request_29 uuid;
  v_order_29 uuid;
  v_path_29 text;
  v_proof_29 uuid;
  v_credit uuid;
  v_balance jsonb;
  v_order_220 uuid;
  v_request_220 uuid;
  v_path_220 text;
  v_proof_220 uuid;
  v_submit jsonb;
  v_verify jsonb;
  v_payment_29 uuid;
  v_payment_220 uuid;
  v_crm_status text;
  v_utr_29 text := 'ILS-CHALLAN-SYNTHETIC-UTR-29-'||replace(gen_random_uuid()::text,'-','');
  v_utr_220 text := 'ILS-CHALLAN-SYNTHETIC-UTR-220-'||replace(gen_random_uuid()::text,'-','');
BEGIN
  BEGIN
    SELECT user_id INTO v_admin
    FROM public.ils_admin_users
    ORDER BY created_at
    LIMIT 1;

    SELECT id INTO v_customer
    FROM auth.users
    WHERE deleted_at IS NULL
      AND id IS DISTINCT FROM v_admin
    ORDER BY created_at
    LIMIT 1;

    SELECT id INTO v_service_29 FROM public.services
    WHERE slug='traffic-challan-check-29' AND status='active'
    ORDER BY created_at LIMIT 1;

    SELECT id INTO v_price_29 FROM public.service_prices
    WHERE service_id=v_service_29 AND is_active=true
    ORDER BY created_at DESC LIMIT 1;

    SELECT id INTO v_service_249 FROM public.services
    WHERE slug='traffic-challan-online-assistance-249' AND status='active'
    ORDER BY created_at LIMIT 1;

    SELECT id INTO v_price_249 FROM public.service_prices
    WHERE service_id=v_service_249 AND is_active=true
    ORDER BY created_at DESC LIMIT 1;

    IF v_admin IS NULL OR v_customer IS NULL OR v_service_29 IS NULL
       OR v_price_29 IS NULL OR v_service_249 IS NULL OR v_price_249 IS NULL THEN
      RAISE EXCEPTION 'TEST_FIXTURE_PREREQUISITES_MISSING';
    END IF;

    INSERT INTO public.client_requirements
      (client_name,mobile,legal_matter,brief_requirement,"Souce",payment_status)
    VALUES
      ('ILS Synthetic Challan UPI E2E','9000000091','Traffic Challan',
       'Rollback-only UPI proof integration fixture','TEST — synthetic E2E','Pending')
    RETURNING id INTO v_crm;

    INSERT INTO public.service_requests
      (user_id,service_id,status,details,client_requirement_id)
    VALUES
      (v_customer,v_service_29,'pending',
       jsonb_build_object('intake_source','ils-synthetic-challan-upi-e2e',
                          'intake_service','traffic-challan','test_fixture',true),
       v_crm)
    RETURNING id INTO v_request_29;

    INSERT INTO public.orders
      (user_id,service_request_id,order_number,total,currency,status)
    VALUES
      (v_customer,v_request_29,
       'ILS-CHALLAN-UPI-29-'||replace(gen_random_uuid()::text,'-',''),
       29.00,'INR','pending')
    RETURNING id INTO v_order_29;

    INSERT INTO public.order_items
      (order_id,service_id,service_price_id,quantity,unit_price,line_total)
    VALUES(v_order_29,v_service_29,v_price_29,1,29.00,29.00);

    v_path_29:=v_customer::text||'/'||v_order_29::text||'/challan-29.png';
    INSERT INTO storage.objects(bucket_id,name,owner,owner_id,metadata)
    VALUES('payment-proofs',v_path_29,v_customer,v_customer::text,
           jsonb_build_object('size','1024','mimetype','image/png'));

    PERFORM set_config('request.jwt.claim.sub',v_customer::text,true);
    PERFORM set_config('request.jwt.claims',
      jsonb_build_object('sub',v_customer,'role','authenticated')::text,true);

    -- A fabricated path without a Storage object must fail closed.
    BEGIN
      PERFORM public.ils_submit_upi_payment_proof(
        v_order_29,29.00,'8445609837@axl',
        'ILS-CHALLAN-MISSING-OBJECT-29',NULL,
        v_customer::text||'/'||v_order_29::text||'/not-uploaded.png',
        repeat('a',64),'image/png',1024
      );
      RAISE EXCEPTION 'EXPECTED_MISSING_STORAGE_OBJECT_REJECTION_NOT_RAISED';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM<>'PAYMENT_PROOF_OBJECT_NOT_FOUND' THEN RAISE; END IF;
    END;

    -- Real website submission RPC: a pending proof must not create a credit.
    v_submit:=public.ils_submit_upi_payment_proof(
      v_order_29,29.00,'8445609837@axl',
      v_utr_29,NULL,
      v_path_29,repeat('b',64),'image/png',1024
    );
    v_proof_29:=(v_submit->>'proof_id')::uuid;

    IF v_proof_29 IS NULL OR v_submit->>'status'<>'pending'
       OR EXISTS(SELECT 1 FROM public.ils_challan_fee_credits WHERE source_order_id=v_order_29) THEN
      RAISE EXCEPTION 'PENDING_29_PROOF_CREATED_CREDIT_OR_FAILED';
    END IF;

    -- Only an authorized TEST admin may verify the proof.
    BEGIN
      PERFORM public.ils_admin_verify_upi_payment_proof(
        v_proof_29,'verified','non-admin negative test'
      );
      RAISE EXCEPTION 'NON_ADMIN_UPI_VERIFICATION_WAS_ALLOWED';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM<>'ADMIN_REQUIRED' THEN RAISE; END IF;
    END;

    PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
    PERFORM set_config('request.jwt.claims',
      jsonb_build_object('sub',v_admin,'role','authenticated')::text,true);

    v_verify:=public.ils_admin_verify_upi_payment_proof(
      v_proof_29,'verified','Synthetic challan ₹29 UPI proof; rollback-only'
    );
    v_payment_29:=(v_verify->>'payment_id')::uuid;

    IF v_payment_29 IS NULL
       OR NOT EXISTS(SELECT 1 FROM public.payment_proofs WHERE id=v_proof_29 AND status='verified' AND verified_by=v_admin)
       OR NOT EXISTS(SELECT 1 FROM public.orders WHERE id=v_order_29 AND status='paid')
       OR NOT EXISTS(SELECT 1 FROM public.service_requests WHERE id=v_request_29 AND status='paid')
       OR NOT EXISTS(SELECT 1 FROM public.payments WHERE id=v_payment_29 AND gateway='upi_manual' AND amount=29.00 AND status='paid')
       OR NOT EXISTS(SELECT 1 FROM public.payment_events WHERE payment_id=v_payment_29 AND event_type='upi_payment_verified')
       OR NOT EXISTS(SELECT 1 FROM public.entitlements WHERE order_id=v_order_29 AND user_id=v_customer AND service_id=v_service_29)
    THEN
      RAISE EXCEPTION 'VERIFIED_29_UPI_LEDGER_OR_ENTITLEMENT_MISSING';
    END IF;

    SELECT id INTO v_credit
    FROM public.ils_challan_fee_credits
    WHERE source_order_id=v_order_29 AND user_id=v_customer AND status='available';

    IF v_credit IS NULL THEN
      RAISE EXCEPTION 'VERIFIED_29_UPI_DID_NOT_CREATE_CREDIT';
    END IF;

    -- Customer accepts the full ₹249 service fee and ₹220 remaining balance.
    PERFORM set_config('request.jwt.claim.sub',v_customer::text,true);
    PERFORM set_config('request.jwt.claims',
      jsonb_build_object('sub',v_customer,'role','authenticated')::text,true);

    v_balance:=public.ils_create_challan_assistance_balance_order(
      v_credit,'ils-challan-upi-balance-intent-0001',true,249.00,220.00
    );
    v_order_220:=(v_balance->>'order_id')::uuid;

    IF v_order_220 IS NULL OR (v_balance->>'amount')::numeric<>220.00 THEN
      RAISE EXCEPTION 'CHALLAN_220_BALANCE_CHECKOUT_FAILED';
    END IF;

    SELECT service_request_id INTO v_request_220
    FROM public.orders WHERE id=v_order_220;

    IF NOT EXISTS(
      SELECT 1 FROM public.service_requests
      WHERE id=v_request_220 AND user_id=v_customer
        AND client_requirement_id=v_crm
        AND details->>'challan_credit_id'=v_credit::text
        AND (details->>'service_total_inr')::numeric=249.00
        AND (details->>'credit_applied_inr')::numeric=29.00
        AND (details->>'balance_due_inr')::numeric=220.00
    ) OR NOT EXISTS(
      SELECT 1 FROM public.order_items
      WHERE order_id=v_order_220 AND service_id=v_service_249
        AND service_price_id=v_price_249
        AND unit_price=249.00 AND line_total=249.00
    ) THEN
      RAISE EXCEPTION 'CHALLAN_220_CRM_OR_GROSS_LINE_ITEM_MISMATCH';
    END IF;

    v_path_220:=v_customer::text||'/'||v_order_220::text||'/challan-balance-220.png';
    INSERT INTO storage.objects(bucket_id,name,owner,owner_id,metadata)
    VALUES('payment-proofs',v_path_220,v_customer,v_customer::text,
           jsonb_build_object('size','2048','mimetype','image/png'));

    v_submit:=public.ils_submit_upi_payment_proof(
      v_order_220,220.00,'8445609837@axl',
      v_utr_220,NULL,
      v_path_220,repeat('c',64),'image/png',2048
    );
    v_proof_220:=(v_submit->>'proof_id')::uuid;

    IF v_proof_220 IS NULL OR v_submit->>'status'<>'pending' THEN
      RAISE EXCEPTION 'PENDING_220_UPI_PROOF_SUBMISSION_FAILED';
    END IF;

    PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
    PERFORM set_config('request.jwt.claims',
      jsonb_build_object('sub',v_admin,'role','authenticated')::text,true);

    v_verify:=public.ils_admin_verify_upi_payment_proof(
      v_proof_220,'verified','Synthetic challan ₹220 UPI proof; rollback-only'
    );
    v_payment_220:=(v_verify->>'payment_id')::uuid;

    IF v_payment_220 IS NULL
       OR NOT EXISTS(SELECT 1 FROM public.payment_proofs WHERE id=v_proof_220 AND status='verified' AND verified_by=v_admin)
       OR NOT EXISTS(SELECT 1 FROM public.orders WHERE id=v_order_220 AND status='paid' AND total=220.00)
       OR NOT EXISTS(SELECT 1 FROM public.service_requests WHERE id=v_request_220 AND status='paid' AND client_requirement_id=v_crm)
       OR NOT EXISTS(SELECT 1 FROM public.payments WHERE id=v_payment_220 AND gateway='upi_manual' AND amount=220.00 AND status='paid')
       OR NOT EXISTS(SELECT 1 FROM public.payment_events WHERE payment_id=v_payment_220 AND event_type='upi_payment_verified')
       OR NOT EXISTS(SELECT 1 FROM public.ils_challan_fee_credits WHERE id=v_credit AND status='redeemed' AND applied_to_order_id=v_order_220)
       OR NOT EXISTS(SELECT 1 FROM public.entitlements WHERE order_id=v_order_220 AND user_id=v_customer AND service_id=v_service_249)
    THEN
      RAISE EXCEPTION 'VERIFIED_220_UPI_REDEMPTION_OR_ENTITLEMENT_MISSING';
    END IF;

    SELECT payment_status INTO v_crm_status
    FROM public.client_requirements WHERE id=v_crm;

    IF v_crm_status IS DISTINCT FROM 'Paid' THEN
      RAISE EXCEPTION 'CRM_PAYMENT_STATUS_NOT_PAID_AFTER_VERIFIED_UPI';
    END IF;

    -- Force rollback of every synthetic row and trigger side-effect.
    RAISE EXCEPTION 'ROLLBACK_SYNTHETIC_CHALLAN_UPI_E2E';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM<>'ROLLBACK_SYNTHETIC_CHALLAN_UPI_E2E' THEN RAISE; END IF;
  END;

  RAISE NOTICE 'PASS: website UPI proof submission + admin verification created the ₹29 credit; ₹220 UPI verification redeemed it; CRM, ledger, payment events and entitlements linked to the same matter. All synthetic writes rolled back.';
END
$challan_upi_e2e$;

SELECT 'PASS: challan UPI proof integration script completed; synthetic rows were rolled back.' AS result;
