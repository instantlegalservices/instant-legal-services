-- Disposable PostgreSQL 16 integration fixture for PR #341.
-- Synthetic schema/data only; this file is run inside a per-job GitHub Actions container.
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END
$roles$;

CREATE TABLE public.ils_admin_users(user_id uuid PRIMARY KEY);
CREATE TABLE public.ils_admin_deletion_audit(
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  actor_user_id uuid,
  summary jsonb
);
CREATE OR REPLACE FUNCTION public.ils_is_admin()
RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;

-- Minimal relation stubs let PostgreSQL compile the admin deletion RPC safely.
CREATE TABLE public.advocate_registrations(id bigint PRIMARY KEY, auth_user_id uuid, photo_storage_path text, profile_photo_path text);
CREATE TABLE public.advocate_assignments(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, advocate_id bigint, lead_id bigint, status text);
CREATE TABLE public.professional_join_requests(id bigint PRIMARY KEY, auth_user_id uuid, photo_storage_path text);
CREATE TABLE public.client_requirements(id bigint PRIMARY KEY);
CREATE TABLE public.service_requests(id uuid PRIMARY KEY, client_requirement_id bigint, user_id uuid);
CREATE TABLE public.orders(id uuid PRIMARY KEY, user_id uuid, service_request_id uuid);
CREATE TABLE public.payments(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid);
CREATE TABLE public.ils_upi_submissions(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid);
CREATE TABLE public.ils_gst_work_assignments(
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id uuid,
  service_request_id uuid,
  client_requirement_id bigint REFERENCES public.client_requirements(id) ON DELETE RESTRICT
);
CREATE TABLE public.ils_challan_fee_credits(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, source_order_id uuid, applied_to_order_id uuid, source_service_request_id uuid);
CREATE TABLE public.payment_proofs(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid, screenshot_path text);
CREATE TABLE public.ils_action_assistance_queue(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid, service_request_id uuid);
CREATE TABLE public.entitlements(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid);
CREATE TABLE public.client_matter_documents(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, lead_id bigint, storage_path text);
CREATE TABLE public.customer_profiles(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, client_requirement_id bigint);

\i supabase/migrations/20261211130000_add_admin_storage_cleanup_retry_queue.sql

DO $queue_tests$
DECLARE
  v_id uuid;
  v_count integer;
  v_attempts integer;
  v_status text;
BEGIN
  -- First enqueue creates one pending row.
  v_count := public.ils_enqueue_storage_cleanup(
    '[{"bucket":"payment-proofs","path":"synthetic/order-1/proof.png"}]'::jsonb,
    'order','synthetic-order-1',NULL
  );
  IF v_count <> 1 THEN RAISE EXCEPTION 'first enqueue count mismatch: %',v_count; END IF;

  -- Duplicate active enqueue reuses the active row instead of duplicating it.
  PERFORM public.ils_enqueue_storage_cleanup(
    '[{"bucket":"payment-proofs","path":"synthetic/order-1/proof.png"}]'::jsonb,
    'order','synthetic-order-1',NULL
  );
  IF (SELECT count(*) FROM public.ils_storage_cleanup_queue) <> 1 THEN
    RAISE EXCEPTION 'duplicate active path created more than one row';
  END IF;

  -- A needs_review path must never be silently reset to pending by a duplicate enqueue.
  UPDATE public.ils_storage_cleanup_queue
    SET status='needs_review', attempts=8
    WHERE object_path='synthetic/order-1/proof.png';
  v_count := public.ils_enqueue_storage_cleanup(
    '[{"bucket":"payment-proofs","path":"synthetic/order-1/proof.png"}]'::jsonb,
    'order','synthetic-order-retry',NULL
  );
  IF v_count <> 0
     OR (SELECT status FROM public.ils_storage_cleanup_queue WHERE object_path='synthetic/order-1/proof.png') <> 'needs_review'
     OR (SELECT attempts FROM public.ils_storage_cleanup_queue WHERE object_path='synthetic/order-1/proof.png') <> 8 THEN
    RAISE EXCEPTION 'needs_review path was automatically requeued or reset';
  END IF;
  UPDATE public.ils_storage_cleanup_queue
    SET status='pending', attempts=0
    WHERE object_path='synthetic/order-1/proof.png';

  -- Claim increments attempts; stale processing lease can be reclaimed.
  SELECT id,attempts INTO v_id,v_attempts
  FROM public.ils_claim_storage_cleanup(1);
  IF v_id IS NULL OR v_attempts <> 1 THEN RAISE EXCEPTION 'initial claim failed'; END IF;
  UPDATE public.ils_storage_cleanup_queue
    SET claimed_at=now()-interval '11 minutes'
    WHERE id=v_id;
  SELECT attempts INTO v_attempts FROM public.ils_claim_storage_cleanup(1);
  IF v_attempts <> 2 THEN RAISE EXCEPTION 'stale lease was not recovered'; END IF;

  -- Completed history is immutable; reusing the same object key creates a new lifecycle row.
  UPDATE public.ils_storage_cleanup_queue
    SET status='completed',completed_at=now(),claimed_at=NULL
    WHERE id=v_id;
  PERFORM public.ils_enqueue_storage_cleanup(
    '[{"bucket":"payment-proofs","path":"synthetic/order-1/proof.png"}]'::jsonb,
    'order','synthetic-order-2',NULL
  );
  SELECT count(*) INTO v_count FROM public.ils_storage_cleanup_queue
    WHERE bucket_id='payment-proofs' AND object_path='synthetic/order-1/proof.png';
  IF v_count <> 2 THEN RAISE EXCEPTION 'completed path reuse did not create a second lifecycle row'; END IF;
  IF (SELECT count(*) FROM public.ils_storage_cleanup_queue WHERE status='completed') <> 1
     OR (SELECT count(*) FROM public.ils_storage_cleanup_queue WHERE status='pending') <> 1 THEN
    RAISE EXCEPTION 'completed history or new pending lifecycle was mutated incorrectly';
  END IF;

  -- Invalid bucket/path is rejected.
  BEGIN
    PERFORM public.ils_enqueue_storage_cleanup(
      '[{"bucket":"not-allowlisted","path":"synthetic/file"}]'::jsonb,
      'order','synthetic-invalid',NULL
    );
    RAISE EXCEPTION 'invalid bucket was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'invalid bucket was accepted' THEN RAISE; END IF;
    IF SQLERRM <> 'Invalid storage cleanup item' THEN RAISE; END IF;
  END;
