import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const archivePath = "docs/security/recovered-test-synthetic-provisioning-ledger.md";
const archive = readFileSync(archivePath, "utf8");
const manifest = [...archive.matchAll(/^\| (\d{14}) \| `([^\`]+)` \| (\d+) \| `([a-f0-9]{64})` \|$/gm)]
  .map((m) => ({ version: m[1], name: m[2], chars: Number(m[3]), sha256: m[4] }));
const sections = [...archive.matchAll(/^### (\d{14}) — ([^\n]+)\n\n````sql\n([\s\S]*?)\n````$/gm)]
  .map((m) => ({ version: m[1], name: m[2], sql: m[3] }));

if (!archive.includes("NON-EXECUTABLE FORENSIC ARCHIVE — DO NOT APPLY OR REPLAY")) {
  throw new Error("Archive safety banner missing");
}
if (manifest.length !== 53 || sections.length !== manifest.length) {
  throw new Error(`Expected 53 manifest entries and SQL sections; found ${manifest.length} and ${sections.length}`);
}
for (let i = 0; i < manifest.length; i += 1) {
  const m = manifest[i];
  const s = sections[i];
  if (m.version !== s.version || m.name !== s.name) throw new Error(`Manifest/section mismatch at ${i}`);
  if (s.sql.length !== m.chars) throw new Error(`Character count mismatch for ${m.version}`);
  const digest = createHash("sha256").update(s.sql, "utf8").digest("hex");
  if (digest !== m.sha256) throw new Error(`SHA-256 mismatch for ${m.version}`);
  if (/[0-9a-f]{8}-[0-9a-f-]{27,}/i.test(s.sql) ||
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(s.sql) ||
      /eyJ[A-Za-z0-9_-]{20,}/.test(s.sql) ||
      /(service_role_key|sb_secret_|api[_-]?key\s*[:=])/i.test(s.sql)) {
    throw new Error(`Sensitive literal scan failed for ${m.version}`);
  }
}

const preamble = String.raw`
\set ON_ERROR_STOP on
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END;
$roles$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY,
  email text,
  raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  email_confirmed_at timestamptz,
  confirmed_at timestamptz
);
-- The archived prerequisite migration creates the real TEST-only bootstrap gate.
CREATE OR REPLACE FUNCTION auth.role()
RETURNS text LANGUAGE sql STABLE
AS $$ SELECT current_setting('request.jwt.claim.role', true) $$;
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`;

const tests = String.raw`
DO $operator_bootstrap_v2$
DECLARE
  v_operator uuid := '00000000-0000-4000-8000-000000000001';
  v_gate_id uuid;
  v_result jsonb;
  v_auth_count_before integer;
  v_auth_count_after integer;
  v_second_attempt_blocked boolean := false;
BEGIN
  INSERT INTO public.ils_test_operator_bootstrap_gate
    (gate_code,environment,status,one_time_only,auth_identity_creation_allowed,
     operator_binding_allowed,production_access_allowed,real_customer_data_allowed,
     secret_exposure_allowed,blocker_reason)
  VALUES
    ('TEST_OPERATOR_BOOTSTRAP','TEST','LOCKED',true,false,false,false,false,false,'Disposable regression fixture')
  RETURNING id INTO v_gate_id;

  INSERT INTO auth.users(id,email,raw_user_meta_data,email_confirmed_at,confirmed_at)
  VALUES (v_operator,'operator.bootstrap@invalid.test','{}'::jsonb,now(),now());

  SELECT count(*) INTO v_auth_count_before FROM auth.users;

  v_result := public.ils_authorize_test_operator_bootstrap_v2('TEST_OPERATOR_BOOTSTRAP');
  IF v_result->>'authorization_verified' <> 'true'
     OR v_result->>'operator_binding_allowed' <> 'true'
     OR v_result->>'auth_identity_creation_allowed' <> 'false' THEN
    RAISE EXCEPTION 'v2 bootstrap preflight returned an unexpected contract: %',v_result;
  END IF;

  IF (SELECT status FROM public.ils_test_operator_bootstrap_gate WHERE id=v_gate_id) <> 'LOCKED'
     OR (SELECT operator_binding_allowed FROM public.ils_test_operator_bootstrap_gate WHERE id=v_gate_id) IS NOT FALSE THEN
    RAISE EXCEPTION 'v2 preflight must not mutate or unlock the bootstrap gate';
  END IF;

  v_result := public.ils_bind_test_operator_bootstrap_v2(v_operator);
  IF v_result->>'status' <> 'CONSUMED' OR v_result->>'operator_bound' <> 'true' THEN
    RAISE EXCEPTION 'v2 bootstrap binding failed: %',v_result;
  END IF;

  IF (SELECT status FROM public.ils_test_operator_bootstrap_gate WHERE id=v_gate_id) <> 'CONSUMED'
     OR (SELECT consumed_at FROM public.ils_test_operator_bootstrap_gate WHERE id=v_gate_id) IS NULL THEN
    RAISE EXCEPTION 'v2 bootstrap must consume the one-time gate';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.ils_test_operator_bootstrap_gate
    WHERE id=v_gate_id AND (
      auth_identity_creation_allowed OR operator_binding_allowed OR
      production_access_allowed OR real_customer_data_allowed OR secret_exposure_allowed
    )
  ) THEN
    RAISE EXCEPTION 'v2 bootstrap must keep all unsafe capability flags disabled';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.ils_test_synthetic_provision_operators
    WHERE operator_user_id=v_operator AND role='TEST_PROVISION_OPERATOR' AND active
  ) THEN
    RAISE EXCEPTION 'v2 bootstrap did not bind the existing confirmed Auth identity';
  END IF;

  SELECT count(*) INTO v_auth_count_after FROM auth.users;
  IF v_auth_count_after <> v_auth_count_before THEN
    RAISE EXCEPTION 'v2 bootstrap must not create Auth identities';
  END IF;

  BEGIN
    PERFORM public.ils_bind_test_operator_bootstrap_v2(v_operator);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'TEST_OPERATOR_BOOTSTRAP_GATE_NOT_LOCKED' THEN
      v_second_attempt_blocked := true;
    ELSE
      RAISE;
    END IF;
  END;

  IF NOT v_second_attempt_blocked THEN
    RAISE EXCEPTION 'Consumed bootstrap gate must reject replay';
  END IF;
END;
$operator_bootstrap_v2$;

DO $expired_lifecycle$
DECLARE
  v_operator uuid := gen_random_uuid();
  v_request uuid := gen_random_uuid();
  v_binding uuid := gen_random_uuid();
  v_auth_user uuid := gen_random_uuid();
  v_claim uuid := gen_random_uuid();
  v_email text;
  v_result jsonb;
  v_decision text;
  v_reason text;
BEGIN
  INSERT INTO public.ils_test_synthetic_provision_operators(operator_user_id,role,active)
  VALUES (v_operator,'TEST_PROVISION_OPERATOR',true);

  v_email := 'ils.synthetic.' || replace(v_request::text,'-','') || '@gmail.com';
  INSERT INTO public.ils_test_synthetic_user_provision_requests
    (id,request_version,environment,requested_email,synthetic_only,operator_approval_required,
     approval_status,identity_created,jwt_issued,password_exposed,real_customer_data_used,
     production_accessed,status)
  VALUES
    (v_request,'pg16-regression','TEST',v_email,true,true,'APPROVED',false,false,false,false,false,'READY');

  INSERT INTO public.ils_test_synthetic_provision_approval_bindings
    (id,request_id,authorization_class,approval_status,approval_nonce,request_snapshot_hash,
     identity_creation_allowed,jwt_issuance_allowed,password_exposure_allowed,
     real_customer_data_allowed,production_access_allowed,expires_at)
  VALUES
    (v_binding,v_request,'EXPLICIT_OPERATOR_APPROVAL','APPROVED',
     'pg16-expired-nonce-' || v_binding::text,'pg16-expired-snapshot',
     true,true,false,false,false,now()-interval '1 minute');

  INSERT INTO auth.users(id,email,raw_user_meta_data,email_confirmed_at)
  VALUES (v_auth_user,v_email,jsonb_build_object('ils_test_synthetic','true','provision_request_id',v_request::text),now());

  INSERT INTO public.ils_test_synthetic_provision_claims
    (request_id,binding_id,claim_token,claimed_by,outcome)
  VALUES (v_request,v_binding,v_claim,v_operator,'CLAIMED');

  v_result := public.ils_validate_synthetic_orphan_identity_readonly_v1(v_request,v_claim,v_auth_user);
  IF v_result->>'status' <> 'INVALID'
     OR coalesce(v_result->>'mutated','false') <> 'false'
     OR NOT (v_result->'reason_codes' ? 'APPROVAL_BINDING_EXPIRED') THEN
    RAISE EXCEPTION 'Expired approval must fail read-only identity validation: %',v_result;
  END IF;

  SELECT decision,reason_code INTO v_decision,v_reason
  FROM public.ils_commit_synthetic_provision_v1(v_request,v_binding,v_claim,v_auth_user);
  IF v_decision <> 'BLOCKED' OR v_reason <> 'AUTH_IDENTITY_VALIDATION_FAILED' THEN
    RAISE EXCEPTION 'Commit must block expired approval: %, %',v_decision,v_reason;
  END IF;

  SELECT decision,reason_code INTO v_decision,v_reason
  FROM public.ils_reconcile_synthetic_provision_claim_v2(v_request,v_claim,v_auth_user);
  IF v_decision <> 'BLOCKED' OR v_reason <> 'ORPHAN_IDENTITY_VALIDATION_FAILED' THEN
    RAISE EXCEPTION 'Reconciliation must block expired approval: %, %',v_decision,v_reason;
  END IF;

  IF (SELECT outcome FROM public.ils_test_synthetic_provision_claims WHERE request_id=v_request) <> 'CLAIMED'
     OR (SELECT identity_created FROM public.ils_test_synthetic_user_provision_requests WHERE id=v_request) IS NOT FALSE
     OR (SELECT jwt_issued FROM public.ils_test_synthetic_user_provision_requests WHERE id=v_request) IS NOT FALSE THEN
    RAISE EXCEPTION 'Blocked commit/reconciliation changed lifecycle state';
  END IF;
END;
$expired_lifecycle$;

DO $valid_reconciliation$
DECLARE
  v_request uuid := gen_random_uuid();
  v_binding uuid := gen_random_uuid();
  v_operator uuid := gen_random_uuid();
  v_auth_user uuid := gen_random_uuid();
  v_claim uuid := gen_random_uuid();
  v_email text;
  v_decision text;
  v_reason text;
BEGIN
  v_email := 'ils.synthetic.' || replace(v_request::text,'-','') || '@gmail.com';

  INSERT INTO public.ils_test_synthetic_provision_operators(operator_user_id,role,active)
  VALUES (v_operator,'TEST_PROVISION_OPERATOR',true);

  INSERT INTO public.ils_test_synthetic_user_provision_requests
    (id,request_version,environment,requested_email,synthetic_only,operator_approval_required,
     approval_status,identity_created,jwt_issued,password_exposed,real_customer_data_used,
     production_accessed,status)
  VALUES
    (v_request,'pg16-reconciliation','TEST',v_email,true,true,'APPROVED',
     false,false,false,false,false,'READY');

  INSERT INTO public.ils_test_synthetic_provision_approval_bindings
    (id,request_id,authorization_class,approval_status,approval_nonce,request_snapshot_hash,
     identity_creation_allowed,jwt_issuance_allowed,password_exposure_allowed,
     real_customer_data_allowed,production_access_allowed,expires_at)
  VALUES
    (v_binding,v_request,'EXPLICIT_OPERATOR_APPROVAL','APPROVED',
     'pg16-reconcile-nonce-'||v_binding::text,'pg16-reconcile-snapshot',
     true,true,false,false,false,now()+interval '15 minutes');

  INSERT INTO auth.users(id,email,raw_user_meta_data,email_confirmed_at,confirmed_at)
  VALUES (v_auth_user,v_email,
          jsonb_build_object('ils_test_synthetic','true','provision_request_id',v_request::text),
          now(),now());

  INSERT INTO public.ils_test_synthetic_provision_claims
    (request_id,binding_id,claim_token,claimed_by,outcome)
  VALUES (v_request,v_binding,v_claim,v_operator,'CLAIMED');

  SELECT decision,reason_code INTO v_decision,v_reason
  FROM public.ils_reconcile_synthetic_provision_claim_v2(v_request,v_claim,v_auth_user);
  IF v_decision <> 'RECONCILED' OR v_reason <> 'RECONCILIATION_REQUIRED' THEN
    RAISE EXCEPTION 'Valid orphan identity should enter reconciliation: %, %',v_decision,v_reason;
  END IF;

  SELECT decision,reason_code INTO v_decision,v_reason
  FROM public.ils_finalize_synthetic_reconciliation_v1(v_request,v_claim,v_auth_user);
  IF v_decision <> 'COMPLETED' OR v_reason <> 'RECONCILIATION_FINALIZED' THEN
    RAISE EXCEPTION 'Valid reconciliation should finalize: %, %',v_decision,v_reason;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.ils_test_synthetic_user_provision_requests
    WHERE id=v_request AND identity_created=true AND jwt_issued=false
      AND status='COMPLETED' AND password_exposed=false
      AND real_customer_data_used=false AND production_accessed=false
  ) THEN
    RAISE EXCEPTION 'Finalized request must have the expected safe completed state';
  END IF;

  SELECT decision,reason_code INTO v_decision,v_reason
  FROM public.ils_finalize_synthetic_reconciliation_v1(v_request,v_claim,v_auth_user);
  IF v_decision <> 'ALREADY_COMPLETED' OR v_reason <> 'IDEMPOTENT_REPLAY' THEN
    RAISE EXCEPTION 'Reconciliation finalizer replay must be idempotent: %, %',v_decision,v_reason;
  END IF;
END;
$valid_reconciliation$;

DO $claim_guards$
DECLARE
  v_operator uuid := gen_random_uuid();
  v_request_expired uuid := gen_random_uuid();
  v_binding_expired uuid := gen_random_uuid();
  v_request_valid uuid := gen_random_uuid();
  v_binding_valid uuid := gen_random_uuid();
  v_email text;
  v_decision text;
  v_reason text;
  v_token uuid;
  v_first_token uuid;
BEGIN
  INSERT INTO public.ils_test_synthetic_provision_operators(operator_user_id,role,active)
  VALUES (v_operator,'TEST_PROVISION_OPERATOR',true);

  v_email := 'ils.synthetic.' || replace(v_request_expired::text,'-','') || '@gmail.com';
  INSERT INTO public.ils_test_synthetic_user_provision_requests
    (id,request_version,environment,requested_email,approval_status,status)
  VALUES (v_request_expired,'pg16-expired-claim','TEST',v_email,'APPROVED','READY');
  INSERT INTO public.ils_test_synthetic_provision_approval_bindings
    (id,request_id,approval_status,approval_nonce,request_snapshot_hash,
     identity_creation_allowed,jwt_issuance_allowed,expires_at)
  VALUES (v_binding_expired,v_request_expired,'APPROVED','expired-'||v_binding_expired::text,
          'expired-snapshot',true,true,now()-interval '1 minute');

  SELECT decision,claim_token,reason_code INTO v_decision,v_token,v_reason
  FROM public.ils_claim_synthetic_provision_v2(v_request_expired,v_binding_expired,v_operator);
  IF v_decision <> 'BLOCKED' OR v_reason <> 'APPROVAL_NOT_ACTIVE' OR v_token IS NOT NULL THEN
    RAISE EXCEPTION 'Claim must reject expired approval: %, %, %',v_decision,v_reason,v_token;
  END IF;
  IF EXISTS (SELECT 1 FROM public.ils_test_synthetic_provision_claims WHERE request_id=v_request_expired) THEN
    RAISE EXCEPTION 'Expired approval unexpectedly created a claim';
  END IF;

  v_email := 'ils.synthetic.' || replace(v_request_valid::text,'-','') || '@gmail.com';
  INSERT INTO public.ils_test_synthetic_user_provision_requests
    (id,request_version,environment,requested_email,approval_status,status)
  VALUES (v_request_valid,'pg16-single-flight','TEST',v_email,'APPROVED','READY');
  INSERT INTO public.ils_test_synthetic_provision_approval_bindings
    (id,request_id,approval_status,approval_nonce,request_snapshot_hash,
     identity_creation_allowed,jwt_issuance_allowed,expires_at)
  VALUES (v_binding_valid,v_request_valid,'APPROVED','valid-'||v_binding_valid::text,
          'valid-snapshot',true,true,now()+interval '10 minutes');

  SELECT decision,claim_token,reason_code INTO v_decision,v_first_token,v_reason
  FROM public.ils_claim_synthetic_provision_v2(v_request_valid,v_binding_valid,v_operator);
  IF v_decision <> 'CLAIMED' OR v_reason <> 'SINGLE_FLIGHT_CLAIM_ACQUIRED' OR v_first_token IS NULL THEN
    RAISE EXCEPTION 'Valid operator/approval should acquire one synthetic claim: %, %, %',v_decision,v_reason,v_first_token;
  END IF;

  SELECT decision,claim_token,reason_code INTO v_decision,v_token,v_reason
  FROM public.ils_claim_synthetic_provision_v2(v_request_valid,v_binding_valid,v_operator);
  IF v_decision <> 'ALREADY_CLAIMED' OR v_reason <> 'SINGLE_FLIGHT_CLAIM_EXISTS' OR v_token <> v_first_token THEN
    RAISE EXCEPTION 'Duplicate claim attempt must be single-flight: %, %, %',v_decision,v_reason,v_token;
  END IF;

  SELECT decision,claim_token,reason_code INTO v_decision,v_token,v_reason
  FROM public.ils_claim_synthetic_provision_v2(v_request_valid,v_binding_valid,gen_random_uuid());
  IF v_decision <> 'BLOCKED' OR v_reason <> 'OPERATOR_NOT_AUTHORIZED' OR v_token IS NOT NULL THEN
    RAISE EXCEPTION 'Unregistered operator must be blocked: %, %, %',v_decision,v_reason,v_token;
  END IF;

  IF (SELECT count(*) FROM public.ils_test_synthetic_provision_claims WHERE request_id=v_request_valid) <> 1 THEN
    RAISE EXCEPTION 'Single-flight guard must leave exactly one claim';
  END IF;
END;
$claim_guards$;

DO $privileges_and_rls$
DECLARE
  t text;
BEGIN
  IF has_function_privilege('anon','public.ils_claim_synthetic_provision_v2(uuid,uuid,uuid)','EXECUTE')
     OR has_function_privilege('authenticated','public.ils_claim_synthetic_provision_v2(uuid,uuid,uuid)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.ils_claim_synthetic_provision_v2(uuid,uuid,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'Claim RPC execute grants are not service-role-only';
  END IF;
  FOREACH t IN ARRAY ARRAY[
    'ils_test_synthetic_user_provision_requests',
    'ils_test_synthetic_provision_approval_bindings',
    'ils_test_synthetic_provision_claims',
    'ils_test_synthetic_provision_operators',
    'ils_test_synthetic_provision_approval_events'
  ] LOOP
    IF NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid=to_regclass('public.'||t)) THEN
      RAISE EXCEPTION 'RLS/FORCE RLS missing on %',t;
    END IF;
    IF has_table_privilege('anon','public.'||t,'SELECT')
       OR has_table_privilege('authenticated','public.'||t,'SELECT') THEN
      RAISE EXCEPTION 'API role unexpectedly has direct SELECT on %',t;
    END IF;
  END LOOP;
  IF (SELECT count(*) FROM auth.users) <> 3 THEN
    RAISE EXCEPTION 'Only the three disposable synthetic Auth fixtures may exist';
  END IF;
END;
$privileges_and_rls$;

SELECT 'PASS: 53 ledger statements replayed on disposable PostgreSQL 16; expiry, identity validation, commit/reconcile blocking, successful reconciliation finalization, operator authorization, single-flight claims, RLS and grants verified.' AS result;
`;

process.stdout.write(preamble + "\n" + sections.map((s) => s.sql).join("\n\n") + "\n" + tests);
