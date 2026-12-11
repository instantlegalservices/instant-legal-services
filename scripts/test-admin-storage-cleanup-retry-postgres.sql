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
