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

  IF to_regclass('public.ils_payments_one_paid_per_order_uidx') IS NULL
     OR to_regclass('public.ils_entitlements_order_service_uidx') IS NULL
     OR to_regclass('public.ils_payment_proofs_normalized_utr_lookup_idx') IS NULL THEN
    RAISE EXCEPTION 'PAYMENT_HARDENING_INDEX_MISSING';
  END IF;
END;
$test$;

SELECT 'PASS: UPI proof hardening catalog contract verified' AS result;
