-- Require explicit Admin-recorded independent registration verification before
-- a GST Practitioner application can enter Approved status.
-- Additive and isolated: no existing applications are approved or modified.

ALTER TABLE public.professional_join_requests
  ADD COLUMN IF NOT EXISTS registration_verification_reference text,
  ADD COLUMN IF NOT EXISTS registration_verification_notes text,
  ADD COLUMN IF NOT EXISTS registration_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS registration_verified_by uuid;

CREATE OR REPLACE FUNCTION public.ils_guard_gst_practitioner_approval()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  -- A submitted GST Practitioner identity must not be reclassified to bypass this gate.
  IF TG_OP = 'UPDATE'
     AND OLD.professional_type = 'gst_practitioner'
     AND NEW.professional_type IS DISTINCT FROM OLD.professional_type
  THEN
    RAISE EXCEPTION 'GSTP_PROFESSIONAL_TYPE_IMMUTABLE';
  END IF;

  IF NEW.professional_type = 'gst_practitioner'
     AND (
       lower(coalesce(NEW.status, 'pending')) = 'approved'
       OR lower(coalesce(NEW.verification_status, 'pending')) = 'approved'
     )
  THEN
    IF lower(coalesce(NEW.status, 'pending')) <> 'approved'
       OR lower(coalesce(NEW.verification_status, 'pending')) <> 'approved'
    THEN
      RAISE EXCEPTION 'GSTP_APPROVAL_REQUIRES_BOTH_STATUSES_APPROVED';
    END IF;

    IF auth.uid() IS NULL OR NOT public.ils_is_admin() THEN
      RAISE EXCEPTION 'GSTP_APPROVAL_ADMIN_REQUIRED';
    END IF;

    IF NEW.registration_verified_by IS DISTINCT FROM auth.uid()
       OR NEW.registration_verified_at IS NULL
       OR NEW.registration_verified_at > now()
       OR nullif(trim(coalesce(NEW.registration_verification_reference, '')), '') IS NULL
       OR nullif(trim(coalesce(NEW.registration_verification_notes, '')), '') IS NULL
    THEN
      RAISE EXCEPTION 'GSTP_REGISTRATION_VERIFICATION_EVIDENCE_REQUIRED';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ils_guard_gst_practitioner_approval
  ON public.professional_join_requests;

CREATE TRIGGER trg_ils_guard_gst_practitioner_approval
BEFORE INSERT OR UPDATE OF professional_type, status, verification_status,
  registration_verification_reference, registration_verification_notes,
  registration_verified_at, registration_verified_by
ON public.professional_join_requests
FOR EACH ROW
EXECUTE FUNCTION public.ils_guard_gst_practitioner_approval();

COMMENT ON COLUMN public.professional_join_requests.registration_verification_reference
IS 'Admin-entered non-sensitive reference for independent GST Practitioner enrolment verification; never store portal credentials or OTPs.';
COMMENT ON COLUMN public.professional_join_requests.registration_verification_notes
IS 'Admin notes describing the independent GST Practitioner registration verification performed.';
COMMENT ON COLUMN public.professional_join_requests.registration_verified_at
IS 'Timestamp at which an Admin recorded independent GST Practitioner registration verification.';
COMMENT ON COLUMN public.professional_join_requests.registration_verified_by
IS 'Authenticated Admin user who recorded the GST Practitioner registration verification.';

NOTIFY pgrst, 'reload schema';
