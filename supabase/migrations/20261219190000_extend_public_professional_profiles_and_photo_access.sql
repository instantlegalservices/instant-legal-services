-- Extend the existing public advocate directory to verified CA, CS, HR and GST Practitioner profiles.
-- Pending/unverified records remain private. Photos remain in the existing private advocate-photo-pending bucket.

CREATE OR REPLACE FUNCTION public.ils_guard_professional_public_profile()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF NEW.professional_type NOT IN ('ca','cs','hr','gst_practitioner') THEN
    NEW.public_profile := false;
  ELSIF lower(coalesce(NEW.status,'pending')) <> 'approved'
     OR lower(coalesce(NEW.verification_status,'pending')) <> 'approved' THEN
    NEW.public_profile := false;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_ils_guard_professional_public_profile
  ON public.professional_join_requests;
CREATE TRIGGER trg_ils_guard_professional_public_profile
BEFORE INSERT OR UPDATE OF professional_type,status,verification_status,public_profile
ON public.professional_join_requests
FOR EACH ROW
EXECUTE FUNCTION public.ils_guard_professional_public_profile();

UPDATE public.professional_join_requests
SET public_profile = false
WHERE professional_type NOT IN ('ca','cs','hr','gst_practitioner')
   OR lower(coalesce(status,'pending')) <> 'approved'
   OR lower(coalesce(verification_status,'pending')) <> 'approved';

DROP POLICY IF EXISTS ils_public_directory_select_approved
  ON public.professional_join_requests;
CREATE POLICY ils_public_directory_select_approved
  ON public.professional_join_requests
  FOR SELECT TO anon, authenticated
  USING (
    professional_type IN ('ca','cs','hr','gst_practitioner')
    AND coalesce(public_profile,false) = true
    AND lower(coalesce(nullif(trim(verification_status),''),nullif(trim(status),''),'pending')) = 'approved'
  );

CREATE OR REPLACE VIEW public.ils_public_advocate_directory
WITH (security_invoker = true)
AS
SELECT
  ar.id,
  ar.advocate_name,
  ar.photo_url,
  ar.profile_photo_url,
  ar.enrollment_number,
  ar.state_bar_council,
  ar.practice_state,
  ar.district_court,
  ar.primary_practice_area,
  ar.years_of_practice,
  ar.verification_status,
  ar.status,
  ar.public_profile,
  ar.created_at,
  'advocate'::text AS professional_type,
  NULL::text AS photo_storage_path
FROM public.advocate_registrations ar
WHERE coalesce(ar.public_profile,false) = true
  AND lower(coalesce(nullif(trim(ar.verification_status),''),nullif(trim(ar.status),''),'pending')) = 'approved'
UNION ALL
SELECT
  -pj.id AS id,
  pj.full_name AS advocate_name,
  NULL::text AS photo_url,
  NULL::text AS profile_photo_url,
  pj.membership_number AS enrollment_number,
  CASE
    WHEN pj.professional_type='ca' THEN 'ICAI'::text
    WHEN pj.professional_type='cs' THEN 'ICSI'::text
    WHEN pj.professional_type='gst_practitioner' THEN 'GST Practitioner'::text
    WHEN pj.professional_type='hr' THEN 'HR Professional'::text
    ELSE NULL::text
  END AS state_bar_council,
  pj.state AS practice_state,
  pj.city AS district_court,
  pj.specialization AS primary_practice_area,
  pj.years_of_experience AS years_of_practice,
  pj.verification_status,
  pj.status,
  pj.public_profile,
  pj.created_at,
  pj.professional_type,
  NULL::text AS photo_storage_path
FROM public.professional_join_requests pj
WHERE pj.professional_type IN ('ca','cs','hr','gst_practitioner')
  AND coalesce(pj.public_profile,false) = true
  AND lower(coalesce(nullif(trim(pj.verification_status),''),nullif(trim(pj.status),''),'pending')) = 'approved';

REVOKE SELECT (photo_storage_path) ON public.advocate_registrations FROM anon, authenticated;
REVOKE SELECT (photo_storage_path) ON public.professional_join_requests FROM anon, authenticated;

-- The helper only reveals whether a requested private-bucket object belongs to an approved,
-- explicitly public directory profile. It does not expose private application rows.
CREATE OR REPLACE FUNCTION public.ils_is_public_profile_photo(p_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.advocate_registrations ar
    WHERE ar.photo_storage_path = p_path
      AND coalesce(ar.public_profile,false) = true
      AND lower(coalesce(nullif(trim(ar.verification_status),''),nullif(trim(ar.status),''),'pending')) = 'approved'
  )
  OR EXISTS (
    SELECT 1 FROM public.professional_join_requests pj
    WHERE pj.photo_storage_path = p_path
      AND pj.professional_type IN ('ca','cs','hr','gst_practitioner')
      AND coalesce(pj.public_profile,false) = true
      AND lower(coalesce(nullif(trim(pj.verification_status),''),nullif(trim(pj.status),''),'pending')) = 'approved'
  );
$function$;

REVOKE ALL ON FUNCTION public.ils_is_public_profile_photo(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ils_is_public_profile_photo(text) TO anon, authenticated;

-- Return only approved, opted-in photo paths without granting direct table SELECT.
CREATE OR REPLACE FUNCTION public.ils_public_profile_photo_paths(p_profile_ids bigint[])
RETURNS TABLE(profile_id bigint, photo_storage_path text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
  SELECT ar.id, ar.photo_storage_path
  FROM public.advocate_registrations ar
  WHERE cardinality(coalesce(p_profile_ids, ARRAY[]::bigint[])) <= 100
    AND ar.id = ANY(coalesce(p_profile_ids, ARRAY[]::bigint[]))
    AND coalesce(ar.public_profile,false) = true
    AND lower(coalesce(nullif(trim(ar.verification_status),''),nullif(trim(ar.status),''),'pending')) = 'approved'
    AND nullif(trim(ar.photo_storage_path),'') IS NOT NULL
  UNION ALL
  SELECT -pj.id, pj.photo_storage_path
  FROM public.professional_join_requests pj
  WHERE cardinality(coalesce(p_profile_ids, ARRAY[]::bigint[])) <= 100
    AND -pj.id = ANY(coalesce(p_profile_ids, ARRAY[]::bigint[]))
    AND pj.professional_type IN ('ca','cs','hr','gst_practitioner')
    AND coalesce(pj.public_profile,false) = true
    AND lower(coalesce(nullif(trim(pj.verification_status),''),nullif(trim(pj.status),''),'pending')) = 'approved'
    AND nullif(trim(pj.photo_storage_path),'') IS NOT NULL;
$function$;
REVOKE ALL ON FUNCTION public.ils_public_profile_photo_paths(bigint[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ils_public_profile_photo_paths(bigint[]) TO anon, authenticated;

DROP POLICY IF EXISTS ils_public_approved_profile_photo_read ON storage.objects;
CREATE POLICY ils_public_approved_profile_photo_read
ON storage.objects
FOR SELECT TO anon, authenticated
USING (
  bucket_id = 'advocate-photo-pending'
  AND public.ils_is_public_profile_photo(name)
);

NOTIFY pgrst, 'reload schema';
