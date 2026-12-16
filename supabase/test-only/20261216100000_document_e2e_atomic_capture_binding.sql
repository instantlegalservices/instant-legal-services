-- TEST-only Document E2E: distinguish authenticated synthetic actor/fixture from release evidence.
-- The actor and fixture are permitted only for isolated TEST execution. Evidence remains UNVERIFIED/HOLD.
alter table public.ils_authenticated_e2e_invocation_bridge_contracts
  add column if not exists synthetic_actor_allowed boolean not null default false,
  add column if not exists synthetic_document_fixture_allowed boolean not null default false;

update public.ils_authenticated_e2e_invocation_bridge_contracts
set synthetic_actor_allowed = true,
    synthetic_document_fixture_allowed = true
where bridge_code = 'DOCUMENT_REAL_AUTH_V1'
  and critical_path_code = 'DOCUMENT_E2E'
  and invocation_mode = 'REAL_AUTHENTICATED'
  and requires_jwt = true
  and requires_verified_user = true
  and requires_correlation_id = true
  and requires_function_version = true
  and requires_function_sha256 = true
  and synthetic_allowed = false
  and fixture_only_allowed = false
  and external_action_required = false
  and production_access_allowed = false
  and active = true;

-- A single authenticated capture per Document E2E correlation ID. Existing historical
-- evidence is retained; the partial index only covers non-null Document E2E correlations.
create unique index if not exists ils_e2e_document_correlation_once_idx
  on public.ils_e2e_evidence (critical_path_code, invocation_correlation_id)
  where critical_path_code = 'DOCUMENT_E2E'
    and invocation_correlation_id is not null;

