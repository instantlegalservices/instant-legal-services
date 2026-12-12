-- Disposable PostgreSQL 16 regression for the dedicated GST paid-work queue.
\set ON_ERROR_STOP on

DO $roles$
BEGIN
  CREATE ROLE anon NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END
$roles$;
DO $roles$
BEGIN
  CREATE ROLE authenticated NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END
$roles$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.ils_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT coalesce(current_setting('test.is_admin', true), 'false') = 'true';
$$;

CREATE TABLE public.ils_admin_users(user_id uuid PRIMARY KEY REFERENCES auth.users(id));
CREATE TABLE public.client_requirements(
  id bigint PRIMARY KEY,
  client_name text,
  mobile text,
  state text,
  district_city text,
  legal_matter text,
  brief_requirement text,
  status text DEFAULT 'New',
  payment_status text DEFAULT 'Pending'
);
CREATE TABLE public.professional_join_requests(
  id bigint PRIMARY KEY,
  professional_type text NOT NULL,
  status text NOT NULL DEFAULT 'Pending',
  verification_status text NOT NULL DEFAULT 'Pending',
  auth_user_id uuid REFERENCES auth.users(id),
  registration_verification_reference text,
  registration_verification_notes text,
  registration_verified_at timestamptz,
  registration_verified_by uuid REFERENCES auth.users(id)
);
CREATE TABLE public.service_requests(
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id),
  service_id uuid NOT NULL,
  client_requirement_id bigint REFERENCES public.client_requirements(id),
  details jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.orders(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  service_request_id uuid NOT NULL REFERENCES public.service_requests(id),
  order_number text NOT NULL UNIQUE DEFAULT ('TEST-'||replace(gen_random_uuid()::text,'-','')),
  subtotal numeric NOT NULL DEFAULT 0,
  discount numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.order_items(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  service_id uuid NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 299,
  line_total numeric NOT NULL DEFAULT 299
);
CREATE TABLE public.payments(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  gateway text NOT NULL,
  amount numeric NOT NULL,
  currency text NOT NULL,
  status text NOT NULL
);
CREATE TABLE public.payment_events(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES public.payments(id),
  event_type text NOT NULL
);

ALTER TABLE public.service_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.service_requests TO authenticated;

\i supabase/migrations/20261213011200_create_gst_paid_work_assignment_contract.sql
\i supabase/migrations/20261213013000_fix_gst_work_started_event_type.sql
\i supabase/migrations/20261213014500_isolate_gst_work_admin_notes.sql
\i supabase/migrations/20261213030000_add_gst_work_queue_admin_candidates.sql
\i supabase/migrations/20261213031500_enforce_gst_advance_balance_accounting.sql

DO $gst_catalogue$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.ils_gst_offer_catalogue
    WHERE offer_code='gst-registration-launch'
      AND offer_total_amount=999 AND advance_amount=299 AND billing_period='one_time'
  ) THEN RAISE EXCEPTION 'GST_REGISTRATION_PRICE_CONTRACT_INVALID'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.ils_gst_offer_catalogue
    WHERE offer_code='gst-return-filing-launch'
      AND offer_total_amount=399 AND advance_amount=299 AND billing_period='per_return'
  ) THEN RAISE EXCEPTION 'GST_RETURN_PER_RETURN_PRICE_CONTRACT_INVALID'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.ils_gst_offer_catalogue
    WHERE offer_code='bookkeeping-launch'
      AND offer_total_amount=1499 AND advance_amount=299 AND billing_period='monthly'
  ) THEN RAISE EXCEPTION 'BOOKKEEPING_MONTHLY_PRICE_CONTRACT_INVALID'; END IF;
END
$gst_catalogue$;

INSERT INTO auth.users(id) VALUES
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003'),
 ('00000000-0000-4000-8000-000000000004');
INSERT INTO public.ils_admin_users(user_id)
VALUES ('00000000-0000-4000-8000-000000000001');

