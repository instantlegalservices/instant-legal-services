-- Update only the two existing package SKU prices requested for the ILS offer catalogue.
-- No new service, payment path, order path, enquiry form, or schema object is created.
-- Fail closed unless each service is active and has exactly one active price at the known
-- prior amount or the requested amount. Safe to re-run after a successful update.

DO $$
DECLARE
  item record;
  v_price_column text;
  v_service_id uuid;
  v_active_count integer;
  v_active_price numeric;
  v_has_status boolean;
  v_has_active boolean;
  v_service_status text;
  v_service_active boolean;
BEGIN
  SELECT column_name INTO v_price_column
  FROM information_schema.columns
  WHERE table_schema='public' AND table_name='service_prices'
    AND column_name IN ('price','amount')
  ORDER BY CASE WHEN column_name='price' THEN 0 ELSE 1 END
  LIMIT 1;

  IF v_price_column IS NULL THEN
    RAISE EXCEPTION 'ILS_OFFER_PRICE_COLUMN_NOT_FOUND';
  END IF;

  SELECT
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='status'),
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='is_active')
  INTO v_has_status, v_has_active;

  IF NOT v_has_status AND NOT v_has_active THEN
    RAISE EXCEPTION 'ILS_OFFER_SERVICE_ACTIVE_SCHEMA_UNSUPPORTED';
  END IF;

  FOR item IN
    SELECT * FROM (VALUES
      ('ils_udyam_guidance_499', 499.00::numeric, 799.00::numeric),
      ('ils_gst_registration_12m_nil', 2799.00::numeric, 2599.00::numeric)
    ) AS offers(slug, previous_price, requested_price)
  LOOP
    v_service_id := NULL;
    v_service_status := NULL;
    v_service_active := NULL;

    SELECT id INTO v_service_id
    FROM public.services
    WHERE slug = item.slug
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_service_id IS NULL THEN
      RAISE EXCEPTION 'ILS_OFFER_SERVICE_NOT_FOUND: %', item.slug;
    END IF;

    IF v_has_status THEN
      EXECUTE 'SELECT status FROM public.services WHERE id=$1'
        INTO v_service_status USING v_service_id;
      IF v_service_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'ILS_OFFER_SERVICE_INACTIVE: %', item.slug;
      END IF;
    END IF;

    IF v_has_active THEN
      EXECUTE 'SELECT is_active FROM public.services WHERE id=$1'
        INTO v_service_active USING v_service_id;
      IF v_service_active IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'ILS_OFFER_SERVICE_INACTIVE: %', item.slug;
      END IF;
    END IF;

    EXECUTE format(
      'SELECT count(*), min(%I) FROM public.service_prices WHERE service_id=$1 AND is_active=true',
      v_price_column
    )
    INTO v_active_count, v_active_price
    USING v_service_id;

    IF v_active_count <> 1 THEN
      RAISE EXCEPTION 'ILS_OFFER_EXPECTED_ONE_ACTIVE_PRICE: % (found %)', item.slug, v_active_count;
    END IF;

    IF v_active_price NOT IN (item.previous_price, item.requested_price) THEN
      RAISE EXCEPTION 'ILS_OFFER_ACTIVE_PRICE_CONFLICT: % (found %)', item.slug, v_active_price;
    END IF;

    IF v_active_price <> item.requested_price THEN
      EXECUTE format(
        'UPDATE public.service_prices SET %I=$1 WHERE service_id=$2 AND is_active=true',
        v_price_column
      )
      USING item.requested_price, v_service_id;
    END IF;
  END LOOP;
END
$$;
