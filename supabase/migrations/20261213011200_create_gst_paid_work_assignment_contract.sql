-- Separate paid GST work queue. Never reuse advocate_assignments or associate queues.
-- Depends on the GST verification evidence columns added by migration
-- 20261212203000_require_gst_practitioner_verification_evidence.sql.
-- Apply to isolated TEST first. Do not deploy to Production without separate approval.

CREATE SCHEMA IF NOT EXISTS ils_private;
REVOKE ALL ON SCHEMA ils_private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA ils_private TO authenticated;

CREATE OR REPLACE FUNCTION ils_private.is_verified_gst_professional(
  p_application_id bigint,
  p_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND p_user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.professional_join_requests p
      WHERE p.id = p_application_id
        AND p.professional_type = 'gst_practitioner'
        AND lower(coalesce(p.status, 'pending')) = 'approved'
        AND lower(coalesce(p.verification_status, 'pending')) = 'approved'
        AND p.auth_user_id = p_user_id
        AND nullif(trim(coalesce(p.registration_verification_reference, '')), '') IS NOT NULL
        AND nullif(trim(coalesce(p.registration_verification_notes, '')), '') IS NOT NULL
        AND p.registration_verified_at IS NOT NULL
        AND p.registration_verified_at <= now()
        AND p.registration_verified_by IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.ils_admin_users au
          WHERE au.user_id = p.registration_verified_by
        )
    );
$$;

REVOKE ALL ON FUNCTION ils_private.is_verified_gst_professional(bigint, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ils_private.is_verified_gst_professional(bigint, uuid)
  TO authenticated;

CREATE TABLE IF NOT EXISTS public.ils_gst_work_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_request_id uuid NOT NULL REFERENCES public.service_requests(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  client_requirement_id bigint NOT NULL REFERENCES public.client_requirements(id) ON DELETE RESTRICT,
  payment_id uuid NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
  offer_code text NOT NULL CHECK (offer_code IN (
    'gst-registration-launch',
    'gst-return-filing-launch',
    'bookkeeping-launch'
  )),
  professional_application_id bigint NOT NULL
    REFERENCES public.professional_join_requests(id) ON DELETE RESTRICT,
  professional_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  paid_amount numeric(12,2) NOT NULL CHECK (paid_amount = 299.00),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status text NOT NULL DEFAULT 'assigned' CHECK (status IN (
    'assigned','accepted','in_progress','submitted','completed','declined','cancelled'
  )),
  assigned_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  started_at timestamptz,
  submitted_at timestamptz,
  completed_at timestamptz,
  declined_at timestamptz,
  cancelled_at timestamptz,
  submission_reference text,
  professional_notes text,
  admin_notes text,
  admin_review_notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ils_gst_work_one_active_request_uidx
  ON public.ils_gst_work_assignments(service_request_id)
  WHERE status NOT IN ('declined','cancelled');
CREATE UNIQUE INDEX IF NOT EXISTS ils_gst_work_one_active_order_uidx
  ON public.ils_gst_work_assignments(order_id)
  WHERE status NOT IN ('declined','cancelled');
CREATE INDEX IF NOT EXISTS ils_gst_work_professional_status_idx
  ON public.ils_gst_work_assignments(professional_user_id,status,assigned_at DESC);
CREATE INDEX IF NOT EXISTS ils_gst_work_crm_lead_idx
  ON public.ils_gst_work_assignments(client_requirement_id,assigned_at DESC);

ALTER TABLE public.ils_gst_work_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ils_gst_work_assignments FROM anon, authenticated;
GRANT SELECT ON TABLE public.ils_gst_work_assignments TO authenticated;

DROP POLICY IF EXISTS ils_gst_work_admin_select ON public.ils_gst_work_assignments;
CREATE POLICY ils_gst_work_admin_select
  ON public.ils_gst_work_assignments
  FOR SELECT TO authenticated
  USING (public.ils_is_admin());

DROP POLICY IF EXISTS ils_gst_work_professional_select ON public.ils_gst_work_assignments;
CREATE POLICY ils_gst_work_professional_select
  ON public.ils_gst_work_assignments
  FOR SELECT TO authenticated
  USING (
    professional_user_id = (SELECT auth.uid())
    AND ils_private.is_verified_gst_professional(
      professional_application_id, professional_user_id
    )
  );

CREATE TABLE IF NOT EXISTS public.ils_gst_work_assignment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL
    REFERENCES public.ils_gst_work_assignments(id) ON DELETE RESTRICT,
  actor_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  actor_role text NOT NULL CHECK (actor_role IN ('admin','professional')),
  event_type text NOT NULL CHECK (event_type IN (
    'assigned','accepted','declined','started','submitted','completed','cancelled'
  )),
  from_status text,
  to_status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ils_gst_work_events_assignment_idx
  ON public.ils_gst_work_assignment_events(assignment_id,created_at);

ALTER TABLE public.ils_gst_work_assignment_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ils_gst_work_assignment_events FROM anon, authenticated;
GRANT SELECT ON TABLE public.ils_gst_work_assignment_events TO authenticated;

DROP POLICY IF EXISTS ils_gst_work_events_admin_select ON public.ils_gst_work_assignment_events;
CREATE POLICY ils_gst_work_events_admin_select
  ON public.ils_gst_work_assignment_events
  FOR SELECT TO authenticated
  USING (public.ils_is_admin());

DROP POLICY IF EXISTS ils_gst_work_events_professional_select ON public.ils_gst_work_assignment_events;
CREATE POLICY ils_gst_work_events_professional_select
  ON public.ils_gst_work_assignment_events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.ils_gst_work_assignments a
      WHERE a.id = assignment_id
        AND a.professional_user_id = (SELECT auth.uid())
        AND ils_private.is_verified_gst_professional(
          a.professional_application_id, a.professional_user_id
        )
    )
  );