INSERT INTO public.professional_join_requests(
 id,professional_type,status,verification_status,auth_user_id,
 registration_verification_reference,registration_verification_notes,
 registration_verified_at,registration_verified_by
) VALUES
 (9001,'gst_practitioner','Approved','Approved','00000000-0000-4000-8000-000000000003',
  'GST-OFFICIAL-REF-TEST','Synthetic official registration record matched.',
  now(),'00000000-0000-4000-8000-000000000001'),
 (9002,'gst_practitioner','Pending','Pending','00000000-0000-4000-8000-000000000004',
  NULL,NULL,NULL,NULL);

INSERT INTO public.client_requirements(id,status,payment_status)
VALUES (1001,'New','Pending'),(1002,'New','Pending'),(1003,'New','Pending');

INSERT INTO public.service_requests(id,user_id,service_id,client_requirement_id,details,status)
VALUES
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000001',1001,
  '{"intake_source":"ils-universal-service-form","catalogue_offer_code":"gst-registration-launch","catalogue_offer_displayed_price_inr":1}',
  'pending'),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000001',1002,
  '{"intake_source":"ils-universal-service-form","catalogue_offer_code":"llp-registration-launch"}',
  'pending'),
 ('10000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000001',1003,
  '{"intake_source":"ils-universal-service-form","catalogue_offer_code":"gst-return-filing-launch"}',
  'pending');

INSERT INTO public.orders(id,user_id,service_request_id,total,currency,status)
VALUES
 ('30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',299,'INR','pending'),
 ('30000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',299,'INR','pending'),
 ('30000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003',299,'INR','pending');

