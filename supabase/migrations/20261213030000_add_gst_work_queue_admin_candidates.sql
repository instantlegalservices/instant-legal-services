-- Admin-only read model for the GST paid-work queue.
-- Uses the same fail-closed eligibility contract as ils_admin_assign_gst_work.

CREATE OR REPLACE FUNCTION public.ils_admin_list_gst_work_candidates(
  p_limit integer DEFAULT 50
)
RETURNS SETOF jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.ils_is_admin() THEN
    RAISE EXCEPTION 'GST_WORK_ADMIN_REQUIRED';
  END IF;

  RETURN QUERY
  SELECT jsonb_build_object(
    'service_request_id',sr.id,
    'client_requirement_id',cr.id,
    'order_id',o.id,
    'offer_code',sr.details->>'catalogue_offer_code',
    'paid_amount',p.amount,
    'currency',p.currency,
    'created_at',sr.created_at,
    'client_name',cr.client_name,
    'mobile',cr.mobile,
    'state',cr.state,
    'district_city',cr.district_city,
    'legal_matter',cr.legal_matter,
    'brief_requirement',cr.brief_requirement,
    'intake_service',sr.details->>'intake_service',
    'service_option',sr.details->>'service_option',
    'business_type',sr.details->>'business_type'
  )
  FROM public.service_requests sr
  JOIN public.client_requirements cr
    ON cr.id=sr.client_requirement_id
  JOIN public.orders o
    ON o.service_request_id=sr.id
   AND lower(coalesce(o.status,''))='paid'
   AND o.user_id=sr.user_id
   AND o.currency='INR'
   AND o.total=299.00
  JOIN public.payments p
    ON p.order_id=o.id
   AND lower(coalesce(p.status,''))='paid'
   AND p.gateway='upi_manual'
   AND p.amount=o.total
   AND p.currency=o.currency
  WHERE lower(coalesce(sr.status,''))='paid'
    AND lower(coalesce(cr.payment_status,''))='paid'
    AND lower(coalesce(cr.status,'')) NOT IN ('closed','cancelled','rejected')
    AND sr.client_requirement_id IS NOT NULL
    AND sr.details->>'intake_source'='ils-universal-service-form'
    AND sr.details->>'catalogue_offer_code' IN (
      'gst-registration-launch',
      'gst-return-filing-launch',
      'bookkeeping-launch'
    )
    AND (
      SELECT count(*)
      FROM public.orders o2
      WHERE o2.service_request_id=sr.id
        AND lower(coalesce(o2.status,''))='paid'
    )=1
    AND (
      SELECT count(*)
      FROM public.order_items oi
      WHERE oi.order_id=o.id
    )=1
    AND EXISTS (
      SELECT 1
      FROM public.order_items oi
      WHERE oi.order_id=o.id
        AND oi.service_id=sr.service_id
    )
    AND (
      SELECT count(*)
      FROM public.payments p2
      WHERE p2.order_id=o.id
        AND lower(coalesce(p2.status,''))='paid'
        AND p2.gateway='upi_manual'
        AND p2.amount=o.total
        AND p2.currency=o.currency
    )=1
    AND EXISTS (
      SELECT 1
      FROM public.payment_events pe
      WHERE pe.payment_id=p.id
        AND pe.event_type='upi_payment_verified'
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.ils_gst_work_assignments a
      WHERE a.service_request_id=sr.id
        AND a.status NOT IN ('declined','cancelled')
    )
  ORDER BY sr.created_at DESC
  LIMIT greatest(1,least(coalesce(p_limit,50),100));
END;
$$;

REVOKE ALL ON FUNCTION public.ils_admin_list_gst_work_candidates(integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_list_gst_work_candidates(integer)
  TO authenticated;

COMMENT ON FUNCTION public.ils_admin_list_gst_work_candidates(integer) IS
  'Admin-only GST work candidate read model. Returns only CRM-linked paid GST offers with a verified ₹299 manual-UPI ledger/event and no active assignment.';
