-- Correct the lifecycle audit event name for the accepted -> in_progress transition.
-- The persisted status remains in_progress; the audit event is 'started'.
CREATE OR REPLACE FUNCTION public.ils_gst_professional_update_work(
  p_assignment_id uuid,
  p_action text,
  p_note text DEFAULT NULL,
  p_submission_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_assignment public.ils_gst_work_assignments%ROWTYPE;
  v_action text := lower(trim(coalesce(p_action,'')));
  v_next_status text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF p_assignment_id IS NULL THEN RAISE EXCEPTION 'GST_WORK_ASSIGNMENT_REQUIRED'; END IF;
  IF p_note IS NOT NULL AND char_length(p_note) > 2000 THEN
    RAISE EXCEPTION 'GST_WORK_INVALID_NOTE';
  END IF;

  SELECT * INTO v_assignment
  FROM public.ils_gst_work_assignments
  WHERE id = p_assignment_id
    AND professional_user_id = v_user
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GST_WORK_ASSIGNMENT_NOT_FOUND'; END IF;
  IF NOT ils_private.is_verified_gst_professional(
    v_assignment.professional_application_id,v_user
  ) THEN
    RAISE EXCEPTION 'GST_WORK_PROFESSIONAL_NOT_VERIFIED';
  END IF;

  IF v_action='accept' AND v_assignment.status='assigned' THEN
    v_next_status := 'accepted';
  ELSIF v_action='decline' AND v_assignment.status='assigned' THEN
    v_next_status := 'declined';
  ELSIF v_action='start' AND v_assignment.status='accepted' THEN
    v_next_status := 'in_progress';
  ELSIF v_action='submit' AND v_assignment.status='in_progress' THEN
    IF nullif(trim(coalesce(p_submission_reference,'')),'') IS NULL
       OR char_length(p_submission_reference)>500 THEN
      RAISE EXCEPTION 'GST_WORK_SUBMISSION_REFERENCE_REQUIRED';
    END IF;
    v_next_status := 'submitted';
  ELSE
    RAISE EXCEPTION 'GST_WORK_INVALID_TRANSITION';
  END IF;

  UPDATE public.ils_gst_work_assignments
  SET status=v_next_status,
      accepted_at=CASE WHEN v_next_status='accepted' THEN now() ELSE accepted_at END,
      declined_at=CASE WHEN v_next_status='declined' THEN now() ELSE declined_at END,
      started_at=CASE WHEN v_next_status='in_progress' THEN now() ELSE started_at END,
      submitted_at=CASE WHEN v_next_status='submitted' THEN now() ELSE submitted_at END,
      submission_reference=CASE WHEN v_next_status='submitted' THEN trim(p_submission_reference) ELSE submission_reference END,
      professional_notes=coalesce(nullif(trim(p_note),''),professional_notes),
      updated_at=now()
  WHERE id=v_assignment.id;

  INSERT INTO public.ils_gst_work_assignment_events(
    assignment_id,actor_user_id,actor_role,event_type,from_status,to_status
  )
  VALUES(v_assignment.id,v_user,'professional',CASE WHEN v_next_status='in_progress' THEN 'started' ELSE v_next_status END,v_assignment.status,v_next_status);

  RETURN jsonb_build_object('ok',true,'assignment_id',v_assignment.id,'status',v_next_status);
END;
$$;


REVOKE ALL ON FUNCTION public.ils_gst_professional_update_work(uuid,text,text,text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ils_gst_professional_update_work(uuid,text,text,text)
  TO authenticated;
