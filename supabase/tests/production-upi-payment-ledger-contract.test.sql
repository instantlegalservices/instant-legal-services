-- Static Production-schema contract for verified UPI ledger migration.
DO $$
DECLARE v_definition text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_definition
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ils_admin_verify_upi_payment_proof';
  IF v_definition IS NULL THEN RAISE EXCEPTION 'UPI verifier missing'; END IF;
  IF position('insert into public.payments' in lower(v_definition))=0 THEN RAISE EXCEPTION 'payment ledger write missing'; END IF;
  IF position('insert into public.payment_events(payment_id,event_type,payload)' in lower(v_definition))=0 THEN RAISE EXCEPTION 'Production payload event write missing'; END IF;
  IF position('insert into public.entitlements' in lower(v_definition))=0 THEN RAISE EXCEPTION 'entitlement write missing'; END IF;
  IF position('public.ils_is_admin()' in lower(v_definition))=0 THEN RAISE EXCEPTION 'admin guard missing'; END IF;
  IF position('for update' in lower(v_definition))=0 THEN RAISE EXCEPTION 'row locking missing'; END IF;
  IF position('v_order.user_id is distinct from v_proof.user_id' in lower(v_definition))=0 THEN RAISE EXCEPTION 'proof/order ownership guard missing'; END IF;
  IF position('abs(v_order.total-v_proof.amount)>0.01' in lower(v_definition))=0 THEN RAISE EXCEPTION 'amount guard missing'; END IF;
END;
$$;