INSERT INTO public.order_items(id,order_id,service_id)
VALUES
 ('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
 ('40000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001'),
 ('40000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001');

INSERT INTO public.payments(id,order_id,gateway,amount,currency,status)
VALUES
 ('50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','upi_manual',299,'INR','paid'),
 ('50000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','upi_manual',299,'INR','paid'),
 ('50000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000003','upi_manual',299,'INR','paid');

INSERT INTO public.payment_events(id,payment_id,event_type)
VALUES
 ('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','upi_payment_verified'),
 ('60000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002','upi_payment_verified'),
 ('60000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000003','upi_payment_verified');

UPDATE public.orders SET status='paid';
UPDATE public.service_requests
SET status='paid'
WHERE id IN (
 '10000000-0000-4000-8000-000000000001',
 '10000000-0000-4000-8000-000000000002',
 '10000000-0000-4000-8000-000000000003'
);

DO $crm_sync$
BEGIN
  IF (SELECT payment_status FROM public.client_requirements WHERE id=1001) <> 'Partially Paid' THEN
    RAISE EXCEPTION 'GST_ADVANCE_MUST_BE_PARTIALLY_PAID';
  END IF;
END
$crm_sync$;

-- A paid-looking service request without a verified UPI ledger event must not
-- flip its CRM payment status.
INSERT INTO public.client_requirements(id,status,payment_status) VALUES (1004,'New','Pending');
INSERT INTO public.service_requests(id,user_id,service_id,client_requirement_id,details,status)
VALUES ('10000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000002',
 '20000000-0000-4000-8000-000000000001',1004,'{}','pending');
UPDATE public.service_requests SET status='paid'
WHERE id='10000000-0000-4000-8000-000000000004';
DO $crm_no_fake$
BEGIN
  IF (SELECT payment_status FROM public.client_requirements WHERE id=1004) <> 'Pending' THEN
    RAISE EXCEPTION 'UNVERIFIED_REQUEST_MARKED_CRM_PAID';
  END IF;
END
$crm_no_fake$;

-- Authenticated role tests exercise the actual RPC authorization and RLS.
SET ROLE authenticated;
DO $gst_queue$
DECLARE
  v_result jsonb;
  v_assignment uuid;
  v_count integer;
  v_error text;
BEGIN
  -- Non-admin cannot assign.
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
  PERFORM set_config('test.is_admin','false',true);
  BEGIN
    PERFORM public.ils_admin_assign_gst_work(
      '10000000-0000-4000-8000-000000000001',9001,NULL
    );
    RAISE EXCEPTION 'EXPECTED_ADMIN_REQUIRED';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_error=MESSAGE_TEXT;
    IF v_error<>'GST_WORK_ADMIN_REQUIRED' THEN RAISE; END IF;
  END;

  -- Admin cannot assign a pending/unverified GST Practitioner.
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
  PERFORM set_config('test.is_admin','true',true);
  SELECT count(*) INTO v_count FROM public.ils_admin_list_gst_work_candidates(20);
  IF v_count<>2 THEN RAISE EXCEPTION 'GST_WORK_ADMIN_CANDIDATE_LIST_INCOMPLETE'; END IF;
  BEGIN
    PERFORM public.ils_admin_assign_gst_work(
      '10000000-0000-4000-8000-000000000001',9002,NULL
    );
    RAISE EXCEPTION 'EXPECTED_UNVERIFIED_PROFESSIONAL_REJECTION';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_error=MESSAGE_TEXT;
    IF v_error<>'GST_WORK_PROFESSIONAL_NOT_VERIFIED' THEN RAISE; END IF;
  END;

  -- Unsupported offer code is rejected even when order and UPI ledger are paid.
  BEGIN
    PERFORM public.ils_admin_assign_gst_work(
      '10000000-0000-4000-8000-000000000002',9001,NULL
    );
    RAISE EXCEPTION 'EXPECTED_UNSUPPORTED_OFFER_REJECTION';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_error=MESSAGE_TEXT;
    IF v_error<>'GST_WORK_OFFER_NOT_SUPPORTED' THEN RAISE; END IF;
  END;

  -- Valid assignment. Client-supplied displayed price is deliberately false;
  -- eligibility uses the allowlisted offer code + verified ₹299 ledger only.
  v_result:=public.ils_admin_assign_gst_work(
    '10000000-0000-4000-8000-000000000001',9001,'synthetic admin note'
  );
  v_assignment:=(v_result->>'assignment_id')::uuid;
  IF v_result->>'status'<>'assigned' OR v_assignment IS NULL THEN
    RAISE EXCEPTION 'VALID_GST_WORK_ASSIGNMENT_FAILED';
  END IF;
  SELECT count(*) INTO v_count FROM public.ils_admin_list_gst_work_candidates(20);
  IF v_count<>1 THEN RAISE EXCEPTION 'ASSIGNED_GST_WORK_STILL_LISTED_AS_CANDIDATE'; END IF;

  -- Duplicate assignment is blocked.
  BEGIN
    PERFORM public.ils_admin_assign_gst_work(
      '10000000-0000-4000-8000-000000000001',9001,NULL
    );
    RAISE EXCEPTION 'EXPECTED_DUPLICATE_ASSIGNMENT_REJECTION';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_error=MESSAGE_TEXT;
    IF v_error<>'GST_WORK_ALREADY_ASSIGNED' THEN RAISE; END IF;
  END;

  -- Only the assigned professional can see their work and its service request.
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
  PERFORM set_config('test.is_admin','false',true);
  SELECT count(*) INTO v_count FROM public.ils_gst_work_assignments;
  IF v_count<>1 THEN RAISE EXCEPTION 'ASSIGNED_PROFESSIONAL_ASSIGNMENT_RLS_FAILED'; END IF;
  SELECT count(*) INTO v_count FROM public.service_requests
  WHERE id='10000000-0000-4000-8000-000000000001';
  IF v_count<>1 THEN RAISE EXCEPTION 'ASSIGNED_PROFESSIONAL_REQUEST_RLS_FAILED'; END IF;
  SELECT count(*) INTO v_count FROM public.service_requests
  WHERE id='10000000-0000-4000-8000-000000000002';
  IF v_count<>0 THEN RAISE EXCEPTION 'UNASSIGNED_REQUEST_LEAKED'; END IF;

  -- Professional lifecycle: assigned -> accepted -> in_progress -> submitted.
  PERFORM public.ils_gst_professional_update_work(v_assignment,'accept',NULL,NULL);
  PERFORM public.ils_gst_professional_update_work(v_assignment,'start',NULL,NULL);
  PERFORM public.ils_gst_professional_update_work(v_assignment,'submit','Submitted synthetic work','TEST-DELIVERABLE-REF');
  BEGIN
    PERFORM public.ils_gst_professional_update_work(v_assignment,'complete',NULL,NULL);
    RAISE EXCEPTION 'EXPECTED_PROFESSIONAL_COMPLETION_DENIAL';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_error=MESSAGE_TEXT;
    IF v_error<>'GST_WORK_INVALID_TRANSITION' THEN RAISE; END IF;
  END;

  -- The assigned professional must not see internal Admin notes.
  SELECT count(*) INTO v_count FROM public.ils_gst_work_assignment_admin_notes;
  IF v_count<>0 THEN RAISE EXCEPTION 'GST_WORK_ADMIN_NOTES_LEAKED'; END IF;

  -- A different authenticated user cannot see the assignment or its service request.
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
  SELECT count(*) INTO v_count FROM public.ils_gst_work_assignments;
  IF v_count<>0 THEN RAISE EXCEPTION 'OTHER_PROFESSIONAL_ASSIGNMENT_LEAKED'; END IF;
  SELECT count(*) INTO v_count FROM public.service_requests
  WHERE id='10000000-0000-4000-8000-000000000001';
  IF v_count<>0 THEN RAISE EXCEPTION 'OTHER_PROFESSIONAL_REQUEST_LEAKED'; END IF;

  -- Admin reviews the submitted deliverable but holds final completion until balance is paid.
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
  PERFORM set_config('test.is_admin','true',true);
  v_result:=public.ils_admin_review_gst_work(v_assignment,'approved_pending_balance','Reviewed; hold final delivery for balance payment');
  IF v_result->>'status'<>'approved_pending_balance' THEN
    RAISE EXCEPTION 'ADMIN_BALANCE_HOLD_FAILED';
  END IF;

  BEGIN
    PERFORM public.ils_admin_review_gst_work(v_assignment,'completed','Should be blocked until balance is paid');
    RAISE EXCEPTION 'EXPECTED_BALANCE_PAYMENT_GATE';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_error=MESSAGE_TEXT;
    IF v_error<>'GST_WORK_BALANCE_PAYMENT_REQUIRED' THEN RAISE; END IF;
  END;

  -- Balance order creation is Admin-only and idempotent.
  v_result:=public.ils_admin_create_gst_balance_order(v_assignment);
  IF (v_result->>'amount')::numeric<>700
     OR v_result->>'status'<>'pending'
     OR v_result->>'order_number' NOT LIKE 'ILS-GST-BAL-%'
  THEN RAISE EXCEPTION 'GST_BALANCE_ORDER_CREATION_FAILED'; END IF;
  v_result:=public.ils_admin_create_gst_balance_order(v_assignment);
  IF (v_result->>'reused')::boolean IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'GST_BALANCE_ORDER_NOT_IDEMPOTENT';
  END IF;

  -- Admin can read the private note row; the professional RLS check above saw zero rows.
  SELECT count(*) INTO v_count FROM public.ils_gst_work_assignment_admin_notes;
  IF v_count<>1 THEN RAISE EXCEPTION 'GST_WORK_ADMIN_NOTES_ADMIN_READ_FAILED'; END IF;

END
$gst_queue$;

RESET ROLE;

-- Simulate the customer paying the generated ₹700 balance order through the
-- existing UPI proof-verification ledger. The payment event recalculates CRM
-- status and the assignment's outstanding balance.
DO $balance_payment$
DECLARE
  v_order_id uuid;
  v_payment_id uuid;
  v_assignment_id uuid;
BEGIN
  SELECT id INTO v_order_id
  FROM public.orders
  WHERE order_number LIKE 'ILS-GST-BAL-%'
    AND service_request_id='10000000-0000-4000-8000-000000000001'
  LIMIT 1;
  IF v_order_id IS NULL THEN RAISE EXCEPTION 'GST_BALANCE_ORDER_MISSING'; END IF;

  SELECT id INTO v_assignment_id
  FROM public.ils_gst_work_assignments
  WHERE service_request_id='10000000-0000-4000-8000-000000000001';
  IF v_assignment_id IS NULL THEN RAISE EXCEPTION 'GST_ASSIGNMENT_MISSING'; END IF;

  UPDATE public.orders SET status='paid' WHERE id=v_order_id;
  INSERT INTO public.payments(order_id,gateway,amount,currency,status)
  VALUES(v_order_id,'upi_manual',700,'INR','paid')
  RETURNING id INTO v_payment_id;
  INSERT INTO public.payment_events(payment_id,event_type)
  VALUES(v_payment_id,'upi_payment_verified');

  IF (SELECT payment_status FROM public.client_requirements WHERE id=1001)<>'Paid' THEN
    RAISE EXCEPTION 'FULL_GST_PAYMENT_DID_NOT_SYNC_TO_CRM';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.ils_gst_work_assignments
    WHERE id=v_assignment_id
      AND balance_paid_amount=700
      AND balance_payment_status='paid'
  ) THEN RAISE EXCEPTION 'GST_BALANCE_NOT_RECONCILED_TO_ASSIGNMENT'; END IF;
