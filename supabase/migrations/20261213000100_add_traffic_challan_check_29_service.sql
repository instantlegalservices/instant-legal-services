-- Add a dedicated ₹29 ILS-assisted traffic challan check product.
-- Compatible with the legacy Production schema and the isolated TEST schema.
-- Catalogue metadata only; no public checkout is activated.

DO $$
DECLARE
  v_service_id uuid;
  v_price_column text;
  v_active_price numeric;
  v_has_active boolean;
  v_has_status boolean;
  v_has_description boolean;
  v_has_category boolean;
  v_has_billing_type boolean;
BEGIN
  SELECT id INTO v_service_id FROM public.services
  WHERE slug='traffic-challan-check-29' ORDER BY created_at ASC LIMIT 1;

  SELECT
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='is_active'),
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='status'),
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='description'),
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='category')
  INTO v_has_active,v_has_status,v_has_description,v_has_category;

  IF v_service_id IS NULL THEN
    IF v_has_active AND v_has_description AND v_has_category THEN
      INSERT INTO public.services(slug,name,description,category,is_active)
      VALUES('traffic-challan-check-29','ILS Traffic Challan Check & Initial Review',
        'Optional one-time ILS review of customer-provided challan details. Government portal access and government payment remain separate.',
        'assistance',true) RETURNING id INTO v_service_id;
    ELSIF v_has_status THEN
      INSERT INTO public.services(slug,name,status)
      VALUES('traffic-challan-check-29','ILS Traffic Challan Check & Initial Review','active')
      RETURNING id INTO v_service_id;
    ELSE
      RAISE EXCEPTION 'SERVICE_ACTIVE_SCHEMA_UNSUPPORTED';
    END IF;
  ELSE
    IF v_has_active THEN
      UPDATE public.services SET is_active=true WHERE id=v_service_id;
    ELSIF v_has_status THEN
      UPDATE public.services SET status='active' WHERE id=v_service_id;
    ELSE
      RAISE EXCEPTION 'SERVICE_ACTIVE_SCHEMA_UNSUPPORTED';
    END IF;
  END IF;

  SELECT column_name INTO v_price_column FROM information_schema.columns
  WHERE table_schema='public' AND table_name='service_prices'
    AND column_name IN ('price','amount')
  ORDER BY CASE WHEN column_name='price' THEN 0 ELSE 1 END LIMIT 1;
  IF v_price_column IS NULL THEN RAISE EXCEPTION 'SERVICE_PRICE_COLUMN_NOT_FOUND'; END IF;

  SELECT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='service_prices' AND column_name='billing_type')
  INTO v_has_billing_type;

  EXECUTE format('SELECT %I FROM public.service_prices WHERE service_id=$1 AND is_active=true ORDER BY created_at DESC LIMIT 1',v_price_column)
    INTO v_active_price USING v_service_id;
  IF v_active_price IS NOT NULL AND v_active_price <> 29.00 THEN
    RAISE EXCEPTION 'TRAFFIC_CHALLAN_CHECK_ACTIVE_PRICE_CONFLICT';
  END IF;

  IF v_active_price IS NULL THEN
    IF v_has_billing_type THEN
      EXECUTE format('INSERT INTO public.service_prices(service_id,%I,currency,billing_type,is_active) VALUES($1,29.00,''INR'',''one_time'',true)',v_price_column)
        USING v_service_id;
    ELSE
      EXECUTE format('INSERT INTO public.service_prices(service_id,%I,currency,is_active) VALUES($1,29.00,''INR'',true)',v_price_column)
        USING v_service_id;
    END IF;
  END IF;
END
$$;
