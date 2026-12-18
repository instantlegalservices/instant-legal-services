-- Only the verified UPI proof verifier or captured Razorpay finalizer may
-- transition an order, payment, or service request into paid.
-- Direct authenticated/admin table updates and status-editor RPC calls are blocked.

CREATE OR REPLACE FUNCTION public.ils_guard_verified_payment_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.status = 'paid' THEN
    IF TG_OP = 'INSERT' THEN
      IF current_setting('ils.verified_payment_write', true) IS DISTINCT FROM 'on' THEN
        RAISE EXCEPTION 'VERIFIED_PAYMENT_REQUIRED';
      END IF;
    ELSIF OLD.status IS DISTINCT FROM 'paid'
      AND current_setting('ils.verified_payment_write', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'VERIFIED_PAYMENT_REQUIRED';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS ils_guard_orders_paid_status ON public.orders;
CREATE TRIGGER ils_guard_orders_paid_status
BEFORE INSERT OR UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.ils_guard_verified_payment_status();

DROP TRIGGER IF EXISTS ils_guard_payments_paid_status ON public.payments;
CREATE TRIGGER ils_guard_payments_paid_status
BEFORE INSERT OR UPDATE ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.ils_guard_verified_payment_status();

DROP TRIGGER IF EXISTS ils_guard_service_requests_paid_status ON public.service_requests;
CREATE TRIGGER ils_guard_service_requests_paid_status
BEFORE INSERT OR UPDATE ON public.service_requests
FOR EACH ROW EXECUTE FUNCTION public.ils_guard_verified_payment_status();

CREATE OR REPLACE FUNCTION public.ils_admin_update_service_status(
  p_service_request_id uuid,
  p_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_status text := lower(trim(coalesce(p_status, '')));
BEGIN
  IF v_user IS NULL OR NOT public.ils_is_admin() THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED';
  END IF;
  -- "paid" is a payment-ledger state, never an operational status override.
  IF v_status NOT IN ('pending', 'assigned', 'in_progress', 'completed', 'cancelled', 'refunded') THEN
    RAISE EXCEPTION 'INVALID_SERVICE_STATUS';
  END IF;
  UPDATE public.service_requests
  SET status = v_status
  WHERE id = p_service_request_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'SERVICE_REQUEST_NOT_FOUND'; END IF;
  RETURN jsonb_build_object(
    'ok', true,
    'service_request_id', p_service_request_id,
    'status', v_status
  );
END;
$function$;

-- Keep the full manual UPI verification chain atomic and explicitly mark the
-- trusted transaction before its three paid-ledger writes.
CREATE OR REPLACE FUNCTION public.ils_admin_verify_upi_payment_proof(
  p_proof_id uuid,
  p_decision text,
  p_notes text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_proof public.payment_proofs%rowtype;
  v_order public.orders%rowtype;
  v_request public.service_requests%rowtype;
  v_decision text := lower(trim(coalesce(p_decision,'')));
  v_service_ids uuid[];
  v_item_count integer;
  v_service_id uuid;
  v_payment_id uuid;
BEGIN
  IF v_user IS NULL OR NOT public.ils_is_admin() THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED';
  END IF;
  IF p_proof_id IS NULL THEN RAISE EXCEPTION 'PROOF_ID_REQUIRED'; END IF;
  IF v_decision NOT IN ('verified','rejected') THEN RAISE EXCEPTION 'INVALID_DECISION'; END IF;
  IF p_notes IS NOT NULL AND char_length(p_notes)>2000 THEN RAISE EXCEPTION 'INVALID_NOTES'; END IF;

  SELECT * INTO v_proof
  FROM public.payment_proofs
  WHERE id=p_proof_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PROOF_NOT_FOUND'; END IF;
  IF v_proof.status<>'pending' THEN RAISE EXCEPTION 'PROOF_ALREADY_DECIDED'; END IF;

  IF v_decision='verified' THEN
    SELECT * INTO v_order
    FROM public.orders
    WHERE id=v_proof.order_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
    IF v_order.user_id IS DISTINCT FROM v_proof.user_id THEN
      RAISE EXCEPTION 'PROOF_ORDER_OWNER_MISMATCH';
    END IF;
    IF v_order.status<>'pending' THEN RAISE EXCEPTION 'ORDER_NOT_PENDING'; END IF;
    IF v_order.total IS NULL OR abs(v_order.total-v_proof.amount)>0.01 THEN
      RAISE EXCEPTION 'PAYMENT_AMOUNT_MISMATCH';
    END IF;
    IF v_order.currency IS DISTINCT FROM v_proof.currency THEN
      RAISE EXCEPTION 'PAYMENT_CURRENCY_MISMATCH';
    END IF;
    IF v_order.service_request_id IS NULL THEN
      RAISE EXCEPTION 'SERVICE_REQUEST_REQUIRED';
    END IF;

    SELECT * INTO v_request
    FROM public.service_requests
    WHERE id=v_order.service_request_id
      AND user_id=v_order.user_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'SERVICE_REQUEST_OWNER_MISMATCH'; END IF;
    IF v_request.status<>'pending' THEN RAISE EXCEPTION 'SERVICE_REQUEST_NOT_PENDING'; END IF;

    SELECT count(*),array_agg(oi.service_id ORDER BY oi.id)
      INTO v_item_count,v_service_ids
    FROM public.order_items oi
    WHERE oi.order_id=v_order.id;
    IF v_item_count<>1 OR v_service_ids IS NULL OR cardinality(v_service_ids)<>1 THEN
      RAISE EXCEPTION 'INVALID_ORDER_SERVICE_MAPPING';
    END IF;
    v_service_id:=v_service_ids[1];
    IF v_service_id IS DISTINCT FROM v_request.service_id THEN
      RAISE EXCEPTION 'ORDER_SERVICE_REQUEST_MISMATCH';
    END IF;

    -- Transaction-local capability consumed by the paid-state guard triggers.
    PERFORM set_config('ils.verified_payment_write', 'on', true);

    UPDATE public.payment_proofs
    SET status='verified',
        verification_notes=nullif(trim(p_notes),''),
        verified_at=now(),
        verified_by=v_user
    WHERE id=p_proof_id AND status='pending';
    IF NOT FOUND THEN RAISE EXCEPTION 'PROOF_ALREADY_DECIDED'; END IF;

    UPDATE public.orders SET status='paid'
    WHERE id=v_order.id AND status='pending';
    IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_PENDING'; END IF;

    UPDATE public.service_requests SET status='paid'
    WHERE id=v_request.id AND status='pending';
    IF NOT FOUND THEN RAISE EXCEPTION 'SERVICE_REQUEST_NOT_PENDING'; END IF;

    INSERT INTO public.payments(
      order_id,gateway,gateway_order_id,gateway_payment_id,
      amount,currency,status,paid_at
    )
    VALUES(
      v_order.id,'upi_manual',v_order.order_number,v_proof.transaction_ref,
      v_proof.amount,v_proof.currency,'paid',now()
    )
    RETURNING id INTO v_payment_id;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema='public' AND table_name='payment_events' AND column_name='payload'
    ) THEN
      EXECUTE
        'INSERT INTO public.payment_events(payment_id,event_type,payload) VALUES ($1,$2,$3)'
      USING v_payment_id,'upi_payment_verified',jsonb_build_object(
        'proof_id',p_proof_id,'order_id',v_order.id,
        'order_number',v_order.order_number,'amount',v_proof.amount,
        'currency',v_proof.currency,'verified_by',v_user,
        'transaction_ref',v_proof.transaction_ref
      );
    ELSIF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema='public' AND table_name='payment_events' AND column_name='data'
    ) THEN
      EXECUTE
        'INSERT INTO public.payment_events(payment_id,event_type,data) VALUES ($1,$2,$3)'
      USING v_payment_id,'upi_payment_verified',jsonb_build_object(
        'proof_id',p_proof_id,'order_id',v_order.id,
        'order_number',v_order.order_number,'amount',v_proof.amount,
        'currency',v_proof.currency,'verified_by',v_user,
        'transaction_ref',v_proof.transaction_ref
      );
    ELSE
      RAISE EXCEPTION 'PAYMENT_EVENT_PAYLOAD_COLUMN_MISSING';
    END IF;

    INSERT INTO public.entitlements(user_id,service_id,order_id,status,starts_at)
    VALUES(v_order.user_id,v_service_id,v_order.id,'active',now())
    ON CONFLICT (user_id,service_id,order_id) WHERE order_id IS NOT NULL DO NOTHING;
  ELSE
    UPDATE public.payment_proofs
    SET status='rejected',
        verification_notes=nullif(trim(p_notes),''),
        verified_at=now(),
        verified_by=v_user
    WHERE id=p_proof_id AND status='pending';
    IF NOT FOUND THEN RAISE EXCEPTION 'PROOF_ALREADY_DECIDED'; END IF;
  END IF;

  RETURN jsonb_build_object(
    'ok',true,'proof_id',p_proof_id,'decision',v_decision,
    'order_id',v_proof.order_id,'payment_id',v_payment_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_admin_verify_upi_payment_proof(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_verify_upi_payment_proof(uuid,text,text) TO authenticated;

REVOKE ALL ON FUNCTION public.ils_guard_verified_payment_status() FROM PUBLIC, anon, authenticated;
