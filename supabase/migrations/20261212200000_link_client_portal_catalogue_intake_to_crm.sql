-- Extend the existing universal-intake CRM trigger to the client portal catalogue.
-- This migration changes only the trigger function; it does not backfill or alter
-- historical requests, CRM leads, orders, payments, or advocate assignments.

CREATE OR REPLACE FUNCTION public.ils_link_universal_intake_to_crm()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_source text := coalesce(new.details->>'intake_source','');
  v_name text := nullif(trim(coalesce(new.details->>'name','')),'');
  v_mobile text := nullif(trim(coalesce(new.details->>'mobile','')),'');
  v_matter text := nullif(trim(coalesce(new.details->>'matter','')),'');
  v_service text := nullif(trim(coalesce(new.details->>'intake_service','')),'');
  v_option text := nullif(trim(coalesce(new.details->>'service_option','')),'');
  v_business text := nullif(trim(coalesce(new.details->>'business_type','')),'');
  v_brief text := nullif(trim(coalesce(new.details->>'brief','')),'');
  v_channel text := nullif(trim(coalesce(new.details->>'intake_channel','')),'');
  v_lead_id bigint;
  v_source_label text;
BEGIN
  -- Only the two explicit customer-facing paid enquiry routes create CRM leads.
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

  v_source_label := CASE v_source
    WHEN 'ils-universal-service-form' THEN 'Website — Universal Service Form'
    WHEN 'ils-client-portal-service-catalogue' THEN 'Website — Client Portal Catalogue'
  END;

  INSERT INTO public.client_requirements
    (client_name, mobile, state, district_city, legal_matter,
     brief_requirement, "Souce", payment_status)
  VALUES
    (v_name, v_mobile,
     nullif(trim(coalesce(new.details->>'state','')),''),
     nullif(trim(coalesce(new.details->>'city','')),''),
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
     'Pending')
  RETURNING id INTO v_lead_id;

  NEW.client_requirement_id := v_lead_id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.ils_link_universal_intake_to_crm()
  FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.ils_link_universal_intake_to_crm()
IS 'Creates and links one pending Admin CRM lead for explicit universal-form and client-portal-catalogue service enquiries; does not mark payment as verified.';