create or replace function public.ils_document_e2e_capture_and_bind(
  p_authenticated_user_id uuid,
  p_correlation_id text,
  p_function_slug text,
  p_function_version integer,
  p_function_sha256 text,
  p_evidence_code text,
  p_details jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $function$
declare
  v_existing public.ils_e2e_evidence%rowtype;
  v_evidence_id uuid;
  v_binding_id uuid;
  v_deployment_sha text;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;

  if p_authenticated_user_id is distinct from '82de1b27-5939-4f9e-bdce-313ed59ee7b1'::uuid
     or nullif(trim(p_correlation_id), '') is null
     or length(trim(p_correlation_id)) > 160
     or trim(p_correlation_id) !~ '^[A-Za-z0-9._:-]+$'
     or p_function_slug is distinct from 'ils-document-e2e-real'
     or p_function_version is distinct from 4
     or p_function_sha256 is null
     or p_function_sha256 !~ '^[0-9a-f]{64}$'
     or nullif(trim(p_evidence_code), '') is null
     or p_details is null
     or p_details->>'action' is distinct from 'CAPTURE_REAL_DOCUMENT_E2E_EVIDENCE'
     or p_details#>>'{document_fixture,fixture_code}' is distinct from 'ILS_TEST_DOCUMENT_FIXTURE_V1'
     or p_details#>>'{document_fixture,external_transmission}' is distinct from 'false'
     or p_details#>>'{document_fixture,persisted}' is distinct from 'false'
     or p_details#>>'{document_fixture,customer_data}' is distinct from 'false'
     or p_details->>'external_action' is distinct from 'false'
     or p_details->>'production_access' is distinct from 'false'
     or p_details->>'customer_data' is distinct from 'false'
     or p_details->>'persisted' is distinct from 'false' then
    raise exception 'DOCUMENT_E2E_CAPTURE_INPUT_INVALID';
  end if;

  -- Serialize retries for the same correlation before checking/inserting.
  perform pg_advisory_xact_lock(hashtextextended('DOCUMENT_E2E:' || trim(p_correlation_id), 0));

  if not exists (
    select 1
    from public.ils_test_synthetic_auth_handoffs h
    where h.synthetic_user_id = p_authenticated_user_id
      and h.correlation_id = trim(p_correlation_id)
      and h.status = 'CONSUMED'
      and h.consumed_at is not null
      and h.consumed_at >= h.issued_at
      and h.consumed_at <= h.expires_at
  ) then
    raise exception 'CONSUMED_TEST_HANDOFF_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.ils_authenticated_e2e_invocation_bridge_contracts b
    where b.bridge_code = 'DOCUMENT_REAL_AUTH_V1'
      and b.critical_path_code = 'DOCUMENT_E2E'
      and b.active = true
      and b.invocation_mode = 'REAL_AUTHENTICATED'
      and b.requires_jwt = true
      and b.requires_verified_user = true
      and b.requires_correlation_id = true
      and b.requires_function_version = true
      and b.requires_function_sha256 = true
      and b.synthetic_allowed = false
      and b.fixture_only_allowed = false
      and b.synthetic_actor_allowed = true
      and b.synthetic_document_fixture_allowed = true
      and b.external_action_required = false
      and b.production_access_allowed = false
  ) then
    raise exception 'DOCUMENT_E2E_ACTIVE_BRIDGE_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.ils_genuine_e2e_evidence_contract c
    where c.path_code = 'DOCUMENT_E2E'
      and c.evidence_class = 'GENUINE_AUTHENTICATED'
      and c.required_actor = 'TEST_SYNTHETIC_USER'
      and c.authenticated_invocation_required = true
      and c.real_external_action_required = false
      and c.synthetic_evidence_satisfies_release = false
      and c.customer_data_allowed = false
      and c.production_allowed = false
      and c.destructive_allowed = false
    order by c.created_at desc
    limit 1
  ) then
    raise exception 'DOCUMENT_E2E_EVIDENCE_CONTRACT_REQUIRED';
  end if;

  select d.deployment_sha256 into v_deployment_sha
  from public.ils_e2e_function_deployment_registry d
  where d.critical_path_code = 'DOCUMENT_E2E'
    and d.function_slug = p_function_slug
    and d.function_version = p_function_version
    and d.active = true
  limit 1;

  if v_deployment_sha is null or v_deployment_sha <> p_function_sha256 then
    raise exception 'DOCUMENT_E2E_ACTIVE_DEPLOYMENT_MISMATCH';
  end if;

  select e.* into v_existing
  from public.ils_e2e_evidence e
  where e.critical_path_code = 'DOCUMENT_E2E'
    and e.invocation_correlation_id = trim(p_correlation_id)
  for update;

  if found then
    if v_existing.evidence_code <> p_evidence_code
       or v_existing.evidence_class <> 'UNVERIFIED'
       or v_existing.provenance_class <> 'REAL_AUTHENTICATED'
       or v_existing.authenticated_user_id <> p_authenticated_user_id
       or v_existing.function_slug <> p_function_slug
       or v_existing.function_version <> p_function_version
       or v_existing.function_sha256 <> p_function_sha256
       or v_existing.source_type <> 'REAL_AUTHENTICATED_EDGE_FUNCTION'
       or v_existing.details::jsonb is distinct from p_details
       or not exists (
         select 1 from public.ils_document_e2e_real_evidence_bindings b
         where b.evidence_id = v_existing.id
           and b.bridge_code = 'DOCUMENT_REAL_AUTH_V1'
           and b.authenticated_user_id = p_authenticated_user_id
           and b.invocation_correlation_id = trim(p_correlation_id)
           and b.function_slug = p_function_slug
           and b.function_version = p_function_version
           and b.function_sha256 = p_function_sha256
       ) then
      raise exception 'DOCUMENT_E2E_CORRELATION_REPLAY_CONFLICT';
    end if;

    return jsonb_build_object(
      'evidence_id', v_existing.id,
      'binding_id', (select b.id from public.ils_document_e2e_real_evidence_bindings b where b.evidence_id = v_existing.id),
      'evidence_code', v_existing.evidence_code,
      'evidence_class', 'UNVERIFIED',
      'provenance_class', 'REAL_AUTHENTICATED',
      'replayed', true,
      'gate', 'HOLD'
    );
  end if;

  insert into public.ils_e2e_evidence (
    evidence_code, evidence_class, provenance_class, authenticated_user_id,
    invocation_correlation_id, function_slug, function_version, function_sha256,
    critical_path_code, source_type, details
  ) values (
    p_evidence_code, 'UNVERIFIED', 'REAL_AUTHENTICATED', p_authenticated_user_id,
    trim(p_correlation_id), p_function_slug, p_function_version, p_function_sha256,
    'DOCUMENT_E2E', 'REAL_AUTHENTICATED_EDGE_FUNCTION', p_details::text
  ) returning id into v_evidence_id;

  insert into public.ils_document_e2e_real_evidence_bindings (
    evidence_id, bridge_code, authenticated_user_id, invocation_correlation_id,
    function_slug, function_version, function_sha256
  ) values (
    v_evidence_id, 'DOCUMENT_REAL_AUTH_V1', p_authenticated_user_id,
    trim(p_correlation_id), p_function_slug, p_function_version, p_function_sha256
  ) returning id into v_binding_id;

  return jsonb_build_object(
    'evidence_id', v_evidence_id,
    'binding_id', v_binding_id,
    'evidence_code', p_evidence_code,
    'evidence_class', 'UNVERIFIED',
    'provenance_class', 'REAL_AUTHENTICATED',
    'replayed', false,
    'gate', 'HOLD'
  );
