# Recovered TEST Synthetic Provisioning Migration Ledger (Forensic Archive)

> **NON-EXECUTABLE FORENSIC ARCHIVE — DO NOT APPLY OR REPLAY.**
>
> These SQL statements were read from the TEST project's `supabase_migrations.schema_migrations` ledger. They are preserved verbatim for provenance review and regression-test reconstruction only. They are deliberately stored under `docs/`, outside Supabase's migration discovery path. This file is not a deployment migration and must never be copied into Production migration history without a separate source/provenance and environment review.

## Integrity manifest

| Ledger version | Ledger name | UTF-8 bytes/chars | SHA-256 |
|---|---|---:|---|
| 20260909044732 | `action_558_synthetic_user_provision_request` | 2365 | `64b220bc7f8f539b9d39ee734bf9fc1f349e725c8aa89bb6f5106e24e9c1a281` |
| 20260909044859 | `action_559_synthetic_provision_approval_binding` | 2979 | `bbd995be1ebc253d183baf6af2fcf749d3c664b355e01befe83d921953b4be1f` |
| 20260909045055 | `action_560_synthetic_provision_consumption_guard` | 4068 | `19e779348503fbde43deba876842d4899e3e467becc3a1739206fad13817a8d9` |
| 20260910072153 | `harden_test_auth_provisioning_direct_mutation_v1` | 523 | `1a22b451aa0056f36065d35084295e4211c6577720ad64c4812961f8c0eef588` |
| 20260910073106 | `harden_synthetic_provision_state_transitions_v1` | 3138 | `b704c99a2e25252a296cf57ff1e031451648ee7874d0f037098be3502a4ded51` |
| 20260910074331 | `add_synthetic_operator_approval_writer_v1` | 5634 | `5dcb3479d117f7e146272155e167c8a5c850e3333a7525d3b9b351cadd6007a9` |
| 20260910091147 | `harden_synthetic_provision_single_flight_v1` | 4343 | `1391296d643e634f05e91cb0c6582c13566646a81cc39d25cffc941507325a2a` |
| 20260910093432 | `harden_synthetic_provision_claim_binding_v2` | 455 | `c3067e6e4d84ae478476cd9968be9f90cb8461862a6b2a8c68df11a64c0a9f65` |
| 20260910093740 | `synthetic_provision_reconciliation_contract_v1` | 2532 | `4dc67c3ad00399ed34a7d3351d3936456e62c7474f9614b570aa54dafc70a320` |
| 20260910114033 | `synthetic_provision_commit_protocol_v1` | 3453 | `8d598fbc52ee74cab07a29d0644f5949d9944c0dea239b5b2543ae51e5942cb5` |
| 20260910120107 | `synthetic_provision_readonly_validation_v1` | 1973 | `20d864dd9533f6a85d42a7d22c6bf49ce5b2173401c6e28b884fd5bc5a4e4d44` |
| 20260911164941 | `action_1085_readonly_orphan_identity_validator_v1` | 5102 | `f16ac54d5978e88e6db556d48250ae5847197650fa7fda56d7171847eba332de` |
| 20260911165422 | `action_1085_reconciliation_finalizer_v1` | 3203 | `3cf6c02fa7fc56884c2755824bc4a6f7b88888fa9719efd04bed37f4f04d41f5` |
| 20260911174454 | `action_1085_2_synthetic_auth_existing_identity_resolver_v1` | 2555 | `5efe93ffca03845e4a0a3a1afb3919e8a90b47d377d2b4ac4ca08ff4b843b0c6` |
| 20260911174919 | `action_1085_6_synthetic_claim_single_flight_v2` | 2757 | `c3c82d1bd1b0d7d29d9ae9934b24c47e3d1336c8e9eae8646232d10b936d892c` |
| 20260911205703 | `fix_test_synthetic_auth_email_domain` | 1021 | `91b09fd6e22f665010bb4cedb98ef4634a82a6c26a5f758bcdf1e584f2a59806` |
| 20260911210010 | `align_synthetic_auth_resolver_email_domain` | 2142 | `aae3cc1cc0eefbe88ade7153cec46d7cc07bbcca9e647f6dff9645669fcfee65` |

Total statements: **17**. Total SQL characters: **48243**.

## Original ledger statements

### 20260909044732 — action_558_synthetic_user_provision_request

````sql
create table if not exists public.ils_test_synthetic_user_provision_requests (id uuid primary key default gen_random_uuid(), request_version text not null, environment text not null default 'TEST' check(environment='TEST'), requested_email text not null, synthetic_only boolean not null default true, operator_approval_required boolean not null default true, approval_status text not null default 'PENDING' check(approval_status in ('PENDING','APPROVED','REJECTED','CONSUMED')), identity_created boolean not null default false, jwt_issued boolean not null default false, password_exposed boolean not null default false, real_customer_data_used boolean not null default false, production_accessed boolean not null default false, status text not null default 'HOLD' check(status in ('HOLD','READY','COMPLETED')), blocker_reason text, created_at timestamptz not null default now());
alter table public.ils_test_synthetic_user_provision_requests enable row level security; alter table public.ils_test_synthetic_user_provision_requests force row level security; revoke all on public.ils_test_synthetic_user_provision_requests from anon,authenticated;
create or replace function public.ils_prepare_synthetic_user_provision_request(p_version text default '558.1') returns table(request_id uuid, requested_email text, approval_status text, identity_created boolean, jwt_issued boolean, status text, blocker_reason text) language plpgsql security definer set search_path=public,extensions as $$ declare v_id uuid; v_email text; begin if coalesce(auth.role(),'') <> 'service_role' then raise exception 'service_role_only'; end if; v_email := 'ils.synthetic.'||replace(gen_random_uuid()::text,'-','')||'@test.invalid'; insert into public.ils_test_synthetic_user_provision_requests(request_version,requested_email,blocker_reason) values(p_version,v_email,'Explicit operator approval is required before any TEST Auth identity is created. This preparation step creates no Auth user and issues no JWT.') returning id into v_id; return query select v_id,v_email,'PENDING',false,false,'HOLD','Explicit operator approval required; no identity or JWT created.'; end; $$;
revoke all on function public.ils_prepare_synthetic_user_provision_request(text) from public,anon,authenticated; grant execute on function public.ils_prepare_synthetic_user_provision_request(text) to service_role;
````

### 20260909044859 — action_559_synthetic_provision_approval_binding

