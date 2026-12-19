-- Reconcile advocate registration schema with the existing register-advocate Edge Function.
-- Additive and idempotent: Production installations that already have these columns are unchanged.
-- Intentionally does not alter RLS, grants, policies, indexes, or ils_professional_member_context().

DO $preflight$
BEGIN
  IF to_regclass('public.advocate_registrations') IS NULL THEN
    RAISE EXCEPTION 'Required table public.advocate_registrations is missing';
  END IF;
END
$preflight$;

ALTER TABLE public.advocate_registrations
  ADD COLUMN IF NOT EXISTS undertaking_signed_name text;

ALTER TABLE public.advocate_registrations
  ADD COLUMN IF NOT EXISTS undertaking_signed_at timestamptz;

DO $verify$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'advocate_registrations'
      AND column_name = 'undertaking_signed_name'
      AND data_type = 'text'
  ) THEN
    RAISE EXCEPTION 'advocate_registrations.undertaking_signed_name is missing or has an unexpected type';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'advocate_registrations'
      AND column_name = 'undertaking_signed_at'
      AND data_type = 'timestamp with time zone'
  ) THEN
    RAISE EXCEPTION 'advocate_registrations.undertaking_signed_at is missing or has an unexpected type';
  END IF;
END
$verify$;
