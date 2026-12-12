-- Separate GST advance from full payment. ₹299 is an advance, not the total fee.
CREATE TABLE IF NOT EXISTS public.ils_gst_offer_catalogue (
  offer_code text PRIMARY KEY CHECK (offer_code IN (
    'gst-registration-launch','gst-return-filing-launch','bookkeeping-launch'
  )),
  display_name text NOT NULL,
  offer_total_amount numeric(12,2) NOT NULL CHECK (offer_total_amount > 299),
  advance_amount numeric(12,2) NOT NULL DEFAULT 299 CHECK (advance_amount=299),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency='INR'),
  billing_period text NOT NULL DEFAULT 'one_time' CHECK (billing_period IN ('one_time','per_return','monthly')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ils_gst_offer_catalogue
  DROP CONSTRAINT IF EXISTS ils_gst_offer_catalogue_billing_period_check;
ALTER TABLE public.ils_gst_offer_catalogue
  ADD CONSTRAINT ils_gst_offer_catalogue_billing_period_check
  CHECK (billing_period IN ('one_time','per_return','monthly'));

INSERT INTO public.ils_gst_offer_catalogue(offer_code,display_name,offer_total_amount,advance_amount,currency,billing_period)
VALUES
 ('gst-registration-launch','GST Registration',999,299,'INR','one_time'),
 ('gst-return-filing-launch','GST Return Filing',399,299,'INR','per_return'),
 ('bookkeeping-launch','Monthly Bookkeeping',1499,299,'INR','monthly')
ON CONFLICT (offer_code) DO NOTHING;
UPDATE public.ils_gst_offer_catalogue
SET billing_period='per_return'
WHERE offer_code='gst-return-filing-launch';

ALTER TABLE public.ils_gst_offer_catalogue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ils_gst_offer_catalogue FROM anon,authenticated;
GRANT SELECT ON TABLE public.ils_gst_offer_catalogue TO authenticated;
DROP POLICY IF EXISTS ils_gst_offer_catalogue_admin_select ON public.ils_gst_offer_catalogue;
CREATE POLICY ils_gst_offer_catalogue_admin_select
 ON public.ils_gst_offer_catalogue FOR SELECT TO authenticated
 USING (public.ils_is_admin());

ALTER TABLE public.ils_gst_work_assignments
  ADD COLUMN IF NOT EXISTS offer_total_amount numeric(12,2),
  ADD COLUMN IF NOT EXISTS balance_due_amount numeric(12,2),
  ADD COLUMN IF NOT EXISTS balance_paid_amount numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS balance_payment_status text NOT NULL DEFAULT 'pending';

ALTER TABLE public.ils_gst_work_assignments
  DROP CONSTRAINT IF EXISTS ils_gst_work_assignments_status_check;
ALTER TABLE public.ils_gst_work_assignments
  ADD CONSTRAINT ils_gst_work_assignments_status_check
  CHECK (status IN ('assigned','accepted','in_progress','submitted','approved_pending_balance','completed','declined','cancelled'));

ALTER TABLE public.ils_gst_work_assignments
  DROP CONSTRAINT IF EXISTS ils_gst_work_assignments_balance_payment_status_check;
ALTER TABLE public.ils_gst_work_assignments
  ADD CONSTRAINT ils_gst_work_assignments_balance_payment_status_check
  CHECK (balance_payment_status IN ('pending','partial','paid'));

ALTER TABLE public.ils_gst_work_assignment_events
  DROP CONSTRAINT IF EXISTS ils_gst_work_assignment_events_event_type_check;
ALTER TABLE public.ils_gst_work_assignment_events
  ADD CONSTRAINT ils_gst_work_assignment_events_event_type_check
  CHECK (event_type IN ('assigned','accepted','declined','started','submitted','approved_pending_balance','completed','cancelled'));

CREATE OR REPLACE FUNCTION public.ils_recalc_gst_crm_payment_status(p_service_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_request public.service_requests%ROWTYPE;
  v_offer public.ils_gst_offer_catalogue%ROWTYPE;
  v_paid_total numeric(12,2) := 0;
  v_payment_status text := 'Pending';
BEGIN
  SELECT * INTO v_request
  FROM public.service_requests
  WHERE id=p_service_request_id;
  IF NOT FOUND OR v_request.client_requirement_id IS NULL THEN RETURN; END IF;

  SELECT * INTO v_offer
  FROM public.ils_gst_offer_catalogue
  WHERE offer_code=v_request.details->>'catalogue_offer_code'
    AND is_active=true;

  SELECT coalesce(sum(o.total),0)::numeric(12,2)
    INTO v_paid_total
  FROM public.orders o
  WHERE o.service_request_id=v_request.id
    AND o.user_id=v_request.user_id
    AND lower(coalesce(o.status,''))='paid'
    AND o.currency='INR'
    AND (
      SELECT count(*) FROM public.order_items oi WHERE oi.order_id=o.id
    )=1
    AND EXISTS (
      SELECT 1 FROM public.order_items oi
      WHERE oi.order_id=o.id AND oi.service_id=v_request.service_id
    )
    AND (
      SELECT count(*) FROM public.payments p
      WHERE p.order_id=o.id
        AND lower(coalesce(p.status,''))='paid'
        AND p.gateway='upi_manual'
        AND p.amount=o.total
        AND p.currency=o.currency
    )=1
    AND EXISTS (
      SELECT 1
      FROM public.payments p
      JOIN public.payment_events pe ON pe.payment_id=p.id
      WHERE p.order_id=o.id
        AND lower(coalesce(p.status,''))='paid'
        AND p.gateway='upi_manual'
        AND p.amount=o.total
        AND p.currency=o.currency
        AND pe.event_type='upi_payment_verified'
    );

  IF v_offer.offer_code IS NOT NULL THEN
    v_payment_status := CASE
      WHEN v_paid_total >= v_offer.offer_total_amount THEN 'Paid'
      WHEN v_paid_total > 0 THEN 'Partially Paid'
      ELSE 'Pending'
    END;
  ELSE
    v_payment_status := CASE WHEN v_paid_total>0 THEN 'Paid' ELSE 'Pending' END;
  END IF;

  UPDATE public.client_requirements
  SET payment_status=v_payment_status
  WHERE id=v_request.client_requirement_id
    AND payment_status IS DISTINCT FROM v_payment_status;

  UPDATE public.ils_gst_work_assignments a
  SET balance_paid_amount=greatest(0,least(a.balance_due_amount, v_paid_total-a.paid_amount)),
      balance_payment_status=CASE
        WHEN v_paid_total>=a.offer_total_amount THEN 'paid'
        WHEN v_paid_total>a.paid_amount THEN 'partial'
        ELSE 'pending'
      END,
      updated_at=now()
  WHERE a.service_request_id=v_request.id;
END;
$$;

REVOKE ALL ON FUNCTION public.ils_recalc_gst_crm_payment_status(uuid)
  FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.ils_sync_paid_service_request_to_crm()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.status='paid'
     AND NEW.client_requirement_id IS NOT NULL
     AND (
       OLD.status IS DISTINCT FROM NEW.status
       OR OLD.client_requirement_id IS DISTINCT FROM NEW.client_requirement_id
     )
  THEN
    PERFORM public.ils_recalc_gst_crm_payment_status(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.ils_recalc_crm_on_verified_upi_payment_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE v_service_request_id uuid;
BEGIN
  IF NEW.event_type='upi_payment_verified' THEN
    SELECT o.service_request_id INTO v_service_request_id
    FROM public.payments p
    JOIN public.orders o ON o.id=p.order_id
    WHERE p.id=NEW.payment_id;
    IF v_service_request_id IS NOT NULL THEN
      PERFORM public.ils_recalc_gst_crm_payment_status(v_service_request_id);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.ils_recalc_crm_on_verified_upi_payment_event()
  FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS trg_ils_recalc_crm_on_verified_upi_payment_event
  ON public.payment_events;
CREATE TRIGGER trg_ils_recalc_crm_on_verified_upi_payment_event
AFTER INSERT ON public.payment_events
FOR EACH ROW
WHEN (NEW.event_type='upi_payment_verified')
EXECUTE FUNCTION public.ils_recalc_crm_on_verified_upi_payment_event();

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
  v_offer_total_amount numeric(12,2);
  v_advance_amount numeric(12,2);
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
      AND lower(coalesce(cr.payment_status,'')) IN ('partially paid','paid')
      AND lower(coalesce(cr.status,'')) NOT IN ('closed','cancelled','rejected')
  ) THEN
    RAISE EXCEPTION 'GST_WORK_CRM_ADVANCE_NOT_CONFIRMED';
  END IF;

  v_offer_code := nullif(trim(v_request.details->>'catalogue_offer_code'),'');
  v_intake_source := nullif(trim(v_request.details->>'intake_source'),'');
  IF v_intake_source IS DISTINCT FROM 'ils-universal-service-form'
     OR v_offer_code IS NULL
  THEN
    RAISE EXCEPTION 'GST_WORK_OFFER_NOT_SUPPORTED';
  END IF;

  SELECT c.offer_total_amount,c.advance_amount
    INTO v_offer_total_amount,v_advance_amount
  FROM public.ils_gst_offer_catalogue c
  WHERE c.offer_code=v_offer_code AND c.is_active=true;
  IF NOT FOUND OR v_offer_total_amount<=v_advance_amount THEN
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
     OR v_order.total <> v_advance_amount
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
    offer_total_amount,balance_due_amount,balance_paid_amount,balance_payment_status,
    status,assigned_by
  )
  VALUES(
    v_request.id,v_order.id,v_request.client_requirement_id,v_payment.id,v_offer_code,
    v_professional.id,v_professional.auth_user_id,v_payment.amount,v_payment.currency,
    v_offer_total_amount,v_offer_total_amount-v_advance_amount,0,'pending',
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
  FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_assign_gst_work(uuid,bigint,text)
  TO authenticated;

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
    'offer_total_amount',gc.offer_total_amount,
    'balance_due_amount',gc.offer_total_amount-gc.advance_amount,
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
  JOIN public.ils_gst_offer_catalogue gc
    ON gc.offer_code=sr.details->>'catalogue_offer_code'
   AND gc.is_active=true
  JOIN public.orders o
    ON o.service_request_id=sr.id
   AND lower(coalesce(o.status,''))='paid'
   AND o.user_id=sr.user_id
   AND o.currency=gc.currency
   AND o.total=gc.advance_amount
  JOIN public.payments p
    ON p.order_id=o.id
   AND lower(coalesce(p.status,''))='paid'
   AND p.gateway='upi_manual'
   AND p.amount=o.total
   AND p.currency=o.currency
  WHERE lower(coalesce(sr.status,''))='paid'
    AND lower(coalesce(cr.payment_status,'')) IN ('partially paid','paid')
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
  FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_list_gst_work_candidates(integer)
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
  v_request_id uuid;
  v_decision text := lower(trim(coalesce(p_decision,'')));
BEGIN
  IF v_admin IS NULL OR NOT public.ils_is_admin() THEN
    RAISE EXCEPTION 'GST_WORK_ADMIN_REQUIRED';
  END IF;
  IF v_decision NOT IN ('approved_pending_balance','completed','cancelled') THEN
    RAISE EXCEPTION 'GST_WORK_INVALID_ADMIN_DECISION';
  END IF;
  IF p_admin_notes IS NOT NULL AND char_length(p_admin_notes)>2000 THEN
    RAISE EXCEPTION 'GST_WORK_INVALID_ADMIN_NOTES';
  END IF;

  SELECT service_request_id INTO v_request_id
  FROM public.ils_gst_work_assignments
  WHERE id=p_assignment_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'GST_WORK_ASSIGNMENT_NOT_FOUND'; END IF;

  PERFORM public.ils_recalc_gst_crm_payment_status(v_request_id);

  SELECT * INTO v_assignment
  FROM public.ils_gst_work_assignments
  WHERE id=p_assignment_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GST_WORK_ASSIGNMENT_NOT_FOUND'; END IF;

  IF v_decision IN ('approved_pending_balance','completed') AND (
    v_assignment.status NOT IN ('submitted','approved_pending_balance')
    OR nullif(trim(coalesce(v_assignment.submission_reference,'')),'') IS NULL
  ) THEN
    RAISE EXCEPTION 'GST_WORK_SUBMISSION_REQUIRED';
  END IF;

  IF v_decision='completed' AND (
    v_assignment.balance_payment_status<>'paid'
    OR v_assignment.balance_paid_amount<v_assignment.balance_due_amount
    OR NOT EXISTS (
      SELECT 1 FROM public.client_requirements cr
      WHERE cr.id=v_assignment.client_requirement_id
        AND lower(coalesce(cr.payment_status,''))='paid'
    )
  ) THEN
    RAISE EXCEPTION 'GST_WORK_BALANCE_PAYMENT_REQUIRED';
  END IF;
  IF v_decision='cancelled' AND v_assignment.status NOT IN (
    'assigned','accepted','in_progress','submitted','approved_pending_balance'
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
  FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_review_gst_work(uuid,text,text)
  TO authenticated;

COMMENT ON TABLE public.ils_gst_offer_catalogue IS
  'Server-side GST catalogue amounts; ₹299 is the initial advance, not full settlement. GST Return Filing amount is per return; Bookkeeping amount is per month and does not imply automatic recurring debit.';
COMMENT ON FUNCTION public.ils_admin_review_gst_work(uuid,text,text) IS
  'Admin review of GST work. Final completion is blocked until verified UPI payments cover the full server-side offer total.';

CREATE OR REPLACE FUNCTION public.ils_admin_create_gst_balance_order(
  p_assignment_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_assignment public.ils_gst_work_assignments%ROWTYPE;
  v_request public.service_requests%ROWTYPE;
  v_order_id uuid;
  v_order_number text;
  v_remaining numeric(12,2);
  v_existing public.orders%ROWTYPE;
BEGIN
  IF v_admin IS NULL OR NOT public.ils_is_admin() THEN
    RAISE EXCEPTION 'GST_WORK_ADMIN_REQUIRED';
  END IF;
  IF p_assignment_id IS NULL THEN
    RAISE EXCEPTION 'GST_WORK_ASSIGNMENT_REQUIRED';
  END IF;

  SELECT service_request_id INTO v_request.id
  FROM public.ils_gst_work_assignments
  WHERE id=p_assignment_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'GST_WORK_ASSIGNMENT_NOT_FOUND'; END IF;

  PERFORM public.ils_recalc_gst_crm_payment_status(v_request.id);

  SELECT * INTO v_assignment
  FROM public.ils_gst_work_assignments
  WHERE id=p_assignment_id
  FOR UPDATE;
  IF v_assignment.status NOT IN ('submitted','approved_pending_balance') THEN
    RAISE EXCEPTION 'GST_WORK_SUBMISSION_REVIEW_REQUIRED';
  END IF;
  IF v_assignment.balance_due_amount IS NULL THEN
    RAISE EXCEPTION 'GST_WORK_OFFER_TOTAL_MISSING';
  END IF;

  v_remaining := round(v_assignment.balance_due_amount-v_assignment.balance_paid_amount,2);
  IF v_remaining<=0 THEN
    RAISE EXCEPTION 'GST_WORK_NO_BALANCE_DUE';
  END IF;

  SELECT * INTO v_request
  FROM public.service_requests
  WHERE id=v_assignment.service_request_id;
  IF NOT FOUND OR v_request.user_id IS NULL THEN
    RAISE EXCEPTION 'GST_WORK_REQUEST_OWNER_REQUIRED';
  END IF;

  SELECT * INTO v_existing
  FROM public.orders o
  WHERE o.service_request_id=v_request.id
    AND o.user_id=v_request.user_id
    AND o.status='pending'
    AND o.order_number LIKE 'ILS-GST-BAL-%'
    AND o.total=v_remaining
    AND EXISTS (
      SELECT 1 FROM public.order_items oi
      WHERE oi.order_id=o.id AND oi.service_id=v_request.service_id
    )
  ORDER BY o.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok',true,'order_id',v_existing.id,'order_number',v_existing.order_number,
      'amount',v_existing.total,'currency',v_existing.currency,'status',v_existing.status,
      'reused',true
    );
  END IF;

  v_order_number := 'ILS-GST-BAL-' || to_char(now(),'YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));

  INSERT INTO public.orders(
    user_id,service_request_id,order_number,subtotal,discount,total,currency,status
  )
  VALUES(
    v_request.user_id,v_request.id,v_order_number,v_remaining,0,v_remaining,'INR','pending'
  )
  RETURNING id INTO v_order_id;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='order_items' AND column_name='total'
  ) THEN
    EXECUTE 'INSERT INTO public.order_items(order_id,service_id,quantity,unit_price,total)
             VALUES ($1,$2,1,$3,$3)'
      USING v_order_id,v_request.service_id,v_remaining;
  ELSIF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='order_items' AND column_name='line_total'
  ) THEN
    EXECUTE 'INSERT INTO public.order_items(order_id,service_id,quantity,unit_price,line_total)
             VALUES ($1,$2,1,$3,$3)'
      USING v_order_id,v_request.service_id,v_remaining;
  ELSE
    RAISE EXCEPTION 'GST_WORK_ORDER_ITEM_SCHEMA_UNSUPPORTED';
  END IF;

  RETURN jsonb_build_object(
    'ok',true,'order_id',v_order_id,'order_number',v_order_number,
    'amount',v_remaining,'currency','INR','status','pending','reused',false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ils_admin_create_gst_balance_order(uuid)
  FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_create_gst_balance_order(uuid)
  TO authenticated;

COMMENT ON FUNCTION public.ils_admin_create_gst_balance_order(uuid) IS
  'Admin-only idempotent creation of a UPI balance order for an approved GST work assignment. Customer pays through the existing UPI proof flow in Client Portal.';
