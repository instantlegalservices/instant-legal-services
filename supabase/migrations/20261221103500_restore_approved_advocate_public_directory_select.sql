-- Restore the missing public SELECT policy for the existing approved Advocate directory.
-- Keep the same approved + explicitly opted-in boundary used by the existing directory.
DROP POLICY IF EXISTS ils_public_directory_select_approved
  ON public.advocate_registrations;

CREATE POLICY ils_public_directory_select_approved
  ON public.advocate_registrations
  FOR SELECT
  TO anon, authenticated
  USING (
    COALESCE(public_profile, false) = true
    AND lower(
      COALESCE(
        NULLIF(trim(verification_status), ''),
        NULLIF(trim(status), ''),
        ''
      )
    ) = 'approved'
  );
