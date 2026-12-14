-- Admin-only audit trail for Government Route Verifier assignments.
-- Existing gov_verifiers identity table is reused; no TEST or Production data is seeded.
CREATE TABLE IF NOT EXISTS public.gov_verifier_assignment_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  verifier_id uuid REFERENCES public.gov_verifiers(id) ON DELETE SET NULL,
  target_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  actor_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('ASSIGNED','STATUS_CHANGED')),
  previous_status text CHECK (previous_status IS NULL OR previous_status IN ('PENDING','ACTIVE','SUSPENDED','RETIRED')),
  new_status text NOT NULL CHECK (new_status IN ('PENDING','ACTIVE','SUSPENDED','RETIRED')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gov_verifier_assignment_audit_target_created_idx
  ON public.gov_verifier_assignment_audit(target_user_id, created_at DESC);
ALTER TABLE public.gov_verifier_assignment_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gov_verifier_assignment_audit FROM anon, authenticated;
GRANT SELECT, INSERT ON public.gov_verifier_assignment_audit TO service_role;


CREATE OR REPLACE FUNCTION public.ils_admin_set_gov_verifier_status(
  p_actor_user_id uuid,
  p_target_user_id uuid,
  p_status text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_existing public.gov_verifiers%ROWTYPE;
  v_verifier_id uuid;
  v_old_status text;
  v_action text;
BEGIN
  IF p_actor_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.ils_admin_users WHERE user_id = p_actor_user_id
  ) THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  IF p_target_user_id IS NULL OR p_status IS NULL OR p_status NOT IN ('PENDING','ACTIVE','SUSPENDED','RETIRED') THEN
    RAISE EXCEPTION 'Invalid verifier assignment';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_target_user_id) THEN
    RAISE EXCEPTION 'Target auth user not found';
  END IF;
  SELECT * INTO v_existing FROM public.gov_verifiers
    WHERE user_id = p_target_user_id FOR UPDATE;
  IF FOUND THEN
    v_verifier_id := v_existing.id;
    v_old_status := v_existing.status;
    v_action := 'STATUS_CHANGED';
    UPDATE public.gov_verifiers
      SET status = p_status, updated_at = now()
      WHERE id = v_verifier_id;
  ELSE
    v_action := 'ASSIGNED';
    INSERT INTO public.gov_verifiers(user_id,status,created_by)
      VALUES (p_target_user_id,p_status,p_actor_user_id)
      RETURNING id INTO v_verifier_id;
  END IF;
  INSERT INTO public.gov_verifier_assignment_audit(
    verifier_id,target_user_id,actor_user_id,action,previous_status,new_status
  ) VALUES (
    v_verifier_id,p_target_user_id,p_actor_user_id,v_action,v_old_status,p_status
  );
  RETURN jsonb_build_object('ok',true,'verifier_id',v_verifier_id,'user_id',p_target_user_id,'status',p_status);
END;
$$;
REVOKE ALL ON FUNCTION public.ils_admin_set_gov_verifier_status(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_admin_set_gov_verifier_status(uuid,uuid,text) TO service_role;