end;
$function$;

revoke all on function public.ils_document_e2e_capture_and_bind(uuid,text,text,integer,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.ils_document_e2e_capture_and_bind(uuid,text,text,integer,text,text,jsonb) to service_role;

     or nullif(trim(p_evidence_code), '') is null
     or p_details is null then
    raise exception 'DOCUMENT_E2E_CAPTURE_INPUT_INVALID';
  end if;

  -- Serialize retries for the same correlation before checking/inserting.
  perform pg_advisory_xact_lock(hashtextextended('DOCUMENT_E2E:' || trim(p_correlation_id), 0));

  if not exists (
    select 1
    from public.ils_test_synthetic_auth_handoffs h
    where h.synthetic_user_id = p_authenticated_user_id
      and h.correlation_id = trim(p_correlation_id)
      and h.status = 'CONSUMED'
      and h.consumed_at is not null
      and h.consumed_at >= h.issued_at
      and h.consumed_at <= h.expires_at
  ) then
    raise exception 'CONSUMED_TEST_HANDOFF_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.ils_authenticated_e2e_invocation_bridge_contracts b
    where b.bridge_code = 'DOCUMENT_REAL_AUTH_V1'
      and b.critical_path_code = 'DOCUMENT_E2E'
      and b.active = true
      and b.invocation_mode = 'REAL_AUTHENTICATED'
      and b.requires_jwt = true
      and b.requires_verified_user = true
      and b.requires_correlation_id = true
      and b.requires_function_version = true
      and b.requires_function_sha256 = true
      and b.synthetic_allowed = false
      and b.fixture_only_allowed = false
      and b.synthetic_actor_allowed = true
      and b.synthetic_document_fixture_allowed = true
      and b.external_action_required = false
      and b.production_access_allowed = false
  ) then
    raise exception 'DOCUMENT_E2E_ACTIVE_BRIDGE_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.ils_genuine_e2e_evidence_contract c
    where c.path_code = 'DOCUMENT_E2E'
      and c.evidence_class = 'GENUINE_AUTHENTICATED'
      and c.required_actor = 'TEST_SYNTHETIC_USER'
      and c.authenticated_invocation_required = true
      and c.real_external_action_required = false
      and c.synthetic_evidence_satisfies_release = false
      and c.customer_data_allowed = false
      and c.production_allowed = false
      and c.destructive_allowed = false
    order by c.created_at desc
    limit 1
  ) then
    raise exception 'DOCUMENT_E2E_EVIDENCE_CONTRACT_REQUIRED';
  end if;

  select d.deployment_sha256 into v_deployment_sha
  from public.ils_e2e_function_deployment_registry d
  where d.critical_path_code = 'DOCUMENT_E2E'
    and d.function_slug = p_function_slug
    and d.function_version = p_function_version
    and d.active = true
  limit 1;

  if v_deployment_sha is null or v_deployment_sha <> p_function_sha256 then
    raise exception 'DOCUMENT_E2E_ACTIVE_DEPLOYMENT_MISMATCH';
  end if;

  select e.* into v_existing
  from public.ils_e2e_evidence e
  where e.critical_path_code = 'DOCUMENT_E2E'
    and e.invocation_correlation_id = trim(p_correlation_id)
  for update;

  if found then
    if v_existing.evidence_code <> p_evidence_code
       or v_existing.evidence_class <> 'UNVERIFIED'
       or v_existing.provenance_class <> 'REAL_AUTHENTICATED'
       or v_existing.authenticated_user_id <> p_authenticated_user_id
       or v_existing.function_slug <> p_function_slug
       or v_existing.function_version <> p_function_version
       or v_existing.function_sha256 <> p_function_sha256
       or v_existing.source_type <> 'REAL_AUTHENTICATED_EDGE_FUNCTION'
       or not exists (
         select 1 from public.ils_document_e2e_real_evidence_bindings b
         where b.evidence_id = v_existing.id
           and b.bridge_code = 'DOCUMENT_REAL_AUTH_V1'
           and b.authenticated_user_id = p_authenticated_user_id
           and b.invocation_correlation_id = trim(p_correlation_id)
           and b.function_slug = p_function_slug
           and b.function_version = p_function_version
           and b.function_sha256 = p_function_sha256
       ) then
      raise exception 'DOCUMENT_E2E_CORRELATION_REPLAY_CONFLICT';
    end if;

    return jsonb_build_object(
      'evidence_id', v_existing.id,
      'binding_id', (select b.id from public.ils_document_e2e_real_evidence_bindings b where b.evidence_id = v_existing.id),
      'evidence_code', v_existing.evidence_code,
      'evidence_class', 'UNVERIFIED',
      'provenance_class', 'REAL_AUTHENTICATED',
      'replayed', true,
      'gate', 'HOLD'
    );
  end if;

  insert into public.ils_e2e_evidence (
    evidence_code, evidence_class, provenance_class, authenticated_user_id,
    invocation_correlation_id, function_slug, function_version, function_sha256,
    critical_path_code, source_type, details
  ) values (
    p_evidence_code, 'UNVERIFIED', 'REAL_AUTHENTICATED', p_authenticated_user_id,
    trim(p_correlation_id), p_function_slug, p_function_version, p_function_sha256,
    'DOCUMENT_E2E', 'REAL_AUTHENTICATED_EDGE_FUNCTION', p_details::text
  ) returning id into v_evidence_id;

  insert into public.ils_document_e2e_real_evidence_bindings (
    evidence_id, bridge_code, authenticated_user_id, invocation_correlation_id,
    function_slug, function_version, function_sha256
  ) values (
    v_evidence_id, 'DOCUMENT_REAL_AUTH_V1', p_authenticated_user_id,
    trim(p_correlation_id), p_function_slug, p_function_version, p_function_sha256
  ) returning id into v_binding_id;

  return jsonb_build_object(
    'evidence_id', v_evidence_id,
    'binding_id', v_binding_id,
    'evidence_code', p_evidence_code,
    'evidence_class', 'UNVERIFIED',
    'provenance_class', 'REAL_AUTHENTICATED',
    'replayed', false,
    'gate', 'HOLD'
  );
end;
$function$;

revoke all on function public.ils_document_e2e_capture_and_bind(uuid,text,text,integer,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.ils_document_e2e_capture_and_bind(uuid,text,text,integer,text,text,jsonb) to service_role;
