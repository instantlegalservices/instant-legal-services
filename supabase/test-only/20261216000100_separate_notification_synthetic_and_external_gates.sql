-- TEST ONLY. Separate synthetic in-app readiness from genuine external delivery.
-- Synthetic readiness is diagnostic only: it never creates canonical evidence,
-- never changes the NOTIFICATION_E2E critical-path status, and never grants GO.
-- Do not apply to Production without a separately reviewed promotion.

CREATE TABLE IF NOT EXISTS public.ils_notification_synthetic_in_app_gate_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  decision text NOT NULL CHECK (decision IN ('READY','HOLD')),
  synthetic_projection_count integer NOT NULL DEFAULT 0 CHECK (synthetic_projection_count >= 0),
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ils_notification_synthetic_in_app_gate_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ils_notification_synthetic_in_app_gate_decisions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.ils_notification_synthetic_in_app_gate_decisions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.ils_notification_synthetic_in_app_gate_decisions TO service_role;

CREATE OR REPLACE FUNCTION public.ils_notification_synthetic_in_app_gate_evaluate()
RETURNS TABLE(decision text, synthetic_projection_count integer, reason text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_count integer := 0;
  v_preflight_ok boolean := false;
  v_template_ok boolean := false;
  v_decision text := 'HOLD';
  v_reason text := 'A consumed synthetic handoff, isolated synthetic event, and undelivered IN_APP projection are required.';
BEGIN
  IF current_user NOT IN ('postgres','service_role') THEN
    RAISE EXCEPTION 'service_role_required';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.ils_notification_e2e_preflight nf
    WHERE nf.id = (
      SELECT n.id
      FROM public.ils_notification_e2e_preflight n
      WHERE n.path_code='NOTIFICATION_E2E'
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT 1
    )
      AND nf.status='READY'
      AND nf.synthetic_only IS TRUE
      AND nf.real_external_delivery_allowed IS FALSE
      AND nf.real_recipient_data_allowed IS FALSE
      AND nf.real_message_send_allowed IS FALSE
      AND nf.customer_data_allowed IS FALSE
      AND nf.external_provider_invocation_allowed IS FALSE
  ) INTO v_preflight_ok;

  SELECT EXISTS (
    SELECT 1
    FROM public.ils_notification_templates t
    WHERE t.event_code='STATUS_REMINDER'
      AND t.channel='IN_APP'
      AND t.active IS TRUE
  ) INTO v_template_ok;

  SELECT count(DISTINCT e.event_id)::integer
    INTO v_count
  FROM public.ils_test_synthetic_auth_handoffs h
  JOIN public.ils_notification_synthetic_event_log_v1 e
    ON e.idempotency_key='ils-test-notification-e2e-' || h.correlation_id::text
   AND e.event_code='STATUS_REMINDER'
   AND e.source_type='TEST_SYNTHETIC_ONLY'
   AND e.recipient_user_id=h.synthetic_user_id
   AND e.correlation_id = CASE
         WHEN length(h.correlation_id)=36
          AND h.correlation_id LIKE '________-____-____-____-____________'
          AND translate(replace(lower(h.correlation_id),'-',''),'0123456789abcdef','')=''
         THEN h.correlation_id::uuid
         ELSE NULL::uuid
       END
   AND e.payload->>'synthetic'='true'
  JOIN public.ils_notification_customer_projection p
    ON p.dedupe_key='ils-test-notification-event-v1:' || e.event_id::text
   AND p.user_id=h.synthetic_user_id
   AND p.source_event_code='TEST_SYNTHETIC_EVENT'
   AND p.notification_event_code='STATUS_REMINDER'
   AND p.channel='IN_APP'
   AND p.status='SYNTHETIC_READY'
   AND p.delivered_at IS NULL
  WHERE h.status='CONSUMED'
    AND h.consumed_at IS NOT NULL
    AND h.consumed_at BETWEEN h.issued_at AND h.expires_at
    AND h.provider_token_hash ~ '^[0-9a-f]{64}$';

  IF v_preflight_ok AND v_template_ok AND v_count > 0 THEN
    v_decision := 'READY';
    v_reason := 'Synthetic in-app projection chain is verified; no real recipient, customer data, external send, provider call, delivery receipt, or canonical release evidence is implied.';
  END IF;

  INSERT INTO public.ils_notification_synthetic_in_app_gate_decisions(
    decision, synthetic_projection_count, reason
  ) VALUES (v_decision, v_count, v_reason);

  RETURN QUERY SELECT v_decision, v_count, v_reason;
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_notification_synthetic_in_app_gate_evaluate()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_notification_synthetic_in_app_gate_evaluate()
  TO service_role;

