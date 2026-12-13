-- Create the ₹249 online / Virtual Court assistance offer and atomically
-- reserve a verified ₹29 same-matter credit against a ₹220 balance order.
-- No UI, checkout activation, or Production deployment is performed by this PR.

BEGIN;

ALTER TABLE public.ils_challan_fee_credits
  ADD COLUMN IF NOT EXISTS reservation_released_at timestamptz,
  ADD COLUMN IF NOT EXISTS reservation_released_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS reservation_release_reason text;

DO $catalogue$
DECLARE
  v_service_id uuid;
  v_price_column text;
  v_active_price numeric;
BEGIN
  SELECT id INTO v_service_id FROM public.services
  WHERE slug='traffic-challan-online-assistance-249'
  ORDER BY created_at ASC LIMIT 1;

  IF v_service_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='is_active')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='description')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='category') THEN
      INSERT INTO public.services(slug,name,description,category,is_active)
      VALUES('traffic-challan-online-assistance-249','Traffic Challan Online / Virtual Court Assistance',
        'ILS professional coordination and guidance for an eligible online or Virtual Court challan payment route. Government dues are paid by the customer directly on official channels.',
        'assistance',true) RETURNING id INTO v_service_id;
    ELSE
      INSERT INTO public.services(slug,name,status)
      VALUES('traffic-challan-online-assistance-249','Traffic Challan Online / Virtual Court Assistance','active')
      RETURNING id INTO v_service_id;
    END IF;
  END IF;

  SELECT column_name INTO v_price_column
  FROM information_schema.columns
  WHERE table_schema='public' AND table_name='service_prices'
    AND column_name IN ('price','amount')
  ORDER BY CASE WHEN column_name='price' THEN 0 ELSE 1 END
  LIMIT 1;

  IF v_price_column IS NULL THEN
    RAISE EXCEPTION 'SERVICE_PRICE_COLUMN_NOT_FOUND';
  END IF;

  EXECUTE format(
    'SELECT %I FROM public.service_prices WHERE service_id=$1 AND is_active=true ORDER BY created_at DESC LIMIT 1',
    v_price_column
  ) INTO v_active_price USING v_service_id;

  IF v_active_price IS NOT NULL AND v_active_price <> 249.00 THEN
    RAISE EXCEPTION 'TRAFFIC_CHALLAN_ASSISTANCE_PRICE_CONFLICT';
  END IF;

  IF v_active_price IS NULL THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='service_prices' AND column_name='billing_type') THEN
      EXECUTE format('INSERT INTO public.service_prices(service_id,%I,currency,billing_type,is_active) VALUES($1,249.00,''INR'',''one_time'',true)',v_price_column)
        USING v_service_id;
    ELSE
      EXECUTE format('INSERT INTO public.service_prices(service_id,%I,currency,is_active) VALUES($1,249.00,''INR'',true)',v_price_column)
        USING v_service_id;
    END IF;
  ELSE
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='is_active') THEN
      UPDATE public.services SET is_active=true WHERE id=v_service_id;
    ELSIF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='status') THEN
      UPDATE public.services SET status='active' WHERE id=v_service_id;
    ELSE
      RAISE EXCEPTION 'SERVICE_ACTIVE_SCHEMA_UNSUPPORTED';
    END IF;
  END IF;
END;
$catalogue$;

