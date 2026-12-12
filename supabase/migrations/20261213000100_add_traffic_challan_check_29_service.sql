-- Add a dedicated ₹29 ILS-assisted traffic challan check product.
-- Keep the existing general enquiry product and all existing orders/prices untouched.
-- This migration only seeds catalogue metadata; it does not enable public checkout by itself.

DO $$
DECLARE
  v_service_id uuid;
  v_price_column text;
  v_active_price numeric;
BEGIN
  SELECT id INTO v_service_id
  FROM public.services
  WHERE slug = 'traffic-challan-check-29'
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_service_id IS NULL THEN
    INSERT INTO public.services (slug, name, description, category, is_active)
    VALUES (
      'traffic-challan-check-29',
      'ILS Traffic Challan Check & Initial Review',
      'Optional one-time ILS service for reviewing customer-provided traffic challan details and explaining the verified next step. Government portal access and government payment remain separate.',
      'assistance',
      true
    )
    RETURNING id INTO v_service_id;
  ELSE
    UPDATE public.services SET is_active = true WHERE id = v_service_id;
  END IF;

  SELECT column_name INTO v_price_column
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'service_prices'
    AND column_name IN ('price', 'amount')
  ORDER BY CASE WHEN column_name = 'price' THEN 0 ELSE 1 END
  LIMIT 1;

  IF v_price_column IS NULL THEN
    RAISE EXCEPTION 'SERVICE_PRICE_COLUMN_NOT_FOUND';
  END IF;

  EXECUTE format(
    'SELECT %I FROM public.service_prices WHERE service_id = $1 AND is_active = true ORDER BY created_at DESC LIMIT 1',
    v_price_column
  ) INTO v_active_price USING v_service_id;

  IF v_active_price IS NOT NULL AND v_active_price <> 29.00 THEN
    RAISE EXCEPTION 'TRAFFIC_CHALLAN_CHECK_ACTIVE_PRICE_CONFLICT';
  END IF;

  IF v_active_price IS NULL THEN
    EXECUTE format(
      'INSERT INTO public.service_prices (service_id, %I, currency, billing_type, is_active) VALUES ($1, 29.00, ''INR'', ''one_time'', true)',
      v_price_column
    ) USING v_service_id;
  END IF;
END
$$;

-- Verification (run after applying in an isolated environment):
-- SELECT s.slug, s.is_active, p.price, p.currency, p.billing_type, p.is_active
-- FROM public.services s JOIN public.service_prices p ON p.service_id=s.id
-- WHERE s.slug='traffic-challan-check-29';
