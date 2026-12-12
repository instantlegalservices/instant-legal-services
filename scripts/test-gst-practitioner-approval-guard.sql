-- Disposable PostgreSQL 16 contract test for GST Practitioner approval evidence.
CREATE SCHEMA auth;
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

CREATE TABLE public.professional_join_requests (
  id bigint PRIMARY KEY,
  professional_type text NOT NULL,
  full_name text NOT NULL,
  email text NOT NULL,
  mobile text NOT NULL,
  membership_number text,
  certificate_of_practice text,
  status text NOT NULL DEFAULT 'Pending',
  verification_status text NOT NULL DEFAULT 'Pending',
  public_profile boolean NOT NULL DEFAULT false
);

\i supabase/migrations/20261212203000_require_gst_practitioner_verification_evidence.sql

DO $gstp_guard$
DECLARE
  v_error text;
  v_admin uuid := 'a871e397-8d77-49cb-ad66-8c4951286d5d';
  v_non_admin uuid := '00000000-0000-0000-0000-000000000001';
BEGIN
  BEGIN
    PERFORM set_config('request.jwt.claim.sub',v_admin::text,true);
    PERFORM set_config('test.is_admin','true',true);

    INSERT INTO public.professional_join_requests(
      id,professional_type,full_name,email,mobile,status,verification_status,
      membership_number,certificate_of_practice
    ) VALUES(
      900001,'gst_practitioner','Synthetic GSTP','gstp@example.invalid','9000000001',
      'Pending','Pending','SYNTHETIC-ENROLMENT','Claim only'
    );

    BEGIN
      UPDATE public.professional_join_requests
      SET status='Approved',verification_status='Approved'
      WHERE id=900001;
      RAISE EXCEPTION 'EXPECTED_MISSING_EVIDENCE_REJECTION';
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
      IF v_error <> 'GSTP_REGISTRATION_VERIFICATION_EVIDENCE_REQUIRED' THEN RAISE; END IF;
    END;

    BEGIN
      UPDATE public.professional_join_requests
      SET status='Approved',verification_status='Pending',
          registration_verification_reference='REF-1',
          registration_verification_notes='Matched against official record.',
          registration_verified_at=now(),
          registration_verified_by=v_admin
      WHERE id=900001;
      RAISE EXCEPTION 'EXPECTED_STATUS_MISMATCH_REJECTION';
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
      IF v_error <> 'GSTP_APPROVAL_REQUIRES_BOTH_STATUSES_APPROVED' THEN RAISE; END IF;
    END;

    UPDATE public.professional_join_requests
    SET status='Approved',verification_status='Approved',
        registration_verification_reference='OFFICIAL-RESULT-REF-1',
        registration_verification_notes='Synthetic test: official registration record matched to applicant.',
        registration_verified_at=now(),
        registration_verified_by=v_admin
    WHERE id=900001;

    IF NOT EXISTS (
      SELECT 1 FROM public.professional_join_requests
      WHERE id=900001 AND status='Approved' AND verification_status='Approved'
    ) THEN
      RAISE EXCEPTION 'VALID_ADMIN_EVIDENCE_DID_NOT_APPROVE';
    END IF;

    UPDATE public.professional_join_requests
    SET status='Pending',verification_status='Pending'
    WHERE id=900001;

    -- Reclassifying a submitted GST Practitioner must not bypass the evidence gate.
    BEGIN
      UPDATE public.professional_join_requests
      SET professional_type='ca'
      WHERE id=900001;
      RAISE EXCEPTION 'EXPECTED_GSTP_TYPE_RECLASSIFICATION_REJECTION';
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
      IF v_error <> 'GSTP_PROFESSIONAL_TYPE_IMMUTABLE' THEN RAISE; END IF;
    END;

    PERFORM set_config('request.jwt.claim.sub',v_non_admin::text,true);
    PERFORM set_config('test.is_admin','false',true);
    BEGIN
      UPDATE public.professional_join_requests
      SET status='Approved',verification_status='Approved',
          registration_verification_reference='NONADMIN-REF',
          registration_verification_notes='Attempt from non-admin.',
          registration_verified_at=now(),
          registration_verified_by=v_non_admin
      WHERE id=900001;
      RAISE EXCEPTION 'EXPECTED_NON_ADMIN_REJECTION';
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
      IF v_error <> 'GSTP_APPROVAL_ADMIN_REQUIRED' THEN RAISE; END IF;
    END;

    -- Other professional types retain the existing approval behavior.
    INSERT INTO public.professional_join_requests(
      id,professional_type,full_name,email,mobile,status,verification_status
    ) VALUES(
      900002,'ca','Synthetic CA','ca@example.invalid','9000000002','Approved','Approved'
    );

    RAISE EXCEPTION 'ROLLBACK_GSTP_TEST_FIXTURES';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
    IF v_error <> 'ROLLBACK_GSTP_TEST_FIXTURES' THEN RAISE; END IF;
  END;

  IF EXISTS (SELECT 1 FROM public.professional_join_requests WHERE id IN (900001,900002)) THEN
    RAISE EXCEPTION 'GSTP_TEST_FIXTURES_NOT_ROLLED_BACK';
  END IF;
  RAISE NOTICE 'PASS: missing evidence rejected; status mismatch rejected; valid Admin evidence accepted; non-admin rejected; GST Practitioner reclassification rejected; CA approval unchanged; fixtures rolled back.';
END;
$gstp_guard$;

\echo PASS: GST Practitioner approval evidence guard verified on disposable PostgreSQL 16.