CREATE OR REPLACE FUNCTION public.ils_create_challan_assistance_balance_order(
  p_credit_id uuid,
  p_checkout_intent_id text,
  p_customer_accepted boolean,
  p_accepted_total numeric,
  p_accepted_balance numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public','pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_credit public.ils_challan_fee_credits%ROWTYPE;
  v_source_order public.orders%ROWTYPE;
  v_source_request public.service_requests%ROWTYPE;
  v_service public.services%ROWTYPE;
  v_service_price_id uuid;
  v_has_order_breakdown boolean;
  v_has_item_total boolean;
  v_has_item_line_total boolean;
  v_has_item_price_id boolean;
  v_existing public.orders%ROWTYPE;
  v_existing_request public.service_requests%ROWTYPE;
  v_request_id uuid;
  v_order_id uuid;
  v_order_number text;
  v_service_id uuid;
  v_checkout_intent text := NULLIF(BTRIM(COALESCE(p_checkout_intent_id,'')),'');
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF p_credit_id IS NULL THEN RAISE EXCEPTION 'CHALLAN_CREDIT_REQUIRED'; END IF;
  IF v_checkout_intent IS NULL OR length(v_checkout_intent)<16 OR length(v_checkout_intent)>120 THEN
    RAISE EXCEPTION 'INVALID_CHECKOUT_INTENT';
  END IF;
  IF p_customer_accepted IS DISTINCT FROM true
     OR p_accepted_total IS DISTINCT FROM 249.00
     OR p_accepted_balance IS DISTINCT FROM 220.00 THEN
    RAISE EXCEPTION 'CUSTOMER_ACCEPTANCE_REQUIRED';
  END IF;

  SELECT * INTO v_credit
  FROM public.ils_challan_fee_credits
  WHERE id=p_credit_id AND user_id=v_user
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CHALLAN_CREDIT_NOT_FOUND'; END IF;

  IF v_credit.status='reserved' AND v_credit.applied_to_order_id IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.orders
    WHERE id=v_credit.applied_to_order_id AND user_id=v_user
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'CHALLAN_CREDIT_ORDER_MISSING'; END IF;
    SELECT * INTO v_existing_request
    FROM public.service_requests
    WHERE id=v_existing.service_request_id AND user_id=v_user;
    IF v_existing.status='pending'
       AND v_existing.total=220.00
       AND v_existing.currency='INR'
       AND v_existing_request.details->>'challan_credit_id'=p_credit_id::text THEN
      RETURN jsonb_build_object(
        'ok',true,'order_id',v_existing.id,'order_number',v_existing.order_number,
        'amount',v_existing.total,'currency',v_existing.currency,
        'status',v_existing.status,'reused',true,
        'service_total',249.00,'credit_applied',29.00
      );
    END IF;
    RAISE EXCEPTION 'CHALLAN_CREDIT_ALREADY_RESERVED';
  END IF;

  IF v_credit.status <> 'available' THEN
    RAISE EXCEPTION 'CHALLAN_CREDIT_NOT_AVAILABLE';
  END IF;

  SELECT * INTO v_source_order
  FROM public.orders
  WHERE id=v_credit.source_order_id AND user_id=v_user
  FOR UPDATE;
  IF NOT FOUND OR v_source_order.status <> 'paid'
     OR v_source_order.total <> 29.00 OR v_source_order.currency <> 'INR' THEN
    RAISE EXCEPTION 'SOURCE_CHALLAN_PAYMENT_NOT_VERIFIED';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.payments p
    WHERE p.order_id=v_source_order.id AND p.status='paid'
      AND p.amount=29.00 AND p.currency='INR'
  ) THEN
    RAISE EXCEPTION 'SOURCE_CHALLAN_PAYMENT_LEDGER_MISSING';
  END IF;

  SELECT * INTO v_source_request
  FROM public.service_requests
  WHERE id=v_credit.source_service_request_id
    AND user_id=v_user
  FOR UPDATE;
  IF NOT FOUND OR v_source_request.client_requirement_id IS NULL THEN
    RAISE EXCEPTION 'SOURCE_CHALLAN_CRM_MATTER_REQUIRED';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.order_items oi
    JOIN public.services s ON s.id=oi.service_id
    WHERE oi.order_id=v_source_order.id
      AND oi.service_id=v_source_request.service_id
      AND s.slug='traffic-challan-check-29'
  ) THEN
    RAISE EXCEPTION 'SOURCE_CHALLAN_SERVICE_MISMATCH';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='is_active') THEN
    SELECT * INTO v_service FROM public.services
    WHERE slug='traffic-challan-online-assistance-249' AND is_active=true LIMIT 1;
  ELSE
    SELECT * INTO v_service FROM public.services
    WHERE slug='traffic-challan-online-assistance-249' AND status='active' LIMIT 1;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'CHALLAN_ASSISTANCE_SERVICE_NOT_CONFIGURED'; END IF;
  v_service_id := v_service.id;

  SELECT id INTO v_service_price_id FROM public.service_prices
  WHERE service_id=v_service_id AND is_active=true ORDER BY created_at DESC LIMIT 1;
  IF v_service_price_id IS NULL THEN RAISE EXCEPTION 'CHALLAN_ASSISTANCE_PRICE_NOT_CONFIGURED'; END IF;

  -- A retry with the same intent returns its original order; it never creates a second order.
  SELECT * INTO v_existing_request
  FROM public.service_requests
  WHERE user_id=v_user
    AND NULLIF(BTRIM(details->>'checkout_intent_id'),'')=v_checkout_intent
  ORDER BY created_at ASC
  LIMIT 1
  FOR UPDATE;
  IF FOUND THEN
    IF v_existing_request.details->>'challan_credit_id' IS DISTINCT FROM p_credit_id::text
       OR v_existing_request.service_id IS DISTINCT FROM v_service_id THEN
      RAISE EXCEPTION 'CHECKOUT_INTENT_CONFLICT';
    END IF;
    SELECT * INTO v_existing
    FROM public.orders
    WHERE service_request_id=v_existing_request.id AND user_id=v_user
    ORDER BY created_at DESC LIMIT 1
    FOR UPDATE;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'ok',true,'order_id',v_existing.id,'order_number',v_existing.order_number,
        'amount',v_existing.total,'currency',v_existing.currency,
        'status',v_existing.status,'reused',true,
        'service_total',249.00,'credit_applied',29.00
      );
    END IF;
    RAISE EXCEPTION 'CHECKOUT_INTENT_ORDER_MISSING';
  END IF;

  INSERT INTO public.service_requests(
    user_id,service_id,details,status,client_requirement_id
  )
  VALUES(
    v_user,v_service_id,
    jsonb_build_object(
      'intake_source','ils-challan-online-assistance',
      'intake_service','traffic-challan',
      'challan_credit_id',p_credit_id,
      'source_challan_service_request_id',v_source_request.id,
      'checkout_intent_id',v_checkout_intent,
      'service_total_inr',249.00,
      'credit_applied_inr',29.00,
      'balance_due_inr',220.00,
      'customer_accepted_total_inr',p_accepted_total,
      'customer_accepted_balance_inr',p_accepted_balance,
      'customer_accepted_at',now(),
      'payment_scope','ILS assistance fee only; government challan dues are paid by customer on official channels'
    ),
    'pending',v_source_request.client_requirement_id
  )
  RETURNING id INTO v_request_id;

  v_order_number := 'ILS-CHALLAN-BAL-' || to_char(now(),'YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));

  SELECT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='orders' AND column_name='subtotal')
  INTO v_has_order_breakdown;

  IF v_has_order_breakdown THEN
    INSERT INTO public.orders(user_id,service_request_id,order_number,subtotal,discount,total,currency,status)
    VALUES(v_user,v_request_id,v_order_number,249.00,29.00,220.00,'INR','pending')
    RETURNING id INTO v_order_id;
  ELSE
    INSERT INTO public.orders(user_id,service_request_id,order_number,total,currency,status)
    VALUES(v_user,v_request_id,v_order_number,220.00,'INR','pending')
    RETURNING id INTO v_order_id;
  END IF;

  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='order_items' AND column_name='total')
    INTO v_has_item_total;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='order_items' AND column_name='line_total')
    INTO v_has_item_line_total;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='order_items' AND column_name='service_price_id')
    INTO v_has_item_price_id;

  IF v_has_item_total AND v_has_item_price_id THEN
    INSERT INTO public.order_items(order_id,service_id,service_price_id,quantity,unit_price,total)
    VALUES(v_order_id,v_service_id,v_service_price_id,1,249.00,249.00);
  ELSIF v_has_item_total THEN
    INSERT INTO public.order_items(order_id,service_id,quantity,unit_price,total)
    VALUES(v_order_id,v_service_id,1,249.00,249.00);
  ELSIF v_has_item_line_total AND v_has_item_price_id THEN
    INSERT INTO public.order_items(order_id,service_id,service_price_id,quantity,unit_price,line_total)
    VALUES(v_order_id,v_service_id,v_service_price_id,1,249.00,249.00);
  ELSIF v_has_item_line_total THEN
    INSERT INTO public.order_items(order_id,service_id,quantity,unit_price,line_total)
    VALUES(v_order_id,v_service_id,1,249.00,249.00);
  ELSE
    RAISE EXCEPTION 'CHALLAN_ASSISTANCE_ORDER_ITEM_SCHEMA_UNSUPPORTED';
  END IF;

  UPDATE public.ils_challan_fee_credits
  SET status='reserved',applied_to_order_id=v_order_id,
      reservation_released_at=NULL,reservation_released_by=NULL,reservation_release_reason=NULL
  WHERE id=p_credit_id AND status='available';
  IF NOT FOUND THEN RAISE EXCEPTION 'CHALLAN_CREDIT_RESERVATION_RACE'; END IF;

  RETURN jsonb_build_object(
    'ok',true,'order_id',v_order_id,'order_number',v_order_number,
    'amount',220.00,'currency','INR','status','pending','reused',false,
    'service_total',249.00,'credit_applied',29.00
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_create_challan_assistance_balance_order(uuid,text,boolean,numeric,numeric)
  FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ils_create_challan_assistance_balance_order(uuid,text,boolean,numeric,numeric)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.ils_admin_release_challan_credit_reservation(
  p_credit_id uuid,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public','pg_temp'
AS $function$
DECLARE
  v_admin uuid := auth.uid();
  v_credit public.ils_challan_fee_credits%ROWTYPE;
  v_order public.orders%ROWTYPE;
BEGIN
  IF v_admin IS NULL OR NOT public.ils_is_admin() THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED';
  END IF;
  IF p_credit_id IS NULL OR NULLIF(BTRIM(COALESCE(p_reason,'')),'') IS NULL
     OR length(p_reason)>1000 THEN
    RAISE EXCEPTION 'CREDIT_RELEASE_REASON_REQUIRED';
  END IF;

  SELECT * INTO v_credit
  FROM public.ils_challan_fee_credits
  WHERE id=p_credit_id
  FOR UPDATE;
  IF NOT FOUND OR v_credit.status<>'reserved'
     OR v_credit.applied_to_order_id IS NULL THEN
    RAISE EXCEPTION 'CHALLAN_CREDIT_NOT_RESERVED';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id=v_credit.applied_to_order_id
  FOR UPDATE;
  IF NOT FOUND OR v_order.status<>'pending' THEN
    RAISE EXCEPTION 'CHALLAN_BALANCE_ORDER_NOT_PENDING';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.payments
    WHERE order_id=v_order.id AND status='paid'
  ) OR EXISTS (
    SELECT 1 FROM public.payment_proofs
    WHERE order_id=v_order.id AND status='pending'
  ) THEN
    RAISE EXCEPTION 'CHALLAN_BALANCE_PAYMENT_ALREADY_IN_PROGRESS';
  END IF;

  UPDATE public.orders SET status='cancelled' WHERE id=v_order.id AND status='pending';
  UPDATE public.service_requests SET status='cancelled' WHERE id=v_order.service_request_id AND status='pending';
  UPDATE public.ils_challan_fee_credits
  SET status='available',applied_to_order_id=NULL,redeemed_at=NULL,
      reservation_released_at=now(),reservation_released_by=v_admin,
      reservation_release_reason=left(BTRIM(p_reason),1000)
  WHERE id=p_credit_id AND status='reserved';

  RETURN jsonb_build_object('ok',true,'credit_id',p_credit_id,'released',true,'reason_recorded',true);
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_admin_release_challan_credit_reservation(uuid,text)
  FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_release_challan_credit_reservation(uuid,text)
  TO authenticated;

-- Mark the reserved credit redeemed only after the existing UPI verifier records
-- the corresponding balance order as paid.
CREATE OR REPLACE FUNCTION public.ils_redeem_verified_challan_balance_credit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public','pg_temp'
AS $function$
BEGIN
  IF NEW.status='paid' THEN
    UPDATE public.ils_challan_fee_credits
    SET status='redeemed',redeemed_at=now()
    WHERE applied_to_order_id=NEW.order_id AND status='reserved';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_redeem_verified_challan_balance_credit()
  FROM PUBLIC,anon,authenticated;

DROP TRIGGER IF EXISTS ils_redeem_verified_challan_balance_credit_trg ON public.payments;
CREATE TRIGGER ils_redeem_verified_challan_balance_credit_trg
AFTER INSERT OR UPDATE OF status ON public.payments
FOR EACH ROW
WHEN (NEW.status='paid')
EXECUTE FUNCTION public.ils_redeem_verified_challan_balance_credit();

COMMENT ON FUNCTION public.ils_create_challan_assistance_balance_order(uuid,text,boolean,numeric,numeric) IS
  'Authenticated customer acceptance creates one ₹220 INR UPI order against a verified same-customer ₹29 challan credit and ₹249 online-assistance offer. Government challan dues are excluded.';
COMMENT ON FUNCTION public.ils_admin_release_challan_credit_reservation(uuid,text) IS
  'Audited admin-only release of an unpaid pending challan balance order reservation; refuses release after payment or while UPI proof is pending.';

COMMIT;
