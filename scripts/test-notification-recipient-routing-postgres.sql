-- Disposable PostgreSQL 16 contract test for TEST-only recipient routing guard.
-- Run in a fresh database; no ILS or Production data is used.

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY);
CREATE OR REPLACE FUNCTION auth.role()
RETURNS text LANGUAGE sql STABLE
AS $$ SELECT current_setting('request.jwt.claim.role', true) $$;

CREATE TABLE public.ils_notification_trigger_events (
  id uuid PRIMARY KEY,
  trigger_code text NOT NULL,
  source_ref text,
  customer_ref text,
  event_payload jsonb NOT NULL,
  idempotency_key text,
  processed boolean NOT NULL DEFAULT false,
  notification_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE TABLE public.ils_notification_trigger_rules (
  trigger_code text PRIMARY KEY,
  source_event text NOT NULL,
  notification_event_code text NOT NULL,
  priority_score integer NOT NULL,
  channel text NOT NULL,
  requires_user_context boolean NOT NULL DEFAULT true,
  enabled boolean NOT NULL DEFAULT true,
  description text
);
CREATE TABLE public.ils_notification_templates (
  template_code text PRIMARY KEY,
  event_code text NOT NULL,
  language_code text NOT NULL,
  channel text NOT NULL,
  title text NOT NULL,
  message_template text NOT NULL,
  sensitive_data_policy text NOT NULL DEFAULT 'FILTER',
  active boolean NOT NULL DEFAULT true,
  priority integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.ils_customer_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_code text,
  event_code text NOT NULL,
  channel text NOT NULL,
  recipient_ref text,
  title text,
  message_text text,
  delivery_status text NOT NULL,
  sensitive_data_filtered boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz
);
CREATE TABLE public.ils_notification_customer_projection (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  source_event_code text NOT NULL,
  notification_event_code text NOT NULL,
  channel text NOT NULL,
  status text NOT NULL,
  safe_title text,
  safe_message text,
  dedupe_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz,
  UNIQUE(user_id,dedupe_key)
);
CREATE TABLE public.ils_notification_rendered_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid,
  language_code text NOT NULL,
  original_template_code text,
  rendered_title text NOT NULL,
  rendered_message text NOT NULL,
  personalization_version text NOT NULL,
  meaning_preserved boolean NOT NULL,
  sensitive_data_filtered boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.ils_notification_dispatch_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL,
  priority_class text NOT NULL,
  priority_score integer NOT NULL,
  scheduled_for timestamptz NOT NULL,
  dedupe_key text,
  status text NOT NULL,
  attempts integer NOT NULL,
  last_attempt_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.ils_notification_delivery_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL,
  queue_id uuid,
  attempt_no integer NOT NULL,
  channel text NOT NULL,
  provider text,
  provider_message_ref text,
  result text NOT NULL,
  attempted_at timestamptz NOT NULL,
  next_retry_at timestamptz
);
CREATE TABLE public.ils_associate_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  notification_type text NOT NULL,
  title text NOT NULL,
  short_message text NOT NULL,
  priority text NOT NULL,
  action_code text,
  action_reference uuid,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO auth.users(id) VALUES
 ('11111111-1111-4111-8111-111111111111'),
 ('22222222-2222-4222-8222-222222222222'),
 ('33333333-3333-4333-8333-333333333333');
INSERT INTO public.ils_notification_trigger_rules
 (trigger_code,source_event,notification_event_code,priority_score,channel)
VALUES ('TRG445_ASSISTANCE','ASSISTANCE_UPDATE','ASSISTANCE_UPDATE',35,'IN_APP');
INSERT INTO public.ils_notification_templates
 (template_code,event_code,language_code,channel,title,message_template,sensitive_data_policy,active,priority)
VALUES ('TEST_ASSISTANCE','ASSISTANCE_UPDATE','en-IN','IN_APP','ILS update','A safe status update.','FILTER',true,1);

\i supabase/test-only/20261216000000_hold_professional_notification_until_feed.sql

-- Professional events must be held before any customer or associate projection,
-- generic notification, rendered message, queue, or delivery-attempt row is created.
INSERT INTO public.ils_notification_trigger_events
 (id,trigger_code,customer_ref,event_payload)
VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','TRG445_ASSISTANCE',
  '11111111-1111-4111-8111-111111111111',
  '{"recipient_user_id":"11111111-1111-4111-8111-111111111111","recipient_type":"PROFESSIONAL"}');
