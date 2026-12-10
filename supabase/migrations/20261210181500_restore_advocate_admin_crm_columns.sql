-- Restore advocate CRM and registration columns missing from the TEST schema.
-- These columns already exist in Production; this additive migration is safe there too.
-- Keep them nullable to preserve legacy rows and avoid changing registration behavior.

ALTER TABLE public.advocate_registrations
  ADD COLUMN IF NOT EXISTS admin_notes text;

ALTER TABLE public.advocate_registrations
  ADD COLUMN IF NOT EXISTS profile_photo_path text;

ALTER TABLE public.advocate_registrations
  ADD COLUMN IF NOT EXISTS photo_storage_path text;

ALTER TABLE public.advocate_registrations
  ADD COLUMN IF NOT EXISTS enrollment_year integer;

DO $verify$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='advocate_registrations'
      AND column_name='admin_notes' AND data_type='text'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='advocate_registrations'
      AND column_name='profile_photo_path' AND data_type='text'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='advocate_registrations'
      AND column_name='photo_storage_path' AND data_type='text'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='advocate_registrations'
      AND column_name='enrollment_year' AND data_type='integer'
  ) THEN
    RAISE EXCEPTION 'Advocate CRM compatibility columns are incomplete';
  END IF;
END
$verify$;
