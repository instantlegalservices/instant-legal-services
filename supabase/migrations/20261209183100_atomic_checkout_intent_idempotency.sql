-- Atomic checkout intent idempotency for the Production service-order schema.
-- Serializes same-user/same-intent calls and enforces uniqueness for all insert paths.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.service_requests
    WHERE NULLIF(BTRIM(details->>'checkout_intent_id'), '') IS NOT NULL
    GROUP BY user_id, NULLIF(BTRIM(details->>'checkout_intent_id'), '')
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate checkout intents already exist; reconcile them before applying this migration.';
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS service_requests_user_checkout_intent_uidx
ON public.service_requests (
  (COALESCE(user_id::text, '<anonymous>')),
  (NULLIF(BTRIM(details->>'checkout_intent_id'), ''))
)
WHERE NULLIF(BTRIM(details->>'checkout_intent_id'), '') IS NOT NULL;

CREATE OR REPLACE FUNCTION public.ils_create_service_order(
  p_service_slug text,
  p_details jsonb DEFAULT '{}'::jsonb,
  p_tool_run_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_service public.services%rowtype;
  v_price public.service_prices%rowtype;
  v_request_id uuid;
  v_existing_service_id uuid;
  v_order_id uuid;
  v_order_number text;
  v_existing_status text;
  v_existing_total numeric;
  v_existing_currency text;
  v_intent text := NULLIF(BTRIM(COALESCE(p_details->>'checkout_intent_id', '')), '');
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;

  SELECT *
  INTO v_service
  FROM public.services
  WHERE slug = BTRIM(p_service_slug)
    AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SERVICE_NOT_FOUND';
  END IF;

  IF v_intent IS NOT NULL THEN
    -- Transaction-scoped lock makes retries from parallel requests serialize.
    PERFORM pg_advisory_xact_lock(
      hashtextextended(v_user::text || ':' || v_intent, 0)
    );

    SELECT id, service_id
    INTO v_request_id, v_existing_service_id
    FROM public.service_requests
    WHERE user_id = v_user
      AND NULLIF(BTRIM(details->>'checkout_intent_id'), '') = v_intent
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_request_id IS NOT NULL THEN
      IF v_existing_service_id IS DISTINCT FROM v_service.id THEN
        RAISE EXCEPTION 'CHECKOUT_INTENT_CONFLICT';
      END IF;

      SELECT id, order_number, status, total, currency
      INTO v_order_id, v_order_number, v_existing_status,
           v_existing_total, v_existing_currency
      FROM public.orders
      WHERE service_request_id = v_request_id
        AND user_id = v_user
      ORDER BY created_at DESC
      LIMIT 1;

      IF v_order_id IS NOT NULL THEN
        RETURN jsonb_build_object(
          'ok', true,
          'order_id', v_order_id,
          'order_number', v_order_number,
          'service_id', v_service.id,
          'service_slug', v_service.slug,
          'service_name', v_service.name,
          'amount', v_existing_total,
          'currency', v_existing_currency,
          'status', v_existing_status
        );
      END IF;
    END IF;
  END IF;

  SELECT *
  INTO v_price
  FROM public.service_prices
  WHERE service_id = v_service.id
    AND is_active = true
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SERVICE_PRICE_NOT_FOUND';
  END IF;

  IF v_request_id IS NULL THEN
    INSERT INTO public.service_requests(
      user_id, service_id, tool_run_id, details, status
    )
    VALUES (
      v_user, v_service.id, p_tool_run_id,
      COALESCE(p_details, '{}'::jsonb), 'pending'
    )
    RETURNING id INTO v_request_id;
  END IF;

  v_order_number := 'ILS-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' ||
    UPPER(SUBSTR(REPLACE(GEN_RANDOM_UUID()::text, '-', ''), 1, 8));

  INSERT INTO public.orders(
    user_id, service_request_id, order_number,
    subtotal, discount, total, currency, status
  )
  VALUES (
    v_user, v_request_id, v_order_number,
    v_price.price, 0, v_price.price, v_price.currency, 'pending'
  )
  RETURNING id INTO v_order_id;

  INSERT INTO public.order_items(
    order_id, service_id, quantity, unit_price, total
  )
  VALUES (
    v_order_id, v_service.id, 1, v_price.price, v_price.price
  );

  RETURN jsonb_build_object(
    'ok', true,
    'order_id', v_order_id,
    'order_number', v_order_number,
    'service_id', v_service.id,
    'service_slug', v_service.slug,
    'service_name', v_service.name,
    'amount', v_price.price,
    'currency', v_price.currency,
    'status', 'pending'
  );
END;
$function$;