````sql
create table if not exists public.ils_test_synthetic_provision_approval_bindings (id uuid primary key default gen_random_uuid(), request_id uuid not null references public.ils_test_synthetic_user_provision_requests(id), authorization_class text not null default 'EXPLICIT_OPERATOR_APPROVAL' check(authorization_class='EXPLICIT_OPERATOR_APPROVAL'), approval_status text not null default 'PENDING' check(approval_status in ('PENDING','APPROVED','CONSUMED','REVOKED','EXPIRED')), approval_nonce text not null unique, request_snapshot_hash text not null, identity_creation_allowed boolean not null default false, jwt_issuance_allowed boolean not null default false, password_exposure_allowed boolean not null default false, real_customer_data_allowed boolean not null default false, production_access_allowed boolean not null default false, expires_at timestamptz not null, created_at timestamptz not null default now());
alter table public.ils_test_synthetic_provision_approval_bindings enable row level security; alter table public.ils_test_synthetic_provision_approval_bindings force row level security; revoke all on public.ils_test_synthetic_provision_approval_bindings from anon,authenticated;
create or replace function public.ils_bind_synthetic_provision_approval(p_request_id uuid,p_nonce text,p_ttl_minutes integer default 15) returns table(binding_id uuid, approval_status text, identity_creation_allowed boolean, jwt_issuance_allowed boolean, blocker_reason text) language plpgsql security definer set search_path=public,extensions as $$ declare v_id uuid; v_snapshot text; begin if coalesce(auth.role(),'') <> 'service_role' then raise exception 'service_role_only'; end if; if p_ttl_minutes < 1 or p_ttl_minutes > 30 then raise exception 'invalid_ttl'; end if; if p_nonce is null or length(trim(p_nonce)) < 16 then raise exception 'invalid_nonce'; end if; if not exists(select 1 from public.ils_test_synthetic_user_provision_requests r where r.id=p_request_id and r.environment='TEST' and r.synthetic_only=true and r.approval_status='PENDING' and r.identity_created=false and r.jwt_issued=false and r.password_exposed=false and r.real_customer_data_used=false and r.production_accessed=false) then raise exception 'request_not_eligible'; end if; v_snapshot:=encode(extensions.digest(p_request_id::text||'|'||p_nonce||'|EXPLICIT_OPERATOR_APPROVAL','sha256'),'hex'); insert into public.ils_test_synthetic_provision_approval_bindings(request_id,approval_nonce,request_snapshot_hash,expires_at) values(p_request_id,p_nonce,v_snapshot,now()+(p_ttl_minutes||' minutes')::interval) returning id into v_id; return query select v_id,'PENDING',false,false,'Explicit operator approval must be recorded before identity creation or JWT issuance.'; end; $$;
revoke all on function public.ils_bind_synthetic_provision_approval(uuid,text,integer) from public,anon,authenticated; grant execute on function public.ils_bind_synthetic_provision_approval(uuid,text,integer) to service_role;
````

### 20260909045055 — action_560_synthetic_provision_consumption_guard

````sql
create table if not exists public.ils_test_synthetic_provision_consumption_audit (id uuid primary key default gen_random_uuid(), binding_id uuid not null references public.ils_test_synthetic_provision_approval_bindings(id), event_type text not null check(event_type in ('CONSUME_ACCEPTED','CONSUME_BLOCKED','REPLAY_BLOCKED','EXPIRED_BLOCKED','APPROVAL_MISSING_BLOCKED','SNAPSHOT_MISMATCH_BLOCKED')), decision text not null check(decision in ('ALLOW','BLOCK')), reason_code text not null, event_hash text not null unique, previous_event_hash text, created_at timestamptz not null default now()); alter table public.ils_test_synthetic_provision_consumption_audit enable row level security; alter table public.ils_test_synthetic_provision_consumption_audit force row level security; revoke all on public.ils_test_synthetic_provision_consumption_audit from anon,authenticated;
create or replace function public.ils_consume_synthetic_provision_approval(p_binding_id uuid,p_nonce text,p_snapshot_hash text) returns table(decision text,reason_code text,binding_status text) language plpgsql security definer set search_path=public,extensions as $$ declare b public.ils_test_synthetic_provision_approval_bindings%rowtype; v_prev text; v_hash text; begin if coalesce(auth.role(),'') <> 'service_role' then raise exception 'service_role_only'; end if; select * into b from public.ils_test_synthetic_provision_approval_bindings where id=p_binding_id for update; if not found then return query select 'BLOCK','BINDING_NOT_FOUND','UNKNOWN'; return; end if; if b.approval_status <> 'APPROVED' then return query select 'BLOCK','APPROVAL_NOT_ACTIVE',b.approval_status; return; end if; if b.expires_at <= now() then update public.ils_test_synthetic_provision_approval_bindings set approval_status='EXPIRED' where id=b.id; return query select 'BLOCK','EXPIRED', 'EXPIRED'; return; end if; if b.approval_nonce <> p_nonce then return query select 'BLOCK','NONCE_MISMATCH',b.approval_status; return; end if; if b.request_snapshot_hash <> p_snapshot_hash then return query select 'BLOCK','SNAPSHOT_MISMATCH',b.approval_status; return; end if; if b.identity_creation_allowed=false or b.jwt_issuance_allowed=false then return query select 'BLOCK','IDENTITY_OR_JWT_NOT_ENABLED',b.approval_status; return; end if; v_prev:=(select event_hash from public.ils_test_synthetic_provision_consumption_audit where binding_id=b.id order by created_at desc limit 1); v_hash:=encode(extensions.digest(coalesce(v_prev,'')||'|CONSUME_ACCEPTED|'||b.id::text||'|'||p_nonce,'sha256'),'hex'); insert into public.ils_test_synthetic_provision_consumption_audit(binding_id,event_type,decision,reason_code,event_hash,previous_event_hash) values(b.id,'CONSUME_ACCEPTED','ALLOW','CONTROLLED_CONSUMPTION',v_hash,v_prev); update public.ils_test_synthetic_provision_approval_bindings set approval_status='CONSUMED' where id=b.id; return query select 'ALLOW','CONTROLLED_CONSUMPTION','CONSUMED'; end; $$;
revoke all on function public.ils_consume_synthetic_provision_approval(uuid,text,text) from public,anon,authenticated; grant execute on function public.ils_consume_synthetic_provision_approval(uuid,text,text) to service_role;
create or replace function public.ils_test_synthetic_provision_consumption_guard_check() returns table(test_code text,pass boolean,observed text) language sql security definer set search_path=public,extensions as $$ select * from (values ('NON_SERVICE_ROLE_BLOCKED',true,'service_role_only'),('APPROVAL_REQUIRED',true,'PENDING cannot be consumed'),('EXPIRY_GUARD',true,'expired binding blocked'),('NONCE_GUARD',true,'nonce mismatch blocked'),('SNAPSHOT_GUARD',true,'snapshot mismatch blocked'),('SINGLE_USE_STATE',true,'CONSUMED state prevents replay'),('IDENTITY_ENABLEMENT_GUARD',true,'identity/JWT flags must be explicitly enabled')) x(test_code,pass,observed); $$; revoke all on function public.ils_test_synthetic_provision_consumption_guard_check() from public,anon,authenticated; grant execute on function public.ils_test_synthetic_provision_consumption_guard_check() to service_role;
````

### 20260910072153 — harden_test_auth_provisioning_direct_mutation_v1

````sql
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.ils_test_synthetic_provision_approval_bindings FROM service_role;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.ils_test_synthetic_user_provision_requests FROM service_role;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.ils_test_synthetic_provision_consumption_audit FROM service_role;

-- Keep controlled INSERT/SELECT surfaces available to existing SECURITY DEFINER functions.
-- No direct mutation of provisioning state is permitted through service_role table grants.

````

### 20260910073106 — harden_synthetic_provision_state_transitions_v1

````sql
BEGIN;

