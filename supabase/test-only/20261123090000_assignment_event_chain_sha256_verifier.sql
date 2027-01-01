-- TEST-only v2 hash chain: SHA-256 over canonical JSON including persisted timestamp.
-- Legacy v1 rows remain unchanged and are reported as unverifiable, not silently trusted.

ALTER TABLE public.ils_professional_assignment_mutation_event_chain
  ADD COLUMN IF NOT EXISTS hash_version smallint NOT NULL DEFAULT 1;
ALTER TABLE public.ils_professional_assignment_mutation_event_chain
  ALTER COLUMN hash_version SET DEFAULT 2;

CREATE OR REPLACE FUNCTION public.ils_professional_assignment_event_hash_v2(
  p_event_id uuid,
  p_assignment_link_id uuid,
  p_work_item_id uuid,
  p_work_stream text,
  p_professional_user_id uuid,
  p_operation text,
  p_from_status text,
  p_to_status text,
  p_decision text,
  p_reason_code text,
  p_previous_event_hash text,
  p_occurred_at timestamptz
)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$
  SELECT encode(
    extensions.digest(
      convert_to(
        jsonb_build_object(
          'hash_version',2,
          'id',p_event_id,
          'assignment_link_id',p_assignment_link_id,
          'work_item_id',p_work_item_id,
          'work_stream',p_work_stream,
          'professional_user_id',p_professional_user_id,
          'operation',p_operation,
          'from_status',p_from_status,
          'to_status',p_to_status,
          'decision',p_decision,
          'reason_code',p_reason_code,
          'previous_event_hash',p_previous_event_hash,
          'occurred_at',to_char(p_occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
        )::text,
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  );
$function$;

REVOKE ALL ON FUNCTION public.ils_professional_assignment_event_hash_v2(
  uuid,uuid,uuid,text,uuid,text,text,text,text,text,text,timestamptz
) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.ils_professional_assignment_event_chain_verify(
  p_assignment_link_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_event record;
  v_previous_hash text := NULL;
  v_total integer := 0;
  v_verified integer := 0;
  v_legacy integer := 0;
  v_broken integer := 0;
  v_expected_hash text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'ASSIGNMENT_EVENT_CHAIN_VERIFIER_SERVICE_ROLE_REQUIRED';
  END IF;
  IF p_assignment_link_id IS NULL THEN
    RAISE EXCEPTION 'ASSIGNMENT_EVENT_CHAIN_LINK_REQUIRED';
  END IF;

  FOR v_event IN
    SELECT e.id,e.assignment_link_id,e.work_item_id,e.work_stream,
      e.professional_user_id,e.operation,e.from_status,e.to_status,
      e.decision,e.reason_code,e.event_hash,e.previous_event_hash,
      e.occurred_at,e.hash_version
    FROM public.ils_professional_assignment_mutation_event_chain e
    WHERE e.assignment_link_id=p_assignment_link_id
    ORDER BY e.occurred_at,e.id
  LOOP
    v_total := v_total + 1;
    IF v_event.previous_event_hash IS DISTINCT FROM v_previous_hash THEN
      v_broken := v_broken + 1;
    END IF;

    IF v_event.hash_version = 1 THEN
      v_legacy := v_legacy + 1;
    ELSIF v_event.hash_version = 2 THEN
      v_expected_hash := public.ils_professional_assignment_event_hash_v2(
        v_event.id,v_event.assignment_link_id,v_event.work_item_id,
        v_event.work_stream,v_event.professional_user_id,v_event.operation,
        v_event.from_status,v_event.to_status,v_event.decision,
        v_event.reason_code,v_event.previous_event_hash,v_event.occurred_at
      );
      IF v_event.event_hash IS DISTINCT FROM v_expected_hash THEN
        v_broken := v_broken + 1;
      ELSE
        v_verified := v_verified + 1;
      END IF;
    ELSE
      v_broken := v_broken + 1;
    END IF;

    v_previous_hash := v_event.event_hash;
  END LOOP;

  RETURN jsonb_build_object(
    'assignment_link_id',p_assignment_link_id,
    'event_count',v_total,
    'sha256_verified_count',v_verified,
    'legacy_unverifiable_count',v_legacy,
    'integrity_error_count',v_broken,
    'integrity_status',
      CASE WHEN v_broken>0 THEN 'BROKEN'
           WHEN v_total=0 THEN 'EMPTY'
           WHEN v_legacy>0 THEN 'PARTIAL_LEGACY_UNVERIFIABLE'
           ELSE 'VERIFIED' END
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_professional_assignment_event_chain_verify(uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ils_professional_assignment_event_chain_verify(uuid)
  TO service_role;

CREATE OR REPLACE FUNCTION public.ils_professional_assignment_mutation_commit(
  p_assignment_link_id uuid,p_operation text,p_to_status text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v record;
  v_prev_hash text;
  v_event_hash text;
  v_event_id uuid;
  v_occurred_at timestamptz;
BEGIN
  IF NOT public.ils_professional_assignment_mutation_gate(
    p_assignment_link_id,p_operation,p_to_status
  ) THEN
    RETURN false;
  END IF;

  SELECT l.id,l.work_item_id,l.work_stream,l.professional_user_id,l.link_status
    INTO v
  FROM public.ils_professional_work_assignment_links l
  WHERE l.id=p_assignment_link_id AND l.professional_user_id=auth.uid()
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  IF NOT public.ils_professional_assignment_mutation_gate(
    v.id,p_operation,p_to_status
  ) THEN
    RETURN false;
  END IF;

  SELECT e.event_hash INTO v_prev_hash
  FROM public.ils_professional_assignment_mutation_event_chain e
  WHERE e.assignment_link_id=v.id
  ORDER BY e.occurred_at DESC,e.id DESC
  LIMIT 1;

  v_event_id := gen_random_uuid();
  v_occurred_at := clock_timestamp();
  v_event_hash := public.ils_professional_assignment_event_hash_v2(
    v_event_id,v.id,v.work_item_id,v.work_stream,v.professional_user_id,
    p_operation,v.link_status,p_to_status,'ALLOW','MUTATION_COMMIT',
    v_prev_hash,v_occurred_at
  );

  UPDATE public.ils_professional_work_assignment_links
  SET link_status=p_to_status,updated_at=clock_timestamp()
  WHERE id=v.id AND link_status=v.link_status;
  IF NOT FOUND THEN RETURN false; END IF;

  INSERT INTO public.ils_professional_assignment_mutation_audit
    (assignment_link_id,work_item_id,work_stream,professional_user_id,
     operation,from_status,to_status,decision,reason_code)
  VALUES
    (v.id,v.work_item_id,v.work_stream,v.professional_user_id,
     p_operation,v.link_status,p_to_status,'ALLOW','MUTATION_COMMIT');

  INSERT INTO public.ils_professional_assignment_mutation_event_chain
    (id,assignment_link_id,work_item_id,work_stream,professional_user_id,
     operation,from_status,to_status,decision,reason_code,event_hash,
     previous_event_hash,occurred_at,hash_version)
  VALUES
    (v_event_id,v.id,v.work_item_id,v.work_stream,v.professional_user_id,
     p_operation,v.link_status,p_to_status,'ALLOW','MUTATION_COMMIT',
     v_event_hash,v_prev_hash,v_occurred_at,2);

  RETURN true;
EXCEPTION WHEN unique_violation THEN
  RETURN false;
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_professional_assignment_mutation_commit(uuid,text,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ils_professional_assignment_mutation_commit(uuid,text,text)
  TO service_role;