-- An assigned and currently verified GST Practitioner may read only the service
-- request(s) tied to their own queue assignment. No orders/payments or unrelated CRM
-- records are exposed through this policy.
DROP POLICY IF EXISTS ils_gst_assigned_service_request_select ON public.service_requests;
CREATE POLICY ils_gst_assigned_service_request_select
  ON public.service_requests
  FOR SELECT TO authenticated
  USING (
    EXISTS (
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

-- Keep the CRM payment indicator aligned with the server-verified service-request
-- transition. Never infer payment from a browser callback or a submitted screenshot.
CREATE OR REPLACE FUNCTION public.ils_sync_paid_service_request_to_crm()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.status = 'paid'
     AND NEW.client_requirement_id IS NOT NULL
     AND (
       OLD.status IS DISTINCT FROM NEW.status
       OR OLD.client_requirement_id IS DISTINCT FROM NEW.client_requirement_id
     )
     AND EXISTS (
       SELECT 1
       FROM public.orders o
       JOIN public.payments p
         ON p.order_id = o.id
        AND p.status = 'paid'
        AND p.gateway = 'upi_manual'
        AND p.amount = o.total
        AND p.currency = o.currency
       JOIN public.payment_events pe
         ON pe.payment_id = p.id
        AND pe.event_type = 'upi_payment_verified'
       WHERE o.service_request_id = NEW.id
         AND o.status = 'paid'
     )
  THEN
    UPDATE public.client_requirements
       SET payment_status = 'Paid'
     WHERE id = NEW.client_requirement_id
       AND payment_status IS DISTINCT FROM 'Paid';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.ils_sync_paid_service_request_to_crm()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_ils_sync_paid_service_request_to_crm
  ON public.service_requests;
CREATE TRIGGER trg_ils_sync_paid_service_request_to_crm
AFTER UPDATE OF status, client_requirement_id ON public.service_requests
FOR EACH ROW
EXECUTE FUNCTION public.ils_sync_paid_service_request_to_crm();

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
    AND p.currency = v_order.currency;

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
    AND EXISTS (SELECT 1 FROM public.ils_admin_users au WHERE au.user_id=p.registration_verified_by);
  IF NOT FOUND THEN RAISE EXCEPTION 'GST_WORK_PROFESSIONAL_NOT_VERIFIED'; END IF;

  INSERT INTO public.ils_gst_work_assignments(
    service_request_id,order_id,client_requirement_id,payment_id,offer_code,
    professional_application_id,professional_user_id,paid_amount,currency,
    status,assigned_by,admin_notes
  )
  VALUES(
    v_request.id,v_order.id,v_request.client_requirement_id,v_payment.id,v_offer_code,
    v_professional.id,v_professional.auth_user_id,v_payment.amount,v_payment.currency,
    'assigned',v_admin,nullif(trim(p_admin_notes),'')
  )
  RETURNING id INTO v_assignment_id;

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

CREATE OR REPLACE FUNCTION public.ils_gst_professional_update_work(
  p_assignment_id uuid,
  p_action text,
  p_note text DEFAULT NULL,
  p_submission_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_assignment public.ils_gst_work_assignments%ROWTYPE;
  v_action text := lower(trim(coalesce(p_action,'')));
  v_next_status text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF p_assignment_id IS NULL THEN RAISE EXCEPTION 'GST_WORK_ASSIGNMENT_REQUIRED'; END IF;
  IF p_note IS NOT NULL AND char_length(p_note) > 2000 THEN
    RAISE EXCEPTION 'GST_WORK_INVALID_NOTE';
  END IF;

  SELECT * INTO v_assignment
  FROM public.ils_gst_work_assignments
  WHERE id = p_assignment_id
    AND professional_user_id = v_user
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GST_WORK_ASSIGNMENT_NOT_FOUND'; END IF;
  IF NOT ils_private.is_verified_gst_professional(
    v_assignment.professional_application_id,v_user
  ) THEN
    RAISE EXCEPTION 'GST_WORK_PROFESSIONAL_NOT_VERIFIED';
  END IF;

  IF v_action='accept' AND v_assignment.status='assigned' THEN
    v_next_status := 'accepted';
  ELSIF v_action='decline' AND v_assignment.status='assigned' THEN
    v_next_status := 'declined';
  ELSIF v_action='start' AND v_assignment.status='accepted' THEN
    v_next_status := 'in_progress';
  ELSIF v_action='submit' AND v_assignment.status='in_progress' THEN
    IF nullif(trim(coalesce(p_submission_reference,'')),'') IS NULL
       OR char_length(p_submission_reference)>500 THEN
      RAISE EXCEPTION 'GST_WORK_SUBMISSION_REFERENCE_REQUIRED';
    END IF;
    v_next_status := 'submitted';
  ELSE
    RAISE EXCEPTION 'GST_WORK_INVALID_TRANSITION';
  END IF;

  UPDATE public.ils_gst_work_assignments
  SET status=v_next_status,
      accepted_at=CASE WHEN v_next_status='accepted' THEN now() ELSE accepted_at END,
      declined_at=CASE WHEN v_next_status='declined' THEN now() ELSE declined_at END,
      started_at=CASE WHEN v_next_status='in_progress' THEN now() ELSE started_at END,
      submitted_at=CASE WHEN v_next_status='submitted' THEN now() ELSE submitted_at END,
      submission_reference=CASE WHEN v_next_status='submitted' THEN trim(p_submission_reference) ELSE submission_reference END,
      professional_notes=coalesce(nullif(trim(p_note),''),professional_notes),
      updated_at=now()
  WHERE id=v_assignment.id;

  INSERT INTO public.ils_gst_work_assignment_events(
    assignment_id,actor_user_id,actor_role,event_type,from_status,to_status
  )
  VALUES(v_assignment.id,v_user,'professional',v_next_status,v_assignment.status,v_next_status);

  RETURN jsonb_build_object('ok',true,'assignment_id',v_assignment.id,'status',v_next_status);
END;
$$;

REVOKE ALL ON FUNCTION public.ils_gst_professional_update_work(uuid,text,text,text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ils_gst_professional_update_work(uuid,text,text,text)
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
      admin_review_notes=coalesce(nullif(trim(p_admin_notes),''),admin_review_notes),
      updated_at=now()
  WHERE id=v_assignment.id;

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

COMMENT ON TABLE public.ils_gst_work_assignments IS
  'Dedicated GST paid-work queue. Assignment requires a linked CRM lead, a verified ₹299 manual-UPI ledger event and an independently verified approved GST Practitioner. Not for advocate or associate work.';
COMMENT ON TABLE public.ils_gst_work_assignment_events IS
  'Append-only lifecycle audit events for GST paid-work assignments.';
COMMENT ON FUNCTION public.ils_admin_assign_gst_work(uuid,bigint,text) IS
  'Admin-only assignment gate. Validates CRM linkage, allowlisted GST offer code, paid ₹299 INR manual-UPI ledger and verification event, and current approved GST Practitioner evidence.';
