-- Restore the TEST-observed customer matter workspace RPC as a canonical,
-- version-controlled migration, with fail-closed advocate eligibility.
-- This migration is intentionally isolated from package PR #477.
CREATE OR REPLACE FUNCTION public.ils_customer_portal_matter_workspace()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_profile public.customer_profiles%rowtype;
  v_requirement_ids bigint[];
  v_result jsonb;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING errcode = '42501';
  END IF;

  SELECT *
    INTO v_profile
    FROM public.customer_profiles
   WHERE user_id = v_user
     AND status = 'active'
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ACTIVE_CUSTOMER_PROFILE_REQUIRED' USING errcode = '42501';
  END IF;

  SELECT array_agg(DISTINCT rid)
    INTO v_requirement_ids
    FROM (
      SELECT v_profile.client_requirement_id AS rid
       WHERE v_profile.client_requirement_id IS NOT NULL
      UNION
      SELECT sr.client_requirement_id
        FROM public.service_requests sr
       WHERE sr.user_id = v_user
         AND sr.client_requirement_id IS NOT NULL
    ) owned;

  IF coalesce(cardinality(v_requirement_ids), 0) = 0 THEN
    RETURN jsonb_build_object(
      'requirements', '[]'::jsonb,
      'assigned_advocates', '[]'::jsonb,
      'work_updates', '[]'::jsonb,
      'shared_documents', '[]'::jsonb
    );
  END IF;

  SELECT jsonb_build_object(
    'requirements',
    coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', cr.id,
          'matter', cr.legal_matter,
          'description', cr.brief_requirement,
          'status', cr.status,
          'created_at', cr.created_at,
          'next_follow_up', cr.follow_up_date,
          'district_city', cr.district_city,
          'state', cr.state
        )
        ORDER BY cr.created_at DESC
      )
      FROM public.client_requirements cr
      WHERE cr.id = ANY(v_requirement_ids)
    ), '[]'::jsonb),

    'assigned_advocates',
    coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'requirement_id', aa.lead_id,
          'assignment_status', aa.status,
          'assigned_at', aa.assigned_at,
          'name', ar.advocate_name,
          'practice_area', ar.primary_practice_area,
          'practice_state', ar.practice_state,
          'district_court', ar.district_court,
          'years_of_practice', ar.years_of_practice,
          'photo_url', coalesce(ar.profile_photo_url, ar.photo_url),
          'contact_visible',
            (aa.client_can_see_contact IS TRUE AND cr.release_advocate_contact IS TRUE),
          'mobile',
            CASE
              WHEN aa.client_can_see_contact IS TRUE AND cr.release_advocate_contact IS TRUE
              THEN ar.mobile
              ELSE NULL
            END,
          'email',
            CASE
              WHEN aa.client_can_see_contact IS TRUE AND cr.release_advocate_contact IS TRUE
              THEN ar.email
              ELSE NULL
            END
        )
        ORDER BY aa.assigned_at DESC
      )
      FROM public.advocate_assignments aa
      JOIN public.client_requirements cr ON cr.id = aa.lead_id
      JOIN public.advocate_registrations ar ON ar.id = aa.advocate_id
      WHERE aa.lead_id = ANY(v_requirement_ids)
        AND aa.ended_at IS NULL
        AND aa.status IN ('Assigned', 'Active')
        AND lower(coalesce(ar.status, '')) = 'approved'
        AND lower(coalesce(ar.verification_status, '')) = 'approved'
    ), '[]'::jsonb),

    'work_updates',
    coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'requirement_id', wp.lead_id,
          'status', wp.status,
          'title', wp.title,
          'work_note', wp.work_note,
          'previous_fixed_date', wp.previous_fixed_date,
          'next_fixed_date', wp.next_fixed_date,
          'work_done_on', wp.work_done_on,
          'updated_by_name', wp.updated_by_name,
          'created_at', wp.created_at,
          'updated_at', wp.updated_at
        )
        ORDER BY coalesce(wp.updated_at, wp.created_at) DESC
      )
      FROM public.client_work_progress wp
      WHERE wp.lead_id = ANY(v_requirement_ids)
        AND wp.client_visible IS TRUE
    ), '[]'::jsonb),

    'shared_documents',
    coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', d.id,
          'requirement_id', d.lead_id,
          'file_name', d.file_name,
          'mime_type', d.mime_type,
          'file_size', d.file_size,
          'uploaded_by_role', d.uploaded_by_role,
          'uploaded_by_name', d.uploaded_by_name,
          'created_at', d.created_at
        )
        ORDER BY d.created_at DESC
      )
      FROM public.client_matter_documents d
      WHERE d.lead_id = ANY(v_requirement_ids)
        AND d.client_visible IS TRUE
    ), '[]'::jsonb)
  )
  INTO v_result;

  RETURN v_result;
END;
$function$;

-- CREATE OR REPLACE preserves the existing function ACL. Reassert the
-- observed least-privilege boundary explicitly for reproducible deployments.
REVOKE ALL ON FUNCTION public.ils_customer_portal_matter_workspace() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ils_customer_portal_matter_workspace() FROM anon;
GRANT EXECUTE ON FUNCTION public.ils_customer_portal_matter_workspace() TO authenticated, service_role;
