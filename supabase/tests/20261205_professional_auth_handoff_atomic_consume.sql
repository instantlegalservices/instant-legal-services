\set ON_ERROR_STOP on
BEGIN;

INSERT INTO public.ils_test_synthetic_provision_operators(operator_user_id, role, active)
VALUES
 ('10000000-0000-4000-8000-000000000001','TEST_PROVISION_OPERATOR',true),
 ('10000000-0000-4000-8000-000000000002','TEST_PROVISION_OPERATOR',false);

INSERT INTO public.ils_test_synthetic_professional_auth_provisioning(id,auth_user_id,status,synthetic_code)
VALUES ('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','COMPLETED','TEST_PROFESSIONAL_A');

INSERT INTO public.ils_test_synthetic_professional_auth_provisioning(id,auth_user_id,status,synthetic_code)
VALUES ('20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','COMPLETED','TEST_PROFESSIONAL_B');

INSERT INTO public.ils_test_synthetic_professional_auth_handoffs
(id,professional_auth_provisioning_id,auth_user_id,operator_user_id,status,expires_at,handoff_code_hash,provider_token_hash)
VALUES
 ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','ISSUED',now()+interval '5 minutes',repeat('a',64),'provider-token-test-001'),
 ('40000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','ISSUED',now()-interval '1 minute',repeat('b',64),'provider-token-test-002');

DO $
DO $test$
DECLARE ok boolean;
BEGIN
  -- Only service_role may execute the privileged consume RPC.
  IF has_function_privilege('anon',
    'public.ils_test_consume_professional_auth_handoff_v1(uuid,uuid,uuid,uuid,text,text)', 'EXECUTE')
    OR has_function_privilege('authenticated',
    'public.ils_test_consume_professional_auth_handoff_v1(uuid,uuid,uuid,uuid,text,text)', 'EXECUTE')
    OR NOT has_function_privilege('service_role',
    'public.ils_test_consume_professional_auth_handoff_v1(uuid,uuid,uuid,uuid,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'consume RPC grants are not least-privilege';
  END IF;

  -- Partial unique index rejects a second ISSUED handoff for the same mapping.
  BEGIN
    INSERT INTO public.ils_test_synthetic_professional_auth_handoffs
    (id,professional_auth_provisioning_id,auth_user_id,operator_user_id,status,expires_at,handoff_code_hash,provider_token_hash)
    VALUES ('40000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
      'ISSUED',now()+interval '5 minutes',repeat('d',64),'provider-token-test-003');
    RAISE EXCEPTION 'duplicate active handoff unexpectedly inserted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
  -- Wrong code digest must not consume the issued row.
  SELECT public.ils_test_consume_professional_auth_handoff_v1(
    '40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
    repeat('c',64),'provider-token-test-001') INTO ok;
  IF ok IS DISTINCT FROM false THEN RAISE EXCEPTION 'wrong handoff digest unexpectedly consumed'; END IF;

  -- Wrong provider token binding must not consume.
  SELECT public.ils_test_consume_professional_auth_handoff_v1(
    '40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
    repeat('a',64),'provider-token-wrong') INTO ok;
  IF ok IS DISTINCT FROM false THEN RAISE EXCEPTION 'wrong provider token unexpectedly consumed'; END IF;

  -- Wrong authenticated identity must not consume.
  SELECT public.ils_test_consume_professional_auth_handoff_v1(
    '40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000099','10000000-0000-4000-8000-000000000001',
    repeat('a',64),'provider-token-test-001') INTO ok;
  IF ok IS DISTINCT FROM false THEN RAISE EXCEPTION 'wrong auth user unexpectedly consumed'; END IF;

  -- Inactive/revoked issuer must not consume.
  SELECT public.ils_test_consume_professional_auth_handoff_v1(
    '40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',
    repeat('a',64),'provider-token-test-001') INTO ok;
  IF ok IS DISTINCT FROM false THEN RAISE EXCEPTION 'inactive operator unexpectedly consumed'; END IF;

  -- Expired handoff must not consume.
  SELECT public.ils_test_consume_professional_auth_handoff_v1(
    '40000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',
    repeat('b',64),'provider-token-test-002') INTO ok;
  IF ok IS DISTINCT FROM false THEN RAISE EXCEPTION 'expired handoff unexpectedly consumed'; END IF;

  -- Exact valid binding succeeds once.
  SELECT public.ils_test_consume_professional_auth_handoff_v1(
    '40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
    repeat('a',64),'provider-token-test-001') INTO ok;
  IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'valid handoff did not consume'; END IF;

  -- Duplicate callback/replay must fail.
  SELECT public.ils_test_consume_professional_auth_handoff_v1(
    '40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
    repeat('a',64),'provider-token-test-001') INTO ok;
  IF ok IS DISTINCT FROM false THEN RAISE EXCEPTION 'replay unexpectedly consumed'; END IF;

  IF (SELECT status FROM public.ils_test_synthetic_professional_auth_handoffs
      WHERE id='40000000-0000-4000-8000-000000000001') <> 'CONSUMED' THEN
    RAISE EXCEPTION 'successful handoff status not CONSUMED';
  END IF;
END $test$;

ROLLBACK;
SELECT 'PASS: professional handoff SQL regression matrix' AS result;
