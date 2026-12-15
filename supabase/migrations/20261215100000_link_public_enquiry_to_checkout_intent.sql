-- Capture a public enquiry before the visitor is redirected to customer sign-in.
-- A random checkout intent lets the authenticated order-creation trigger link the
-- same CRM lead after sign-in without duplicating it or persisting PII in browser storage.

ALTER TABLE public.client_requirements
  ADD COLUMN IF NOT EXISTS checkout_intent_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS client_requirements_checkout_intent_id_uidx
  ON public.client_requirements (checkout_intent_id)
  WHERE checkout_intent_id IS NOT NULL;

-- Extend only the anonymous insert allowlist by one opaque idempotency key.
-- CRM workflow/payment/assignment/private-access columns remain protected.
GRANT INSERT (checkout_intent_id)
  ON TABLE public.client_requirements TO anon;

CREATE OR REPLACE FUNCTION public.ils_link_universal_intake_to_crm()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_source text := coalesce(NEW.details->>'intake_source','');
  v_name text := nullif(trim(coalesce(NEW.details->>'name','')),'');
  v_mobile text := nullif(trim(coalesce(NEW.details->>'mobile','')),'');
  v_matter text := nullif(trim(coalesce(NEW.details->>'matter','')),'');
  v_service text := nullif(trim(coalesce(NEW.details->>'intake_service','')),'');
  v_option text := nullif(trim(coalesce(NEW.details->>'service_option','')),'');
  v_business text := nullif(trim(coalesce(NEW.details->>'business_type','')),'');
  v_brief text := nullif(trim(coalesce(NEW.details->>'brief','')),'');
  v_channel text := nullif(trim(coalesce(NEW.details->>'intake_channel','')),'');
  v_checkout_intent_raw text := nullif(trim(coalesce(NEW.details->>'checkout_intent_id','')),'');
  v_checkout_intent_id uuid;
  v_existing_name text;
  v_existing_mobile text;
  v_lead_id bigint;
  v_source_label text;
BEGIN
  -- Only explicit customer-facing paid enquiry routes create/link CRM leads.
  -- Other paid tools, guided self-help and professional tool runs are untouched.
  IF v_source NOT IN (
    'ils-universal-service-form',
    'ils-client-portal-service-catalogue'
  ) THEN
    RETURN NEW;
  END IF;

  IF v_name IS NULL OR v_mobile IS NULL OR v_mobile !~ '^[0-9]{10}$' THEN
    RAISE EXCEPTION 'ILS_CRM_INTAKE_CONTACT_REQUIRED';
  END IF;

  IF v_checkout_intent_raw IS NOT NULL THEN
    IF v_checkout_intent_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'ILS_CRM_CHECKOUT_INTENT_INVALID';
    END IF;
    v_checkout_intent_id := v_checkout_intent_raw::uuid;

    SELECT id, client_name, mobile
      INTO v_lead_id, v_existing_name, v_existing_mobile
    FROM public.client_requirements
    WHERE checkout_intent_id = v_checkout_intent_id
    LIMIT 1;

    IF FOUND THEN
      IF v_existing_name IS DISTINCT FROM v_name
         OR v_existing_mobile IS DISTINCT FROM v_mobile THEN
        RAISE EXCEPTION 'ILS_CRM_CHECKOUT_INTENT_MISMATCH';
      END IF;
      NEW.client_requirement_id := v_lead_id;
      RETURN NEW;
    END IF;
  END IF;

  v_source_label := CASE v_source
    WHEN 'ils-universal-service-form' THEN 'Website — Universal Service Form'
    WHEN 'ils-client-portal-service-catalogue' THEN 'Website — Client Portal Catalogue'
  END;

  INSERT INTO public.client_requirements
    (client_name, mobile, state, district_city, legal_matter,
     brief_requirement, "Souce", payment_status, checkout_intent_id)
  VALUES
    (v_name, v_mobile,
     nullif(trim(coalesce(NEW.details->>'state','')),''),
     nullif(trim(coalesce(NEW.details->>'city','')),''),
     coalesce(
       v_matter,
       CASE
         WHEN v_service ILIKE '%gst%' OR v_service ILIKE '%business%' THEN 'Business Compliance'
         ELSE 'Service Assistance'
       END
     ) ||
       CASE WHEN v_service IS NOT NULL THEN ' — ' || replace(v_service,'-',' ') ELSE '' END,
     left(concat_ws(' | ',
       CASE WHEN v_business IS NOT NULL THEN 'Business type: ' || v_business END,
       CASE WHEN v_option IS NOT NULL THEN 'Selected service: ' || v_option END,
       CASE WHEN v_channel IS NOT NULL THEN 'Intake channel: ' || v_channel END,
       v_brief
     ), 3000),
     v_source_label,
     'Pending',
     v_checkout_intent_id)
  RETURNING id INTO v_lead_id;

  NEW.client_requirement_id := v_lead_id;
  RETURN NEW;
END;
$function$;

COMMENT ON COLUMN public.client_requirements.checkout_intent_id IS
  'Opaque idempotency key linking a public pre-auth enquiry to its later authenticated service order.';