END
$queue_tests$;


-- Exercise all four real Admin deletion branches with synthetic-only records.
DO $admin_delete_e2e$
DECLARE
  v_actor uuid := '10000000-0000-4000-8000-000000000001';
  v_order uuid := '40000000-0000-4000-8000-000000000001';
  v_request uuid := '30000000-0000-4000-8000-000000000001';
  v_preserved_request uuid := '30000000-0000-4000-8000-000000000002';
  v_preserved_order uuid := '40000000-0000-4000-8000-000000000002';
  v_result jsonb;
  v_count integer;
BEGIN
  INSERT INTO public.ils_admin_users(user_id) VALUES(v_actor);
  INSERT INTO public.advocate_registrations(id,auth_user_id,photo_storage_path)
    VALUES(101,v_actor,'synthetic/advocate/photo.png');
  INSERT INTO public.professional_join_requests(id,auth_user_id,photo_storage_path)
    VALUES(201,v_actor,'synthetic/professional/photo.png');
  INSERT INTO public.client_requirements(id) VALUES(301),(302);
  INSERT INTO public.service_requests(id,client_requirement_id,user_id) VALUES(v_preserved_request,301,v_actor);
  INSERT INTO public.orders(id,user_id,service_request_id) VALUES(v_preserved_order,v_actor,v_preserved_request);
  INSERT INTO public.payments(order_id) VALUES(v_preserved_order);
  INSERT INTO public.ils_upi_submissions(order_id) VALUES(v_preserved_order);
  INSERT INTO public.ils_gst_work_assignments(order_id,service_request_id,client_requirement_id) VALUES(v_preserved_order,v_preserved_request,301);
  INSERT INTO public.ils_challan_fee_credits(source_order_id,source_service_request_id) VALUES(v_preserved_order,v_preserved_request);
  INSERT INTO public.service_requests(id,client_requirement_id,user_id)
    VALUES(v_request,302,v_actor);
  INSERT INTO public.orders(id,user_id,service_request_id)
    VALUES(v_order,v_actor,v_request);
  INSERT INTO public.payment_proofs(order_id,screenshot_path)
    VALUES(v_order,'synthetic/order/payment.png');
  INSERT INTO public.client_matter_documents(lead_id,storage_path)
    VALUES(302,'synthetic/client/document.pdf');

  v_result := public.ils_admin_delete_data('advocate','101',v_actor);
  IF coalesce((v_result->>'ok')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'advocate deletion branch failed';
  END IF;
  v_result := public.ils_admin_delete_data('professional','201',v_actor);
  IF coalesce((v_result->>'ok')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'professional deletion branch failed';
  END IF;
  v_result := public.ils_admin_delete_data('order',v_order::text,v_actor);
  IF coalesce((v_result->>'ok')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'order deletion branch failed';
  END IF;
  -- A financial order cannot be directly deleted; the transaction must remain untouched.
  BEGIN
    PERFORM public.ils_admin_delete_data('order',v_preserved_order::text,v_actor);
    RAISE EXCEPTION 'financial order deletion was unexpectedly allowed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'financial order deletion was unexpectedly allowed' THEN RAISE; END IF;
    IF SQLERRM <> 'Order has financial or compliance records; archive or reconcile it instead of deleting' THEN RAISE; END IF;
  END;
  -- GST-linked matters must fail closed without deleting the matter or its history.
  BEGIN
    PERFORM public.ils_admin_delete_data('client','301',v_actor);
    RAISE EXCEPTION 'GST-linked client matter deletion was unexpectedly allowed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'GST-linked client matter deletion was unexpectedly allowed' THEN RAISE; END IF;
    IF SQLERRM <> 'Client matter has GST work history; archive or reconcile it instead of deleting' THEN RAISE; END IF;
  END;
  -- A matter without GST work can still be deleted; linked financial/service history survives.
  v_result := public.ils_admin_delete_data('client','302',v_actor);
  IF coalesce((v_result->>'ok')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'client deletion branch failed for matter without GST history';
  END IF;

  SELECT count(*) INTO v_count FROM public.ils_storage_cleanup_queue
  WHERE object_path IN (
    'synthetic/advocate/photo.png',
    'synthetic/professional/photo.png',
    'synthetic/order/payment.png',
    'synthetic/client/document.pdf'
  );
  IF v_count <> 4 THEN RAISE EXCEPTION 'expected four branch-enqueued objects, found %',v_count; END IF;
  IF EXISTS (SELECT 1 FROM public.advocate_registrations WHERE id=101)
     OR EXISTS (SELECT 1 FROM public.professional_join_requests WHERE id=201)
     OR EXISTS (SELECT 1 FROM public.orders WHERE id=v_order)
     OR EXISTS (SELECT 1 FROM public.client_requirements WHERE id=302) THEN
    RAISE EXCEPTION 'one or more synthetic deletion targets survived';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.client_requirements WHERE id=301)
     OR NOT EXISTS (SELECT 1 FROM public.ils_gst_work_assignments WHERE client_requirement_id=301)
     OR NOT EXISTS (SELECT 1 FROM public.orders WHERE id=v_preserved_order)
     OR NOT EXISTS (SELECT 1 FROM public.service_requests WHERE id=v_preserved_request)
     OR NOT EXISTS (SELECT 1 FROM public.payments WHERE order_id=v_preserved_order)
     OR NOT EXISTS (SELECT 1 FROM public.ils_upi_submissions WHERE order_id=v_preserved_order)
     OR NOT EXISTS (SELECT 1 FROM public.ils_gst_work_assignments WHERE order_id=v_preserved_order)
     OR NOT EXISTS (SELECT 1 FROM public.ils_challan_fee_credits WHERE source_order_id=v_preserved_order) THEN
    RAISE EXCEPTION 'client deletion removed linked financial or compliance history';
  END IF;
END
$admin_delete_e2e$;

-- A failed enclosing transaction must roll back its queue insert.
BEGIN;
SELECT public.ils_enqueue_storage_cleanup(
  '[{"bucket":"client-matter-documents","path":"synthetic/rollback/document.pdf"}]'::jsonb,
  'client','synthetic-rollback',NULL
);
ROLLBACK;
DO $rollback_assert$
BEGIN
  IF EXISTS (SELECT 1 FROM public.ils_storage_cleanup_queue WHERE object_path='synthetic/rollback/document.pdf') THEN
    RAISE EXCEPTION 'queue row survived rollback';
  END IF;
  IF has_function_privilege('anon','public.ils_enqueue_storage_cleanup(jsonb,text,text,uuid)','EXECUTE')
     OR has_function_privilege('authenticated','public.ils_enqueue_storage_cleanup(jsonb,text,text,uuid)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.ils_enqueue_storage_cleanup(jsonb,text,text,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'enqueue RPC grants are not service-role-only';
  END IF;
  IF has_function_privilege('anon','public.ils_claim_storage_cleanup(integer)','EXECUTE')
     OR has_function_privilege('authenticated','public.ils_claim_storage_cleanup(integer)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.ils_claim_storage_cleanup(integer)','EXECUTE') THEN
    RAISE EXCEPTION 'claim RPC grants are not service-role-only';
  END IF;
END
$rollback_assert$;

\echo PASS: PR #341 migration executes on disposable PostgreSQL; queue idempotency, path reuse, lease recovery, allowlist, rollback and RPC grants verified.