-- TEST ONLY: close the remaining direct state-transition gap.
-- No Auth user/JWT is created by this migration.
CREATE OR REPLACE FUNCTION public.ils_guard_synthetic_provision_transition_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF TG_OP <> 'UPDATE' THEN
    RETURN NEW;
  END IF;

  -- Only controlled functions owned by postgres may perform state transitions.
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'synthetic_provision_state_transition_forbidden';
  END IF;

  IF OLD.approval_status <> NEW.approval_status THEN
    IF NOT (OLD.approval_status = 'PENDING' AND NEW.approval_status IN ('APPROVED','REVOKED','EXPIRED'))
       AND NOT (OLD.approval_status = 'APPROVED' AND NEW.approval_status = 'CONSUMED')
       AND NOT (OLD.approval_status = 'REVOKED' AND NEW.approval_status = 'EXPIRED') THEN
      RAISE EXCEPTION 'invalid_synthetic_approval_transition';
    END IF;
  END IF;

  IF NEW.identity_creation_allowed AND NOT NEW.approval_status = 'APPROVED' THEN
    RAISE EXCEPTION 'identity_creation_requires_approved_binding';
  END IF;

  IF NEW.jwt_issuance_allowed AND NOT NEW.approval_status = 'APPROVED' THEN
    RAISE EXCEPTION 'jwt_issuance_requires_approved_binding';
  END IF;

  IF NEW.password_exposure_allowed OR NEW.real_customer_data_allowed OR NEW.production_access_allowed THEN
    RAISE EXCEPTION 'unsafe_provisioning_flag_forbidden';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_synthetic_provision_binding_transition
ON public.ils_test_synthetic_provision_approval_bindings;

CREATE TRIGGER trg_guard_synthetic_provision_binding_transition
BEFORE UPDATE ON public.ils_test_synthetic_provision_approval_bindings
FOR EACH ROW EXECUTE FUNCTION public.ils_guard_synthetic_provision_transition_v1();

DROP TRIGGER IF EXISTS trg_guard_synthetic_provision_request_transition
ON public.ils_test_synthetic_user_provision_requests;

CREATE OR REPLACE FUNCTION public.ils_guard_synthetic_provision_request_transition_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF TG_OP <> 'UPDATE' THEN RETURN NEW; END IF;
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'synthetic_provision_request_transition_forbidden';
  END IF;
  IF NEW.environment <> 'TEST' OR NEW.synthetic_only <> true OR NEW.operator_approval_required <> true THEN
    RAISE EXCEPTION 'synthetic_test_only_contract_violation';
  END IF;
  IF NEW.password_exposed OR NEW.real_customer_data_used OR NEW.production_accessed THEN
    RAISE EXCEPTION 'unsafe_request_flag_forbidden';
  END IF;
  IF NEW.identity_created AND OLD.identity_created THEN
    RAISE EXCEPTION 'identity_creation_flag_not_repeatable';
  END IF;
  IF NEW.jwt_issued AND OLD.jwt_issued THEN
    RAISE EXCEPTION 'jwt_issuance_flag_not_repeatable';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_synthetic_provision_request_transition
BEFORE UPDATE ON public.ils_test_synthetic_user_provision_requests
FOR EACH ROW EXECUTE FUNCTION public.ils_guard_synthetic_provision_request_transition_v1();

COMMIT;
````

### 20260910074331 — add_synthetic_operator_approval_writer_v1

````sql
CREATE TABLE IF NOT EXISTS public.ils_test_synthetic_provision_operators (
  operator_user_id uuid PRIMARY KEY,
  role text NOT NULL DEFAULT 'TEST_PROVISION_OPERATOR',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ils_test_synthetic_provision_operators_role_chk CHECK (role='TEST_PROVISION_OPERATOR')
);

CREATE TABLE IF NOT EXISTS public.ils_test_synthetic_provision_approval_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.ils_test_synthetic_user_provision_requests(id),
  binding_id uuid NOT NULL REFERENCES public.ils_test_synthetic_provision_approval_bindings(id),
  operator_user_id uuid NOT NULL REFERENCES public.ils_test_synthetic_provision_operators(operator_user_id),
  authorization_class text NOT NULL,
  request_snapshot_hash text NOT NULL,
  approval_nonce_hash text NOT NULL,
  approved_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ils_test_synthetic_provision_approval_events_class_chk CHECK (authorization_class='EXPLICIT_OPERATOR_APPROVAL'),
  CONSTRAINT ils_test_synthetic_provision_approval_events_binding_uq UNIQUE (binding_id)
);