-- The canonical notification path is genuine external delivery only.
-- An in-app flag or a synthetic projection cannot satisfy this predicate.
CREATE OR REPLACE FUNCTION public.ils_release_critical_path_summary()
RETURNS TABLE(
  total_paths bigint,
  verified_paths bigint,
  unverified_paths bigint,
  blocked_paths bigint,
  release_blockers bigint
)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH active_route_gate AS (
    SELECT
      EXISTS (
        SELECT 1 FROM public.gov_service_routes r
        WHERE r.route_status='ACTIVE'
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.gov_service_routes r
        WHERE r.route_status='ACTIVE'
          AND NOT EXISTS (
            SELECT 1
            FROM public.gov_route_verification_snapshots s
            WHERE s.id = (
              SELECT s2.id
              FROM public.gov_route_verification_snapshots s2
              WHERE s2.route_id=r.id
              ORDER BY s2.checked_at DESC, s2.created_at DESC
              LIMIT 1
            )
              AND s.result='PASS'
              AND s.checked_by IS NOT NULL
              AND s.http_status BETWEEN 200 AND 399
              AND s.official_domain_match IS TRUE
              AND s.service_identity_match IS TRUE
              AND s.geography_match IS TRUE
              AND s.authority_match IS TRUE
              AND s.https_ok IS TRUE
              AND s.final_url ~* '^https://'
              AND regexp_replace(lower(split_part(split_part(s.final_url,'/',3),':',1)),'^www[.]','')
                    = regexp_replace(lower(r.official_domain),'^www[.]','')
              AND jsonb_typeof(s.source_snapshot)='object'
              AND s.source_snapshot <> '{}'::jsonb
              AND s.next_check_at > now()
          )
      ) AS ok
  ),
  path_status AS (
    SELECT
      i.path_code,
      i.release_required,
      CASE
        WHEN c.critical_path_code IS NULL
          OR NOT c.active
          OR nullif(trim(c.expected_provenance),'') IS NULL
          OR nullif(trim(c.expected_function_pattern),'') IS NULL
          OR nullif(trim(c.expected_source_pattern),'') IS NULL
          THEN 'BLOCKED'
        WHEN i.path_code='GOV_ROUTE_E2E'
          AND NOT (SELECT ok FROM active_route_gate)
          THEN 'UNVERIFIED'
        WHEN EXISTS (
          SELECT 1
          FROM public.ils_critical_path_evidence_registry r
          JOIN public.ils_e2e_evidence e ON e.id=r.evidence_id
          JOIN public.ils_e2e_function_deployment_registry d
            ON d.critical_path_code=r.critical_path_code
           AND d.function_slug=e.function_slug
           AND d.function_version=e.function_version
           AND lower(d.deployment_sha256)=lower(e.function_sha256)
           AND d.active IS TRUE
          WHERE r.critical_path_code=i.path_code
            AND r.binding_status='BOUND'
            AND e.evidence_class='VERIFIED'
            AND e.provenance_class IN ('REAL_AUTHENTICATED','REAL_EXTERNAL')
            AND e.provenance_class=c.expected_provenance
            AND e.authenticated_user_id IS NOT NULL
            AND nullif(trim(e.invocation_correlation_id),'') IS NOT NULL
            AND nullif(trim(e.function_slug),'') IS NOT NULL
            AND e.function_version IS NOT NULL
            AND nullif(trim(e.function_sha256),'') IS NOT NULL
            AND position(lower(c.expected_function_pattern) in lower(e.function_slug))>0
            AND position(lower(c.expected_source_pattern) in lower(e.source_type))>0
            -- A path/function may have exactly one active deployment identity.
            AND (
              SELECT count(*)
              FROM public.ils_e2e_function_deployment_registry d2
              WHERE d2.critical_path_code=i.path_code
                AND d2.function_slug=e.function_slug
                AND d2.active IS TRUE
            )=1
            AND NOT EXISTS (
              SELECT 1 FROM public.ils_e2e_historical_event_quarantine q
              WHERE q.evidence_id=e.id
            )
            AND (
              i.path_code <> 'NOTIFICATION_E2E'
              OR (
                (
                  e.details ~* '"external_delivery_verified"[[:space:]]*:[[:space:]]*true'
                  AND e.details ~* '"external_provider_invoked"[[:space:]]*:[[:space:]]*true'
                  AND e.details ~* '"external_message_sent"[[:space:]]*:[[:space:]]*true'
                  AND e.details ~* '"external_provider_receipt_id"[[:space:]]*:[[:space:]]*"[[:alnum:]_.:-]{6,}"'
                )
                AND EXISTS (
                  SELECT 1 FROM public.ils_notification_e2e_preflight nf
                  WHERE nf.id = (
                    SELECT nf_latest.id
                    FROM public.ils_notification_e2e_preflight nf_latest
                    WHERE nf_latest.path_code='NOTIFICATION_E2E'
                    ORDER BY nf_latest.created_at DESC, nf_latest.id DESC
                    LIMIT 1
                  )
                    AND nf.status='READY'
                    AND nf.synthetic_only IS FALSE
                    AND nf.real_recipient_data_allowed IS TRUE
                    AND nf.real_message_send_allowed IS TRUE
                    AND nf.customer_data_allowed IS TRUE
                    AND nf.authorization_level='EXPLICIT_OPERATOR_APPROVAL'
                    AND nf.real_external_delivery_allowed IS TRUE
                    AND nf.external_provider_invocation_allowed IS TRUE
                )
              )
            )
            AND (
              i.path_code <> 'PAYMENT_E2E'
              OR EXISTS (
                SELECT 1
                FROM public.payments p
                JOIN public.orders o ON o.id=p.order_id
                WHERE p.id=public.ils_e2e_detail_uuid(e.details,'payment_id')
                  AND o.id=public.ils_e2e_detail_uuid(e.details,'order_id')
                  AND p.status='paid'
                  AND p.paid_at IS NOT NULL
                  AND o.status='paid'
                  AND p.amount=o.total
                  AND p.currency=o.currency
                  AND (
                    (
                      p.gateway='razorpay'
                      AND nullif(trim(p.gateway_payment_id),'') IS NOT NULL
                      AND (
                        e.details ~* '"gateway_signature_verified"[[:space:]]*:[[:space:]]*true'
                        OR e.details ~* 'gateway_signature_verified[[:space:]]*=[[:space:]]*true'
                      )
                      AND (
                        e.details ~* '"provider_payment_verified"[[:space:]]*:[[:space:]]*true'
                        OR e.details ~* 'provider_payment_verified[[:space:]]*=[[:space:]]*true'
                      )
                    )
                    OR
                    (
                      p.gateway='upi'
                      AND EXISTS (
                        SELECT 1
                        FROM public.ils_upi_submissions s
                        JOIN public.payment_events pe
                          ON pe.payment_id=p.id
                         AND pe.event_type='upi_payment_verified'
                         AND pe.data->>'submission_id'=s.id::text
                        JOIN public.ils_upi_verification_events ve
                          ON ve.submission_id=s.id
                         AND ve.actor_id=s.verified_by
                         AND ve.actor_role='upi_verifier'
                         AND ve.action='verify'
                         AND ve.new_status='VERIFIED'
                        WHERE s.id=public.ils_e2e_detail_uuid(e.details,'submission_id')
                          AND s.order_id=o.id
                          AND s.status='VERIFIED'
                          AND s.verified_by IS NOT NULL
                          AND s.verified_at IS NOT NULL
                          AND s.submitted_amount=p.amount
                          AND s.currency=p.currency
                          AND nullif(trim(s.utr_reference),'') IS NOT NULL
                      )
                      AND (
                        e.details ~* '"upi_verifier_authorized"[[:space:]]*:[[:space:]]*true'
                        OR e.details ~* 'upi_verifier_authorized[[:space:]]*=[[:space:]]*true'
                      )
                      AND (
                        e.details ~* '"utr_reference_verified"[[:space:]]*:[[:space:]]*true'
                        OR e.details ~* 'utr_reference_verified[[:space:]]*=[[:space:]]*true'
                      )
                    )
                  )
              )
            )
        ) THEN 'VERIFIED'
        ELSE 'UNVERIFIED'
      END AS current_status
    FROM public.ils_release_critical_path_inventory i
    LEFT JOIN public.ils_critical_path_evidence_contracts c
      ON c.critical_path_code=i.path_code
  )
  SELECT
    count(*)::bigint,
    count(*) FILTER (WHERE current_status='VERIFIED')::bigint,
    count(*) FILTER (WHERE current_status='UNVERIFIED')::bigint,
    count(*) FILTER (WHERE current_status='BLOCKED')::bigint,
    count(*) FILTER (
      WHERE release_required AND current_status<>'VERIFIED'
    )::bigint
  FROM path_status;
