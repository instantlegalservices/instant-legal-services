-- Atomic Razorpay settlement finalizer for Production schema.
-- The Edge Functions must first verify the Razorpay signature and captured payment
-- against the Razorpay Payments API. This RPC is the single database write path.

DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.payments
    WHERE status = 'paid' AND order_id IS NOT NULL
    GROUP BY order_id HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_PAID_PAYMENTS_PER_ORDER';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.entitlements
    WHERE order_id IS NOT NULL
    GROUP BY user_id, service_id, order_id HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_ORDER_ENTITLEMENTS';
  END IF;
END;
$preflight$;

CREATE UNIQUE INDEX IF NOT EXISTS payments_one_paid_per_order_idx
  ON public.payments(order_id)
  WHERE status = 'paid' AND order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS entitlements_user_service_order_uidx
  ON public.entitlements(user_id, service_id, order_id)
  WHERE order_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.ils_finalize_razorpay_payment(
  p_payment_id uuid,
  p_gateway_payment_id text,
  p_event_type text,
  p_event_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_order_id uuid;
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_request public.service_requests%rowtype;
  v_item_count integer;
  v_item_service_id uuid;
  v_payment_id text := nullif(trim(coalesce(p_gateway_payment_id, '')), '');
  v_event_type text := lower(trim(coalesce(p_event_type, '')));
BEGIN
  IF (auth.jwt() ->> 'role') IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'SERVICE_ROLE_REQUIRED';
  END IF;
  IF p_payment_id IS NULL OR v_payment_id IS NULL OR length(v_payment_id) > 128 THEN
    RAISE EXCEPTION 'PAYMENT_IDENTIFIERS_REQUIRED';
  END IF;
  IF v_event_type NOT IN ('payment.captured', 'order.paid') THEN
    RAISE EXCEPTION 'UNSUPPORTED_RAZORPAY_EVENT';
  END IF;

  -- Resolve the parent first, then lock in a consistent order for all callers:
  -- order -> payment -> service request.
  SELECT order_id INTO v_order_id
  FROM public.payments
  WHERE id = p_payment_id AND gateway = 'razorpay';
  IF NOT FOUND THEN RAISE EXCEPTION 'RAZORPAY_PAYMENT_NOT_FOUND'; END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_order_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'RAZORPAY_PAYMENT_NOT_FOUND'; END IF;
  IF v_payment.gateway <> 'razorpay' OR v_payment.order_id <> v_order.id THEN
    RAISE EXCEPTION 'PAYMENT_ORDER_LINK_MISMATCH';
  END IF;
  IF v_payment.gateway_order_id IS NULL OR v_payment.gateway_order_id = '' THEN
    RAISE EXCEPTION 'GATEWAY_ORDER_ID_REQUIRED';
  END IF;

  -- Safe idempotent retry: never let a different gateway payment replace the
  -- already-recorded payment for this ILS order.
  IF v_payment.status = 'paid' THEN
    IF v_payment.gateway_payment_id = v_payment_id AND v_order.status = 'paid' THEN
      RETURN jsonb_build_object(
        'ok', true, 'status', 'paid', 'already_processed', true,
        'order_id', v_order.id, 'payment_id', v_payment.id
      );
    END IF;
    RAISE EXCEPTION 'PAYMENT_ALREADY_FINALIZED_DIFFERENTLY';
  END IF;

  IF v_payment.status NOT IN ('created', 'pending') THEN
    RAISE EXCEPTION 'PAYMENT_NOT_FINALIZABLE';
  END IF;
  IF v_order.status <> 'pending' THEN
    RAISE EXCEPTION 'ORDER_NOT_PENDING';
  END IF;
  IF v_order.user_id IS NULL OR v_order.service_request_id IS NULL THEN
    RAISE EXCEPTION 'ORDER_CUSTOMER_AND_SERVICE_REQUEST_REQUIRED';
  END IF;
  IF v_order.total IS NULL OR v_payment.amount <> v_order.total THEN
    RAISE EXCEPTION 'PAYMENT_AMOUNT_MISMATCH';
  END IF;
  IF v_payment.currency IS DISTINCT FROM v_order.currency THEN
    RAISE EXCEPTION 'PAYMENT_CURRENCY_MISMATCH';
  END IF;

  SELECT * INTO v_request
  FROM public.service_requests
  WHERE id = v_order.service_request_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SERVICE_REQUEST_NOT_FOUND'; END IF;
  IF v_request.user_id IS DISTINCT FROM v_order.user_id THEN
    RAISE EXCEPTION 'SERVICE_REQUEST_OWNER_MISMATCH';
  END IF;
  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'SERVICE_REQUEST_NOT_PENDING';
  END IF;

  SELECT count(*), min(service_id::text)::uuid
  INTO v_item_count, v_item_service_id
  FROM public.order_items
  WHERE order_id = v_order.id;
  IF v_item_count <> 1 OR v_item_service_id IS NULL
     OR v_item_service_id IS DISTINCT FROM v_request.service_id THEN
    RAISE EXCEPTION 'ORDER_SERVICE_MAPPING_INVALID';
  END IF;

  PERFORM set_config('ils.verified_payment_write', 'on', true);

  UPDATE public.payments
  SET gateway_payment_id = v_payment_id,
      status = 'paid',
      paid_at = now()
  WHERE id = v_payment.id AND status IN ('created', 'pending');
  IF NOT FOUND THEN RAISE EXCEPTION 'PAYMENT_FINALIZATION_RACE'; END IF;

  UPDATE public.orders
  SET status = 'paid'
  WHERE id = v_order.id AND status = 'pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_FINALIZATION_RACE'; END IF;

  UPDATE public.service_requests
  SET status = 'paid'
  WHERE id = v_request.id AND status = 'pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'SERVICE_REQUEST_FINALIZATION_RACE'; END IF;

  INSERT INTO public.entitlements(user_id, service_id, order_id, status, starts_at)
  VALUES (v_order.user_id, v_request.service_id, v_order.id, 'active', now())
  ON CONFLICT (user_id, service_id, order_id) WHERE order_id IS NOT NULL
  DO NOTHING;

  -- Production uses payload; the isolated TEST schema historically uses data.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payment_events' AND column_name = 'payload'
  ) THEN
    EXECUTE
      'INSERT INTO public.payment_events(payment_id, event_type, payload) VALUES ($1, $2, $3)'
    USING
      v_payment.id,
      v_event_type,
      jsonb_strip_nulls(coalesce(p_event_payload, '{}'::jsonb))
        || jsonb_build_object(
          'gateway_payment_id', v_payment_id,
          'gateway_order_id', v_payment.gateway_order_id,
          'ils_order_id', v_order.id,
          'verified_by', 'razorpay_api'
        );
  ELSIF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payment_events' AND column_name = 'data'
  ) THEN
    EXECUTE
      'INSERT INTO public.payment_events(payment_id, event_type, data) VALUES ($1, $2, $3)'
    USING
      v_payment.id,
      v_event_type,
      jsonb_strip_nulls(coalesce(p_event_payload, '{}'::jsonb))
        || jsonb_build_object(
          'gateway_payment_id', v_payment_id,
          'gateway_order_id', v_payment.gateway_order_id,
          'ils_order_id', v_order.id,
          'verified_by', 'razorpay_api'
        );
  ELSE
    RAISE EXCEPTION 'PAYMENT_EVENT_PAYLOAD_COLUMN_MISSING';
  END IF;

  RETURN jsonb_build_object(
    'ok', true, 'status', 'paid', 'already_processed', false,
    'order_id', v_order.id, 'payment_id', v_payment.id,
    'service_request_id', v_request.id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_finalize_razorpay_payment(uuid, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_finalize_razorpay_payment(uuid, text, text, jsonb)
  TO service_role;
