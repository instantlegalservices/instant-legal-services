-- Static regression guard for the TEST-only UPI payment-ledger fix.
DO $$
DECLARE
  v_definition text;
BEGIN
  SELECT pg_get_functiondef(p.oid)
    INTO v_definition
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public'
    AND p.proname='ils_admin_verify_upi_payment_proof';

  IF v_definition IS NULL THEN
    RAISE EXCEPTION 'UPI verification function is missing';
  END IF;
  IF position('insert into public.payments' in lower(v_definition))=0 THEN
    RAISE EXCEPTION 'Verified UPI proof does not write the payment ledger';
  END IF;
  IF position('insert into public.payment_events' in lower(v_definition))=0 THEN
    RAISE EXCEPTION 'Verified UPI proof does not emit a payment event';
  END IF;
  IF position('upi_payment_verified' in lower(v_definition))=0 THEN
    RAISE EXCEPTION 'Verified UPI event code is missing';
  END IF;
  IF position('public.ils_is_admin()' in lower(v_definition))=0 THEN
    RAISE EXCEPTION 'Admin authorization guard is missing';
  END IF;
  IF position('v_proof.status<>''pending''' in lower(v_definition))=0 THEN
    RAISE EXCEPTION 'Single-decision proof guard is missing';
  END IF;
END;
$$;