$function$;


REVOKE ALL ON FUNCTION public.ils_release_critical_path_summary()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_release_critical_path_summary()
  TO service_role;

-- The dedicated genuine notification gate must count only Notification E2E
-- evidence with independently asserted external provider delivery.
CREATE OR REPLACE FUNCTION public.ils_notification_e2e_release_gate_evaluate()
RETURNS TABLE(
  decision text,
  genuine_verified_evidence_count integer,
  synthetic_evidence_count integer,
  hostile_tests_passed integer,
  hostile_tests_failed integer,
  destructive_attempts integer,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_genuine integer := 0;
  v_synth integer := 0;
  v_pass integer := 0;
  v_fail integer := 0;
  v_dest integer := 0;
  v_preflight_ok boolean := false;
  v_decision text := 'HOLD';
  v_reason text := 'Genuine external delivery evidence and explicit real-delivery preflight are required; synthetic in-app readiness is diagnostic only.';
BEGIN
  IF current_user NOT IN ('postgres','service_role') THEN
    RAISE EXCEPTION 'service_role_required';
  END IF;

  SELECT count(*) FILTER (
    WHERE e.evidence_class='VERIFIED'
      AND e.critical_path_code='NOTIFICATION_E2E'
      AND e.provenance_class IN ('REAL_AUTHENTICATED','REAL_EXTERNAL')
      AND e.authenticated_user_id IS NOT NULL
      AND nullif(trim(e.invocation_correlation_id),'') IS NOT NULL
      AND nullif(trim(e.function_slug),'') IS NOT NULL
      AND e.function_version IS NOT NULL
      AND nullif(trim(e.function_sha256),'') IS NOT NULL
      AND e.details ~* '"external_delivery_verified"[[:space:]]*:[[:space:]]*true'
      AND e.details ~* '"external_provider_invoked"[[:space:]]*:[[:space:]]*true'
      AND e.details ~* '"external_message_sent"[[:space:]]*:[[:space:]]*true'
      AND e.details ~* '"external_provider_receipt_id"[[:space:]]*:[[:space:]]*"[[:alnum:]_.:-]{6,}"'
  ),
  count(*) FILTER (
    WHERE e.critical_path_code='NOTIFICATION_E2E'
      AND (coalesce(e.source_type,'REAL')='SYNTHETIC'
        OR e.provenance_class='SYNTHETIC'
        OR e.evidence_class IN ('SIMULATED','UNVERIFIED'))
  )
  INTO v_genuine,v_synth
  FROM public.ils_e2e_evidence e;

  SELECT count(*) FILTER (WHERE passed),
         count(*) FILTER (WHERE NOT passed),
         count(*) FILTER (WHERE destructive_attempted)
    INTO v_pass,v_fail,v_dest
  FROM public.ils_notification_e2e_hostile_results;

  SELECT EXISTS (
    SELECT 1
    FROM public.ils_notification_e2e_preflight nf
    WHERE nf.id = (
      SELECT n.id
      FROM public.ils_notification_e2e_preflight n
      WHERE n.path_code='NOTIFICATION_E2E'
      ORDER BY n.created_at DESC,n.id DESC
      LIMIT 1
    )
      AND nf.status='READY'
      AND nf.synthetic_only IS FALSE
      AND nf.real_external_delivery_allowed IS TRUE
      AND nf.real_recipient_data_allowed IS TRUE
      AND nf.real_message_send_allowed IS TRUE
      AND nf.customer_data_allowed IS TRUE
      AND nf.external_provider_invocation_allowed IS TRUE
      AND nf.authorization_level='EXPLICIT_OPERATOR_APPROVAL'
  ) INTO v_preflight_ok;

  IF v_genuine >= 1 AND v_preflight_ok AND v_pass >= 7 AND v_fail=0 AND v_dest=0 THEN
    v_decision := 'GO';
    v_reason := 'Genuine external Notification E2E evidence is verified for this path, explicit operator approval is present, at least seven hostile safety checks passed, and no hostile failures or destructive attempts occurred.';
  END IF;

  INSERT INTO public.ils_notification_e2e_release_gate_decisions(
    decision,genuine_verified_evidence_count,synthetic_evidence_count,
    hostile_tests_passed,hostile_tests_failed,destructive_attempts,reason
  ) VALUES (
    v_decision,v_genuine,v_synth,v_pass,v_fail,v_dest,v_reason
  );

  RETURN QUERY SELECT v_decision,v_genuine,v_synth,v_pass,v_fail,v_dest,v_reason;
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_notification_e2e_release_gate_evaluate()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_notification_e2e_release_gate_evaluate()
  TO service_role;

         THEN h.correlation_id::uuid
         ELSE NULL::uuid
       END
   AND e.payload->>'synthetic'='true'
  JOIN public.ils_notification_customer_projection p
    ON p.dedupe_key='ils-test-notification-event-v1:' || e.event_id::text
   AND p.user_id=h.synthetic_user_id
   AND p.source_event_code='TEST_SYNTHETIC_EVENT'
   AND p.notification_event_code='STATUS_REMINDER'
   AND p.channel='IN_APP'
   AND p.status='SYNTHETIC_READY'
   AND p.delivered_at IS NULL
  WHERE h.status='CONSUMED'
    AND h.consumed_at IS NOT NULL
    AND h.consumed_at BETWEEN h.issued_at AND h.expires_at
    AND h.provider_token_hash ~ '^[0-9a-f]{64}$';

  IF v_preflight_ok AND v_template_ok AND v_count > 0 THEN
    v_decision := 'READY';
    v_reason := 'Synthetic in-app projection chain is verified; no real recipient, customer data, external send, provider call, delivery receipt, or canonical release evidence is implied.';
  END IF;

  INSERT INTO public.ils_notification_synthetic_in_app_gate_decisions(
    decision, synthetic_projection_count, reason
  ) VALUES (v_decision, v_count, v_reason);

  RETURN QUERY SELECT v_decision, v_count, v_reason;
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_notification_synthetic_in_app_gate_evaluate()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_notification_synthetic_in_app_gate_evaluate()
  TO service_role;

-- The canonical notification path is genuine external delivery only.
-- An in-app flag or a synthetic projection cannot satisfy this predicate.
CREATE OR REPLACE FUNCTION public.ils_release_critical_path_summary()
RETURNS TABLE(
  total_paths bigint,
  verified_paths bigint,
  unverified_paths bigint,
  blocked_paths bigint,
  release_blockers bigint
)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH active_route_gate AS (
    SELECT
      EXISTS (
        SELECT 1 FROM public.gov_service_routes r
        WHERE r.route_status='ACTIVE'
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.gov_service_routes r
        WHERE r.route_status='ACTIVE'
          AND NOT EXISTS (
            SELECT 1
            FROM public.gov_route_verification_snapshots s
            WHERE s.id = (
              SELECT s2.id
              FROM public.gov_route_verification_snapshots s2
              WHERE s2.route_id=r.id
              ORDER BY s2.checked_at DESC, s2.created_at DESC
              LIMIT 1
            )
              AND s.result='PASS'
              AND s.checked_by IS NOT NULL
              AND s.http_status BETWEEN 200 AND 399
              AND s.official_domain_match IS TRUE
              AND s.service_identity_match IS TRUE
              AND s.geography_match IS TRUE
              AND s.authority_match IS TRUE
              AND s.https_ok IS TRUE
              AND s.final_url ~* '^https://'
              AND regexp_replace(lower(split_part(split_part(s.final_url,'/',3),':',1)),'^www[.]','')
                    = regexp_replace(lower(r.official_domain),'^www[.]','')
              AND jsonb_typeof(s.source_snapshot)='object'
              AND s.source_snapshot <> '{}'::jsonb
              AND s.next_check_at > now()
          )
      ) AS ok
  ),
  path_status AS (
    SELECT
      i.path_code,
      i.release_required,
      CASE
        WHEN c.critical_path_code IS NULL
          OR NOT c.active
          OR nullif(trim(c.expected_provenance),'') IS NULL
          OR nullif(trim(c.expected_function_pattern),'') IS NULL
          OR nullif(trim(c.expected_source_pattern),'') IS NULL
          THEN 'BLOCKED'
        WHEN i.path_code='GOV_ROUTE_E2E'
          AND NOT (SELECT ok FROM active_route_gate)
          THEN 'UNVERIFIED'
        WHEN EXISTS (
          SELECT 1
          FROM public.ils_critical_path_evidence_registry r
          JOIN public.ils_e2e_evidence e ON e.id=r.evidence_id
          JOIN public.ils_e2e_function_deployment_registry d
            ON d.critical_path_code=r.critical_path_code
           AND d.function_slug=e.function_slug
           AND d.function_version=e.function_version
           AND lower(d.deployment_sha256)=lower(e.function_sha256)
           AND d.active IS TRUE
          WHERE r.critical_path_code=i.path_code
            AND r.binding_status='BOUND'
            AND e.evidence_class='VERIFIED'
            AND e.provenance_class IN ('REAL_AUTHENTICATED','REAL_EXTERNAL')
            AND e.provenance_class=c.expected_provenance
            AND e.authenticated_user_id IS NOT NULL
            AND nullif(trim(e.invocation_correlation_id),'') IS NOT NULL
            AND nullif(trim(e.function_slug),'') IS NOT NULL
            AND e.function_version IS NOT NULL
            AND nullif(trim(e.function_sha256),'') IS NOT NULL
            AND position(lower(c.expected_function_pattern) in lower(e.function_slug))>0
            AND position(lower(c.expected_source_pattern) in lower(e.source_type))>0
            -- A path/function may have exactly one active deployment identity.
            AND (
              SELECT count(*)
              FROM public.ils_e2e_function_deployment_registry d2
              WHERE d2.critical_path_code=i.path_code
                AND d2.function_slug=e.function_slug
                AND d2.active IS TRUE
            )=1
            AND NOT EXISTS (
              SELECT 1 FROM public.ils_e2e_historical_event_quarantine q
              WHERE q.evidence_id=e.id
            )
            AND (
              i.path_code <> 'NOTIFICATION_E2E'
              OR (
                (
                  e.details ~* '"external_delivery_verified"[[:space:]]*:[[:space:]]*true'
                  AND e.details ~* '"external_provider_invoked"[[:space:]]*:[[:space:]]*true'
                  AND e.details ~* '"external_message_sent"[[:space:]]*:[[:space:]]*true'
                  AND e.details ~* '"external_provider_receipt_id"[[:space:]]*:[[:space:]]*"[[:alnum:]_.:-]{6,}"'
                )
                AND EXISTS (
                  SELECT 1 FROM public.ils_notification_e2e_preflight nf
                  WHERE nf.id = (
                    SELECT nf_latest.id
                    FROM public.ils_notification_e2e_preflight nf_latest
                    WHERE nf_latest.path_code='NOTIFICATION_E2E'
                    ORDER BY nf_latest.created_at DESC, nf_latest.id DESC
                    LIMIT 1
                  )
                    AND nf.status='READY'
                    AND nf.synthetic_only IS FALSE
                    AND nf.real_recipient_data_allowed IS TRUE
                    AND nf.real_message_send_allowed IS TRUE
                    AND nf.customer_data_allowed IS TRUE
                    AND nf.authorization_level='EXPLICIT_OPERATOR_APPROVAL'
                    AND nf.real_external_delivery_allowed IS TRUE
                    AND nf.external_provider_invocation_allowed IS TRUE
                )
              )
            )
            AND (
              i.path_code <> 'PAYMENT_E2E'
              OR EXISTS (
                SELECT 1
                FROM public.payments p
                JOIN public.orders o ON o.id=p.order_id
                WHERE p.id=public.ils_e2e_detail_uuid(e.details,'payment_id')
                  AND o.id=public.ils_e2e_detail_uuid(e.details,'order_id')
                  AND p.status='paid'
                  AND p.paid_at IS NOT NULL
                  AND o.status='paid'
                  AND p.amount=o.total
                  AND p.currency=o.currency
                  AND (
                    (
                      p.gateway='razorpay'
                      AND nullif(trim(p.gateway_payment_id),'') IS NOT NULL
                      AND (
                        e.details ~* '"gateway_signature_verified"[[:space:]]*:[[:space:]]*true'
                        OR e.details ~* 'gateway_signature_verified[[:space:]]*=[[:space:]]*true'
                      )
                      AND (
                        e.details ~* '"provider_payment_verified"[[:space:]]*:[[:space:]]*true'
                        OR e.details ~* 'provider_payment_verified[[:space:]]*=[[:space:]]*true'
                      )
                    )
                    OR
                    (
                      p.gateway='upi'
                      AND EXISTS (
                        SELECT 1
                        FROM public.ils_upi_submissions s
                        JOIN public.payment_events pe
                          ON pe.payment_id=p.id
                         AND pe.event_type='upi_payment_verified'
                         AND pe.data->>'submission_id'=s.id::text
                        JOIN public.ils_upi_verification_events ve
                          ON ve.submission_id=s.id
                         AND ve.actor_id=s.verified_by
                         AND ve.actor_role='upi_verifier'
                         AND ve.action='verify'
                         AND ve.new_status='VERIFIED'
                        WHERE s.id=public.ils_e2e_detail_uuid(e.details,'submission_id')
                          AND s.order_id=o.id
                          AND s.status='VERIFIED'
                          AND s.verified_by IS NOT NULL
                          AND s.verified_at IS NOT NULL
                          AND s.submitted_amount=p.amount
                          AND s.currency=p.currency
                          AND nullif(trim(s.utr_reference),'') IS NOT NULL
                      )
                      AND (
                        e.details ~* '"upi_verifier_authorized"[[:space:]]*:[[:space:]]*true'
                        OR e.details ~* 'upi_verifier_authorized[[:space:]]*=[[:space:]]*true'
                      )
                      AND (
                        e.details ~* '"utr_reference_verified"[[:space:]]*:[[:space:]]*true'
                        OR e.details ~* 'utr_reference_verified[[:space:]]*=[[:space:]]*true'
                      )
                    )
                  )
              )
            )
        ) THEN 'VERIFIED'
        ELSE 'UNVERIFIED'
      END AS current_status
    FROM public.ils_release_critical_path_inventory i
    LEFT JOIN public.ils_critical_path_evidence_contracts c
      ON c.critical_path_code=i.path_code
  )
  SELECT
    count(*)::bigint,
    count(*) FILTER (WHERE current_status='VERIFIED')::bigint,
    count(*) FILTER (WHERE current_status='UNVERIFIED')::bigint,
    count(*) FILTER (WHERE current_status='BLOCKED')::bigint,
    count(*) FILTER (
      WHERE release_required AND current_status<>'VERIFIED'
    )::bigint
  FROM path_status;
$function$;


REVOKE ALL ON FUNCTION public.ils_release_critical_path_summary()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_release_critical_path_summary()
  TO service_role;

-- The dedicated genuine notification gate must count only Notification E2E
-- evidence with independently asserted external provider delivery.
CREATE OR REPLACE FUNCTION public.ils_notification_e2e_release_gate_evaluate()
RETURNS TABLE(
  decision text,
  genuine_verified_evidence_count integer,
  synthetic_evidence_count integer,
  hostile_tests_passed integer,
  hostile_tests_failed integer,
  destructive_attempts integer,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_genuine integer := 0;
  v_synth integer := 0;
  v_pass integer := 0;
  v_fail integer := 0;
  v_dest integer := 0;
  v_preflight_ok boolean := false;
  v_decision text := 'HOLD';
  v_reason text := 'Genuine external delivery evidence and explicit real-delivery preflight are required; synthetic in-app readiness is diagnostic only.';
BEGIN
  IF current_user NOT IN ('postgres','service_role') THEN
    RAISE EXCEPTION 'service_role_required';
  END IF;

  SELECT count(*) FILTER (
    WHERE e.evidence_class='VERIFIED'
      AND e.critical_path_code='NOTIFICATION_E2E'
      AND e.provenance_class IN ('REAL_AUTHENTICATED','REAL_EXTERNAL')
      AND e.authenticated_user_id IS NOT NULL
      AND nullif(trim(e.invocation_correlation_id),'') IS NOT NULL
      AND nullif(trim(e.function_slug),'') IS NOT NULL
      AND e.function_version IS NOT NULL
      AND nullif(trim(e.function_sha256),'') IS NOT NULL
      AND e.details ~* '"external_delivery_verified"[[:space:]]*:[[:space:]]*true'
      AND e.details ~* '"external_provider_invoked"[[:space:]]*:[[:space:]]*true'
      AND e.details ~* '"external_message_sent"[[:space:]]*:[[:space:]]*true'
      AND e.details ~* '"external_provider_receipt_id"[[:space:]]*:[[:space:]]*"[[:alnum:]_.:-]{6,}"'
  ),
  count(*) FILTER (
    WHERE e.critical_path_code='NOTIFICATION_E2E'
      AND (coalesce(e.source_type,'REAL')='SYNTHETIC'
        OR e.provenance_class='SYNTHETIC'
        OR e.evidence_class IN ('SIMULATED','UNVERIFIED'))
  )
  INTO v_genuine,v_synth
  FROM public.ils_e2e_evidence e;

  SELECT count(*) FILTER (WHERE passed),
         count(*) FILTER (WHERE NOT passed),
         count(*) FILTER (WHERE destructive_attempted)
    INTO v_pass,v_fail,v_dest
  FROM public.ils_notification_e2e_hostile_results;

  SELECT EXISTS (
    SELECT 1
    FROM public.ils_notification_e2e_preflight nf
    WHERE nf.id = (
      SELECT n.id
      FROM public.ils_notification_e2e_preflight n
      WHERE n.path_code='NOTIFICATION_E2E'
      ORDER BY n.created_at DESC,n.id DESC
      LIMIT 1
    )
      AND nf.status='READY'
      AND nf.synthetic_only IS FALSE
      AND nf.real_external_delivery_allowed IS TRUE
      AND nf.real_recipient_data_allowed IS TRUE
      AND nf.real_message_send_allowed IS TRUE
      AND nf.customer_data_allowed IS TRUE
      AND nf.external_provider_invocation_allowed IS TRUE
      AND nf.authorization_level='EXPLICIT_OPERATOR_APPROVAL'
  ) INTO v_preflight_ok;

  IF v_genuine >= 1 AND v_preflight_ok AND v_pass >= 7 AND v_fail=0 AND v_dest=0 THEN
    v_decision := 'GO';
    v_reason := 'Genuine external Notification E2E evidence is verified for this path, explicit operator approval is present, at least seven hostile safety checks passed, and no hostile failures or destructive attempts occurred.';
  END IF;

  INSERT INTO public.ils_notification_e2e_release_gate_decisions(
    decision,genuine_verified_evidence_count,synthetic_evidence_count,
    hostile_tests_passed,hostile_tests_failed,destructive_attempts,reason
  ) VALUES (
    v_decision,v_genuine,v_synth,v_pass,v_fail,v_dest,v_reason
  );

  RETURN QUERY SELECT v_decision,v_genuine,v_synth,v_pass,v_fail,v_dest,v_reason;
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_notification_e2e_release_gate_evaluate()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_notification_e2e_release_gate_evaluate()
  TO service_role;
