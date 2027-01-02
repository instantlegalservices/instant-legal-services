-- TEST ONLY. Review and apply only to isolated TEST after approval.
-- Atomic consume for the professional synthetic-auth handoff.
DO $preflight$
BEGIN
  IF to_regclass('public.ils_test_synthetic_provision_operators') IS NULL
     OR to_regclass('public.ils_test_synthetic_professional_auth_handoffs') IS NULL
     OR to_regclass('public.ils_test_synthetic_professional_auth_provisioning') IS NULL THEN
    RAISE EXCEPTION 'Required TEST professional-auth tables are missing';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.ils_test_synthetic_professional_auth_handoffs
    WHERE status = 'ISSUED'
    GROUP BY professional_auth_provisioning_id HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Multiple active ISSUED professional handoffs exist; reconcile before applying';
  END IF;
END
$preflight$;

CREATE UNIQUE INDEX IF NOT EXISTS ils_test_professional_auth_one_issued_handoff_uidx
ON public.ils_test_synthetic_professional_auth_handoffs(professional_auth_provisioning_id)
WHERE status = 'ISSUED';

CREATE OR REPLACE FUNCTION public.ils_test_consume_professional_auth_handoff_v1(
  p_handoff_id uuid,
  p_provisioning_id uuid,
  p_auth_user_id uuid,
  p_operator_user_id uuid,
  p_handoff_code_hash text,
  p_provider_token_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_operator_active boolean;
  v_mapping_user_id uuid;
BEGIN
  IF p_handoff_id IS NULL OR p_provisioning_id IS NULL OR
     p_auth_user_id IS NULL OR p_operator_user_id IS NULL OR
     p_handoff_code_hash IS NULL OR p_handoff_code_hash !~ '^[0-9a-f]{64}$' OR
     p_provider_token_hash IS NULL OR length(p_provider_token_hash) < 20 THEN
    RETURN false;
  END IF;

  -- Lock order is operator -> provisioning mapping -> handoff.
  SELECT o.active INTO v_operator_active
  FROM public.ils_test_synthetic_provision_operators o
  WHERE o.operator_user_id = p_operator_user_id
    AND o.role = 'TEST_PROVISION_OPERATOR'
  FOR UPDATE;
  IF NOT FOUND OR v_operator_active IS DISTINCT FROM true THEN
    RETURN false;
  END IF;

  SELECT p.auth_user_id INTO v_mapping_user_id
  FROM public.ils_test_synthetic_professional_auth_provisioning p
  WHERE p.id = p_provisioning_id
    AND p.status = 'COMPLETED'
  FOR UPDATE;
  IF NOT FOUND OR v_mapping_user_id IS DISTINCT FROM p_auth_user_id THEN
    RETURN false;
  END IF;

  UPDATE public.ils_test_synthetic_professional_auth_handoffs h
  SET status = 'CONSUMED', consumed_at = clock_timestamp()
  WHERE h.id = p_handoff_id
    AND h.professional_auth_provisioning_id = p_provisioning_id
    AND h.auth_user_id = p_auth_user_id
    AND h.operator_user_id = p_operator_user_id
    AND h.status = 'ISSUED'
    AND h.expires_at > clock_timestamp()
    AND h.handoff_code_hash = p_handoff_code_hash
    AND h.provider_token_hash = p_provider_token_hash;

  RETURN FOUND;
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_test_consume_professional_auth_handoff_v1(uuid,uuid,uuid,uuid,text,text)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_test_consume_professional_auth_handoff_v1(uuid,uuid,uuid,uuid,text,text)
TO service_role;
