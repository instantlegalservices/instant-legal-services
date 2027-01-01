-- Provision nine fixed-price ILS package SKUs for the existing secure order/UPI proof workflow.
-- Schema-aware for the known TEST (services.status + service_prices.amount) and Production
-- (services.is_active + service_prices.price/billing_type) variants.
-- Fail closed for any pre-existing inactive matching service; never silently reactivate it.
-- Existing active prices must match exactly or the migration aborts.
-- One-time package fee only; monthly support remains separately contracted and is never auto-debited.

DO $$
DECLARE
  item record;
  v_service_id uuid;
  v_service_status text;
  v_price_column text;
  v_active_price numeric;
  v_active_price_count integer;
  v_has_active boolean;
  v_has_status boolean;
  v_has_description boolean;
  v_has_category boolean;
  v_has_billing_type boolean;
  v_is_service_active boolean;
BEGIN
  SELECT column_name INTO v_price_column
  FROM information_schema.columns
  WHERE table_schema='public' AND table_name='service_prices'
    AND column_name IN ('price','amount')
  ORDER BY CASE WHEN column_name='price' THEN 0 ELSE 1 END
  LIMIT 1;
  IF v_price_column IS NULL THEN RAISE EXCEPTION 'SERVICE_PRICE_COLUMN_NOT_FOUND'; END IF;

  SELECT
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='is_active'),
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='status'),
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='description'),
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='category'),
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='service_prices' AND column_name='billing_type')
  INTO v_has_active,v_has_status,v_has_description,v_has_category,v_has_billing_type;

  IF NOT v_has_active AND NOT v_has_status THEN
    RAISE EXCEPTION 'SERVICE_ACTIVE_SCHEMA_UNSUPPORTED';
  END IF;

  FOR item IN SELECT * FROM (VALUES
    ('ils_notice_dispute_standard','Instant Notice & Dispute Desk — Standard',999.00,'One notice draft or reply, intake call, filing checklist and one minor revision; no court appearance, court filing or representation.'),
    ('ils_notice_dispute_priority','Instant Notice & Dispute Desk — Priority',1499.00,'Priority notice draft or reply, intake call, filing checklist and one minor revision; no court appearance, court filing or representation.'),
    ('ils_agreement_audit','Smart Agreement & Risk Audit',1499.00,'Review of up to eight agreement pages and risk report; no negotiation, execution, stamp duty, registration or litigation.'),
    ('ils_agreement_audit_rewrite','Smart Agreement Audit & Redlined Rewrite',2499.00,'Review of up to eight agreement pages with redlined rewrite; no negotiation, execution, stamp duty, registration or litigation.'),
    ('ils_business_starter','Business Launch & Compliance Starter — Tier A',1499.00,'One-time starter coordination fee only; monthly support is separately agreed and not auto-debited.'),
    ('ils_business_growth','Business Launch & Compliance Starter — Tier B',3999.00,'One-time growth coordination fee only; monthly support is separately agreed and not auto-debited.'),
    ('ils_business_scale','Business Launch & Compliance Starter — Tier C',5499.00,'One-time scale coordination fee only; monthly support is separately agreed and not auto-debited.'),
    ('ils_gst_registration_12m_nil','GST Registration + 12 Months NIL Returns',2799.00,'One GSTIN and one State registration assistance plus up to 12 months of eligible NIL GSTR-1 and GSTR-3B filings for a normal taxpayer; non-NIL periods and additional services excluded.'),
    ('ils_udyam_guidance_499','MSME / Udyam Registration Guidance',499.00,'One-time consultation on MSME classification criteria, enterprise eligibility and general Udyam process information. No application preparation, filing, submission, portal operation, OTP handling or certificate issuance. Government Udyam registration is free and the applicant acts independently.')
  ) AS packages(slug,name,amount,description)
  LOOP
    v_service_id := NULL;
    v_service_status := NULL;
    v_is_service_active := NULL;

    IF v_has_status THEN
      EXECUTE 'SELECT id,status FROM public.services WHERE slug=$1 ORDER BY created_at ASC LIMIT 1'
        INTO v_service_id,v_service_status USING item.slug;
    ELSIF v_has_active THEN
      EXECUTE 'SELECT id,is_active FROM public.services WHERE slug=$1 ORDER BY created_at ASC LIMIT 1'
        INTO v_service_id,v_is_service_active USING item.slug;
    END IF;

    IF v_service_id IS NULL THEN
      IF v_has_status THEN
        INSERT INTO public.services(slug,name,status)
        VALUES(item.slug,item.name,'active') RETURNING id INTO v_service_id;
      ELSIF v_has_active AND v_has_description AND v_has_category THEN
        INSERT INTO public.services(slug,name,description,category,is_active)
        VALUES(item.slug,item.name,item.description,'assistance',true) RETURNING id INTO v_service_id;
      ELSE
        RAISE EXCEPTION 'SERVICE_INSERT_SCHEMA_UNSUPPORTED: %',item.slug;
      END IF;
    ELSE
      IF v_has_status AND v_service_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'ILS_PACKAGE_EXISTING_SERVICE_INACTIVE: %',item.slug;
      END IF;
      IF v_has_active AND v_is_service_active IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'ILS_PACKAGE_EXISTING_SERVICE_INACTIVE: %',item.slug;
      END IF;
    END IF;

    EXECUTE format('SELECT count(*), min(%I) FROM public.service_prices WHERE service_id=$1 AND is_active=true',v_price_column)
      INTO v_active_price_count,v_active_price USING v_service_id;
    IF v_active_price_count > 1 THEN
      RAISE EXCEPTION 'ILS_PACKAGE_MULTIPLE_ACTIVE_PRICES: % (found %)',item.slug,v_active_price_count;
    END IF;
    IF v_active_price_count = 1 AND v_active_price <> item.amount THEN
      RAISE EXCEPTION 'ILS_PACKAGE_ACTIVE_PRICE_CONFLICT: %',item.slug;
    END IF;
    IF v_active_price_count = 0 THEN
      IF v_has_billing_type THEN
        EXECUTE format('INSERT INTO public.service_prices(service_id,%I,currency,billing_type,is_active) VALUES($1,$2,''INR'',''one_time'',true)',v_price_column)
          USING v_service_id,item.amount;
      ELSE
        EXECUTE format('INSERT INTO public.service_prices(service_id,%I,currency,is_active) VALUES($1,$2,''INR'',true)',v_price_column)
          USING v_service_id,item.amount;
      END IF;
    END IF;
  END LOOP;
END
$$;