DO $professional_hold$
DECLARE v_result jsonb;
BEGIN
  v_result := public.ils_notification_process_event_v1('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  IF v_result->>'status' <> 'HOLD'
     OR v_result->>'reason_code' <> 'PROFESSIONAL_FEED_NOT_CONFIGURED' THEN
    RAISE EXCEPTION 'Professional event was not safely held: %',v_result;
  END IF;
  IF (SELECT processed FROM public.ils_notification_trigger_events WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') THEN
    RAISE EXCEPTION 'Professional event was incorrectly marked processed';
  END IF;
  IF (SELECT event_payload->>'_notification_hold_reason' FROM public.ils_notification_trigger_events WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
     <> 'PROFESSIONAL_FEED_NOT_CONFIGURED' THEN
    RAISE EXCEPTION 'Professional hold reason was not persisted';
  END IF;
  IF EXISTS (SELECT 1 FROM public.ils_notification_customer_projection)
     OR EXISTS (SELECT 1 FROM public.ils_customer_notifications)
     OR EXISTS (SELECT 1 FROM public.ils_notification_rendered_messages)
     OR EXISTS (SELECT 1 FROM public.ils_notification_dispatch_queue)
     OR EXISTS (SELECT 1 FROM public.ils_notification_delivery_attempts)
     OR EXISTS (SELECT 1 FROM public.ils_associate_notifications) THEN
    RAISE EXCEPTION 'Professional event created an unauthorized notification side effect';
  END IF;
  v_result := public.ils_notification_process_event_v1('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  IF v_result->>'reason_code' <> 'PROFESSIONAL_FEED_NOT_CONFIGURED' THEN
    RAISE EXCEPTION 'Held professional event was not idempotently held on retry: %',v_result;
  END IF;
END;
$professional_hold$;

-- Customer events retain the existing customer delivery path.
INSERT INTO public.ils_notification_trigger_events
 (id,trigger_code,customer_ref,event_payload)
VALUES
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','TRG445_ASSISTANCE',
  '22222222-2222-4222-8222-222222222222',
  '{"recipient_user_id":"22222222-2222-4222-8222-222222222222","recipient_type":"CUSTOMER"}');
DO $customer_delivery$
DECLARE v_result jsonb;
BEGIN
  v_result := public.ils_notification_process_event_v1('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  IF v_result->>'status' <> 'DELIVERED_IN_APP' THEN
    RAISE EXCEPTION 'Customer notification path regressed: %',v_result;
  END IF;
  IF (SELECT count(*) FROM public.ils_notification_customer_projection) <> 1 THEN
    RAISE EXCEPTION 'Customer projection must contain exactly one customer row';
  END IF;
END;
$customer_delivery$;

-- Associate events use the Associate feed, never the Customer projection.
INSERT INTO public.ils_notification_trigger_events
 (id,trigger_code,customer_ref,event_payload)
VALUES
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','TRG445_ASSISTANCE',
  '33333333-3333-4333-8333-333333333333',
  '{"recipient_user_id":"33333333-3333-4333-8333-333333333333","recipient_type":"ASSOCIATE"}');
DO $associate_delivery$
DECLARE v_result jsonb;
BEGIN
  v_result := public.ils_notification_process_event_v1('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
  IF v_result->>'status' <> 'DELIVERED_IN_APP' THEN
    RAISE EXCEPTION 'Associate in-app path regressed: %',v_result;
  END IF;
  IF (SELECT count(*) FROM public.ils_notification_customer_projection) <> 1 THEN
    RAISE EXCEPTION 'Associate event leaked into customer projection';
  END IF;
  IF (SELECT count(*) FROM public.ils_associate_notifications) <> 1 THEN
    RAISE EXCEPTION 'Associate event did not create exactly one Associate feed item';
  END IF;
  IF (SELECT count(*) FROM public.ils_customer_notifications) <> 2
     OR (SELECT count(*) FROM public.ils_notification_dispatch_queue) <> 2
     OR (SELECT count(*) FROM public.ils_notification_delivery_attempts) <> 2 THEN
    RAISE EXCEPTION 'Customer or Associate in-app delivery ledger regressed';
  END IF;
END;
$associate_delivery$;

DO $privileges$
BEGIN
  IF has_function_privilege('anon','public.ils_notification_process_event_v1(uuid)','EXECUTE')
     OR has_function_privilege('authenticated','public.ils_notification_process_event_v1(uuid)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.ils_notification_process_event_v1(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'Notification processor grants are not service-role-only';
  END IF;
END;
$privileges$;

SELECT 'PASS: professional events held with no delivery side effects; customer path preserved; associate events restricted to Associate feed.' AS result;
