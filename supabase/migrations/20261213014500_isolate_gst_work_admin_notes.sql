-- Keep internal Admin notes outside the professional-readable assignment row.
-- Consolidate SELECT policies to preserve owner access and avoid extra permissive-policy scans.
-- The queue table remains safe for professional SELECT under its existing RLS policy.

ALTER TABLE public.ils_gst_work_assignments
  DROP COLUMN IF EXISTS admin_notes,
  DROP COLUMN IF EXISTS admin_review_notes;

CREATE TABLE IF NOT EXISTS public.ils_gst_work_assignment_admin_notes (
  assignment_id uuid PRIMARY KEY
    REFERENCES public.ils_gst_work_assignments(id) ON DELETE RESTRICT,
  admin_notes text,
  admin_review_notes text,
  updated_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ils_gst_work_assignment_admin_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ils_gst_work_assignment_admin_notes FROM anon, authenticated;
GRANT SELECT ON TABLE public.ils_gst_work_assignment_admin_notes TO authenticated;

DROP POLICY IF EXISTS ils_gst_work_admin_notes_admin_select
  ON public.ils_gst_work_assignment_admin_notes;
CREATE POLICY ils_gst_work_admin_notes_admin_select
  ON public.ils_gst_work_assignment_admin_notes
  FOR SELECT TO authenticated
  USING (public.ils_is_admin());

CREATE OR REPLACE FUNCTION public.ils_admin_assign_gst_work(
  p_service_request_id uuid,
  p_professional_application_id bigint,
  p_admin_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_request public.service_requests%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_professional public.professional_join_requests%ROWTYPE;
  v_payment public.payments%ROWTYPE;
  v_offer_code text;
  v_intake_source text;
  v_order_count integer;
  v_item_count integer;
  v_item_service_ids uuid[];
  v_payment_count integer;
  v_assignment_id uuid;
BEGIN
  IF v_admin IS NULL OR NOT public.ils_is_admin() THEN
    RAISE EXCEPTION 'GST_WORK_ADMIN_REQUIRED';
  END IF;
  IF p_service_request_id IS NULL OR p_professional_application_id IS NULL THEN
    RAISE EXCEPTION 'GST_WORK_INPUT_REQUIRED';
  END IF;
  IF p_admin_notes IS NOT NULL AND char_length(p_admin_notes) > 2000 THEN
    RAISE EXCEPTION 'GST_WORK_INVALID_ADMIN_NOTES';
  END IF;

  SELECT * INTO v_request
  FROM public.service_requests
  WHERE id = p_service_request_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GST_WORK_REQUEST_NOT_FOUND'; END IF;
  IF v_request.status <> 'paid' THEN RAISE EXCEPTION 'GST_WORK_REQUEST_NOT_PAID'; END IF;
  IF v_request.user_id IS NULL THEN RAISE EXCEPTION 'GST_WORK_REQUEST_OWNER_REQUIRED'; END IF;
  IF v_request.client_requirement_id IS NULL THEN
    RAISE EXCEPTION 'GST_WORK_CRM_LINK_REQUIRED';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.client_requirements cr
    WHERE cr.id = v_request.client_requirement_id
      AND lower(coalesce(cr.payment_status,'')) = 'paid'
      AND lower(coalesce(cr.status,'')) NOT IN ('closed','cancelled','rejected')
  ) THEN
    RAISE EXCEPTION 'GST_WORK_CRM_PAYMENT_NOT_CONFIRMED';
  END IF;

  v_offer_code := nullif(trim(v_request.details->>'catalogue_offer_code'),'');
  v_intake_source := nullif(trim(v_request.details->>'intake_source'),'');
  IF v_intake_source IS DISTINCT FROM 'ils-universal-service-form'
     OR v_offer_code IS NULL
     OR v_offer_code NOT IN (
       'gst-registration-launch',
       'gst-return-filing-launch',
       'bookkeeping-launch'
     )
  THEN
    RAISE EXCEPTION 'GST_WORK_OFFER_NOT_SUPPORTED';
  END IF;

  SELECT count(*) INTO v_order_count
  FROM public.orders o
  WHERE o.service_request_id = v_request.id
    AND o.status = 'paid';
  IF v_order_count <> 1 THEN RAISE EXCEPTION 'GST_WORK_PAID_ORDER_NOT_UNIQUE'; END IF;

  SELECT * INTO v_order
  FROM public.orders o
  WHERE o.service_request_id = v_request.id
    AND o.status = 'paid'
  FOR UPDATE;
  IF v_order.user_id IS DISTINCT FROM v_request.user_id
     OR v_order.currency <> 'INR'
     OR v_order.total <> 299.00
  THEN
    RAISE EXCEPTION 'GST_WORK_ORDER_AMOUNT_OR_OWNER_MISMATCH';
  END IF;

  SELECT count(*), array_agg(oi.service_id)
    INTO v_item_count, v_item_service_ids
  FROM public.order_items oi
  WHERE oi.order_id = v_order.id;
  IF v_item_count <> 1
     OR v_item_service_ids IS NULL
     OR cardinality(v_item_service_ids) <> 1
     OR v_item_service_ids[1] IS DISTINCT FROM v_request.service_id
  THEN
    RAISE EXCEPTION 'GST_WORK_ORDER_SERVICE_MAPPING_INVALID';
  END IF;

  SELECT count(*) INTO v_payment_count
  FROM public.payments p
  WHERE p.order_id = v_order.id
    AND p.status = 'paid'
    AND p.gateway = 'upi_manual'
    AND p.amount = v_order.total
    AND p.currency = v_order.currency;
  IF v_payment_count <> 1 THEN
    RAISE EXCEPTION 'GST_WORK_VERIFIED_UPI_LEDGER_REQUIRED';
  END IF;

  SELECT * INTO v_payment
  FROM public.payments p
  WHERE p.order_id = v_order.id
    AND p.status = 'paid'
    AND p.gateway = 'upi_manual'
    AND p.amount = v_order.total
    AND p.currency = v_order.currency
  FOR UPDATE;

  IF NOT EXISTS (
    SELECT 1 FROM public.payment_events pe
    WHERE pe.payment_id = v_payment.id
      AND pe.event_type = 'upi_payment_verified'
  ) THEN
    RAISE EXCEPTION 'GST_WORK_PAYMENT_VERIFICATION_EVENT_REQUIRED';
  END IF;

  SELECT * INTO v_professional
  FROM public.professional_join_requests p
  WHERE p.id = p_professional_application_id
    AND p.professional_type = 'gst_practitioner'
    AND lower(coalesce(p.status,'pending')) = 'approved'
    AND lower(coalesce(p.verification_status,'pending')) = 'approved'
    AND p.auth_user_id IS NOT NULL
    AND nullif(trim(coalesce(p.registration_verification_reference,'')),'') IS NOT NULL
    AND nullif(trim(coalesce(p.registration_verification_notes,'')),'') IS NOT NULL
    AND p.registration_verified_at IS NOT NULL
    AND p.registration_verified_at <= now()
    AND p.registration_verified_by IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.ils_admin_users au WHERE au.user_id=p.registration_verified_by)
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GST_WORK_PROFESSIONAL_NOT_VERIFIED'; END IF;

  INSERT INTO public.ils_gst_work_assignments(
    service_request_id,order_id,client_requirement_id,payment_id,offer_code,
    professional_application_id,professional_user_id,paid_amount,currency,
    status,assigned_by
  )
  VALUES(
    v_request.id,v_order.id,v_request.client_requirement_id,v_payment.id,v_offer_code,
    v_professional.id,v_professional.auth_user_id,v_payment.amount,v_payment.currency,
    'assigned',v_admin
  )
  RETURNING id INTO v_assignment_id;

  INSERT INTO public.ils_gst_work_assignment_admin_notes(
    assignment_id,admin_notes,updated_by
  )
  VALUES(v_assignment_id,nullif(trim(p_admin_notes),''),v_admin); 

  INSERT INTO public.ils_gst_work_assignment_events(
    assignment_id,actor_user_id,actor_role,event_type,from_status,to_status
  )
  VALUES(v_assignment_id,v_admin,'admin','assigned',NULL,'assigned');

  RETURN jsonb_build_object(
    'ok',true,
    'assignment_id',v_assignment_id,
    'status','assigned',
    'offer_code',v_offer_code,
    'paid_amount',v_payment.amount,
    'currency',v_payment.currency
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'GST_WORK_ALREADY_ASSIGNED';
END;
$$;


REVOKE ALL ON FUNCTION public.ils_admin_assign_gst_work(uuid,bigint,text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_assign_gst_work(uuid,bigint,text)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.ils_admin_review_gst_work(
  p_assignment_id uuid,
  p_decision text,
  p_admin_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_assignment public.ils_gst_work_assignments%ROWTYPE;
  v_decision text := lower(trim(coalesce(p_decision,'')));
BEGIN
  IF v_admin IS NULL OR NOT public.ils_is_admin() THEN
    RAISE EXCEPTION 'GST_WORK_ADMIN_REQUIRED';
  END IF;
  IF v_decision NOT IN ('completed','cancelled') THEN
    RAISE EXCEPTION 'GST_WORK_INVALID_ADMIN_DECISION';
  END IF;
  IF p_admin_notes IS NOT NULL AND char_length(p_admin_notes)>2000 THEN
    RAISE EXCEPTION 'GST_WORK_INVALID_ADMIN_NOTES';
  END IF;

  SELECT * INTO v_assignment
  FROM public.ils_gst_work_assignments
  WHERE id=p_assignment_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GST_WORK_ASSIGNMENT_NOT_FOUND'; END IF;

  IF v_decision='completed' AND (
    v_assignment.status<>'submitted'
    OR nullif(trim(coalesce(v_assignment.submission_reference,'')),'') IS NULL
  ) THEN
    RAISE EXCEPTION 'GST_WORK_SUBMISSION_REQUIRED';
  END IF;
  IF v_decision='cancelled' AND v_assignment.status NOT IN (
    'assigned','accepted','in_progress','submitted'
  ) THEN
    RAISE EXCEPTION 'GST_WORK_INVALID_TRANSITION';
  END IF;

  UPDATE public.ils_gst_work_assignments
  SET status=v_decision,
      completed_at=CASE WHEN v_decision='completed' THEN now() ELSE completed_at END,
      cancelled_at=CASE WHEN v_decision='cancelled' THEN now() ELSE cancelled_at END,
      updated_at=now()
  WHERE id=v_assignment.id;

  INSERT INTO public.ils_gst_work_assignment_admin_notes(
    assignment_id,admin_review_notes,updated_by
  )
  VALUES(v_assignment.id,nullif(trim(p_admin_notes),''),v_admin)
  ON CONFLICT (assignment_id) DO UPDATE
    SET admin_review_notes=coalesce(
          nullif(trim(EXCLUDED.admin_review_notes),''),
          public.ils_gst_work_assignment_admin_notes.admin_review_notes
        ),
        updated_by=EXCLUDED.updated_by,
        updated_at=now();

  INSERT INTO public.ils_gst_work_assignment_events(
    assignment_id,actor_user_id,actor_role,event_type,from_status,to_status
  )
  VALUES(v_assignment.id,v_admin,'admin',v_decision,v_assignment.status,v_decision);

  RETURN jsonb_build_object('ok',true,'assignment_id',v_assignment.id,'status',v_decision);
END;
$$;


REVOKE ALL ON FUNCTION public.ils_admin_review_gst_work(uuid,text,text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_review_gst_work(uuid,text,text)
  TO authenticated;

COMMENT ON TABLE public.ils_gst_work_assignment_admin_notes IS
  'Admin-only internal notes for GST paid-work assignments. Never exposed to assigned professionals.';

-- Keep one permissive SELECT policy per role/action while preserving the existing
-- service-request owner access and adding only the assigned, verified GST professional.
DROP POLICY IF EXISTS ils_gst_work_admin_select ON public.ils_gst_work_assignments;
DROP POLICY IF EXISTS ils_gst_work_professional_select ON public.ils_gst_work_assignments;
DROP POLICY IF EXISTS ils_gst_work_select ON public.ils_gst_work_assignments;
CREATE POLICY ils_gst_work_select
  ON public.ils_gst_work_assignments
  FOR SELECT TO authenticated
  USING (
    public.ils_is_admin()
    OR (
      professional_user_id = (SELECT auth.uid())
      AND ils_private.is_verified_gst_professional(
        professional_application_id, professional_user_id
      )
    )
  );

DROP POLICY IF EXISTS ils_gst_work_events_admin_select ON public.ils_gst_work_assignment_events;
DROP POLICY IF EXISTS ils_gst_work_events_professional_select ON public.ils_gst_work_assignment_events;
DROP POLICY IF EXISTS ils_gst_work_events_select ON public.ils_gst_work_assignment_events;
CREATE POLICY ils_gst_work_events_select
  ON public.ils_gst_work_assignment_events
  FOR SELECT TO authenticated
  USING (
    public.ils_is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.ils_gst_work_assignments a
      WHERE a.id = assignment_id
        AND a.professional_user_id = (SELECT auth.uid())
        AND ils_private.is_verified_gst_professional(
          a.professional_application_id, a.professional_user_id
        )
    )
  );

DROP POLICY IF EXISTS service_requests_owner_select ON public.service_requests;
DROP POLICY IF EXISTS ils_gst_assigned_service_request_select ON public.service_requests;
DROP POLICY IF EXISTS service_requests_owner_or_gst_assigned_select ON public.service_requests;
CREATE POLICY service_requests_owner_or_gst_assigned_select
  ON public.service_requests
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.ils_gst_work_assignments a
      WHERE a.service_request_id = service_requests.id
        AND a.professional_user_id = (SELECT auth.uid())
        AND a.status IN ('assigned','accepted','in_progress','submitted','completed')
        AND ils_private.is_verified_gst_professional(
          a.professional_application_id, a.professional_user_id
        )
    )
  );
