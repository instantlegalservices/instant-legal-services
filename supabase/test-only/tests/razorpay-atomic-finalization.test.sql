-- TEST-only rollback regression for ils_finalize_razorpay_payment.
-- Run only against the isolated ILS TEST database.
BEGIN;
DO $test$
DECLARE
  v_user uuid := gen_random_uuid();
  v_service uuid;
  v_order uuid := gen_random_uuid();
  v_request uuid := gen_random_uuid();
  v_payment uuid := gen_random_uuid();
  v_gateway_payment text := 'pay_test_' || replace(gen_random_uuid()::text, '-', '');
  v_result jsonb;
  v_retry jsonb;
  v_statuses text[];
BEGIN
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  SELECT id INTO v_service FROM public.services ORDER BY created_at LIMIT 1;
  IF v_service IS NULL THEN RAISE EXCEPTION 'TEST_SERVICE_FIXTURE_MISSING'; END IF;

  INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
  VALUES(v_user,'authenticated','authenticated',
    'razorpay-atomic-' || replace(v_user::text,'-','') || '@test.invalid',
    '{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now());

  INSERT INTO public.service_requests(id,user_id,service_id,status,details)
  VALUES(v_request,v_user,v_service,'pending','{}'::jsonb);
  INSERT INTO public.orders(id,order_number,user_id,service_request_id,total,currency,status)
  VALUES(v_order,'TEST-RZP-' || replace(v_order::text,'-',''),v_user,v_request,299,'INR','pending');
  INSERT INTO public.order_items(order_id,service_id,quantity,unit_price,line_total)
  VALUES(v_order,v_service,1,299,299);
  INSERT INTO public.payments(id,order_id,gateway,gateway_order_id,amount,currency,status)
  VALUES(v_payment,v_order,'razorpay',
    'order_test_' || replace(gen_random_uuid()::text,'-',''),299,'INR','created');

  v_result := public.ils_finalize_razorpay_payment(
    v_payment,v_gateway_payment,'payment.captured',
    jsonb_build_object('test_fixture',true,'amount',29900,'currency','INR')
  );
  IF coalesce((v_result->>'ok')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'FIRST_FINALIZATION_FAILED: %',v_result;
  END IF;

  v_retry := public.ils_finalize_razorpay_payment(
    v_payment,v_gateway_payment,'payment.captured','{"test_retry":true}'::jsonb
  );
  IF coalesce((v_retry->>'already_processed')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'IDEMPOTENT_RETRY_FAILED: %',v_retry;
  END IF;

  SELECT ARRAY[
    (SELECT status FROM public.payments WHERE id=v_payment),
    (SELECT status FROM public.orders WHERE id=v_order),
    (SELECT status FROM public.service_requests WHERE id=v_request)
  ] INTO v_statuses;
  IF v_statuses <> ARRAY['paid','paid','paid'] THEN
    RAISE EXCEPTION 'STATE_TRANSITION_MISMATCH: %',v_statuses;
  END IF;
  IF (SELECT count(*) FROM public.entitlements
      WHERE user_id=v_user AND service_id=v_service AND order_id=v_order AND status='active') <> 1 THEN
    RAISE EXCEPTION 'ENTITLEMENT_NOT_CREATED_EXACTLY_ONCE';
  END IF;
  IF (SELECT count(*) FROM public.payment_events
      WHERE payment_id=v_payment AND event_type='payment.captured') <> 1 THEN
    RAISE EXCEPTION 'PAYMENT_EVENT_NOT_CREATED_EXACTLY_ONCE';
  END IF;
END;
$test$;
ROLLBACK;