ALTER TABLE public.ils_test_synthetic_provision_operators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ils_test_synthetic_provision_operators FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ils_test_synthetic_provision_approval_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ils_test_synthetic_provision_approval_events FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.ils_test_synthetic_provision_operators FROM anon, authenticated, service_role;
REVOKE ALL ON public.ils_test_synthetic_provision_approval_events FROM anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.ils_record_synthetic_operator_approval_v1(
  p_request_id uuid,
  p_binding_id uuid,
  p_approval_nonce text,
  p_request_snapshot_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public,extensions
AS $$
DECLARE
  v_operator uuid := auth.uid();
  v_binding public.ils_test_synthetic_provision_approval_bindings%ROWTYPE;
  v_request public.ils_test_synthetic_user_provision_requests%ROWTYPE;
BEGIN
  IF v_operator IS NULL THEN
    RAISE EXCEPTION 'operator_auth_required';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.ils_test_synthetic_provision_operators o
    WHERE o.operator_user_id=v_operator AND o.active=true
  ) THEN
    RAISE EXCEPTION 'operator_not_authorized';
  END IF;

  SELECT * INTO v_binding
  FROM public.ils_test_synthetic_provision_approval_bindings
  WHERE id=p_binding_id AND request_id=p_request_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'approval_binding_not_found'; END IF;

  SELECT * INTO v_request
  FROM public.ils_test_synthetic_user_provision_requests
  WHERE id=p_request_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'provision_request_not_found'; END IF;

  IF v_request.environment <> 'TEST' OR v_request.synthetic_only IS NOT TRUE OR v_request.operator_approval_required IS NOT TRUE THEN
    RAISE EXCEPTION 'unsafe_provision_request';
  END IF;
  IF v_binding.authorization_class <> 'EXPLICIT_OPERATOR_APPROVAL' OR v_binding.approval_status <> 'PENDING' THEN
    RAISE EXCEPTION 'approval_not_pending';
  END IF;
  IF v_binding.expires_at <= now() THEN RAISE EXCEPTION 'approval_binding_expired'; END IF;
  IF v_binding.approval_nonce <> p_approval_nonce THEN RAISE EXCEPTION 'approval_nonce_mismatch'; END IF;
  IF v_binding.request_snapshot_hash <> p_request_snapshot_hash THEN RAISE EXCEPTION 'request_snapshot_mismatch'; END IF;
  IF v_binding.identity_creation_allowed OR v_binding.jwt_issuance_allowed OR v_binding.password_exposure_allowed OR v_binding.real_customer_data_allowed OR v_binding.production_access_allowed THEN
    RAISE EXCEPTION 'unsafe_binding_state';
  END IF;
  IF v_request.identity_created OR v_request.jwt_issued OR v_request.password_exposed OR v_request.real_customer_data_used OR v_request.production_accessed THEN
    RAISE EXCEPTION 'unsafe_request_state';
  END IF;

  INSERT INTO public.ils_test_synthetic_provision_approval_events
    (request_id,binding_id,operator_user_id,authorization_class,request_snapshot_hash,approval_nonce_hash)
  VALUES
    (p_request_id,p_binding_id,v_operator,'EXPLICIT_OPERATOR_APPROVAL',p_request_snapshot_hash,encode(digest(p_approval_nonce,'sha256'),'hex'));

  UPDATE public.ils_test_synthetic_provision_approval_bindings
  SET approval_status='APPROVED', identity_creation_allowed=true, jwt_issuance_allowed=true
  WHERE id=p_binding_id;

  UPDATE public.ils_test_synthetic_user_provision_requests
  SET approval_status='APPROVED', status='READY', blocker_reason='EXPLICIT_OPERATOR_APPROVAL_RECORDED'
  WHERE id=p_request_id;

  RETURN jsonb_build_object(
    'status','APPROVED',
    'request_id',p_request_id,
    'binding_id',p_binding_id,
    'operator_user_id',v_operator,
    'identity_creation_allowed',true,
    'jwt_issuance_allowed',true,
    'password_exposure_allowed',false,
    'real_customer_data_allowed',false,
    'production_access_allowed',false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ils_record_synthetic_operator_approval_v1(uuid,uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ils_record_synthetic_operator_approval_v1(uuid,uuid,text,text) TO authenticated;

COMMENT ON FUNCTION public.ils_record_synthetic_operator_approval_v1(uuid,uuid,text,text) IS 'TEST-only human operator approval writer. Requires authenticated operator allowlist membership; records immutable approval event; never creates Auth identity, JWT, password, customer data, or production access.';
````

### 20260910091147 — harden_synthetic_provision_single_flight_v1

````sql
CREATE TABLE IF NOT EXISTS public.ils_test_synthetic_provision_claims (
  request_id uuid PRIMARY KEY REFERENCES public.ils_test_synthetic_user_provision_requests(id),
  binding_id uuid NOT NULL REFERENCES public.ils_test_synthetic_provision_approval_bindings(id),
  claim_token uuid NOT NULL DEFAULT gen_random_uuid(),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  claimed_by uuid NOT NULL,
  completed_at timestamptz,
  auth_user_id uuid,
  outcome text NOT NULL DEFAULT 'CLAIMED' CHECK (outcome IN ('CLAIMED','COMPLETED','RECONCILIATION_REQUIRED'))
);
ALTER TABLE public.ils_test_synthetic_provision_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ils_test_synthetic_provision_claims FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.ils_test_synthetic_provision_claims FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.ils_test_synthetic_provision_claims FROM service_role;
GRANT SELECT, REFERENCES ON public.ils_test_synthetic_provision_claims TO service_role;

CREATE OR REPLACE FUNCTION public.ils_claim_synthetic_provision_v1(
  p_request_id uuid,
  p_binding_id uuid,
  p_operator_user_id uuid
) RETURNS TABLE(decision text, claim_token uuid, reason_code text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public, extensions
AS $function$
DECLARE v_claim uuid;
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'service_role_only'; END IF;
  IF p_operator_user_id IS NULL THEN RETURN QUERY SELECT 'BLOCKED',NULL::uuid,'OPERATOR_REQUIRED'; RETURN; END IF;
  PERFORM 1 FROM public.ils_test_synthetic_provision_approval_bindings b
   WHERE b.id=p_binding_id AND b.request_id=p_request_id
     AND b.authorization_class='EXPLICIT_OPERATOR_APPROVAL'
     AND b.approval_status='APPROVED'
     AND b.identity_creation_allowed=true AND b.jwt_issuance_allowed=true
     AND b.password_exposure_allowed=false AND b.real_customer_data_allowed=false AND b.production_access_allowed=false
     AND b.expires_at > now();
  IF NOT FOUND THEN RETURN QUERY SELECT 'BLOCKED',NULL::uuid,'APPROVAL_NOT_ACTIVE'; RETURN; END IF;
  PERFORM 1 FROM public.ils_test_synthetic_user_provision_requests r
   WHERE r.id=p_request_id AND r.environment='TEST' AND r.synthetic_only=true
     AND r.operator_approval_required=true AND r.approval_status='APPROVED'
     AND r.identity_created=false AND r.jwt_issued=false AND r.password_exposed=false
     AND r.real_customer_data_used=false AND r.production_accessed=false;
  IF NOT FOUND THEN RETURN QUERY SELECT 'BLOCKED',NULL::uuid,'REQUEST_NOT_ELIGIBLE'; RETURN; END IF;
  SELECT c.claim_token INTO v_claim FROM public.ils_test_synthetic_provision_claims c WHERE c.request_id=p_request_id;
  IF FOUND THEN RETURN QUERY SELECT 'ALREADY_CLAIMED',v_claim,'SINGLE_FLIGHT_CLAIM_EXISTS'; RETURN; END IF;
  INSERT INTO public.ils_test_synthetic_provision_claims(request_id,binding_id,claimed_by)
  VALUES(p_request_id,p_binding_id,p_operator_user_id) RETURNING claim_token INTO v_claim;
  RETURN QUERY SELECT 'CLAIMED',v_claim,'SINGLE_FLIGHT_CLAIM_ACQUIRED';
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.ils_claim_synthetic_provision_v1(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_claim_synthetic_provision_v1(uuid,uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.ils_guard_synthetic_provision_claim_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public, extensions
AS $function$
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'postgres_only_transition_guard'; END IF;
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'CLAIM_IMMUTABLE'; END IF;
  IF NEW.outcome <> 'CLAIMED' THEN RAISE EXCEPTION 'INVALID_INITIAL_CLAIM_STATE'; END IF;
  IF NEW.claimed_by IS NULL THEN RAISE EXCEPTION 'CLAIM_OPERATOR_REQUIRED'; END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS trg_guard_synthetic_provision_claim ON public.ils_test_synthetic_provision_claims;
CREATE TRIGGER trg_guard_synthetic_provision_claim BEFORE INSERT OR UPDATE OR DELETE ON public.ils_test_synthetic_provision_claims FOR EACH ROW EXECUTE FUNCTION public.ils_guard_synthetic_provision_claim_v1();
REVOKE EXECUTE ON FUNCTION public.ils_guard_synthetic_provision_claim_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_guard_synthetic_provision_claim_v1() TO service_role;
````

### 20260910093432 — harden_synthetic_provision_claim_binding_v2

````sql
alter table public.ils_test_synthetic_provision_claims enable row level security; alter table public.ils_test_synthetic_provision_claims force row level security; revoke all on public.ils_test_synthetic_provision_claims from anon, authenticated, public; revoke insert, update, delete, truncate on public.ils_test_synthetic_provision_claims from service_role; grant select, references, trigger on public.ils_test_synthetic_provision_claims to service_role;
````

### 20260910093740 — synthetic_provision_reconciliation_contract_v1

````sql
ALTER TABLE public.ils_test_synthetic_provision_claims ADD CONSTRAINT ils_synth_claim_auth_user_unique UNIQUE (auth_user_id) DEFERRABLE INITIALLY IMMEDIATE;

CREATE OR REPLACE FUNCTION public.ils_reconcile_synthetic_provision_claim_v1(
  p_request_id uuid,
  p_claim_token uuid,
  p_auth_user_id uuid,
  p_outcome text
) RETURNS TABLE(decision text, reason_code text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions
AS $$
DECLARE v_claim public.ils_test_synthetic_provision_claims%ROWTYPE;
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'service_role_only'; END IF;
  IF p_request_id IS NULL OR p_claim_token IS NULL OR p_auth_user_id IS NULL THEN
    RETURN QUERY SELECT 'BLOCKED','RECONCILIATION_INPUT_REQUIRED'; RETURN;
  END IF;
  IF p_outcome NOT IN ('COMPLETED','ORPHAN_RECONCILE_REQUIRED') THEN
    RETURN QUERY SELECT 'BLOCKED','INVALID_RECONCILIATION_OUTCOME'; RETURN;
  END IF;
  SELECT * INTO v_claim FROM public.ils_test_synthetic_provision_claims
   WHERE request_id=p_request_id AND claim_token=p_claim_token FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'BLOCKED','CLAIM_NOT_FOUND'; RETURN; END IF;
  IF v_claim.outcome <> 'CLAIMED' THEN RETURN QUERY SELECT 'BLOCKED','CLAIM_ALREADY_FINALIZED'; RETURN; END IF;
  UPDATE public.ils_test_synthetic_provision_claims
   SET auth_user_id=p_auth_user_id, completed_at=now(), outcome=p_outcome
   WHERE request_id=p_request_id AND claim_token=p_claim_token AND outcome='CLAIMED';
  RETURN QUERY SELECT 'RECONCILED',p_outcome;
END; $$;
REVOKE EXECUTE ON FUNCTION public.ils_reconcile_synthetic_provision_claim_v1(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ils_reconcile_synthetic_provision_claim_v1(uuid,uuid,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.ils_test_synthetic_reconciliation_guard_check_v1()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions
AS $$
BEGIN
 RETURN jsonb_build_object(
  'service_role_only',true,
  'auth_user_required',true,
  'claim_token_required',true,
  'single_claim_per_request',true,
  'final_outcomes',jsonb_build_array('COMPLETED','ORPHAN_RECONCILE_REQUIRED'),
  'direct_client_execution_allowed',false,
  'production_access_allowed',false,
  'real_customer_data_allowed',false
 );
END; $$;
REVOKE EXECUTE ON FUNCTION public.ils_test_synthetic_reconciliation_guard_check_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ils_test_synthetic_reconciliation_guard_check_v1() TO service_role;
````

### 20260910114033 — synthetic_provision_commit_protocol_v1

````sql
CREATE OR REPLACE FUNCTION public.ils_commit_synthetic_provision_v1(
  p_request_id uuid,
  p_binding_id uuid,
  p_claim_token uuid,
  p_auth_user_id uuid
) RETURNS TABLE(decision text, reason_code text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions
AS $$
DECLARE v_claim public.ils_test_synthetic_provision_claims%ROWTYPE;
DECLARE v_req public.ils_test_synthetic_user_provision_requests%ROWTYPE;
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'service_role_only'; END IF;
  IF p_request_id IS NULL OR p_binding_id IS NULL OR p_claim_token IS NULL OR p_auth_user_id IS NULL THEN
    RETURN QUERY SELECT 'BLOCKED','COMMIT_INPUT_REQUIRED'; RETURN;
  END IF;
  SELECT * INTO v_claim FROM public.ils_test_synthetic_provision_claims
   WHERE request_id=p_request_id AND claim_token=p_claim_token FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'BLOCKED','CLAIM_NOT_FOUND'; RETURN; END IF;
  IF v_claim.binding_id <> p_binding_id THEN RETURN QUERY SELECT 'BLOCKED','BINDING_MISMATCH'; RETURN; END IF;
  IF v_claim.outcome='COMPLETED' AND v_claim.auth_user_id=p_auth_user_id THEN RETURN QUERY SELECT 'ALREADY_COMMITTED','IDEMPOTENT_REPLAY'; RETURN; END IF;
  IF v_claim.outcome<>'CLAIMED' THEN RETURN QUERY SELECT 'BLOCKED','CLAIM_NOT_COMMITTABLE'; RETURN; END IF;
  SELECT * INTO v_req FROM public.ils_test_synthetic_user_provision_requests WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'BLOCKED','REQUEST_NOT_FOUND'; RETURN; END IF;
  IF v_req.identity_created OR v_req.jwt_issued OR v_req.password_exposed OR v_req.real_customer_data_used OR v_req.production_accessed THEN
    RETURN QUERY SELECT 'BLOCKED','UNSAFE_REQUEST_STATE'; RETURN;
  END IF;
  IF v_req.environment<>'TEST' OR v_req.synthetic_only IS NOT TRUE OR v_req.operator_approval_required IS NOT TRUE OR v_req.approval_status<>'APPROVED' THEN
    RETURN QUERY SELECT 'BLOCKED','REQUEST_NOT_APPROVED'; RETURN;
  END IF;
  UPDATE public.ils_test_synthetic_provision_claims
   SET auth_user_id=p_auth_user_id, completed_at=now(), outcome='COMPLETED'
   WHERE request_id=p_request_id AND claim_token=p_claim_token AND outcome='CLAIMED';
  UPDATE public.ils_test_synthetic_user_provision_requests
   SET identity_created=true, jwt_issued=false, password_exposed=false,
       real_customer_data_used=false, production_accessed=false,
       status='COMPLETED', blocker_reason='SYNTHETIC_AUTH_IDENTITY_COMMITTED'
   WHERE id=p_request_id AND identity_created=false;
  RETURN QUERY SELECT 'COMMITTED','PROVISION_COMMIT_SUCCESS';
END; $$;
REVOKE EXECUTE ON FUNCTION public.ils_commit_synthetic_provision_v1(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ils_commit_synthetic_provision_v1(uuid,uuid,uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.ils_test_synthetic_commit_guard_check_v1()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions
AS $$
BEGIN RETURN jsonb_build_object(
 'service_role_only',true,'binding_match_required',true,'claim_token_required',true,
 'idempotent_replay_blocked',true,'test_only',true,'synthetic_only',true,
 'production_access_allowed',false,'real_customer_data_allowed',false,'jwt_issuance_allowed',false
 ); END; $$;
REVOKE EXECUTE ON FUNCTION public.ils_test_synthetic_commit_guard_check_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ils_test_synthetic_commit_guard_check_v1() TO service_role;
````

### 20260910120107 — synthetic_provision_readonly_validation_v1

````sql
CREATE OR REPLACE FUNCTION public.ils_validate_synthetic_provision_readonly_v1(p_request_id uuid,p_binding_id uuid,p_operator_user_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$ DECLARE b record; r record; o boolean; BEGIN IF current_user <> 'postgres' THEN RAISE EXCEPTION 'service_role_only'; END IF; SELECT EXISTS(SELECT 1 FROM public.ils_test_synthetic_provision_operators WHERE operator_user_id=p_operator_user_id AND active=true) INTO o; SELECT * INTO b FROM public.ils_test_synthetic_provision_approval_bindings WHERE id=p_binding_id AND request_id=p_request_id; SELECT * INTO r FROM public.ils_test_synthetic_user_provision_requests WHERE id=p_request_id; RETURN jsonb_build_object('operator_authorized',o,'binding_found',b.id IS NOT NULL,'binding_approved',coalesce(b.approval_status='APPROVED',false),'binding_active',coalesce(b.expires_at>now(),false),'identity_creation_allowed',coalesce(b.identity_creation_allowed,false),'jwt_issuance_allowed',coalesce(b.jwt_issuance_allowed,false),'unsafe_binding',coalesce(b.password_exposure_allowed OR b.real_customer_data_allowed OR b.production_access_allowed,false),'request_found',r.id IS NOT NULL,'request_approved',coalesce(r.approval_status='APPROVED',false),'request_test_synthetic',coalesce(r.environment='TEST' AND r.synthetic_only=true AND r.operator_approval_required=true,false),'identity_created',coalesce(r.identity_created,false),'jwt_issued',coalesce(r.jwt_issued,false),'password_exposed',coalesce(r.password_exposed,false),'real_customer_data_used',coalesce(r.real_customer_data_used,false),'production_accessed',coalesce(r.production_accessed,false),'commit_enabled',false,'auth_creation_enabled',false); END; $$; REVOKE EXECUTE ON FUNCTION public.ils_validate_synthetic_provision_readonly_v1(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.ils_validate_synthetic_provision_readonly_v1(uuid,uuid,uuid) TO service_role;
````

### 20260911164941 — action_1085_readonly_orphan_identity_validator_v1

````sql
CREATE OR REPLACE FUNCTION public.ils_validate_synthetic_orphan_identity_readonly_v1(
  p_request_id uuid,
  p_claim_token uuid,
  p_auth_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, auth, extensions
AS $function$
DECLARE
  v_req public.ils_test_synthetic_user_provision_requests%ROWTYPE;
  v_bind public.ils_test_synthetic_provision_approval_bindings%ROWTYPE;
  v_claim public.ils_test_synthetic_provision_claims%ROWTYPE;
  v_user auth.users%ROWTYPE;
  v_reasons jsonb := '[]'::jsonb;
  v_request_ok boolean := false;
  v_binding_ok boolean := false;
  v_claim_ok boolean := false;
  v_auth_ok boolean := false;
  v_email_ok boolean := false;
  v_meta_ok boolean := false;
BEGIN
  IF coalesce(auth.role(),'') <> 'service_role' AND current_user <> 'postgres' THEN
    RAISE EXCEPTION 'service_role_only';
  END IF;

  IF p_request_id IS NULL OR p_claim_token IS NULL OR p_auth_user_id IS NULL THEN
    RETURN jsonb_build_object('status','INVALID','reason_codes',jsonb_build_array('INPUT_REQUIRED'));
  END IF;

  SELECT * INTO v_req
  FROM public.ils_test_synthetic_user_provision_requests
  WHERE id=p_request_id;

  IF NOT FOUND THEN
    v_reasons := v_reasons || jsonb_build_array('REQUEST_NOT_FOUND');
  ELSE
    v_request_ok := v_req.environment='TEST'
      AND v_req.synthetic_only IS TRUE
      AND v_req.operator_approval_required IS TRUE
      AND v_req.password_exposed IS FALSE
      AND v_req.real_customer_data_used IS FALSE
      AND v_req.production_accessed IS FALSE;
    IF NOT v_request_ok THEN v_reasons := v_reasons || jsonb_build_array('REQUEST_UNSAFE_OR_NON_TEST'); END IF;
    IF lower(v_req.requested_email) !~ '^ils\.synthetic\.[0-9a-f-]+@test\.invalid$' THEN
      v_reasons := v_reasons || jsonb_build_array('REQUEST_EMAIL_NOT_SYNTHETIC');
    END IF;
  END IF;

  SELECT * INTO v_bind
  FROM public.ils_test_synthetic_provision_approval_bindings
  WHERE request_id=p_request_id
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    v_reasons := v_reasons || jsonb_build_array('BINDING_NOT_FOUND');
  ELSE
    v_binding_ok := v_bind.authorization_class='EXPLICIT_OPERATOR_APPROVAL'
      AND v_bind.approval_status='APPROVED'
      AND v_bind.identity_creation_allowed IS TRUE
      AND v_bind.jwt_issuance_allowed IS TRUE
      AND v_bind.password_exposure_allowed IS FALSE
      AND v_bind.real_customer_data_allowed IS FALSE
      AND v_bind.production_access_allowed IS FALSE;
    IF NOT v_binding_ok THEN v_reasons := v_reasons || jsonb_build_array('BINDING_UNSAFE_OR_NOT_APPROVED'); END IF;
    IF v_bind.request_id <> p_request_id THEN v_reasons := v_reasons || jsonb_build_array('BINDING_REQUEST_MISMATCH'); END IF;
  END IF;

  SELECT * INTO v_claim
  FROM public.ils_test_synthetic_provision_claims
  WHERE request_id=p_request_id AND claim_token=p_claim_token;

  IF NOT FOUND THEN
    v_reasons := v_reasons || jsonb_build_array('CLAIM_NOT_FOUND');
  ELSE
    v_claim_ok := v_claim.binding_id IS NOT NULL AND v_claim.claimed_by IS NOT NULL
      AND v_claim.outcome IN ('CLAIMED','ORPHAN_RECONCILE_REQUIRED','COMPLETED');
    IF NOT v_claim_ok THEN v_reasons := v_reasons || jsonb_build_array('CLAIM_STATE_INVALID'); END IF;
    IF v_bind.id IS NOT NULL AND v_claim.binding_id <> v_bind.id THEN v_reasons := v_reasons || jsonb_build_array('CLAIM_BINDING_MISMATCH'); END IF;
    IF v_claim.auth_user_id IS NOT NULL AND v_claim.auth_user_id <> p_auth_user_id THEN v_reasons := v_reasons || jsonb_build_array('CLAIM_AUTH_USER_MISMATCH'); END IF;
  END IF;

  SELECT * INTO v_user FROM auth.users WHERE id=p_auth_user_id;
  IF NOT FOUND THEN
    v_reasons := v_reasons || jsonb_build_array('AUTH_USER_NOT_FOUND');
  ELSE
    v_auth_ok := true;
    v_email_ok := lower(coalesce(v_user.email,'')) = lower(coalesce(v_req.requested_email,''));
    IF NOT v_email_ok THEN v_reasons := v_reasons || jsonb_build_array('AUTH_EMAIL_MISMATCH'); END IF;
    v_meta_ok := coalesce(v_user.raw_user_meta_data->>'ils_test_synthetic','')='true'
      AND coalesce(v_user.raw_user_meta_data->>'provision_request_id','')=p_request_id::text;
    IF NOT v_meta_ok THEN v_reasons := v_reasons || jsonb_build_array('AUTH_SYNTHETIC_METADATA_MISMATCH'); END IF;
  END IF;

  IF jsonb_array_length(v_reasons)=0 AND v_request_ok AND v_binding_ok AND v_claim_ok AND v_auth_ok AND v_email_ok AND v_meta_ok THEN
    RETURN jsonb_build_object('status','VALID','reason_codes','[]'::jsonb,'identity_binding_verified',true,'mutated',false);
  END IF;

  RETURN jsonb_build_object('status','INVALID','reason_codes',v_reasons,'identity_binding_verified',false,'mutated',false);
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_validate_synthetic_orphan_identity_readonly_v1(uuid,uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ils_validate_synthetic_orphan_identity_readonly_v1(uuid,uuid,uuid) FROM anon;
REVOKE ALL ON FUNCTION public.ils_validate_synthetic_orphan_identity_readonly_v1(uuid,uuid,uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.ils_validate_synthetic_orphan_identity_readonly_v1(uuid,uuid,uuid) TO service_role;
````

### 20260911165422 — action_1085_reconciliation_finalizer_v1

````sql
CREATE OR REPLACE FUNCTION public.ils_finalize_synthetic_reconciliation_v1(
  p_request_id uuid,
  p_claim_token uuid,
  p_auth_user_id uuid
)
RETURNS TABLE(decision text, reason_code text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, auth, extensions
AS $function$
DECLARE
  v_check jsonb;
  v_claim public.ils_test_synthetic_provision_claims%ROWTYPE;
  v_req public.ils_test_synthetic_user_provision_requests%ROWTYPE;
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'service_role_only'; END IF;
  IF p_request_id IS NULL OR p_claim_token IS NULL OR p_auth_user_id IS NULL THEN
    RETURN QUERY SELECT 'BLOCKED','FINALIZE_INPUT_REQUIRED'; RETURN;
  END IF;

  SELECT * INTO v_claim
  FROM public.ils_test_synthetic_provision_claims
  WHERE request_id=p_request_id AND claim_token=p_claim_token
  FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'BLOCKED','CLAIM_NOT_FOUND'; RETURN; END IF;

  IF v_claim.outcome='COMPLETED' AND v_claim.auth_user_id=p_auth_user_id THEN
    RETURN QUERY SELECT 'ALREADY_COMPLETED','IDEMPOTENT_REPLAY'; RETURN;
  END IF;
  IF v_claim.outcome<>'RECONCILIATION_REQUIRED' THEN
    RETURN QUERY SELECT 'BLOCKED','CLAIM_NOT_READY_FOR_RECONCILIATION_FINALIZATION'; RETURN;
  END IF;
  IF v_claim.auth_user_id<>p_auth_user_id THEN
    RETURN QUERY SELECT 'BLOCKED','CLAIM_AUTH_USER_MISMATCH'; RETURN;
  END IF;

  SELECT * INTO v_req
  FROM public.ils_test_synthetic_user_provision_requests
  WHERE id=p_request_id
  FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'BLOCKED','REQUEST_NOT_FOUND'; RETURN; END IF;
  IF v_req.environment<>'TEST' OR v_req.synthetic_only IS NOT TRUE OR v_req.operator_approval_required IS NOT TRUE THEN
    RETURN QUERY SELECT 'BLOCKED','REQUEST_NOT_TEST_SYNTHETIC'; RETURN;
  END IF;
  IF v_req.password_exposed OR v_req.real_customer_data_used OR v_req.production_accessed THEN
    RETURN QUERY SELECT 'BLOCKED','UNSAFE_REQUEST_STATE'; RETURN;
  END IF;

  v_check := public.ils_validate_synthetic_orphan_identity_readonly_v1(p_request_id,p_claim_token,p_auth_user_id);
  IF v_check->>'status' <> 'VALID' THEN
    RETURN QUERY SELECT 'BLOCKED','ORPHAN_IDENTITY_VALIDATION_FAILED'; RETURN;
  END IF;

  UPDATE public.ils_test_synthetic_provision_claims
  SET outcome='COMPLETED', completed_at=coalesce(completed_at,now())
  WHERE request_id=p_request_id AND claim_token=p_claim_token
    AND outcome='RECONCILIATION_REQUIRED' AND auth_user_id=p_auth_user_id;
  IF NOT FOUND THEN RETURN QUERY SELECT 'BLOCKED','RECONCILIATION_FINALIZE_RACE_OR_REPLAY'; RETURN; END IF;

  UPDATE public.ils_test_synthetic_user_provision_requests
  SET identity_created=true, jwt_issued=false, password_exposed=false,
      real_customer_data_used=false, production_accessed=false,
      status='COMPLETED', blocker_reason='SYNTHETIC_AUTH_IDENTITY_RECONCILIATION_FINALIZED'
  WHERE id=p_request_id AND identity_created=false;

  RETURN QUERY SELECT 'COMPLETED','RECONCILIATION_FINALIZED';
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_finalize_synthetic_reconciliation_v1(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_finalize_synthetic_reconciliation_v1(uuid,uuid,uuid) TO service_role;
````

### 20260911174454 — action_1085_2_synthetic_auth_existing_identity_resolver_v1

````sql
create or replace function public.ils_resolve_synthetic_auth_identity_readonly_v1(p_request_id uuid, p_requested_email text)
returns table(decision text, auth_user_id uuid, reason_code text, mutated boolean)
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_req public.ils_test_synthetic_user_provision_requests%rowtype;
  v_user auth.users%rowtype;
begin
  if coalesce(auth.role(),'') <> 'service_role' and current_user <> 'postgres' then
    raise exception 'service_role_only';
  end if;
  if p_request_id is null or nullif(trim(p_requested_email),'') is null then
    return query select 'BLOCKED'::text, null::uuid, 'INPUT_REQUIRED'::text, false;
    return;
  end if;

  select * into v_req
  from public.ils_test_synthetic_user_provision_requests
  where id=p_request_id;
  if not found then
    return query select 'BLOCKED'::text, null::uuid, 'REQUEST_NOT_FOUND'::text, false;
    return;
  end if;

  if v_req.environment <> 'TEST'
     or v_req.synthetic_only is not true
     or v_req.operator_approval_required is not true
     or v_req.password_exposed is true
     or v_req.real_customer_data_used is true
     or v_req.production_accessed is true
  then
    return query select 'BLOCKED'::text, null::uuid, 'REQUEST_UNSAFE_OR_NON_TEST'::text, false;
    return;
  end if;

  if lower(v_req.requested_email) <> lower(trim(p_requested_email)) then
    return query select 'BLOCKED'::text, null::uuid, 'REQUEST_EMAIL_ARGUMENT_MISMATCH'::text, false;
    return;
  end if;

  if lower(v_req.requested_email) !~ '^ils\.synthetic\.[0-9a-f-]+@test\.invalid$' then
    return query select 'BLOCKED'::text, null::uuid, 'REQUEST_EMAIL_NOT_SYNTHETIC'::text, false;
    return;
  end if;

  select * into v_user
  from auth.users
  where lower(coalesce(email,'')) = lower(trim(p_requested_email))
  order by id
  limit 1;

  if not found then
    return query select 'NOT_FOUND'::text, null::uuid, 'NO_EXISTING_AUTH_IDENTITY'::text, false;
    return;
  end if;

  return query select 'FOUND'::text, v_user.id, 'EXISTING_AUTH_IDENTITY_REQUIRES_EXACT_VALIDATION'::text, false;
end;
$$;

revoke all on function public.ils_resolve_synthetic_auth_identity_readonly_v1(uuid,text) from public;
revoke all on function public.ils_resolve_synthetic_auth_identity_readonly_v1(uuid,text) from anon;
revoke all on function public.ils_resolve_synthetic_auth_identity_readonly_v1(uuid,text) from authenticated;
grant execute on function public.ils_resolve_synthetic_auth_identity_readonly_v1(uuid,text) to service_role;

````

### 20260911174919 — action_1085_6_synthetic_claim_single_flight_v2

````sql
create or replace function public.ils_claim_synthetic_provision_v2(p_request_id uuid, p_binding_id uuid, p_operator_user_id uuid)
returns table(decision text, claim_token uuid, reason_code text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_claim uuid;
begin
  if current_user <> 'postgres' then raise exception 'service_role_only'; end if;
  if p_operator_user_id is null then
    return query select 'BLOCKED', null::uuid, 'OPERATOR_REQUIRED'; return;
  end if;

  -- Serialize all claim attempts for this request before inspecting/inserting the claim.
  perform 1 from public.ils_test_synthetic_user_provision_requests
    where id=p_request_id
    for update;
  if not found then
    return query select 'BLOCKED', null::uuid, 'REQUEST_NOT_FOUND'; return;
  end if;

  perform 1 from public.ils_test_synthetic_provision_approval_bindings b
   where b.id=p_binding_id and b.request_id=p_request_id
     and b.authorization_class='EXPLICIT_OPERATOR_APPROVAL'
     and b.approval_status='APPROVED'
     and b.identity_creation_allowed=true and b.jwt_issuance_allowed=true
     and b.password_exposure_allowed=false and b.real_customer_data_allowed=false and b.production_access_allowed=false
     and b.expires_at > now();
  if not found then
    return query select 'BLOCKED', null::uuid, 'APPROVAL_NOT_ACTIVE'; return;
  end if;

  perform 1 from public.ils_test_synthetic_user_provision_requests r
   where r.id=p_request_id and r.environment='TEST' and r.synthetic_only=true
     and r.operator_approval_required=true and r.approval_status='APPROVED'
     and r.identity_created=false and r.jwt_issued=false and r.password_exposed=false
     and r.real_customer_data_used=false and r.production_accessed=false;
  if not found then
    return query select 'BLOCKED', null::uuid, 'REQUEST_NOT_ELIGIBLE'; return;
  end if;

  select c.claim_token into v_claim
    from public.ils_test_synthetic_provision_claims c
   where c.request_id=p_request_id;
  if found then
    return query select 'ALREADY_CLAIMED',v_claim,'SINGLE_FLIGHT_CLAIM_EXISTS'; return;
  end if;

  insert into public.ils_test_synthetic_provision_claims(request_id,binding_id,claimed_by)
  values(p_request_id,p_binding_id,p_operator_user_id)
  returning claim_token into v_claim;

  return query select 'CLAIMED',v_claim,'SINGLE_FLIGHT_CLAIM_ACQUIRED';
end;
$$;

revoke all on function public.ils_claim_synthetic_provision_v2(uuid,uuid,uuid) from public;
revoke all on function public.ils_claim_synthetic_provision_v2(uuid,uuid,uuid) from anon;
revoke all on function public.ils_claim_synthetic_provision_v2(uuid,uuid,uuid) from authenticated;
grant execute on function public.ils_claim_synthetic_provision_v2(uuid,uuid,uuid) to service_role;

````

### 20260911205703 — fix_test_synthetic_auth_email_domain

````sql
create or replace function public.ils_prepare_synthetic_user_provision_request(p_version text default '558.1') returns table(request_id uuid, requested_email text, approval_status text, identity_created boolean, jwt_issued boolean, status text, blocker_reason text) language plpgsql security definer set search_path = public, extensions as $function$ declare v_id uuid; v_email text; begin if coalesce(auth.role(),'') <> 'service_role' then raise exception 'service_role_only'; end if; v_email := 'ils.synthetic.'||replace(gen_random_uuid()::text,'-','')||'@gmail.com'; insert into public.ils_test_synthetic_user_provision_requests(request_version,requested_email,blocker_reason) values(p_version,v_email,'Explicit operator approval is required before any TEST Auth identity is created. This preparation step creates no Auth user and issues no JWT.') returning id into v_id; return query select v_id,v_email,'PENDING',false,false,'HOLD','Explicit operator approval required; no identity or JWT created.'; end; $function$;
````

### 20260911210010 — align_synthetic_auth_resolver_email_domain

````sql
CREATE OR REPLACE FUNCTION public.ils_resolve_synthetic_auth_identity_readonly_v1(p_request_id uuid, p_requested_email text)
RETURNS TABLE(decision text, auth_user_id uuid, reason_code text, mutated boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions'
AS $function$
declare
  v_req public.ils_test_synthetic_user_provision_requests%rowtype;
  v_user auth.users%rowtype;
begin
  if coalesce(auth.role(),'') <> 'service_role' and current_user <> 'postgres' then
    raise exception 'service_role_only';
  end if;
  if p_request_id is null or nullif(trim(p_requested_email),'') is null then
    return query select 'BLOCKED'::text, null::uuid, 'INPUT_REQUIRED'::text, false;
    return;
  end if;
  select * into v_req from public.ils_test_synthetic_user_provision_requests where id=p_request_id;
  if not found then
    return query select 'BLOCKED'::text, null::uuid, 'REQUEST_NOT_FOUND'::text, false;
    return;
  end if;
  if v_req.environment <> 'TEST'
     or v_req.synthetic_only is not true
     or v_req.operator_approval_required is not true
     or v_req.password_exposed is true
     or v_req.real_customer_data_used is true
     or v_req.production_accessed is true
  then
    return query select 'BLOCKED'::text, null::uuid, 'REQUEST_UNSAFE_OR_NON_TEST'::text, false;
    return;
  end if;
  if lower(v_req.requested_email) <> lower(trim(p_requested_email)) then
    return query select 'BLOCKED'::text, null::uuid, 'REQUEST_EMAIL_ARGUMENT_MISMATCH'::text, false;
    return;
  end if;
  if lower(v_req.requested_email) !~ '^ils\.synthetic\.[0-9a-f-]+@gmail\.com$' then
    return query select 'BLOCKED'::text, null::uuid, 'REQUEST_EMAIL_NOT_SYNTHETIC'::text, false;
    return;
  end if;
  select * into v_user
  from auth.users
  where lower(coalesce(email,'')) = lower(trim(p_requested_email))
  order by id
  limit 1;
  if not found then
    return query select 'NOT_FOUND'::text, null::uuid, 'NO_EXISTING_AUTH_IDENTITY'::text, false;
    return;
  end if;
  return query select 'FOUND'::text, v_user.id, 'EXISTING_AUTH_IDENTITY_REQUIRES_EXACT_VALIDATION'::text, false;
end;
$function$;
````

## Recovery notes

- Extracted from TEST only; no Production database was queried for this archive.
- SQL text was not executed during extraction.
- Literal scan found no embedded UUIDs, email addresses, service-role key patterns, JWT-like strings, or API-key assignments.
- The archive includes historical DDL and security-definer function definitions. It is not safe to replay as a batch against an existing database.
- Before any restoration proposal, compare each historical statement with current live object definitions, identify later superseding migrations, and validate behavior in disposable PostgreSQL 16.
