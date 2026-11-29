-- TEST-ONLY rollback fixture regression for Security Execution binding/consume.
-- Requires the TEST schema and the migration under test. Never run against Production.
BEGIN;
CREATE TEMP TABLE _ils_security_binding_test_results (
  scenario text PRIMARY KEY,
  passed boolean NOT NULL,
  observed text NOT NULL
) ON COMMIT DROP;

DO $test$
DECLARE
  reviewer uuid := gen_random_uuid();
  q_valid uuid := gen_random_uuid();
  q_null_reviewer uuid := gen_random_uuid();
  q_revoked uuid := gen_random_uuid();
  q_consume_revoked uuid := gen_random_uuid();
  a_valid uuid := gen_random_uuid();
  a_null uuid := gen_random_uuid();
  a_revoked uuid := gen_random_uuid();
  a_consume_revoked uuid := gen_random_uuid();
  b_valid uuid;
  snapshot text;
  observed text;
  consumed boolean;
  action_code text := 'CREATE_SECURITY_REVIEW';
  tag text := 'ILS_TEST_FIXTURE_ONLY_SECURITY_BINDING_20261129';
BEGIN
  INSERT INTO public.ils_professional_security_reviewer_authorizations
    (user_id, reviewer_role, authorization_status, identity_verified,
     security_training_verified, valid_from, valid_until)
  VALUES
    (reviewer, 'SECURITY_REVIEWER', 'ACTIVE', true, true, now() - interval '1 hour', now() + interval '1 hour');

  INSERT INTO public.ils_professional_assignment_security_review_queue
    (id, decision, severity, source_failure_code, review_status, required_approval_level)
  VALUES
    (q_valid, 'REVIEW', 'HIGH', tag, 'APPROVED', 'HUMAN'),
    (q_null_reviewer, 'REVIEW', 'HIGH', tag, 'APPROVED', 'HUMAN'),
    (q_revoked, 'REVIEW', 'HIGH', tag, 'APPROVED', 'HUMAN'),
    (q_consume_revoked, 'REVIEW', 'HIGH', tag, 'APPROVED', 'HUMAN');

  INSERT INTO public.ils_professional_assignment_security_review_approval_log
    (id, queue_id, reviewer_id, approval_decision, approved_action, approval_reason)
  VALUES
    (a_valid, q_valid, reviewer, 'APPROVE', action_code, tag || ' valid synthetic reviewer'),
    (a_null, q_null_reviewer, NULL, 'APPROVE', action_code, tag || ' null reviewer negative fixture'),
    (a_revoked, q_revoked, reviewer, 'APPROVE', action_code, tag || ' revoked reviewer negative fixture'),
    (a_consume_revoked, q_consume_revoked, reviewer, 'APPROVE', action_code, tag || ' revoked before consume fixture');

  b_valid := public.ils_professional_security_approval_execution_bind(
    q_valid, a_valid, action_code, 'fixture-valid-nonce-20261129', 15
  );
  SELECT approval_snapshot_hash INTO snapshot
  FROM public.ils_professional_security_approval_execution_bindings WHERE id = b_valid;
  consumed := public.ils_professional_security_approval_execution_consume(
    b_valid, 'fixture-valid-nonce-20261129', action_code, snapshot
  );
  INSERT INTO _ils_security_binding_test_results VALUES
    ('QUALIFIED_DIGEST_VALID_BIND_CONSUME', consumed, 'consume=' || consumed::text);

  observed := 'NO_EXCEPTION';
  BEGIN
    PERFORM public.ils_professional_security_approval_execution_bind(
      q_null_reviewer, a_null, action_code, 'fixture-null-reviewer-nonce', 15
    );
  EXCEPTION WHEN OTHERS THEN observed := SQLERRM;
  END;
  INSERT INTO _ils_security_binding_test_results VALUES
    ('NULL_REVIEWER_REJECTED', observed = 'EXECUTION_BINDING_REVIEWER_NOT_AUTHORIZED', observed);

  b_valid := public.ils_professional_security_approval_execution_bind(
    q_consume_revoked, a_consume_revoked, action_code, 'fixture-revoked-consume-nonce', 15
  );
  SELECT approval_snapshot_hash INTO snapshot
  FROM public.ils_professional_security_approval_execution_bindings WHERE id = b_valid;

  UPDATE public.ils_professional_security_reviewer_authorizations
  SET authorization_status = 'REVOKED', updated_at = now()
  WHERE user_id = reviewer;

  observed := 'NO_EXCEPTION';
  BEGIN
    PERFORM public.ils_professional_security_approval_execution_bind(
      q_revoked, a_revoked, action_code, 'fixture-revoked-reviewer-nonce', 15
    );
  EXCEPTION WHEN OTHERS THEN observed := SQLERRM;
  END;
  INSERT INTO _ils_security_binding_test_results VALUES
    ('REVOKED_REVIEWER_BIND_REJECTED', observed = 'EXECUTION_BINDING_REVIEWER_NOT_AUTHORIZED', observed);

  observed := 'NO_EXCEPTION';
  BEGIN
    PERFORM public.ils_professional_security_approval_execution_consume(
      b_valid, 'fixture-revoked-consume-nonce', action_code, snapshot
    );
  EXCEPTION WHEN OTHERS THEN observed := SQLERRM;
  END;
  INSERT INTO _ils_security_binding_test_results VALUES
    ('REVOKED_REVIEWER_CONSUME_REJECTED', observed = 'EXECUTION_CONSUME_REVIEWER_NOT_AUTHORIZED', observed);
END
$test$;

SELECT scenario, passed, observed FROM _ils_security_binding_test_results ORDER BY scenario;
DO $assert$
BEGIN
  IF EXISTS (SELECT 1 FROM _ils_security_binding_test_results WHERE NOT passed) THEN
    RAISE EXCEPTION 'Security binding regression fixture failed';
  END IF;
END
$assert$;
ROLLBACK;