END
$balance_payment$;

SET LOCAL ROLE authenticated;
DO $complete$
DECLARE
  v_assignment_id uuid;
  v_result jsonb;
  v_count integer;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
  PERFORM set_config('test.is_admin','true',true);
  SELECT id INTO v_assignment_id
  FROM public.ils_gst_work_assignments
  WHERE service_request_id='10000000-0000-4000-8000-000000000001';
  v_result:=public.ils_admin_review_gst_work(v_assignment_id,'completed','Balance verified; final delivery released');
  IF v_result->>'status'<>'completed' THEN RAISE EXCEPTION 'ADMIN_COMPLETION_AFTER_BALANCE_FAILED'; END IF;

  SELECT count(*) INTO v_count FROM public.ils_gst_work_assignment_events
  WHERE assignment_id=v_assignment_id;
  IF v_count<>6 THEN RAISE EXCEPTION 'GST_WORK_EVENT_AUDIT_INCOMPLETE'; END IF;
  SELECT count(*) INTO v_count FROM public.ils_gst_work_assignment_admin_notes
  WHERE assignment_id=v_assignment_id;
  IF v_count<>1 THEN RAISE EXCEPTION 'GST_WORK_ADMIN_NOTES_MISSING'; END IF;
END
$complete$;
RESET ROLE;
DO $acl$
BEGIN
  IF has_table_privilege('authenticated','public.ils_gst_work_assignments','INSERT')
     OR has_table_privilege('authenticated','public.ils_gst_work_assignments','UPDATE')
     OR has_table_privilege('authenticated','public.ils_gst_work_assignments','DELETE')
  THEN RAISE EXCEPTION 'DIRECT_PROFESSIONAL_WRITE_GRANTS_PRESENT'; END IF;
  IF has_table_privilege('anon','public.ils_gst_work_assignments','SELECT') THEN
    RAISE EXCEPTION 'ANON_CAN_READ_GST_ASSIGNMENTS';
  END IF;
  IF has_function_privilege('anon','public.ils_admin_list_gst_work_candidates(integer)','EXECUTE') THEN
    RAISE EXCEPTION 'ANON_CAN_LIST_GST_WORK_CANDIDATES';
  END IF;
  IF has_table_privilege('authenticated','public.ils_gst_work_assignment_admin_notes','INSERT')
     OR has_table_privilege('authenticated','public.ils_gst_work_assignment_admin_notes','UPDATE')
     OR has_table_privilege('authenticated','public.ils_gst_work_assignment_admin_notes','DELETE')
     OR has_table_privilege('anon','public.ils_gst_work_assignment_admin_notes','SELECT')
  THEN RAISE EXCEPTION 'GST_ADMIN_NOTES_GRANTS_TOO_BROAD'; END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='ils_gst_work_assignments'
      AND column_name IN ('admin_notes','admin_review_notes')
  ) THEN RAISE EXCEPTION 'INTERNAL_ADMIN_NOTES_REMAIN_ON_PROFESSIONAL_ROW'; END IF;
END
$acl$;

\echo PASS: paid GST assignment gate, CRM payment sync, professional isolation, workflow transitions and audit events.
