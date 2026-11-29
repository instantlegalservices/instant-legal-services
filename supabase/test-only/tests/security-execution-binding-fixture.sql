-- Disposable PostgreSQL fixture for TEST-only Security Execution binding regression.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.ils_professional_assignment_security_review_queue (
  id uuid PRIMARY KEY,
  decision text NOT NULL,
  severity text,
  source_failure_code text,
  review_status text NOT NULL,
  required_approval_level text
);
CREATE TABLE public.ils_professional_assignment_security_review_approval_log (
  id uuid PRIMARY KEY,
  queue_id uuid NOT NULL,
  reviewer_id uuid,
  approval_decision text NOT NULL CHECK (approval_decision IN ('APPROVE','REJECT')),
  approved_action text,
  approval_reason text
);
CREATE TABLE public.ils_professional_security_reviewer_authorizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  reviewer_role text NOT NULL,
  authorization_status text NOT NULL CHECK (authorization_status IN ('PENDING','ACTIVE','SUSPENDED','REVOKED')),
  identity_verified boolean NOT NULL DEFAULT false,
  security_training_verified boolean NOT NULL DEFAULT false,
  valid_from timestamptz,
  valid_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.ils_professional_assignment_mutation_alert_escalation_rules (
  decision text NOT NULL,
  action_code text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  destructive_action_allowed boolean NOT NULL DEFAULT false
);
INSERT INTO public.ils_professional_assignment_mutation_alert_escalation_rules
  (decision, action_code, active, destructive_action_allowed)
VALUES ('REVIEW','CREATE_SECURITY_REVIEW',true,false);
CREATE TABLE public.ils_professional_security_approval_execution_bindings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id uuid NOT NULL UNIQUE,
  approval_log_id uuid NOT NULL UNIQUE,
  approved_action text NOT NULL,
  execution_status text NOT NULL CHECK (execution_status IN ('PENDING','READY','EXECUTED','BLOCKED','CANCELLED')),
  bound_at timestamptz NOT NULL,
  expires_at timestamptz,
  execution_nonce text NOT NULL UNIQUE,
  approval_snapshot_hash text NOT NULL,
  executed_at timestamptz
);
CREATE OR REPLACE FUNCTION public.ils_professional_security_reviewer_is_authorized(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.ils_professional_security_reviewer_authorizations r
    WHERE r.user_id=p_user_id
      AND r.authorization_status='ACTIVE'
      AND r.reviewer_role IN ('SECURITY_REVIEWER','SECURITY_ADMIN')
      AND r.identity_verified=true
      AND r.security_training_verified=true
      AND (r.valid_from IS NULL OR r.valid_from<=now())
      AND (r.valid_until IS NULL OR r.valid_until>=now())
  );
$$;
