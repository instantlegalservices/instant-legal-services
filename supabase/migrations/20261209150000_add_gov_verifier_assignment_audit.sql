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
