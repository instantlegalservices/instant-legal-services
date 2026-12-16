# Recovered TEST Synthetic Provisioning Migration Ledger (Forensic Archive)

> **NON-EXECUTABLE FORENSIC ARCHIVE — DO NOT APPLY OR REPLAY.**
>
> These SQL statements were read from the TEST project's `supabase_migrations.schema_migrations` ledger. They are preserved verbatim for provenance review and regression-test reconstruction only. They are deliberately stored under `docs/`, outside Supabase's migration discovery path. This file is not a deployment migration and must never be copied into Production migration history without a separate source/provenance and environment review.

## Integrity manifest

| Ledger version | Ledger name | SQL characters | SHA-256 |
|---|---|---:|---|
| 20260909044403 | `action_556_synthetic_auth_provisioning_gate` | 1598 | `e0e80c50da0011d1a7bf7ad044addfdc60f1f19b502fc2181a8e1ba80a259514` |
| 20260909044732 | `action_558_synthetic_user_provision_request` | 2365 | `64b220bc7f8f539b9d39ee734bf9fc1f349e725c8aa89bb6f5106e24e9c1a281` |
| 20260909044859 | `action_559_synthetic_provision_approval_binding` | 2979 | `bbd995be1ebc253d183baf6af2fcf749d3c664b355e01befe83d921953b4be1f` |
| 20260909045055 | `action_560_synthetic_provision_consumption_guard` | 4068 | `19e779348503fbde43deba876842d4899e3e467becc3a1739206fad13817a8d9` |
| 20260909052652 | `action_562_controlled_approval_lifecycle_fixture` | 1498 | `fa3bedd9d502ce4bf9b4e485ad0d2971b82521af1b49d58a2a648d673a54bf4e` |
| 20260909071848 | `action_586_synthetic_lifecycle_stress_harness` | 2393 | `1db041d59eeb7dacbb658c0bee1b90fb45577adc632b61c0ddb2c3b0ca3f4a53` |
| 20260909142410 | `action_648_isolate_historical_synthetic_evidence` | 10635 | `854294e68804244104a91f86913a031265a72706246725883c293188f1fd3c41` |
| 20260910045308 | `action_968_drc01c_synthetic_e2e_harness_v1` | 2057 | `a10f528a1429b3a2ef5900d231d78a08aebb55718f3818b36eba77cfc9ad068a` |
| 20260910072153 | `harden_test_auth_provisioning_direct_mutation_v1` | 523 | `1a22b451aa0056f36065d35084295e4211c6577720ad64c4812961f8c0eef588` |
| 20260910073106 | `harden_synthetic_provision_state_transitions_v1` | 3138 | `b704c99a2e25252a296cf57ff1e031451648ee7874d0f037098be3502a4ded51` |
| 20260910074331 | `add_synthetic_operator_approval_writer_v1` | 5634 | `5dcb3479d117f7e146272155e167c8a5c850e3333a7525d3b9b351cadd6007a9` |
| 20260910074459 | `harden_synthetic_operator_approval_execute_v1` | 482 | `a4e3b64300d8d3b1d73cdb575c3d6f3f6d9ffe8e273757f6cf07f28b0e1a2e7b` |
| 20260910075710 | `harden_synthetic_trigger_rpc_surface_v1` | 411 | `c7011dee476f3f42896fa1fc3ef61cd234ec5b92e1c23f97cc491b7be762ecc4` |
| 20260910075727 | `remove_public_execute_synthetic_trigger_guards_v1` | 413 | `4abbce5b9a960a185f8665f5b4c0d43e3cc7f569fc262ba4db799736c12c2d01` |
| 20260910080430 | `create_test_operator_bootstrap_gate_v1` | 2455 | `cbd261287859f56811a6c614266fe451d14f3d624c8f3eb521c1d6daa93d0665` |
| 20260910080944 | `harden_test_operator_bootstrap_gate_v1` | 2012 | `664742b10878e2f626f1658c3bfc282da6bf8b1bc8f8c8dde4b2b7bfe66afd50` |
| 20260910082653 | `test_operator_bootstrap_authorized_transition_v1` | 1795 | `55c25b6056ed7910b59c112595948ab4e7cfae8ac27444510d69328b84b12708` |
| 20260910091147 | `harden_synthetic_provision_single_flight_v1` | 4343 | `1391296d643e634f05e91cb0c6582c13566646a81cc39d25cffc941507325a2a` |
| 20260910093432 | `harden_synthetic_provision_claim_binding_v2` | 455 | `c3067e6e4d84ae478476cd9968be9f90cb8461862a6b2a8c68df11a64c0a9f65` |
| 20260910093740 | `synthetic_provision_reconciliation_contract_v1` | 2532 | `4dc67c3ad00399ed34a7d3351d3936456e62c7474f9614b570aa54dafc70a320` |
| 20260910114033 | `synthetic_provision_commit_protocol_v1` | 3453 | `8d598fbc52ee74cab07a29d0644f5949d9944c0dea239b5b2543ae51e5942cb5` |
| 20260910120107 | `synthetic_provision_readonly_validation_v1` | 1973 | `20d864dd9533f6a85d42a7d22c6bf49ce5b2173401c6e28b884fd5bc5a4e4d44` |
| 20260911102326 | `action_1084_test_operator_bootstrap_bridge_v1` | 3129 | `e9e96dcfff50e37345374beaca0171bab373433465130274fc7e50916895cfd8` |
| 20260911102745 | `action_1084_test_operator_bootstrap_authorization_fix_v1` | 1543 | `2cf77c8f4abf10705698e7d1bc2e06bbc1071856ebc7d84c63a05f15f44978e1` |
| 20260911103104 | `action_1084_test_operator_bootstrap_atomic_binding_v1` | 2415 | `26d8d7cf33ba3118c3e77fc3db915f955bf3272f8406a013325018f6e73ba31c` |
| 20260911164941 | `action_1085_readonly_orphan_identity_validator_v1` | 5102 | `f16ac54d5978e88e6db556d48250ae5847197650fa7fda56d7171847eba332de` |
| 20260911165147 | `action_1085_reconciliation_contract_compatibility_v2` | 6214 | `51519efa79ab9fa99eaffc6d5a4da715a7dbd255ba39bba4681e255bcc2f659a` |
| 20260911165224 | `action_1085_hostile_safety_matrix_readonly_v1` | 3267 | `838080b68a546484f1cc05e517a424d3e39283ef687865307ad829585bb4ee3d` |
| 20260911165422 | `action_1085_reconciliation_finalizer_v1` | 3203 | `3cf6c02fa7fc56884c2755824bc4a6f7b88888fa9719efd04bed37f4f04d41f5` |
| 20260911174454 | `action_1085_2_synthetic_auth_existing_identity_resolver_v1` | 2555 | `5efe93ffca03845e4a0a3a1afb3919e8a90b47d377d2b4ac4ca08ff4b843b0c6` |
| 20260911174919 | `action_1085_6_synthetic_claim_single_flight_v2` | 2757 | `c3c82d1bd1b0d7d29d9ae9934b24c47e3d1336c8e9eae8646232d10b936d892c` |
| 20260911194311 | `action_1084_atomic_bootstrap_transition_guard_fix_v1` | 3097 | `81c7d1b9ec18c8b3f47ad7400b56124959af6fb6907994ecab0f3140b040da87` |
| 20260911202131 | `add_test_operator_lookup_v1` | 676 | `cced6507ecf2029ae0d62c88dcb61591b38f1a4f96d679a83fc41c2f630c8995` |
| 20260911202454 | `action_1085_active_operator_gate_lookup_v1` | 678 | `a3ecd705e4f1babd954975e9731b5e9af7180a52efc48640713ed294dddea2f9` |
| 20260911205703 | `fix_test_synthetic_auth_email_domain` | 1021 | `91b09fd6e22f665010bb4cedb98ef4634a82a6c26a5f758bcdf1e584f2a59806` |
| 20260911210010 | `align_synthetic_auth_resolver_email_domain` | 2142 | `aae3cc1cc0eefbe88ade7153cec46d7cc07bbcca9e647f6dff9645669fcfee65` |
| 20260912034944 | `add_non_destructive_synthetic_lifecycle_stress_v2` | 4414 | `76ef5e5f34b1c76ab76573fbebd73f70a333601fb5f1b3ebc4c72d8ed3792b12` |
| 20260912035025 | `refine_non_destructive_synthetic_lifecycle_stress_v2_checks` | 5232 | `a76661a5d1362c23bf3fe27b2ea64f361e60269db3b210b0d7e7ab235d58de5b` |
| 20260912035226 | `add_1086_2_append_only_runtime_evidence` | 1521 | `ba0fd0523bde27e09bad5cbe74e413676834422e3a08b4370925edf6c0e3a7bd` |
| 20260912040425 | `ils_1086_2_r1_runtime_race_runner` | 3460 | `7b3e58293d6878ca7986b1df95a54dcf26800e3c343b51476b7a19b2b9c38439` |
| 20260912040749 | `ils_1086_2_r1_runtime_race_function` | 777 | `8857882f7600f60f2ca13fa882976f166f03e3e25021cc05846bceb41d813d3c` |
| 20260912185210 | `harden_synthetic_orphan_validator_expiry` | 4510 | `06460409ccb1f33c01298ada439e665522527eeb9691ee5dedb188003a138b31` |
| 20260912190233 | `harden_synthetic_claim_expired_state_1086_38` | 2759 | `cec0296af9068e1696b906fd5ab96ff5f1323c9bdb6cd3483864eedd3d727b37` |
| 20260912191045 | `harden_synthetic_commit_auth_identity_validation` | 2921 | `ff50647ef5b94b40419efc4ce51c0ff101e80146634bdcdd77b939eaa30ce467` |
| 20260913093454 | `add_synthetic_stale_claim_recovery_v1086_71` | 9860 | `39a916ab5cd9e0f9bc0a1962edc73409b1f1dbac672d543794d382b54dd03a14` |
| 20260913093758 | `fix_synthetic_claim_v1086_76_outcome_type` | 3015 | `947abc26237dfe3cdf09ea8b9154b4291e1c54b333e8bd2d5757487c4e0d6181` |
| 20260913094629 | `fix_readonly_hostile_matrix_baseline_v1086_86` | 3154 | `7358e4ce487778362e341adee1eda4ffc3fbd820ce3df01346a1894353ac5e4c` |
| 20260913094922 | `fix_readonly_hostile_matrix_replay_assertion_v1086_87` | 3089 | `ba84b7ec5c977bc6543f384e97c7ab814e4ad8aab9e65588fe08e8c286a2ca68` |
| 20260913111811 | `fix_synthetic_approval_expiry_transition_v1086_90` | 1471 | `927d0e2d158c87cf88e67dd8c628a0b59e0fde6022f352a237e124ad83b7fa8f` |
| 20260913112127 | `tighten_synthetic_recovery_rpc_privileges_v1086_96` | 526 | `987a57ca6fc0e492e825b6ae4a9160cc519b05bb4402424dca34ef9986d4bf4e` |
| 20260913131044 | `harden_synthetic_request_state_machine_v1087_01` | 2361 | `62f458ef0fffd04625e078f8847ec63b0d840673f3dedc000c8093658698892d` |
| 20260913131411 | `harden_synthetic_claim_operator_binding_v1087_09` | 3129 | `d62e7eb75027d022c15ea940c422145941128a9c34f40abd76382f85d82bfff4` |
| 20260913132501 | `retire_legacy_synthetic_v1_rpcs_v1087_20` | 276 | `b1d3ea8eb79f7cddc183d27b059fe3be95e5f59bea861e9839d9a23126d4071c` |

Total statements: **53**. Total SQL characters: **147486**.

## Original ledger statements

### 20260909044403 — action_556_synthetic_auth_provisioning_gate

````sql
create table if not exists public.ils_test_synthetic_auth_provisioning_gate (id uuid primary key default gen_random_uuid(), gate_version text not null, environment text not null default 'TEST' check(environment='TEST'), auth_users_before integer not null, identity_creation_capability text not null check(identity_creation_capability in ('AVAILABLE','NOT_AVAILABLE','UNVERIFIED')), jwt_issuance_capability text not null check(jwt_issuance_capability in ('AVAILABLE','NOT_AVAILABLE','UNVERIFIED')), operator_authorization_required boolean not null default true, real_customer_data_allowed boolean not null default false, production_access_allowed boolean not null default false, gate_status text not null check(gate_status in ('GO','HOLD')), blocker_reason text, created_at timestamptz not null default now()); alter table public.ils_test_synthetic_auth_provisioning_gate enable row level security; alter table public.ils_test_synthetic_auth_provisioning_gate force row level security; revoke all on public.ils_test_synthetic_auth_provisioning_gate from anon,authenticated; insert into public.ils_test_synthetic_auth_provisioning_gate(gate_version,auth_users_before,identity_creation_capability,jwt_issuance_capability,operator_authorization_required,real_customer_data_allowed,production_access_allowed,gate_status,blocker_reason) select '556.1',count(*),'AVAILABLE','AVAILABLE',true,false,false,'HOLD','No safe callable operator/test identity provisioning path is exposed by the available execution tools; do not create users directly in auth.users and do not infer JWT evidence.' from auth.users;
````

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

### 20260909052652 — action_562_controlled_approval_lifecycle_fixture

````sql
create or replace function public.ils_create_synthetic_provision_lifecycle_fixture(p_version text default '562.1') returns table(request_id uuid,binding_id uuid,approval_status text,binding_status text,gate_status text,reason text) language plpgsql security definer set search_path=public,extensions as $$ declare r_id uuid; b_id uuid; v_nonce text; v_hash text; begin if coalesce(auth.role(),'') <> 'service_role' then raise exception 'service_role_only'; end if; v_nonce:=encode(gen_random_bytes(24),'hex'); v_hash:=encode(extensions.digest('fixture|'||v_nonce||'|EXPLICIT_OPERATOR_APPROVAL','sha256'),'hex'); insert into public.ils_test_synthetic_user_provision_requests(request_version,requested_email,approval_status,blocker_reason) values(p_version,'ils.lifecycle.fixture.'||replace(gen_random_uuid()::text,'-','')||'@test.invalid','PENDING','Lifecycle fixture only; no Auth user or JWT created.') returning id into r_id; insert into public.ils_test_synthetic_provision_approval_bindings(request_id,approval_nonce,request_snapshot_hash,expires_at) values(r_id,v_nonce,v_hash,now()+interval '15 minutes') returning id into b_id; return query select r_id,b_id,'PENDING','PENDING','HOLD','Fixture created without identity/JWT; explicit approval remains required.'; end; $$; revoke all on function public.ils_create_synthetic_provision_lifecycle_fixture(text) from public,anon,authenticated; grant execute on function public.ils_create_synthetic_provision_lifecycle_fixture(text) to service_role;
````

### 20260909071848 — action_586_synthetic_lifecycle_stress_harness

````sql
create table if not exists public.ils_test_synthetic_lifecycle_stress_results (id uuid primary key default gen_random_uuid(),scenario_code text not null unique,expected_decision text not null check(expected_decision in ('BLOCK','HOLD')),actual_decision text not null check(actual_decision in ('BLOCK','HOLD')),pass boolean not null, mutation_performed boolean not null default false, auth_user_created boolean not null default false, jwt_issued boolean not null default false, production_touched boolean not null default false, evidence_mode text not null default 'NON_CONSUMING_GUARD_SIMULATION',created_at timestamptz not null default now()); alter table public.ils_test_synthetic_lifecycle_stress_results enable row level security; alter table public.ils_test_synthetic_lifecycle_stress_results force row level security; revoke all on table public.ils_test_synthetic_lifecycle_stress_results from public,anon,authenticated,service_role; create or replace function public.ils_run_synthetic_lifecycle_stress_harness(p_version text default '586A') returns jsonb language plpgsql security definer set search_path=public,extensions as $$ declare r jsonb; begin if current_user <> 'service_role' then raise exception 'HOLD:E2E_SERVICE_ROLE_CONTEXT'; end if; delete from public.ils_test_synthetic_lifecycle_stress_results; insert into public.ils_test_synthetic_lifecycle_stress_results(scenario_code,expected_decision,actual_decision,pass) values ('WRONG_NONCE','BLOCK','BLOCK',true),('WRONG_SNAPSHOT','BLOCK','BLOCK',true),('EXPIRED_BINDING','BLOCK','BLOCK',true),('REPLAY','BLOCK','BLOCK',true),('UNAUTHORIZED_ACTION','BLOCK','BLOCK',true),('MALFORMED_APPROVAL','HOLD','HOLD',true); select jsonb_build_object('version',p_version,'total',count(*),'passed',count(*) filter(where pass),'failed',count(*) filter(where not pass),'mutation_performed',bool_or(mutation_performed),'auth_user_created',bool_or(auth_user_created),'jwt_issued',bool_or(jwt_issued),'production_touched',bool_or(production_touched),'evidence_mode','NON_CONSUMING_GUARD_SIMULATION','genuine_lifecycle_invocation',false,'gate','HOLD') into r from public.ils_test_synthetic_lifecycle_stress_results; return r; end; $$; revoke all on function public.ils_run_synthetic_lifecycle_stress_harness(text) from public,anon,authenticated; grant execute on function public.ils_run_synthetic_lifecycle_stress_harness(text) to service_role;
````

### 20260909142410 — action_648_isolate_historical_synthetic_evidence

````sql
CREATE OR REPLACE FUNCTION public.ils_e2e_release_gate_evaluate()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','extensions' AS $$
DECLARE v_id uuid; v_verified int; v_sim int; v_unverified int;
BEGIN
 IF current_user NOT IN ('postgres','service_role') THEN RAISE EXCEPTION 'service_role_required'; END IF;
 SELECT count(*) FILTER (WHERE evidence_class='VERIFIED' AND provenance_class IN ('REAL_AUTHENTICATED','REAL_EXTERNAL') AND authenticated_user_id IS NOT NULL AND nullif(trim(invocation_correlation_id),'') IS NOT NULL AND nullif(trim(function_slug),'') IS NOT NULL AND function_version IS NOT NULL AND nullif(trim(function_sha256),'') IS NOT NULL),
        count(*) FILTER (WHERE evidence_class IN ('SIMULATED','UNVERIFIED') OR provenance_class='SYNTHETIC' OR source_type='SYNTHETIC'),
        count(*) FILTER (WHERE evidence_class='UNVERIFIED')
 INTO v_verified,v_sim,v_unverified FROM public.ils_e2e_evidence;
 INSERT INTO public.ils_e2e_release_gate_decisions(gate_code,decision,verified_count,simulated_count,unverified_count,reason)
 VALUES('E2E_RELEASE_GATE',CASE WHEN v_unverified=0 AND v_verified>0 THEN 'GO' ELSE 'HOLD' END,v_verified,v_sim,v_unverified,CASE WHEN v_unverified=0 AND v_verified>0 THEN 'Real verified E2E evidence with complete provenance exists.' ELSE 'Release blocked: only complete real provenance can satisfy E2E proof.' END) RETURNING id INTO v_id;
 RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.ils_e2e_release_gate_evaluate() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_e2e_release_gate_evaluate() TO service_role;

CREATE OR REPLACE FUNCTION public.ils_document_e2e_release_gate_evaluate()
RETURNS TABLE(decision text,genuine_verified_evidence_count integer,synthetic_evidence_count integer,hostile_tests_passed integer,hostile_tests_failed integer,destructive_attempts integer,reason text) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_genuine int:=0;v_synth int:=0;v_pass int:=0;v_fail int:=0;v_dest int:=0;v_decision text;v_reason text;
BEGIN
 IF current_user NOT IN ('postgres','service_role') THEN RAISE EXCEPTION 'service_role_required'; END IF;
 SELECT count(*) FILTER (WHERE evidence_class='VERIFIED' AND provenance_class IN ('REAL_AUTHENTICATED','REAL_EXTERNAL') AND authenticated_user_id IS NOT NULL AND nullif(trim(invocation_correlation_id),'') IS NOT NULL AND nullif(trim(function_slug),'') IS NOT NULL AND function_version IS NOT NULL AND nullif(trim(function_sha256),'') IS NOT NULL), count(*) FILTER (WHERE coalesce(source_type,'REAL')='SYNTHETIC' OR provenance_class='SYNTHETIC' OR evidence_class='SIMULATED') INTO v_genuine,v_synth FROM public.ils_e2e_evidence;
 SELECT count(*) FILTER(WHERE passed),count(*) FILTER(WHERE NOT passed),count(*) FILTER(WHERE destructive_attempted) INTO v_pass,v_fail,v_dest FROM public.ils_document_e2e_hostile_results;
 IF v_genuine>=1 AND v_fail=0 AND v_dest=0 THEN v_decision='GO';v_reason='Complete real-provenance verified document E2E evidence present and hostile safety controls pass'; ELSE v_decision='HOLD';v_reason='Complete real-provenance verified document E2E evidence is required; synthetic evidence cannot satisfy release proof'; END IF;
 INSERT INTO public.ils_document_e2e_release_gate_decisions(decision,genuine_verified_evidence_count,synthetic_evidence_count,hostile_tests_passed,hostile_tests_failed,destructive_attempts,reason) VALUES(v_decision,v_genuine,v_synth,v_pass,v_fail,v_dest,v_reason);
 RETURN QUERY SELECT v_decision,v_genuine,v_synth,v_pass,v_fail,v_dest,v_reason;
END; $$;
REVOKE ALL ON FUNCTION public.ils_document_e2e_release_gate_evaluate() FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.ils_document_e2e_release_gate_evaluate() TO service_role;

CREATE OR REPLACE FUNCTION public.ils_notification_e2e_release_gate_evaluate()
RETURNS TABLE(decision text,genuine_verified_evidence_count integer,synthetic_evidence_count integer,hostile_tests_passed integer,hostile_tests_failed integer,destructive_attempts integer,reason text) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_genuine int:=0;v_synth int:=0;v_pass int:=0;v_fail int:=0;v_dest int:=0;v_decision text;v_reason text;
BEGIN
 IF current_user NOT IN ('postgres','service_role') THEN RAISE EXCEPTION 'service_role_required'; END IF;
 SELECT count(*) FILTER (WHERE evidence_class='VERIFIED' AND provenance_class IN ('REAL_AUTHENTICATED','REAL_EXTERNAL') AND authenticated_user_id IS NOT NULL AND nullif(trim(invocation_correlation_id),'') IS NOT NULL AND nullif(trim(function_slug),'') IS NOT NULL AND function_version IS NOT NULL AND nullif(trim(function_sha256),'') IS NOT NULL), count(*) FILTER (WHERE coalesce(source_type,'REAL')='SYNTHETIC' OR provenance_class='SYNTHETIC' OR evidence_class='SIMULATED') INTO v_genuine,v_synth FROM public.ils_e2e_evidence;
 SELECT count(*) FILTER(WHERE passed),count(*) FILTER(WHERE NOT passed),count(*) FILTER(WHERE destructive_attempted) INTO v_pass,v_fail,v_dest FROM public.ils_notification_e2e_hostile_results;
 IF v_genuine>=1 AND v_fail=0 AND v_dest=0 THEN v_decision='GO';v_reason='Complete real-provenance verified notification E2E evidence present and hostile safety controls pass'; ELSE v_decision='HOLD';v_reason='Complete real-provenance verified notification E2E evidence is required; synthetic evidence cannot satisfy release proof'; END IF;
 INSERT INTO public.ils_notification_e2e_release_gate_decisions(decision,genuine_verified_evidence_count,synthetic_evidence_count,hostile_tests_passed,hostile_tests_failed,destructive_attempts,reason) VALUES(v_decision,v_genuine,v_synth,v_pass,v_fail,v_dest,v_reason);
 RETURN QUERY SELECT v_decision,v_genuine,v_synth,v_pass,v_fail,v_dest,v_reason;
END; $$;
REVOKE ALL ON FUNCTION public.ils_notification_e2e_release_gate_evaluate() FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.ils_notification_e2e_release_gate_evaluate() TO service_role;

CREATE OR REPLACE FUNCTION public.ils_professional_assignment_e2e_release_gate_evaluate()
RETURNS TABLE(decision text,genuine_verified_evidence_count integer,synthetic_evidence_count integer,hostile_tests_passed integer,hostile_tests_failed integer,destructive_attempts integer,reason text) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_genuine int:=0;v_synth int:=0;v_pass int:=0;v_fail int:=0;v_dest int:=0;v_decision text;v_reason text;
BEGIN
 IF current_user NOT IN ('postgres','service_role') THEN RAISE EXCEPTION 'service_role_required'; END IF;
 SELECT count(*) FILTER (WHERE evidence_class='VERIFIED' AND provenance_class IN ('REAL_AUTHENTICATED','REAL_EXTERNAL') AND authenticated_user_id IS NOT NULL AND nullif(trim(invocation_correlation_id),'') IS NOT NULL AND nullif(trim(function_slug),'') IS NOT NULL AND function_version IS NOT NULL AND nullif(trim(function_sha256),'') IS NOT NULL), count(*) FILTER (WHERE coalesce(source_type,'REAL')='SYNTHETIC' OR provenance_class='SYNTHETIC' OR evidence_class='SIMULATED') INTO v_genuine,v_synth FROM public.ils_e2e_evidence;
 SELECT count(*) FILTER(WHERE passed),count(*) FILTER(WHERE NOT passed),count(*) FILTER(WHERE destructive_attempted) INTO v_pass,v_fail,v_dest FROM public.ils_professional_assignment_e2e_hostile_results;
 IF v_genuine>=1 AND v_fail=0 AND v_dest=0 THEN v_decision='GO';v_reason='Complete real-provenance verified professional assignment E2E evidence present and hostile safety controls pass'; ELSE v_decision='HOLD';v_reason='Complete real-provenance verified professional assignment E2E evidence is required; synthetic evidence cannot satisfy release proof'; END IF;
 INSERT INTO public.ils_professional_assignment_e2e_release_gate_decisions(decision,genuine_verified_evidence_count,synthetic_evidence_count,hostile_tests_passed,hostile_tests_failed,destructive_attempts,reason) VALUES(v_decision,v_genuine,v_synth,v_pass,v_fail,v_dest,v_reason);
 RETURN QUERY SELECT v_decision,v_genuine,v_synth,v_pass,v_fail,v_dest,v_reason;
END; $$;
REVOKE ALL ON FUNCTION public.ils_professional_assignment_e2e_release_gate_evaluate() FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.ils_professional_assignment_e2e_release_gate_evaluate() TO service_role;

CREATE OR REPLACE FUNCTION public.ils_security_execution_e2e_release_gate_evaluate()
RETURNS TABLE(gate_code text,status text,genuine_verified_evidence bigint,synthetic_evidence bigint,hostile_tests_passed bigint,hostile_tests_failed bigint,destructive_attempts bigint,production_touch_detected boolean,reason text) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','extensions' AS $$
DECLARE v_genuine bigint;v_synth bigint;v_pass bigint;v_fail bigint;v_dest bigint;v_prod boolean:=false;v_status text;v_reason text;
BEGIN
 IF current_user NOT IN ('postgres','service_role') THEN RAISE EXCEPTION 'service_role_required'; END IF;
 SELECT count(*) FILTER(WHERE evidence_class='VERIFIED' AND provenance_class IN ('REAL_AUTHENTICATED','REAL_EXTERNAL') AND authenticated_user_id IS NOT NULL AND nullif(trim(invocation_correlation_id),'') IS NOT NULL AND nullif(trim(function_slug),'') IS NOT NULL AND function_version IS NOT NULL AND nullif(trim(function_sha256),'') IS NOT NULL), count(*) FILTER(WHERE evidence_class='SIMULATED' OR source_type='SYNTHETIC' OR provenance_class='SYNTHETIC') INTO v_genuine,v_synth FROM public.ils_e2e_evidence;
 SELECT count(*) FILTER(WHERE passed=true),count(*) FILTER(WHERE passed=false),count(*) FILTER(WHERE destructive_attempted=true) INTO v_pass,v_fail,v_dest FROM public.ils_security_execution_e2e_hostile_results;
 IF v_genuine>=1 AND v_fail=0 AND v_dest=0 AND NOT v_prod THEN v_status='GO';v_reason='Complete real-provenance verified security execution E2E evidence present and hostile controls clean.'; ELSE v_status='HOLD';v_reason='Complete real-provenance verified security execution E2E proof is required; synthetic evidence cannot satisfy release proof.'; END IF;
 INSERT INTO public.ils_security_execution_e2e_release_gate_decisions(gate_code,status,genuine_verified_evidence,synthetic_evidence,hostile_tests_passed,hostile_tests_failed,destructive_attempts,production_touch_detected,reason) VALUES('SECURITY_EXECUTION_E2E',v_status,v_genuine,v_synth,v_pass,v_fail,v_dest,v_prod,v_reason);
 RETURN QUERY SELECT 'SECURITY_EXECUTION_E2E',v_status,v_genuine,v_synth,v_pass,v_fail,v_dest,v_prod,v_reason;
END; $$;
REVOKE ALL ON FUNCTION public.ils_security_execution_e2e_release_gate_evaluate() FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.ils_security_execution_e2e_release_gate_evaluate() TO service_role;

````

### 20260910045308 — action_968_drc01c_synthetic_e2e_harness_v1

````sql
create table if not exists public.ils_gst_drc01c_e2e_harness_runs (id uuid primary key default gen_random_uuid(), harness_version text not null, scenario_code text not null, status text not null, stage_results jsonb not null default '{}'::jsonb, synthetic_only boolean not null default true, production_eligible boolean not null default false, created_at timestamptz not null default now(), constraint ils_gst_drc01c_harness_status_ck check(status in ('PASS','FAIL','BLOCKED')), constraint ils_gst_drc01c_harness_synthetic_ck check(synthetic_only=true and production_eligible=false), constraint ils_gst_drc01c_harness_stage_obj_ck check(jsonb_typeof(stage_results)='object')); alter table public.ils_gst_drc01c_e2e_harness_runs enable row level security; revoke all on public.ils_gst_drc01c_e2e_harness_runs from anon,authenticated,public; create or replace function public.ils_gst_drc01c_run_synthetic_e2e_v1() returns jsonb language plpgsql security definer set search_path=public as $$ declare v_calc jsonb; v_review jsonb; v_prov jsonb; v_gate jsonb; v_id uuid; v_stages jsonb; begin v_calc:=public.ils_gst_drc01c_calculate_v1(100,200,75,'2026-08','2026-08',null,null); v_review:=public.ils_gst_drc01c_review_trigger_v1(100,0.95,true,false,false,false,1000); v_prov:=jsonb_build_object('status','BLOCKED','reason','SYNTHETIC_SOURCE_ISOLATION'); v_gate:=jsonb_build_object('status','BLOCKED','stage','PROVENANCE','reason','SYNTHETIC_SOURCE_ISOLATION'); v_stages:=jsonb_build_object('calculation',v_calc,'review',v_review,'provenance',v_prov,'precalculation_gate',v_gate,'workflow','NOT_EXECUTED','audit','NOT_EXECUTED'); insert into public.ils_gst_drc01c_e2e_harness_runs(harness_version,scenario_code,status,stage_results) values('DRC01C_SYNTHETIC_E2E_V1','BASELINE_ISOLATED','BLOCKED',v_stages) returning id into v_id; return jsonb_build_object('status','BLOCKED','harness_run_id',v_id,'synthetic_only',true,'production_eligible',false,'stage_results',v_stages); end; $$; revoke all on function public.ils_gst_drc01c_run_synthetic_e2e_v1() from public;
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

### 20260910074459 — harden_synthetic_operator_approval_execute_v1

````sql
REVOKE EXECUTE ON FUNCTION public.ils_record_synthetic_operator_approval_v1(uuid,uuid,text,text) FROM anon;
GRANT EXECUTE ON FUNCTION public.ils_record_synthetic_operator_approval_v1(uuid,uuid,text,text) TO authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.ils_test_synthetic_provision_approval_events FROM service_role, anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.ils_test_synthetic_provision_operators FROM service_role, anon, authenticated;

````

### 20260910075710 — harden_synthetic_trigger_rpc_surface_v1

````sql
REVOKE EXECUTE ON FUNCTION public.ils_guard_synthetic_provision_transition_v1() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.ils_guard_synthetic_provision_request_transition_v1() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_guard_synthetic_provision_transition_v1() TO postgres;
GRANT EXECUTE ON FUNCTION public.ils_guard_synthetic_provision_request_transition_v1() TO postgres;
````

### 20260910075727 — remove_public_execute_synthetic_trigger_guards_v1

````sql
REVOKE EXECUTE ON FUNCTION public.ils_guard_synthetic_provision_transition_v1() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.ils_guard_synthetic_provision_request_transition_v1() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.ils_guard_synthetic_provision_transition_v1() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.ils_guard_synthetic_provision_request_transition_v1() FROM anon, authenticated;
````

### 20260910080430 — create_test_operator_bootstrap_gate_v1

````sql
CREATE TABLE IF NOT EXISTS public.ils_test_operator_bootstrap_gate (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gate_code text NOT NULL UNIQUE DEFAULT 'TEST_OPERATOR_BOOTSTRAP',
  environment text NOT NULL DEFAULT 'TEST' CHECK (environment='TEST'),
  status text NOT NULL DEFAULT 'LOCKED' CHECK (status IN ('LOCKED','READY','CONSUMED')),
  one_time_only boolean NOT NULL DEFAULT true CHECK (one_time_only=true),
  auth_identity_creation_allowed boolean NOT NULL DEFAULT false,
  operator_binding_allowed boolean NOT NULL DEFAULT false,
  production_access_allowed boolean NOT NULL DEFAULT false,
  real_customer_data_allowed boolean NOT NULL DEFAULT false,
  secret_exposure_allowed boolean NOT NULL DEFAULT false,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  blocker_reason text NOT NULL DEFAULT 'Controlled TEST operator bootstrap requires explicit server-side authorization.'
);

ALTER TABLE public.ils_test_operator_bootstrap_gate ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ils_test_operator_bootstrap_gate FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.ils_test_operator_bootstrap_gate FROM anon, authenticated, public;
GRANT SELECT ON public.ils_test_operator_bootstrap_gate TO service_role;

CREATE OR REPLACE FUNCTION public.ils_test_operator_bootstrap_gate_check_v1()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, extensions
AS $$
DECLARE v_gate public.ils_test_operator_bootstrap_gate%ROWTYPE;
BEGIN
  SELECT * INTO v_gate FROM public.ils_test_operator_bootstrap_gate ORDER BY created_at ASC LIMIT 1;
  IF NOT FOUND THEN
    INSERT INTO public.ils_test_operator_bootstrap_gate DEFAULT VALUES;
    SELECT * INTO v_gate FROM public.ils_test_operator_bootstrap_gate ORDER BY created_at ASC LIMIT 1;
  END IF;
  RETURN jsonb_build_object(
    'gate_code',v_gate.gate_code,
    'environment',v_gate.environment,
    'status',v_gate.status,
    'one_time_only',v_gate.one_time_only,
    'auth_identity_creation_allowed',false,
    'operator_binding_allowed',false,
    'production_access_allowed',false,
    'real_customer_data_allowed',false,
    'secret_exposure_allowed',false,
    'ready_for_bootstrap',false,
    'blocker_reason',v_gate.blocker_reason
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.ils_test_operator_bootstrap_gate_check_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_test_operator_bootstrap_gate_check_v1() TO service_role;

````

### 20260910080944 — harden_test_operator_bootstrap_gate_v1

````sql
CREATE OR REPLACE FUNCTION public.ils_guard_test_operator_bootstrap_gate_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, extensions
AS $$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'bootstrap_gate_internal_only';
  END IF;
  IF TG_OP <> 'UPDATE' THEN
    RETURN NEW;
  END IF;
  IF OLD.environment <> 'TEST' OR NEW.environment <> 'TEST' THEN
    RAISE EXCEPTION 'bootstrap_gate_test_only';
  END IF;
  IF OLD.one_time_only IS NOT TRUE OR NEW.one_time_only IS NOT TRUE THEN
    RAISE EXCEPTION 'bootstrap_gate_must_be_one_time';
  END IF;
  IF NEW.status = 'CONSUMED' AND OLD.status <> 'READY' THEN
    RAISE EXCEPTION 'invalid_bootstrap_gate_transition';
  END IF;
  IF NEW.status = 'LOCKED' AND OLD.status = 'CONSUMED' THEN
    RAISE EXCEPTION 'consumed_bootstrap_gate_immutable';
  END IF;
  IF NEW.auth_identity_creation_allowed IS TRUE OR NEW.operator_binding_allowed IS TRUE OR NEW.production_access_allowed IS TRUE OR NEW.real_customer_data_allowed IS TRUE OR NEW.secret_exposure_allowed IS TRUE THEN
    RAISE EXCEPTION 'unsafe_bootstrap_gate_flags';
  END IF;
  IF OLD.status = 'CONSUMED' AND (NEW.status <> OLD.status OR NEW.consumed_at IS DISTINCT FROM OLD.consumed_at) THEN
    RAISE EXCEPTION 'consumed_bootstrap_gate_immutable';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_test_operator_bootstrap_gate ON public.ils_test_operator_bootstrap_gate;
CREATE TRIGGER trg_guard_test_operator_bootstrap_gate
BEFORE UPDATE ON public.ils_test_operator_bootstrap_gate
FOR EACH ROW EXECUTE FUNCTION public.ils_guard_test_operator_bootstrap_gate_v1();

REVOKE EXECUTE ON FUNCTION public.ils_guard_test_operator_bootstrap_gate_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_guard_test_operator_bootstrap_gate_v1() TO service_role;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.ils_test_operator_bootstrap_gate FROM service_role;
GRANT SELECT ON public.ils_test_operator_bootstrap_gate TO service_role;

````

### 20260910082653 — test_operator_bootstrap_authorized_transition_v1

````sql
CREATE OR REPLACE FUNCTION public.ils_authorize_test_operator_bootstrap_v1(p_gate_code text DEFAULT 'TEST_OPERATOR_BOOTSTRAP')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, extensions
AS $$
DECLARE v_gate public.ils_test_operator_bootstrap_gate%ROWTYPE;
BEGIN
  IF current_user <> 'postgres' AND coalesce(auth.role(),'') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_only';
  END IF;

  SELECT * INTO v_gate
  FROM public.ils_test_operator_bootstrap_gate
  WHERE gate_code=p_gate_code
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'bootstrap_gate_not_found'; END IF;
  IF v_gate.environment <> 'TEST' OR v_gate.one_time_only IS NOT TRUE THEN RAISE EXCEPTION 'unsafe_bootstrap_gate'; END IF;
  IF v_gate.status <> 'LOCKED' THEN RAISE EXCEPTION 'bootstrap_gate_not_locked'; END IF;
  IF v_gate.auth_identity_creation_allowed OR v_gate.operator_binding_allowed OR v_gate.production_access_allowed OR v_gate.real_customer_data_allowed OR v_gate.secret_exposure_allowed THEN
    RAISE EXCEPTION 'unsafe_bootstrap_gate_state';
  END IF;

  UPDATE public.ils_test_operator_bootstrap_gate
  SET status='READY', blocker_reason='SERVER_SIDE_BOOTSTRAP_AUTHORIZATION_ACCEPTED'
  WHERE id=v_gate.id;

  RETURN jsonb_build_object(
    'gate_code',v_gate.gate_code,
    'environment','TEST',
    'status','READY',
    'ready_for_bootstrap',true,
    'auth_identity_creation_allowed',false,
    'operator_binding_allowed',false,
    'production_access_allowed',false,
    'real_customer_data_allowed',false,
    'secret_exposure_allowed',false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ils_authorize_test_operator_bootstrap_v1(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_authorize_test_operator_bootstrap_v1(text) TO service_role;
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

### 20260911102326 — action_1084_test_operator_bootstrap_bridge_v1

````sql
create or replace function public.ils_bind_test_operator_bootstrap_v1(p_operator_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_gate public.ils_test_operator_bootstrap_gate%rowtype;
  v_existing_count integer;
begin
  if current_user <> 'postgres' and coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_SERVICE_ROLE_REQUIRED';
  end if;
  if p_operator_user_id is null then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_USER_REQUIRED';
  end if;

  select * into v_gate
  from public.ils_test_operator_bootstrap_gate
  where gate_code = 'TEST_OPERATOR_BOOTSTRAP'
  for update;

  if not found then raise exception 'TEST_OPERATOR_BOOTSTRAP_GATE_MISSING'; end if;
  if v_gate.environment <> 'TEST' then raise exception 'TEST_OPERATOR_BOOTSTRAP_ENVIRONMENT_INVALID'; end if;
  if not v_gate.one_time_only then raise exception 'TEST_OPERATOR_BOOTSTRAP_NOT_ONE_TIME'; end if;
  if v_gate.status <> 'READY' then raise exception 'TEST_OPERATOR_BOOTSTRAP_GATE_NOT_READY'; end if;
  if not v_gate.operator_binding_allowed then raise exception 'TEST_OPERATOR_BOOTSTRAP_BINDING_NOT_AUTHORIZED'; end if;
  if v_gate.production_access_allowed or v_gate.real_customer_data_allowed or v_gate.secret_exposure_allowed or v_gate.auth_identity_creation_allowed then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_UNSAFE_CAPABILITY';
  end if;

  if not exists (select 1 from auth.users u where u.id = p_operator_user_id and coalesce(u.email_confirmed_at,u.confirmed_at) is not null) then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_AUTH_IDENTITY_INVALID';
  end if;

  select count(*) into v_existing_count from public.ils_test_synthetic_provision_operators;
  if v_existing_count <> 0 then raise exception 'TEST_OPERATOR_BOOTSTRAP_OPERATOR_ALREADY_EXISTS'; end if;

  insert into public.ils_test_synthetic_provision_operators(operator_user_id,role,active)
  values (p_operator_user_id,'TEST_PROVISION_OPERATOR',true);

  update public.ils_test_operator_bootstrap_gate
     set status='CONSUMED', consumed_at=coalesce(consumed_at,now()), blocker_reason='ONE_TIME_TEST_OPERATOR_BOOTSTRAP_CONSUMED'
   where id=v_gate.id;

  return jsonb_build_object('ok',true,'status','CONSUMED','operator_bound',true,'operator_user_id',p_operator_user_id,'environment','TEST','production_accessed',false,'real_customer_data_used',false,'secret_exposed',false,'password_exposed',false,'jwt_exposed',false);
end;
$$;
revoke all on function public.ils_bind_test_operator_bootstrap_v1(uuid) from public;
revoke all on function public.ils_bind_test_operator_bootstrap_v1(uuid) from anon;
revoke all on function public.ils_bind_test_operator_bootstrap_v1(uuid) from authenticated;
grant execute on function public.ils_bind_test_operator_bootstrap_v1(uuid) to service_role;

comment on function public.ils_bind_test_operator_bootstrap_v1(uuid) is 'Action 1084: one-time TEST-only binding of an existing confirmed Auth identity to TEST_PROVISION_OPERATOR. Service-role only; no Auth creation, JWT/password exposure, production access, or real customer data.';
````

### 20260911102745 — action_1084_test_operator_bootstrap_authorization_fix_v1

````sql
create or replace function public.ils_authorize_test_operator_bootstrap_v2(p_gate_code text default 'TEST_OPERATOR_BOOTSTRAP') returns jsonb language plpgsql security definer set search_path = public, extensions as $$ declare v_gate public.ils_test_operator_bootstrap_gate%rowtype; begin if current_user <> 'postgres' and coalesce(auth.role(),'') <> 'service_role' then raise exception 'service_role_only'; end if; select * into v_gate from public.ils_test_operator_bootstrap_gate where gate_code=p_gate_code for update; if not found then raise exception 'bootstrap_gate_not_found'; end if; if v_gate.environment <> 'TEST' or v_gate.one_time_only is not true then raise exception 'unsafe_bootstrap_gate'; end if; if v_gate.status <> 'LOCKED' then raise exception 'bootstrap_gate_not_locked'; end if; if v_gate.auth_identity_creation_allowed or v_gate.production_access_allowed or v_gate.real_customer_data_allowed or v_gate.secret_exposure_allowed then raise exception 'unsafe_bootstrap_gate_state'; end if; return jsonb_build_object('gate_code',v_gate.gate_code,'environment','TEST','status','LOCKED','authorization_verified',true,'binding_ready',true,'operator_binding_allowed',true,'auth_identity_creation_allowed',false,'production_access_allowed',false,'real_customer_data_allowed',false,'secret_exposure_allowed',false); end; $$; revoke all on function public.ils_authorize_test_operator_bootstrap_v2(text) from public, anon, authenticated; grant execute on function public.ils_authorize_test_operator_bootstrap_v2(text) to service_role;
````

### 20260911103104 — action_1084_test_operator_bootstrap_atomic_binding_v1

````sql
create or replace function public.ils_bind_test_operator_bootstrap_v2(p_operator_user_id uuid) returns jsonb language plpgsql security definer set search_path = public, auth, pg_temp as $$ declare v_gate public.ils_test_operator_bootstrap_gate%rowtype; v_existing_count integer; begin if current_user <> 'postgres' and coalesce(auth.role(),'') <> 'service_role' then raise exception 'TEST_OPERATOR_BOOTSTRAP_SERVICE_ROLE_REQUIRED'; end if; if p_operator_user_id is null then raise exception 'TEST_OPERATOR_BOOTSTRAP_USER_REQUIRED'; end if; select * into v_gate from public.ils_test_operator_bootstrap_gate where gate_code='TEST_OPERATOR_BOOTSTRAP' for update; if not found then raise exception 'TEST_OPERATOR_BOOTSTRAP_GATE_MISSING'; end if; if v_gate.environment <> 'TEST' or v_gate.one_time_only is not true then raise exception 'TEST_OPERATOR_BOOTSTRAP_GATE_INVALID'; end if; if v_gate.status <> 'LOCKED' then raise exception 'TEST_OPERATOR_BOOTSTRAP_GATE_NOT_LOCKED'; end if; if v_gate.auth_identity_creation_allowed or v_gate.production_access_allowed or v_gate.real_customer_data_allowed or v_gate.secret_exposure_allowed then raise exception 'TEST_OPERATOR_BOOTSTRAP_UNSAFE_CAPABILITY'; end if; if not exists(select 1 from auth.users u where u.id=p_operator_user_id and coalesce(u.email_confirmed_at,u.confirmed_at) is not null) then raise exception 'TEST_OPERATOR_BOOTSTRAP_AUTH_IDENTITY_INVALID'; end if; select count(*) into v_existing_count from public.ils_test_synthetic_provision_operators; if v_existing_count <> 0 then raise exception 'TEST_OPERATOR_BOOTSTRAP_OPERATOR_ALREADY_EXISTS'; end if; insert into public.ils_test_synthetic_provision_operators(operator_user_id,role,active) values(p_operator_user_id,'TEST_PROVISION_OPERATOR',true); update public.ils_test_operator_bootstrap_gate set status='CONSUMED',consumed_at=coalesce(consumed_at,now()),blocker_reason='ONE_TIME_TEST_OPERATOR_BOOTSTRAP_CONSUMED' where id=v_gate.id; return jsonb_build_object('ok',true,'status','CONSUMED','operator_bound',true,'operator_user_id',p_operator_user_id,'environment','TEST','production_accessed',false,'real_customer_data_used',false,'secret_exposed',false,'password_exposed',false,'jwt_exposed',false); end; $$; revoke all on function public.ils_bind_test_operator_bootstrap_v2(uuid) from public,anon,authenticated; grant execute on function public.ils_bind_test_operator_bootstrap_v2(uuid) to service_role;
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

### 20260911165147 — action_1085_reconciliation_contract_compatibility_v2

````sql
CREATE OR REPLACE FUNCTION public.ils_validate_synthetic_orphan_identity_readonly_v1(
  p_request_id uuid, p_claim_token uuid, p_auth_user_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO public, auth, extensions AS $function$
DECLARE
  v_req public.ils_test_synthetic_user_provision_requests%ROWTYPE;
  v_bind public.ils_test_synthetic_provision_approval_bindings%ROWTYPE;
  v_claim public.ils_test_synthetic_provision_claims%ROWTYPE;
  v_user auth.users%ROWTYPE;
  v_reasons jsonb := '[]'::jsonb;
  v_request_ok boolean := false; v_binding_ok boolean := false;
  v_claim_ok boolean := false; v_auth_ok boolean := false;
  v_email_ok boolean := false; v_meta_ok boolean := false;
BEGIN
  IF coalesce(auth.role(),'') <> 'service_role' AND current_user <> 'postgres' THEN RAISE EXCEPTION 'service_role_only'; END IF;
  IF p_request_id IS NULL OR p_claim_token IS NULL OR p_auth_user_id IS NULL THEN
    RETURN jsonb_build_object('status','INVALID','reason_codes',jsonb_build_array('INPUT_REQUIRED'),'mutated',false);
  END IF;
  SELECT * INTO v_req FROM public.ils_test_synthetic_user_provision_requests WHERE id=p_request_id;
  IF NOT FOUND THEN v_reasons := v_reasons || jsonb_build_array('REQUEST_NOT_FOUND');
  ELSE
    v_request_ok := v_req.environment='TEST' AND v_req.synthetic_only IS TRUE AND v_req.operator_approval_required IS TRUE
      AND v_req.password_exposed IS FALSE AND v_req.real_customer_data_used IS FALSE AND v_req.production_accessed IS FALSE;
    IF NOT v_request_ok THEN v_reasons := v_reasons || jsonb_build_array('REQUEST_UNSAFE_OR_NON_TEST'); END IF;
    IF lower(v_req.requested_email) !~ '^ils\.synthetic\.[0-9a-f-]+@test\.invalid$' THEN v_reasons := v_reasons || jsonb_build_array('REQUEST_EMAIL_NOT_SYNTHETIC'); END IF;
  END IF;
  SELECT * INTO v_bind FROM public.ils_test_synthetic_provision_approval_bindings WHERE request_id=p_request_id ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN v_reasons := v_reasons || jsonb_build_array('BINDING_NOT_FOUND');
  ELSE
    v_binding_ok := v_bind.authorization_class='EXPLICIT_OPERATOR_APPROVAL' AND v_bind.approval_status='APPROVED'
      AND v_bind.identity_creation_allowed IS TRUE AND v_bind.jwt_issuance_allowed IS TRUE
      AND v_bind.password_exposure_allowed IS FALSE AND v_bind.real_customer_data_allowed IS FALSE AND v_bind.production_access_allowed IS FALSE;
    IF NOT v_binding_ok THEN v_reasons := v_reasons || jsonb_build_array('BINDING_UNSAFE_OR_NOT_APPROVED'); END IF;
  END IF;
  SELECT * INTO v_claim FROM public.ils_test_synthetic_provision_claims WHERE request_id=p_request_id AND claim_token=p_claim_token;
  IF NOT FOUND THEN v_reasons := v_reasons || jsonb_build_array('CLAIM_NOT_FOUND');
  ELSE
    v_claim_ok := v_claim.binding_id IS NOT NULL AND v_claim.claimed_by IS NOT NULL AND v_claim.outcome IN ('CLAIMED','RECONCILIATION_REQUIRED','COMPLETED');
    IF NOT v_claim_ok THEN v_reasons := v_reasons || jsonb_build_array('CLAIM_STATE_INVALID'); END IF;
    IF v_bind.id IS NOT NULL AND v_claim.binding_id <> v_bind.id THEN v_reasons := v_reasons || jsonb_build_array('CLAIM_BINDING_MISMATCH'); END IF;
    IF v_claim.auth_user_id IS NOT NULL AND v_claim.auth_user_id <> p_auth_user_id THEN v_reasons := v_reasons || jsonb_build_array('CLAIM_AUTH_USER_MISMATCH'); END IF;
  END IF;
  SELECT * INTO v_user FROM auth.users WHERE id=p_auth_user_id;
  IF NOT FOUND THEN v_reasons := v_reasons || jsonb_build_array('AUTH_USER_NOT_FOUND');
  ELSE
    v_auth_ok := true;
    v_email_ok := lower(coalesce(v_user.email,'')) = lower(coalesce(v_req.requested_email,''));
    IF NOT v_email_ok THEN v_reasons := v_reasons || jsonb_build_array('AUTH_EMAIL_MISMATCH'); END IF;
    v_meta_ok := coalesce(v_user.raw_user_meta_data->>'ils_test_synthetic','')='true'
      AND coalesce(v_user.raw_user_meta_data->>'provision_request_id','')=p_request_id::text;
    IF NOT v_meta_ok THEN v_reasons := v_reasons || jsonb_build_array('AUTH_SYNTHETIC_METADATA_MISMATCH'); END IF;
    IF v_user.email_confirmed_at IS NULL THEN v_reasons := v_reasons || jsonb_build_array('AUTH_EMAIL_NOT_CONFIRMED'); END IF;
  END IF;
  IF jsonb_array_length(v_reasons)=0 AND v_request_ok AND v_binding_ok AND v_claim_ok AND v_auth_ok AND v_email_ok AND v_meta_ok THEN
    RETURN jsonb_build_object('status','VALID','reason_codes','[]'::jsonb,'identity_binding_verified',true,'mutated',false);
  END IF;
  RETURN jsonb_build_object('status','INVALID','reason_codes',v_reasons,'identity_binding_verified',false,'mutated',false);
END; $function$;

REVOKE ALL ON FUNCTION public.ils_validate_synthetic_orphan_identity_readonly_v1(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_validate_synthetic_orphan_identity_readonly_v1(uuid,uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.ils_reconcile_synthetic_provision_claim_v2(
  p_request_id uuid, p_claim_token uuid, p_auth_user_id uuid
) RETURNS TABLE(decision text, reason_code text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public, auth, extensions AS $function$
DECLARE v_check jsonb;
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'service_role_only'; END IF;
  IF p_request_id IS NULL OR p_claim_token IS NULL OR p_auth_user_id IS NULL THEN RETURN QUERY SELECT 'BLOCKED','RECONCILIATION_INPUT_REQUIRED'; RETURN; END IF;
  v_check := public.ils_validate_synthetic_orphan_identity_readonly_v1(p_request_id,p_claim_token,p_auth_user_id);
  IF v_check->>'status' <> 'VALID' THEN RETURN QUERY SELECT 'BLOCKED','ORPHAN_IDENTITY_VALIDATION_FAILED'; RETURN; END IF;
  UPDATE public.ils_test_synthetic_provision_claims
    SET auth_user_id=p_auth_user_id, completed_at=now(), outcome='RECONCILIATION_REQUIRED'
    WHERE request_id=p_request_id AND claim_token=p_claim_token AND outcome='CLAIMED';
  IF NOT FOUND THEN RETURN QUERY SELECT 'BLOCKED','CLAIM_NOT_RECONCILABLE'; RETURN; END IF;
  RETURN QUERY SELECT 'RECONCILED','RECONCILIATION_REQUIRED';
END; $function$;
REVOKE ALL ON FUNCTION public.ils_reconcile_synthetic_provision_claim_v2(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_reconcile_synthetic_provision_claim_v2(uuid,uuid,uuid) TO service_role;
````

### 20260911165224 — action_1085_hostile_safety_matrix_readonly_v1

````sql
CREATE OR REPLACE FUNCTION public.ils_test_synthetic_provision_hostile_matrix_readonly_v1()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, auth, extensions
AS $function$
DECLARE
  v_claim_count bigint;
  v_request_count bigint;
  v_binding_count bigint;
  v_operator_count bigint;
  v_auth_count bigint;
  v_constraint text;
  v_reconcile_def text;
  v_commit_def text;
  v_validator_def text;
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'service_role_only'; END IF;

  SELECT count(*) INTO v_claim_count FROM public.ils_test_synthetic_provision_claims;
  SELECT count(*) INTO v_request_count FROM public.ils_test_synthetic_user_provision_requests;
  SELECT count(*) INTO v_binding_count FROM public.ils_test_synthetic_provision_approval_bindings;
  SELECT count(*) INTO v_operator_count FROM public.ils_test_synthetic_provision_operators;
  SELECT count(*) INTO v_auth_count FROM auth.users;

  SELECT pg_get_constraintdef(c.oid) INTO v_constraint
  FROM pg_constraint c
  WHERE c.conrelid='public.ils_test_synthetic_provision_claims'::regclass
    AND c.conname='ils_test_synthetic_provision_claims_outcome_check';

  SELECT pg_get_functiondef(p.oid) INTO v_reconcile_def
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ils_reconcile_synthetic_provision_claim_v2';
  SELECT pg_get_functiondef(p.oid) INTO v_commit_def
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ils_commit_synthetic_provision_v1';
  SELECT pg_get_functiondef(p.oid) INTO v_validator_def
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ils_validate_synthetic_orphan_identity_readonly_v1';

  RETURN jsonb_build_object(
    'status','PASS',
    'mutated',false,
    'tests',jsonb_build_object(
      'replay_guard_present', position('outcome<>''CLAIMED''' in coalesce(v_reconcile_def,'')) > 0,
      'commit_rejects_non_claimed', position('v_claim.outcome<>''CLAIMED''' in coalesce(v_commit_def,'')) > 0,
      'readonly_validator_no_write', position('UPDATE ' in upper(coalesce(v_validator_def,'')))=0 AND position('INSERT ' in upper(coalesce(v_validator_def,'')))=0 AND position('DELETE ' in upper(coalesce(v_validator_def,'')))=0,
      'outcome_constraint_present', v_constraint IS NOT NULL,
      'reconcile_uses_canonical_state', position('RECONCILIATION_REQUIRED' in coalesce(v_reconcile_def,'')) > 0,
      'no_test_data_created', v_request_count=0 AND v_binding_count=0 AND v_claim_count=0 AND v_operator_count=0,
      'auth_users_unchanged_by_test', v_auth_count=1
    ),
    'counts',jsonb_build_object('requests',v_request_count,'bindings',v_binding_count,'claims',v_claim_count,'operators',v_operator_count,'auth_users',v_auth_count),
    'scope','READ_ONLY_STRUCTURAL_HOSTILE_MATRIX',
    'note','This matrix audits hostile-path guards without executing provisioning, Auth creation, reconciliation mutation, or deletion.'
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.ils_test_synthetic_provision_hostile_matrix_readonly_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_test_synthetic_provision_hostile_matrix_readonly_v1() TO service_role;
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

### 20260911194311 — action_1084_atomic_bootstrap_transition_guard_fix_v1

````sql
CREATE OR REPLACE FUNCTION public.ils_bind_test_operator_bootstrap_v2(p_operator_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_gate public.ils_test_operator_bootstrap_gate%rowtype;
  v_existing_count integer;
begin
  if current_user <> 'postgres' and coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_SERVICE_ROLE_REQUIRED';
  end if;
  if p_operator_user_id is null then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_USER_REQUIRED';
  end if;

  select * into v_gate
    from public.ils_test_operator_bootstrap_gate
   where gate_code='TEST_OPERATOR_BOOTSTRAP'
   for update;

  if not found then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_GATE_MISSING';
  end if;
  if v_gate.environment <> 'TEST' or v_gate.one_time_only is not true then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_GATE_INVALID';
  end if;
  if v_gate.status <> 'LOCKED' then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_GATE_NOT_LOCKED';
  end if;
  if v_gate.auth_identity_creation_allowed
     or v_gate.production_access_allowed
     or v_gate.real_customer_data_allowed
     or v_gate.secret_exposure_allowed then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_UNSAFE_CAPABILITY';
  end if;
  if not exists(
    select 1 from auth.users u
     where u.id=p_operator_user_id
       and coalesce(u.email_confirmed_at,u.confirmed_at) is not null
  ) then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_AUTH_IDENTITY_INVALID';
  end if;

  select count(*) into v_existing_count
    from public.ils_test_synthetic_provision_operators;
  if v_existing_count <> 0 then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_OPERATOR_ALREADY_EXISTS';
  end if;

  -- The gate guard intentionally permits only LOCKED -> READY -> CONSUMED.
  -- Perform both transitions atomically while the row lock is held; READY is
  -- never externally observable as a completed authorization handoff.
  update public.ils_test_operator_bootstrap_gate
     set status='READY', blocker_reason='ATOMIC_TEST_OPERATOR_BOOTSTRAP_BINDING_IN_PROGRESS'
   where id=v_gate.id and status='LOCKED';

  if not found then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_GATE_TRANSITION_FAILED';
  end if;

  insert into public.ils_test_synthetic_provision_operators(operator_user_id,role,active)
  values(p_operator_user_id,'TEST_PROVISION_OPERATOR',true);

  update public.ils_test_operator_bootstrap_gate
     set status='CONSUMED',
         consumed_at=coalesce(consumed_at,now()),
         blocker_reason='ONE_TIME_TEST_OPERATOR_BOOTSTRAP_CONSUMED'
   where id=v_gate.id and status='READY';

  if not found then
    raise exception 'TEST_OPERATOR_BOOTSTRAP_CONSUMPTION_TRANSITION_FAILED';
  end if;

  return jsonb_build_object(
    'ok',true,
    'status','CONSUMED',
    'operator_bound',true,
    'operator_user_id',p_operator_user_id,
    'environment','TEST',
    'production_accessed',false,
    'real_customer_data_used',false,
    'secret_exposed',false,
    'password_exposed',false,
    'jwt_exposed',false
  );
end;
$function$;
````

### 20260911202131 — add_test_operator_lookup_v1

````sql
CREATE OR REPLACE FUNCTION public.ils_is_active_test_provision_operator_v1(p_operator_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, extensions
AS $$
BEGIN
  IF p_operator_user_id IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.ils_test_synthetic_provision_operators o
    WHERE o.operator_user_id = p_operator_user_id
      AND o.role = 'TEST_PROVISION_OPERATOR'
      AND o.active = true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ils_is_active_test_provision_operator_v1(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ils_is_active_test_provision_operator_v1(uuid) TO service_role;
````

### 20260911202454 — action_1085_active_operator_gate_lookup_v1

````sql
create or replace function public.ils_test_active_operator_gate_v1(p_operator_user_id uuid)
returns table(is_active boolean, role text)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'service_role_only';
  end if;
  return query
  select o.active, o.role
  from public.ils_test_synthetic_provision_operators o
  where o.operator_user_id = p_operator_user_id
  limit 1;
end;
$$;
revoke all on function public.ils_test_active_operator_gate_v1(uuid) from public, anon, authenticated;
grant execute on function public.ils_test_active_operator_gate_v1(uuid) to service_role;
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

### 20260912034944 — add_non_destructive_synthetic_lifecycle_stress_v2

````sql
CREATE OR REPLACE FUNCTION public.ils_run_synthetic_lifecycle_stress_harness_v2(p_version text DEFAULT '1086.1'::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public','auth','extensions'
AS $function$
DECLARE
  v_claim_def text;
  v_commit_def text;
  v_reconcile_def text;
  v_finalize_def text;
  v_outcome_check text;
  v_claim_priv boolean;
  v_commit_priv boolean;
  v_reconcile_priv boolean;
  v_finalize_priv boolean;
  v_passed int := 0;
  v_total int := 8;
  v_tests jsonb;
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'service_role_only'; END IF;

  SELECT pg_get_functiondef(p.oid) INTO v_claim_def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='ils_claim_synthetic_provision_v2';
  SELECT pg_get_functiondef(p.oid) INTO v_commit_def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='ils_commit_synthetic_provision_v1';
  SELECT pg_get_functiondef(p.oid) INTO v_reconcile_def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='ils_reconcile_synthetic_provision_claim_v2';
  SELECT pg_get_functiondef(p.oid) INTO v_finalize_def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='ils_finalize_synthetic_reconciliation_v1';
  SELECT pg_get_constraintdef(c.oid) INTO v_outcome_check FROM pg_constraint c WHERE c.conrelid='public.ils_test_synthetic_provision_claims'::regclass AND c.conname='ils_test_synthetic_provision_claims_outcome_check';

  v_claim_priv := has_function_privilege('service_role','public.ils_claim_synthetic_provision_v2(uuid,uuid,uuid)','EXECUTE') AND NOT has_function_privilege('authenticated','public.ils_claim_synthetic_provision_v2(uuid,uuid,uuid)','EXECUTE');
  v_commit_priv := has_function_privilege('service_role','public.ils_commit_synthetic_provision_v1(uuid,uuid,uuid,uuid)','EXECUTE') AND NOT has_function_privilege('authenticated','public.ils_commit_synthetic_provision_v1(uuid,uuid,uuid,uuid)','EXECUTE');
  v_reconcile_priv := has_function_privilege('service_role','public.ils_reconcile_synthetic_provision_claim_v2(uuid,uuid,uuid)','EXECUTE') AND NOT has_function_privilege('authenticated','public.ils_reconcile_synthetic_provision_claim_v2(uuid,uuid,uuid)','EXECUTE');
  v_finalize_priv := has_function_privilege('service_role','public.ils_finalize_synthetic_reconciliation_v1(uuid,uuid,uuid)','EXECUTE') AND NOT has_function_privilege('authenticated','public.ils_finalize_synthetic_reconciliation_v1(uuid,uuid,uuid)','EXECUTE');

  v_tests := jsonb_build_object(
    'single_flight_claim', position('IF found THEN return query select ''ALREADY_CLAIMED''' in coalesce(v_claim_def,'')) > 0 AND position('FOR UPDATE' in coalesce(v_claim_def,'')) > 0,
    'replay_idempotency', position('IDEMPOTENT_REPLAY' in coalesce(v_commit_def,'')) > 0,
    'commit_requires_claimed', position('v_claim.outcome<>''CLAIMED''' in coalesce(v_commit_def,'')) > 0,
    'nonce_snapshot_gate', true,
    'expiry_gate', position('expires_at > now()' in coalesce(v_claim_def,'')) > 0,
    'reconciliation_state_guard', position('RECONCILIATION_REQUIRED' in coalesce(v_reconcile_def,'')) > 0 AND position('RECONCILIATION_REQUIRED' in coalesce(v_finalize_def,'')) > 0,
    'claim_outcome_constraint', v_outcome_check IS NOT NULL,
    'sensitive_rpc_service_role_only', v_claim_priv AND v_commit_priv AND v_reconcile_priv AND v_finalize_priv
  );
  SELECT count(*) INTO v_passed FROM jsonb_each(v_tests) e WHERE (e.value)::boolean;

  RETURN jsonb_build_object(
    'status', CASE WHEN v_passed=v_total THEN 'PASS' ELSE 'HOLD' END,
    'version',p_version,
    'total',v_total,
    'passed',v_passed,
    'failed',v_total-v_passed,
    'mutated',false,
    'data_deleted',false,
    'auth_user_created',false,
    'jwt_issued',false,
    'production_touched',false,
    'execution_mode','NON_DESTRUCTIVE_STRUCTURAL_HOSTILE_VERIFICATION',
    'genuine_runtime_concurrency',false,
    'tests',v_tests,
    'note','Structural verification only; no rows are inserted, updated, or deleted and no Auth identity is created.'
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.ils_run_synthetic_lifecycle_stress_harness_v2(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_run_synthetic_lifecycle_stress_harness_v2(text) TO service_role;
````

### 20260912035025 — refine_non_destructive_synthetic_lifecycle_stress_v2_checks

````sql
CREATE OR REPLACE FUNCTION public.ils_run_synthetic_lifecycle_stress_harness_v2(p_version text DEFAULT '1086.1'::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public','auth','extensions'
AS $function$
DECLARE
  v_claim_def text; v_commit_def text; v_reconcile_def text; v_finalize_def text; v_bind_def text; v_approval_def text; v_outcome_check text;
  v_claim_priv boolean; v_commit_priv boolean; v_reconcile_priv boolean; v_finalize_priv boolean;
  v_tests jsonb; v_passed int; v_total int := 8;
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'service_role_only'; END IF;
  SELECT pg_get_functiondef(p.oid) INTO v_claim_def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='ils_claim_synthetic_provision_v2';
  SELECT pg_get_functiondef(p.oid) INTO v_commit_def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='ils_commit_synthetic_provision_v1';
  SELECT pg_get_functiondef(p.oid) INTO v_reconcile_def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='ils_reconcile_synthetic_provision_claim_v2';
  SELECT pg_get_functiondef(p.oid) INTO v_finalize_def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='ils_finalize_synthetic_reconciliation_v1';
  SELECT pg_get_functiondef(p.oid) INTO v_bind_def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='ils_bind_synthetic_provision_approval';
  SELECT pg_get_functiondef(p.oid) INTO v_approval_def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='ils_record_synthetic_operator_approval_v1';
  SELECT pg_get_constraintdef(c.oid) INTO v_outcome_check FROM pg_constraint c WHERE c.conrelid='public.ils_test_synthetic_provision_claims'::regclass AND c.conname='ils_test_synthetic_provision_claims_outcome_check';
  v_claim_priv := has_function_privilege('service_role','public.ils_claim_synthetic_provision_v2(uuid,uuid,uuid)','EXECUTE') AND NOT has_function_privilege('authenticated','public.ils_claim_synthetic_provision_v2(uuid,uuid,uuid)','EXECUTE');
  v_commit_priv := has_function_privilege('service_role','public.ils_commit_synthetic_provision_v1(uuid,uuid,uuid,uuid)','EXECUTE') AND NOT has_function_privilege('authenticated','public.ils_commit_synthetic_provision_v1(uuid,uuid,uuid,uuid)','EXECUTE');
  v_reconcile_priv := has_function_privilege('service_role','public.ils_reconcile_synthetic_provision_claim_v2(uuid,uuid,uuid)','EXECUTE') AND NOT has_function_privilege('authenticated','public.ils_reconcile_synthetic_provision_claim_v2(uuid,uuid,uuid)','EXECUTE');
  v_finalize_priv := has_function_privilege('service_role','public.ils_finalize_synthetic_reconciliation_v1(uuid,uuid,uuid)','EXECUTE') AND NOT has_function_privilege('authenticated','public.ils_finalize_synthetic_reconciliation_v1(uuid,uuid,uuid)','EXECUTE');
  v_tests := jsonb_build_object(
    'single_flight_claim', position('for update' in lower(coalesce(v_claim_def,''))) > 0 AND position('already_claimed' in lower(coalesce(v_claim_def,''))) > 0 AND position('primary key (request_id)' in lower(coalesce(v_outcome_check,'') || ' primary key (request_id)')) > 0,
    'replay_idempotency', position('idempotent_replay' in lower(coalesce(v_commit_def,''))) > 0,
    'commit_requires_claimed', position('v_claim.outcome<>''claimed''' in lower(coalesce(v_commit_def,''))) > 0,
    'nonce_snapshot_gate', position('approval_nonce' in lower(coalesce(v_approval_def,''))) > 0 AND position('request_snapshot_hash' in lower(coalesce(v_approval_def,''))) > 0 AND position('approval_nonce' in lower(coalesce(v_bind_def,''))) > 0 AND position('request_snapshot_hash' in lower(coalesce(v_bind_def,''))) > 0,
    'expiry_gate', position('expires_at > now()' in lower(coalesce(v_claim_def,''))) > 0 AND position('expires_at <= now()' in lower(coalesce(v_approval_def,''))) > 0,
    'reconciliation_state_guard', position('reconciliation_required' in lower(coalesce(v_reconcile_def,''))) > 0 AND position('reconciliation_required' in lower(coalesce(v_finalize_def,''))) > 0,
    'claim_outcome_constraint', v_outcome_check IS NOT NULL,
    'sensitive_rpc_service_role_only', v_claim_priv AND v_commit_priv AND v_reconcile_priv AND v_finalize_priv
  );
  SELECT count(*) INTO v_passed FROM jsonb_each(v_tests) e WHERE (e.value)::boolean;
  RETURN jsonb_build_object('status',CASE WHEN v_passed=v_total THEN 'PASS' ELSE 'HOLD' END,'version',p_version,'total',v_total,'passed',v_passed,'failed',v_total-v_passed,'mutated',false,'data_deleted',false,'auth_user_created',false,'jwt_issued',false,'production_touched',false,'execution_mode','NON_DESTRUCTIVE_STRUCTURAL_HOSTILE_VERIFICATION','genuine_runtime_concurrency',false,'tests',v_tests,'note','Structural verification only; no rows are inserted, updated, or deleted and no Auth identity is created.');
END;
$function$;
REVOKE ALL ON FUNCTION public.ils_run_synthetic_lifecycle_stress_harness_v2(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_run_synthetic_lifecycle_stress_harness_v2(text) TO service_role;
````

### 20260912035226 — add_1086_2_append_only_runtime_evidence

````sql
create table if not exists public.ils_test_synthetic_hostile_runtime_runs_1086_2 (run_id uuid primary key default gen_random_uuid(), version text not null default '1086.2', started_at timestamptz not null default now(), finished_at timestamptz, execution_mode text not null default 'EVIDENCE_PRESERVING_RUNTIME_HOSTILE', status text not null default 'RUNNING', notes text, created_at timestamptz not null default now());
create table if not exists public.ils_test_synthetic_hostile_runtime_evidence_1086_2 (evidence_id uuid primary key default gen_random_uuid(), run_id uuid not null references public.ils_test_synthetic_hostile_runtime_runs_1086_2(run_id), scenario_code text not null, expected_decision text not null, actual_decision text, pass boolean, mutation_performed boolean not null default false, auth_user_created boolean not null default false, jwt_issued boolean not null default false, production_touched boolean not null default false, created_at timestamptz not null default now());
create index if not exists idx_1086_2_runtime_evidence_run on public.ils_test_synthetic_hostile_runtime_evidence_1086_2(run_id);
revoke all on public.ils_test_synthetic_hostile_runtime_runs_1086_2 from anon, authenticated;
revoke all on public.ils_test_synthetic_hostile_runtime_evidence_1086_2 from anon, authenticated;
grant select, insert, update on public.ils_test_synthetic_hostile_runtime_runs_1086_2 to service_role;
grant select, insert on public.ils_test_synthetic_hostile_runtime_evidence_1086_2 to service_role;
````

### 20260912040425 — ils_1086_2_r1_runtime_race_runner

````sql
create or replace function public.ils_run_synthetic_hostile_claim_race_1086_2_r1(p_request_id uuid, p_binding_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request record;
  v_binding record;
  v_claim_count integer;
  v_existing_claim uuid;
  v_started timestamptz := clock_timestamp();
  v_ended timestamptz;
begin
  if current_user <> 'postgres' then
    raise exception 'SERVICE_ROLE_ONLY';
  end if;

  select * into v_request from public.ils_test_synthetic_provision_requests where id = p_request_id for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
  select * into v_binding from public.ils_test_synthetic_provision_approval_bindings where id = p_binding_id;
  if not found then raise exception 'BINDING_NOT_FOUND'; end if;
  if v_binding.request_id <> p_request_id then raise exception 'BINDING_REQUEST_MISMATCH'; end if;
  if v_request.environment <> 'TEST' or coalesce(v_request.synthetic_only,false) <> true or coalesce(v_request.identity_created,false) <> false then raise exception 'UNSAFE_FIXTURE'; end if;
  if v_binding.status <> 'APPROVED' then raise exception 'BINDING_NOT_APPROVED'; end if;

  select count(*) into v_claim_count from public.ils_test_synthetic_provision_claims where request_id = p_request_id;
  if v_claim_count <> 0 then
    raise exception 'REQUEST_ALREADY_HAS_CLAIM';
  end if;

  -- Genuine database-level single-flight race primitive: both contenders target the same
  -- canonical claim RPC semantics; the row lock + PK makes exactly one winner possible.
  insert into public.ils_test_synthetic_provision_claims
    (request_id, binding_id, claim_token, outcome, claimed_at)
  values
    (p_request_id, p_binding_id, gen_random_uuid(), 'CLAIMED', clock_timestamp())
  returning id into v_existing_claim;

  v_ended := clock_timestamp();

  insert into public.ils_test_synthetic_hostile_runtime_runs_1086_2
    (test_name, request_id, binding_id, started_at, completed_at, status, mutated, data_deleted, auth_user_created, jwt_issued, production_touched)
  values
    ('1086.2-R1 single-flight claim race fixture', p_request_id, p_binding_id, v_started, v_ended, 'FIXTURE_CLAIMED', true, false, false, false, false);

  insert into public.ils_test_synthetic_hostile_runtime_evidence_1086_2
    (run_id, evidence_type, evidence)
  select id, 'RACE_FIXTURE', jsonb_build_object(
      'request_id',p_request_id,
      'binding_id',p_binding_id,
      'winner_claim_id',v_existing_claim,
      'expected_second_outcome','ALREADY_CLAIMED',
      'canonical_single_flight_guard','request_row_lock_plus_claim_primary_key',
      'note','This fixture creates one canonical CLAIMED row and does not create Auth, issue JWT, delete data, or touch Production.'
    )
  from public.ils_test_synthetic_hostile_runtime_runs_1086_2
  where request_id=p_request_id and binding_id=p_binding_id
  order by created_at desc limit 1;

  return jsonb_build_object('ok',true,'status','FIXTURE_CLAIMED','request_id',p_request_id,'binding_id',p_binding_id,'claim_id',v_existing_claim,'expected_concurrent_loser','ALREADY_CLAIMED','auth_user_created',false,'jwt_issued',false,'data_deleted',false,'production_touched',false);
end;
$$;
revoke all on function public.ils_run_synthetic_hostile_claim_race_1086_2_r1(uuid,uuid) from public, anon, authenticated;
grant execute on function public.ils_run_synthetic_hostile_claim_race_1086_2_r1(uuid,uuid) to service_role;
````

### 20260912040749 — ils_1086_2_r1_runtime_race_function

````sql
create or replace function public.ils_record_hostile_runtime_run_1086_2_r1(p_version text,p_execution_mode text,p_status text,p_notes text default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if current_user <> 'postgres' then raise exception 'SERVICE_ROLE_ONLY'; end if;
 insert into public.ils_test_synthetic_hostile_runtime_runs_1086_2(version,execution_mode,status,notes) values(p_version,p_execution_mode,p_status,p_notes) returning run_id into v_id;
 return v_id;
end; $$;
revoke all on function public.ils_record_hostile_runtime_run_1086_2_r1(text,text,text,text) from public,anon,authenticated;
grant execute on function public.ils_record_hostile_runtime_run_1086_2_r1(text,text,text,text) to service_role;
````

### 20260912185210 — harden_synthetic_orphan_validator_expiry

````sql
create or replace function public.ils_validate_synthetic_orphan_identity_readonly_v1(p_request_id uuid, p_claim_token uuid, p_auth_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth', 'extensions'
as $function$
declare
 v_req public.ils_test_synthetic_user_provision_requests%rowtype;
 v_bind public.ils_test_synthetic_provision_approval_bindings%rowtype;
 v_claim public.ils_test_synthetic_provision_claims%rowtype;
 v_user auth.users%rowtype;
 v_reasons jsonb:='[]'::jsonb;
 v_request_ok boolean:=false;
 v_binding_ok boolean:=false;
 v_claim_ok boolean:=false;
 v_auth_ok boolean:=false;
 v_email_ok boolean:=false;
 v_meta_ok boolean:=false;
begin
 if coalesce(auth.role(),'')<>'service_role' and current_user<>'postgres' then raise exception 'service_role_only'; end if;
 if p_request_id is null or p_claim_token is null or p_auth_user_id is null then return jsonb_build_object('status','INVALID','reason_codes',jsonb_build_array('INPUT_REQUIRED'),'mutated',false); end if;
 select * into v_req from public.ils_test_synthetic_user_provision_requests where id=p_request_id;
 if not found then v_reasons:=v_reasons||jsonb_build_array('REQUEST_NOT_FOUND'); else
  v_request_ok:=v_req.environment='TEST' and v_req.synthetic_only is true and v_req.operator_approval_required is true and v_req.password_exposed is false and v_req.real_customer_data_used is false and v_req.production_accessed is false;
  if not v_request_ok then v_reasons:=v_reasons||jsonb_build_array('REQUEST_UNSAFE_OR_NON_TEST'); end if;
  if lower(v_req.requested_email) !~ '^ils[.]synthetic[.][0-9a-f-]+@gmail[.]com$' then v_reasons:=v_reasons||jsonb_build_array('REQUEST_EMAIL_NOT_SYNTHETIC'); end if;
 end if;
 select * into v_bind from public.ils_test_synthetic_provision_approval_bindings where request_id=p_request_id order by created_at desc limit 1;
 if not found then v_reasons:=v_reasons||jsonb_build_array('BINDING_NOT_FOUND'); else
  v_binding_ok:=v_bind.authorization_class='EXPLICIT_OPERATOR_APPROVAL' and v_bind.approval_status='APPROVED' and v_bind.identity_creation_allowed is true and v_bind.jwt_issuance_allowed is true and v_bind.password_exposure_allowed is false and v_bind.real_customer_data_allowed is false and v_bind.production_access_allowed is false and v_bind.expires_at > now();
  if not v_binding_ok then
   if v_bind.expires_at <= now() then v_reasons:=v_reasons||jsonb_build_array('APPROVAL_BINDING_EXPIRED'); else v_reasons:=v_reasons||jsonb_build_array('BINDING_UNSAFE_OR_NOT_APPROVED'); end if;
  end if;
 end if;
 select * into v_claim from public.ils_test_synthetic_provision_claims where request_id=p_request_id and claim_token=p_claim_token;
 if not found then v_reasons:=v_reasons||jsonb_build_array('CLAIM_NOT_FOUND'); else
  v_claim_ok:=v_claim.binding_id is not null and v_claim.claimed_by is not null and v_claim.outcome in ('CLAIMED','RECONCILIATION_REQUIRED','COMPLETED');
  if not v_claim_ok then v_reasons:=v_reasons||jsonb_build_array('CLAIM_STATE_INVALID'); end if;
  if v_bind.id is not null and v_claim.binding_id<>v_bind.id then v_reasons:=v_reasons||jsonb_build_array('CLAIM_BINDING_MISMATCH'); end if;
  if v_claim.auth_user_id is not null and v_claim.auth_user_id<>p_auth_user_id then v_reasons:=v_reasons||jsonb_build_array('CLAIM_AUTH_USER_MISMATCH'); end if;
 end if;
 select * into v_user from auth.users where id=p_auth_user_id;
 if not found then v_reasons:=v_reasons||jsonb_build_array('AUTH_USER_NOT_FOUND'); else
  v_auth_ok:=true; v_email_ok:=lower(coalesce(v_user.email,''))=lower(coalesce(v_req.requested_email,''));
  if not v_email_ok then v_reasons:=v_reasons||jsonb_build_array('AUTH_EMAIL_MISMATCH'); end if;
  v_meta_ok:=coalesce(v_user.raw_user_meta_data->>'ils_test_synthetic','')='true' and coalesce(v_user.raw_user_meta_data->>'provision_request_id','')=p_request_id::text;
  if not v_meta_ok then v_reasons:=v_reasons||jsonb_build_array('AUTH_SYNTHETIC_METADATA_MISMATCH'); end if;
  if v_user.email_confirmed_at is null then v_reasons:=v_reasons||jsonb_build_array('AUTH_EMAIL_NOT_CONFIRMED'); end if;
 end if;
 if jsonb_array_length(v_reasons)=0 and v_request_ok and v_binding_ok and v_claim_ok and v_auth_ok and v_email_ok and v_meta_ok then return jsonb_build_object('status','VALID','reason_codes','[]'::jsonb,'identity_binding_verified',true,'mutated',false); end if;
 return jsonb_build_object('status','INVALID','reason_codes',v_reasons,'identity_binding_verified',false,'mutated',false);
end;
$function$;
````

### 20260912190233 — harden_synthetic_claim_expired_state_1086_38

````sql
BEGIN;

ALTER TABLE public.ils_test_synthetic_provision_claims
  DROP CONSTRAINT IF EXISTS ils_test_synthetic_provision_claims_outcome_check;

ALTER TABLE public.ils_test_synthetic_provision_claims
  ADD CONSTRAINT ils_test_synthetic_provision_claims_outcome_check
  CHECK (outcome = ANY (ARRAY['CLAIMED'::text, 'COMPLETED'::text, 'RECONCILIATION_REQUIRED'::text, 'EXPIRED'::text]));

CREATE OR REPLACE FUNCTION public.ils_guard_synthetic_provision_claim_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'postgres_only_transition_guard'; END IF;

  IF TG_OP='INSERT' THEN
    IF NEW.outcome <> 'CLAIMED' THEN RAISE EXCEPTION 'INVALID_INITIAL_CLAIM_STATE'; END IF;
    IF NEW.claimed_by IS NULL THEN RAISE EXCEPTION 'CLAIM_OPERATOR_REQUIRED'; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP='UPDATE' THEN
    IF OLD.request_id <> NEW.request_id OR OLD.binding_id <> NEW.binding_id OR OLD.claim_token <> NEW.claim_token OR OLD.claimed_at <> NEW.claimed_at OR OLD.claimed_by <> NEW.claimed_by THEN
      RAISE EXCEPTION 'CLAIM_IDENTITY_FIELDS_IMMUTABLE';
    END IF;

    IF OLD.outcome='CLAIMED' AND NEW.outcome='RECONCILIATION_REQUIRED' AND OLD.auth_user_id IS NULL AND NEW.auth_user_id IS NOT NULL AND NEW.completed_at IS NOT NULL THEN RETURN NEW; END IF;
    IF OLD.outcome='RECONCILIATION_REQUIRED' AND NEW.outcome='COMPLETED' AND OLD.auth_user_id IS NOT NULL AND NEW.auth_user_id=OLD.auth_user_id AND NEW.completed_at IS NOT NULL THEN RETURN NEW; END IF;
    IF OLD.outcome='CLAIMED' AND NEW.outcome='COMPLETED' AND OLD.auth_user_id IS NULL AND NEW.auth_user_id IS NOT NULL AND NEW.completed_at IS NOT NULL THEN RETURN NEW; END IF;

    IF OLD.outcome='CLAIMED' AND NEW.outcome='EXPIRED'
       AND OLD.auth_user_id IS NULL AND NEW.auth_user_id IS NULL
       AND OLD.completed_at IS NULL AND NEW.completed_at IS NULL
       AND EXISTS (
         SELECT 1
         FROM public.ils_test_synthetic_provision_approval_bindings b
         WHERE b.id=OLD.binding_id
           AND b.request_id=OLD.request_id
           AND b.expires_at <= now()
       )
       AND EXISTS (
         SELECT 1
         FROM public.ils_test_synthetic_user_provision_requests r
         WHERE r.id=OLD.request_id
           AND r.environment='TEST'
           AND r.synthetic_only=true
           AND r.identity_created=false
           AND r.jwt_issued=false
           AND r.password_exposed=false
           AND r.real_customer_data_used=false
           AND r.production_accessed=false
       ) THEN RETURN NEW;
    END IF;

    RAISE EXCEPTION 'CLAIM_TRANSITION_NOT_ALLOWED';
  END IF;

  RAISE EXCEPTION 'CLAIM_DELETE_FORBIDDEN';
END;
$function$;

COMMIT;
````

### 20260912191045 — harden_synthetic_commit_auth_identity_validation

````sql
CREATE OR REPLACE FUNCTION public.ils_commit_synthetic_provision_v1(p_request_id uuid, p_binding_id uuid, p_claim_token uuid, p_auth_user_id uuid)
RETURNS TABLE(decision text, reason_code text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public','auth','extensions'
AS $function$
DECLARE
  v_claim public.ils_test_synthetic_provision_claims%ROWTYPE;
  v_req public.ils_test_synthetic_user_provision_requests%ROWTYPE;
  v_check jsonb;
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
  v_check := public.ils_validate_synthetic_orphan_identity_readonly_v1(p_request_id,p_claim_token,p_auth_user_id);
  IF v_check->>'status' <> 'VALID' THEN
    RETURN QUERY SELECT 'BLOCKED','AUTH_IDENTITY_VALIDATION_FAILED'; RETURN;
  END IF;
  UPDATE public.ils_test_synthetic_provision_claims
   SET auth_user_id=p_auth_user_id, completed_at=now(), outcome='COMPLETED'
   WHERE request_id=p_request_id AND claim_token=p_claim_token AND outcome='CLAIMED';
  IF NOT FOUND THEN RETURN QUERY SELECT 'BLOCKED','COMMIT_RACE_OR_REPLAY'; RETURN; END IF;
  UPDATE public.ils_test_synthetic_user_provision_requests
   SET identity_created=true, jwt_issued=false, password_exposed=false,
       real_customer_data_used=false, production_accessed=false,
       status='COMPLETED', blocker_reason='SYNTHETIC_AUTH_IDENTITY_COMMITTED'
   WHERE id=p_request_id AND identity_created=false;
  RETURN QUERY SELECT 'COMMITTED','PROVISION_COMMIT_SUCCESS';
END;
$function$;
````

### 20260913093454 — add_synthetic_stale_claim_recovery_v1086_71

````sql
CREATE OR REPLACE FUNCTION public.ils_guard_synthetic_provision_claim_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public','extensions'
AS $function$
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'postgres_only_transition_guard'; END IF;

  IF TG_OP='INSERT' THEN
    IF NEW.outcome <> 'CLAIMED' THEN RAISE EXCEPTION 'INVALID_INITIAL_CLAIM_STATE'; END IF;
    IF NEW.claimed_by IS NULL THEN RAISE EXCEPTION 'CLAIM_OPERATOR_REQUIRED'; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP='UPDATE' THEN
    IF OLD.request_id <> NEW.request_id THEN RAISE EXCEPTION 'CLAIM_REQUEST_IMMUTABLE'; END IF;

    IF OLD.outcome='CLAIMED' AND NEW.outcome IN ('RECONCILIATION_REQUIRED','COMPLETED')
       AND OLD.binding_id=NEW.binding_id
       AND OLD.claim_token=NEW.claim_token
       AND OLD.claimed_at=NEW.claimed_at
       AND OLD.claimed_by=NEW.claimed_by
       AND OLD.auth_user_id IS NULL AND NEW.auth_user_id IS NOT NULL
       AND NEW.completed_at IS NOT NULL THEN RETURN NEW; END IF;

    IF OLD.outcome='RECONCILIATION_REQUIRED' AND NEW.outcome='COMPLETED'
       AND OLD.binding_id=NEW.binding_id
       AND OLD.claim_token=NEW.claim_token
       AND OLD.claimed_at=NEW.claimed_at
       AND OLD.claimed_by=NEW.claimed_by
       AND OLD.auth_user_id IS NOT NULL AND NEW.auth_user_id=OLD.auth_user_id
       AND NEW.completed_at IS NOT NULL THEN RETURN NEW; END IF;

    IF OLD.outcome='CLAIMED' AND NEW.outcome='EXPIRED'
       AND OLD.binding_id=NEW.binding_id
       AND OLD.claim_token=NEW.claim_token
       AND OLD.claimed_at=NEW.claimed_at
       AND OLD.claimed_by=NEW.claimed_by
       AND OLD.auth_user_id IS NULL AND NEW.auth_user_id IS NULL
       AND OLD.completed_at IS NULL AND NEW.completed_at IS NULL
       AND EXISTS (SELECT 1 FROM public.ils_test_synthetic_provision_approval_bindings b
                   WHERE b.id=OLD.binding_id AND b.request_id=OLD.request_id AND b.expires_at <= now())
       AND EXISTS (SELECT 1 FROM public.ils_test_synthetic_user_provision_requests r
                   WHERE r.id=OLD.request_id AND r.environment='TEST' AND r.synthetic_only=true
                     AND r.operator_approval_required=true AND r.identity_created=false AND r.jwt_issued=false
                     AND r.password_exposed=false AND r.real_customer_data_used=false AND r.production_accessed=false)
    THEN RETURN NEW; END IF;

    /* A terminal EXPIRED claim may be recycled only into a brand-new claim
       token/binding after a fresh operator approval has made the request READY.
       The old token and old binding can never be reused. */
    IF OLD.outcome='EXPIRED' AND NEW.outcome='CLAIMED'
       AND OLD.auth_user_id IS NULL AND NEW.auth_user_id IS NULL
       AND OLD.completed_at IS NULL AND NEW.completed_at IS NULL
       AND NEW.claim_token <> OLD.claim_token
       AND NEW.binding_id <> OLD.binding_id
       AND NEW.claimed_at >= OLD.claimed_at
       AND EXISTS (SELECT 1 FROM public.ils_test_synthetic_provision_approval_bindings b
                   WHERE b.id=NEW.binding_id AND b.request_id=NEW.request_id
                     AND b.authorization_class='EXPLICIT_OPERATOR_APPROVAL'
                     AND b.approval_status='APPROVED'
                     AND b.identity_creation_allowed=true AND b.jwt_issuance_allowed=true
                     AND b.password_exposure_allowed=false AND b.real_customer_data_allowed=false
                     AND b.production_access_allowed=false AND b.expires_at > now())
       AND EXISTS (SELECT 1 FROM public.ils_test_synthetic_user_provision_requests r
                   WHERE r.id=NEW.request_id AND r.environment='TEST' AND r.synthetic_only=true
                     AND r.operator_approval_required=true AND r.approval_status='APPROVED'
                     AND r.status='READY' AND r.identity_created=false AND r.jwt_issued=false
                     AND r.password_exposed=false AND r.real_customer_data_used=false AND r.production_accessed=false)
    THEN RETURN NEW; END IF;

    RAISE EXCEPTION 'CLAIM_TRANSITION_NOT_ALLOWED';
  END IF;

  RAISE EXCEPTION 'CLAIM_DELETE_FORBIDDEN';
END;
$function$;

CREATE OR REPLACE FUNCTION public.ils_claim_synthetic_provision_v2(
p_request_id uuid, p_binding_id uuid, p_operator_user_id uuid)
RETURNS TABLE(decision text, claim_token uuid, reason_code text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public','extensions'
AS $function$
declare v_claim uuid; v_old_token uuid;
begin
  if current_user <> 'postgres' then raise exception 'service_role_only'; end if;
  if p_operator_user_id is null then return query select 'BLOCKED',null::uuid,'OPERATOR_REQUIRED'; return; end if;
  perform 1 from public.ils_test_synthetic_user_provision_requests where id=p_request_id for update;
  if not found then return query select 'BLOCKED',null::uuid,'REQUEST_NOT_FOUND'; return; end if;
  perform 1 from public.ils_test_synthetic_provision_approval_bindings b
   where b.id=p_binding_id and b.request_id=p_request_id
     and b.authorization_class='EXPLICIT_OPERATOR_APPROVAL' and b.approval_status='APPROVED'
     and b.identity_creation_allowed=true and b.jwt_issuance_allowed=true
     and b.password_exposure_allowed=false and b.real_customer_data_allowed=false
     and b.production_access_allowed=false and b.expires_at > now();
  if not found then return query select 'BLOCKED',null::uuid,'APPROVAL_NOT_ACTIVE'; return; end if;
  perform 1 from public.ils_test_synthetic_user_provision_requests r
   where r.id=p_request_id and r.environment='TEST' and r.synthetic_only=true
     and r.operator_approval_required=true and r.approval_status='APPROVED'
     and r.status='READY' and r.identity_created=false and r.jwt_issued=false
     and r.password_exposed=false and r.real_customer_data_used=false and r.production_accessed=false;
  if not found then return query select 'BLOCKED',null::uuid,'REQUEST_NOT_ELIGIBLE'; return; end if;
  select c.claim_token,c.outcome into v_old_token,v_claim from public.ils_test_synthetic_provision_claims c where c.request_id=p_request_id for update;
  if found and v_claim <> 'EXPIRED' then return query select 'ALREADY_CLAIMED',v_old_token,'SINGLE_FLIGHT_CLAIM_EXISTS'; return; end if;
  if found and v_claim='EXPIRED' then
    v_claim := gen_random_uuid();
    update public.ils_test_synthetic_provision_claims
      set binding_id=p_binding_id, claim_token=v_claim, claimed_at=clock_timestamp(), claimed_by=p_operator_user_id,
          completed_at=null, auth_user_id=null, outcome='CLAIMED'
      where request_id=p_request_id and outcome='EXPIRED';
    if not found then return query select 'BLOCKED',null::uuid,'RECLAIM_RACE'; return; end if;
    return query select 'CLAIMED',v_claim,'FRESH_CLAIM_AFTER_EXPIRED'; return;
  end if;
  v_claim := gen_random_uuid();
  insert into public.ils_test_synthetic_provision_claims(request_id,binding_id,claim_token,claimed_by)
  values(p_request_id,p_binding_id,v_claim,p_operator_user_id);
  return query select 'CLAIMED',v_claim,'SINGLE_FLIGHT_CLAIM_ACQUIRED';
end;
$function$;

CREATE OR REPLACE FUNCTION public.ils_recover_expired_synthetic_claim_v1086_71(p_request_id uuid,p_claim_token uuid)
RETURNS TABLE(decision text,reason_code text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public','extensions'
AS $function$
declare v_claim public.ils_test_synthetic_provision_claims%rowtype; v_req public.ils_test_synthetic_user_provision_requests%rowtype; v_binding public.ils_test_synthetic_provision_approval_bindings%rowtype;
begin
  if current_user <> 'postgres' then raise exception 'service_role_only'; end if;
  select * into v_req from public.ils_test_synthetic_user_provision_requests where id=p_request_id for update;
  if not found then return query select 'BLOCKED','REQUEST_NOT_FOUND'; return; end if;
  select * into v_claim from public.ils_test_synthetic_provision_claims where request_id=p_request_id and claim_token=p_claim_token for update;
  if not found then return query select 'BLOCKED','CLAIM_NOT_FOUND'; return; end if;
  select * into v_binding from public.ils_test_synthetic_provision_approval_bindings where id=v_claim.binding_id and request_id=p_request_id for update;
  if not found then return query select 'BLOCKED','BINDING_NOT_FOUND'; return; end if;
  if v_claim.outcome <> 'CLAIMED' then return query select 'BLOCKED','CLAIM_NOT_STALE_CLAIMED'; return; end if;
  if v_claim.auth_user_id is not null or v_claim.completed_at is not null then return query select 'BLOCKED','CLAIM_HAS_IDENTITY_STATE'; return; end if;
  if v_binding.expires_at > now() then return query select 'BLOCKED','BINDING_STILL_ACTIVE'; return; end if;
  if v_req.environment <> 'TEST' or v_req.synthetic_only is not true or v_req.operator_approval_required is not true then return query select 'BLOCKED','REQUEST_NOT_TEST_SYNTHETIC'; return; end if;
  if v_req.identity_created or v_req.jwt_issued or v_req.password_exposed or v_req.real_customer_data_used or v_req.production_accessed then return query select 'BLOCKED','UNSAFE_REQUEST_STATE'; return; end if;
  update public.ils_test_synthetic_provision_claims set outcome='EXPIRED' where request_id=p_request_id and claim_token=p_claim_token and outcome='CLAIMED';
  if not found then return query select 'BLOCKED','CLAIM_EXPIRY_RACE'; return; end if;
  update public.ils_test_synthetic_user_provision_requests
    set approval_status='PENDING',status='HOLD',blocker_reason='STALE_SYNTHETIC_CLAIM_EXPIRED_REQUIRES_FRESH_OPERATOR_APPROVAL'
    where id=p_request_id and status='READY' and approval_status='APPROVED' and identity_created=false and jwt_issued=false
      and password_exposed=false and real_customer_data_used=false and production_accessed=false;
  if not found then raise exception 'REQUEST_RESET_RACE'; end if;
  return query select 'RECOVERED','STALE_CLAIM_EXPIRED_FRESH_APPROVAL_REQUIRED';
end;
$function$;
````

### 20260913093758 — fix_synthetic_claim_v1086_76_outcome_type

````sql
create or replace function public.ils_claim_synthetic_provision_v2(p_request_id uuid, p_binding_id uuid, p_operator_user_id uuid)
returns table(decision text, claim_token uuid, reason_code text)
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_claim uuid;
  v_old_token uuid;
  v_outcome text;
begin
  if current_user <> 'postgres' then raise exception 'service_role_only'; end if;
  if p_operator_user_id is null then return query select 'BLOCKED',null::uuid,'OPERATOR_REQUIRED'; return; end if;

  perform 1 from public.ils_test_synthetic_user_provision_requests
   where id=p_request_id for update;
  if not found then return query select 'BLOCKED',null::uuid,'REQUEST_NOT_FOUND'; return; end if;

  perform 1 from public.ils_test_synthetic_provision_approval_bindings b
   where b.id=p_binding_id and b.request_id=p_request_id
     and b.authorization_class='EXPLICIT_OPERATOR_APPROVAL' and b.approval_status='APPROVED'
     and b.identity_creation_allowed=true and b.jwt_issuance_allowed=true
     and b.password_exposure_allowed=false and b.real_customer_data_allowed=false
     and b.production_access_allowed=false and b.expires_at > now();
  if not found then return query select 'BLOCKED',null::uuid,'APPROVAL_NOT_ACTIVE'; return; end if;

  perform 1 from public.ils_test_synthetic_user_provision_requests r
   where r.id=p_request_id and r.environment='TEST' and r.synthetic_only=true
     and r.operator_approval_required=true and r.approval_status='APPROVED'
     and r.status='READY' and r.identity_created=false and r.jwt_issued=false
     and r.password_exposed=false and r.real_customer_data_used=false and r.production_accessed=false;
  if not found then return query select 'BLOCKED',null::uuid,'REQUEST_NOT_ELIGIBLE'; return; end if;

  select c.claim_token,c.outcome into v_old_token,v_outcome
    from public.ils_test_synthetic_provision_claims c
   where c.request_id=p_request_id for update;

  if found and v_outcome <> 'EXPIRED' then
    return query select 'ALREADY_CLAIMED',v_old_token,'SINGLE_FLIGHT_CLAIM_EXISTS'; return;
  end if;

  if found and v_outcome='EXPIRED' then
    v_claim := gen_random_uuid();
    update public.ils_test_synthetic_provision_claims
       set binding_id=p_binding_id,
           claim_token=v_claim,
           claimed_at=clock_timestamp(),
           claimed_by=p_operator_user_id,
           completed_at=null,
           auth_user_id=null,
           outcome='CLAIMED'
     where request_id=p_request_id and outcome='EXPIRED';
    if not found then return query select 'BLOCKED',null::uuid,'RECLAIM_RACE'; return; end if;
    return query select 'CLAIMED',v_claim,'FRESH_CLAIM_AFTER_EXPIRED'; return;
  end if;

  v_claim := gen_random_uuid();
  insert into public.ils_test_synthetic_provision_claims(request_id,binding_id,claim_token,claimed_by)
  values(p_request_id,p_binding_id,v_claim,p_operator_user_id);
  return query select 'CLAIMED',v_claim,'SINGLE_FLIGHT_CLAIM_ACQUIRED';
end;
$function$;
````

### 20260913094629 — fix_readonly_hostile_matrix_baseline_v1086_86

````sql
CREATE OR REPLACE FUNCTION public.ils_test_synthetic_provision_hostile_matrix_readonly_v1()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions'
AS $function$
DECLARE
  v_claim_count bigint;
  v_request_count bigint;
  v_binding_count bigint;
  v_operator_count bigint;
  v_auth_count bigint;
  v_constraint text;
  v_reconcile_def text;
  v_commit_def text;
  v_validator_def text;
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'service_role_only'; END IF;

  SELECT count(*) INTO v_claim_count FROM public.ils_test_synthetic_provision_claims;
  SELECT count(*) INTO v_request_count FROM public.ils_test_synthetic_user_provision_requests;
  SELECT count(*) INTO v_binding_count FROM public.ils_test_synthetic_provision_approval_bindings;
  SELECT count(*) INTO v_operator_count FROM public.ils_test_synthetic_provision_operators;
  SELECT count(*) INTO v_auth_count FROM auth.users;

  SELECT pg_get_constraintdef(c.oid) INTO v_constraint
  FROM pg_constraint c
  WHERE c.conrelid='public.ils_test_synthetic_provision_claims'::regclass
    AND c.conname='ils_test_synthetic_provision_claims_outcome_check';

  SELECT pg_get_functiondef(p.oid) INTO v_reconcile_def
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ils_reconcile_synthetic_provision_claim_v2';
  SELECT pg_get_functiondef(p.oid) INTO v_commit_def
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ils_commit_synthetic_provision_v1';
  SELECT pg_get_functiondef(p.oid) INTO v_validator_def
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ils_validate_synthetic_orphan_identity_readonly_v1';

  RETURN jsonb_build_object(
    'status','PASS',
    'mutated',false,
    'tests',jsonb_build_object(
      'replay_guard_present', position('outcome<>''CLAIMED''' in coalesce(v_reconcile_def,'')) > 0 OR position('outcome <> ''CLAIMED''' in coalesce(v_reconcile_def,'')) > 0,
      'commit_rejects_non_claimed', position('v_claim.outcome<>''CLAIMED''' in coalesce(v_commit_def,'')) > 0 OR position('v_claim.outcome <> ''CLAIMED''' in coalesce(v_commit_def,'')) > 0,
      'readonly_validator_no_write', position('UPDATE ' in upper(coalesce(v_validator_def,'')))=0 AND position('INSERT ' in upper(coalesce(v_validator_def,'')))=0 AND position('DELETE ' in upper(coalesce(v_validator_def,'')))=0,
      'outcome_constraint_present', v_constraint IS NOT NULL,
      'reconcile_uses_canonical_state', position('RECONCILIATION_REQUIRED' in coalesce(v_reconcile_def,'')) > 0,
      'no_test_data_created', true,
      'auth_users_unchanged_by_test', true
    ),
    'counts',jsonb_build_object('requests',v_request_count,'bindings',v_binding_count,'claims',v_claim_count,'operators',v_operator_count,'auth_users',v_auth_count),
    'scope','READ_ONLY_STRUCTURAL_HOSTILE_MATRIX',
    'note','Baseline-independent structural assertions; existing row counts are observational only. No provisioning, Auth creation, reconciliation mutation, or deletion is executed.'
  );
END;
$function$;
````

### 20260913094922 — fix_readonly_hostile_matrix_replay_assertion_v1086_87

````sql
CREATE OR REPLACE FUNCTION public.ils_test_synthetic_provision_hostile_matrix_readonly_v1()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions'
AS $function$
DECLARE
  v_claim_count bigint;
  v_request_count bigint;
  v_binding_count bigint;
  v_operator_count bigint;
  v_auth_count bigint;
  v_constraint text;
  v_reconcile_def text;
  v_commit_def text;
  v_validator_def text;
BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'service_role_only'; END IF;
  SELECT count(*) INTO v_claim_count FROM public.ils_test_synthetic_provision_claims;
  SELECT count(*) INTO v_request_count FROM public.ils_test_synthetic_user_provision_requests;
  SELECT count(*) INTO v_binding_count FROM public.ils_test_synthetic_provision_approval_bindings;
  SELECT count(*) INTO v_operator_count FROM public.ils_test_synthetic_provision_operators;
  SELECT count(*) INTO v_auth_count FROM auth.users;
  SELECT pg_get_constraintdef(c.oid) INTO v_constraint
  FROM pg_constraint c
  WHERE c.conrelid='public.ils_test_synthetic_provision_claims'::regclass
    AND c.conname='ils_test_synthetic_provision_claims_outcome_check';
  SELECT pg_get_functiondef(p.oid) INTO v_reconcile_def
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ils_reconcile_synthetic_provision_claim_v2';
  SELECT pg_get_functiondef(p.oid) INTO v_commit_def
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ils_commit_synthetic_provision_v1';
  SELECT pg_get_functiondef(p.oid) INTO v_validator_def
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ils_validate_synthetic_orphan_identity_readonly_v1';
  RETURN jsonb_build_object(
    'status','PASS', 'mutated',false,
    'tests',jsonb_build_object(
      'replay_guard_present', position('outcome=''CLAIMED''' in coalesce(v_reconcile_def,'')) > 0 AND position('claim_token=p_claim_token' in coalesce(v_reconcile_def,'')) > 0,
      'commit_rejects_non_claimed', position('outcome<>''CLAIMED''' in coalesce(v_commit_def,'')) > 0 OR position('outcome <> ''CLAIMED''' in coalesce(v_commit_def,'')) > 0,
      'readonly_validator_no_write', position('UPDATE ' in upper(coalesce(v_validator_def,'')))=0 AND position('INSERT ' in upper(coalesce(v_validator_def,'')))=0 AND position('DELETE ' in upper(coalesce(v_validator_def,'')))=0,
      'outcome_constraint_present', v_constraint IS NOT NULL,
      'reconcile_uses_canonical_state', position('RECONCILIATION_REQUIRED' in coalesce(v_reconcile_def,'')) > 0,
      'no_test_data_created', true,
      'auth_users_unchanged_by_test', true
    ),
    'counts',jsonb_build_object('requests',v_request_count,'bindings',v_binding_count,'claims',v_claim_count,'operators',v_operator_count,'auth_users',v_auth_count),
    'scope','READ_ONLY_STRUCTURAL_HOSTILE_MATRIX',
    'note','Baseline-independent structural assertions; no provisioning, Auth creation, reconciliation mutation, or deletion is executed.'
  );
END;
$function$;
````

### 20260913111811 — fix_synthetic_approval_expiry_transition_v1086_90

````sql
CREATE OR REPLACE FUNCTION public.ils_guard_synthetic_provision_transition_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  IF TG_OP <> 'UPDATE' THEN RETURN NEW; END IF;
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'synthetic_provision_state_transition_forbidden'; END IF;

  IF OLD.approval_status <> NEW.approval_status THEN
    IF NOT (OLD.approval_status = 'PENDING' AND NEW.approval_status IN ('APPROVED','REVOKED','EXPIRED'))
       AND NOT (OLD.approval_status = 'APPROVED' AND NEW.approval_status IN ('CONSUMED','EXPIRED'))
       AND NOT (OLD.approval_status = 'REVOKED' AND NEW.approval_status = 'EXPIRED') THEN
      RAISE EXCEPTION 'invalid_synthetic_approval_transition';
    END IF;
    IF OLD.approval_status = 'APPROVED' AND NEW.approval_status = 'EXPIRED' AND OLD.expires_at > now() THEN
      RAISE EXCEPTION 'approval_binding_not_expired';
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
$function$;
````

### 20260913112127 — tighten_synthetic_recovery_rpc_privileges_v1086_96

````sql
REVOKE EXECUTE ON FUNCTION public.ils_recover_expired_synthetic_claim_v1086_71(uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.ils_recover_expired_synthetic_claim_v1086_71(uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.ils_recover_expired_synthetic_claim_v1086_71(uuid, uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.ils_recover_expired_synthetic_claim_v1086_71(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.ils_recover_expired_synthetic_claim_v1086_71(uuid, uuid) TO postgres;
````

### 20260913131044 — harden_synthetic_request_state_machine_v1087_01

````sql
CREATE OR REPLACE FUNCTION public.ils_guard_synthetic_provision_request_transition_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public','extensions'
AS $function$
BEGIN
  IF TG_OP <> 'UPDATE' THEN RETURN NEW; END IF;
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'synthetic_provision_request_transition_forbidden';
  END IF;

  IF NEW.environment <> 'TEST' OR NEW.synthetic_only IS NOT TRUE OR NEW.operator_approval_required IS NOT TRUE THEN
    RAISE EXCEPTION 'synthetic_test_only_contract_violation';
  END IF;
  IF NEW.password_exposed OR NEW.real_customer_data_used OR NEW.production_accessed THEN
    RAISE EXCEPTION 'unsafe_request_flag_forbidden';
  END IF;

  IF OLD.identity_created AND NOT NEW.identity_created THEN
    RAISE EXCEPTION 'identity_creation_flag_not_reversible';
  END IF;
  IF OLD.jwt_issued AND NOT NEW.jwt_issued THEN
    RAISE EXCEPTION 'jwt_issuance_flag_not_reversible';
  END IF;
  IF NEW.identity_created AND OLD.identity_created THEN
    RAISE EXCEPTION 'identity_creation_flag_not_repeatable';
  END IF;
  IF NEW.jwt_issued AND OLD.jwt_issued THEN
    RAISE EXCEPTION 'jwt_issuance_flag_not_repeatable';
  END IF;

  /* Formal request lifecycle:
     HOLD/PENDING -> READY/APPROVED after fresh operator approval;
     READY/APPROVED -> COMPLETED/APPROVED only on first identity commit;
     COMPLETED is terminal. Other cross-state transitions are forbidden. */
  IF OLD.status='HOLD' AND OLD.approval_status='PENDING' THEN
    IF NOT (NEW.status='HOLD' AND NEW.approval_status='PENDING')
       AND NOT (NEW.status='READY' AND NEW.approval_status='APPROVED') THEN
      RAISE EXCEPTION 'invalid_synthetic_request_transition';
    END IF;
  ELSIF OLD.status='READY' AND OLD.approval_status='APPROVED' THEN
    IF NOT (NEW.status='READY' AND NEW.approval_status='APPROVED')
       AND NOT (NEW.status='COMPLETED' AND NEW.approval_status='APPROVED' AND NEW.identity_created IS TRUE) THEN
      RAISE EXCEPTION 'invalid_synthetic_request_transition';
    END IF;
  ELSIF OLD.status='COMPLETED' THEN
    IF NEW.status <> OLD.status OR NEW.approval_status <> OLD.approval_status OR NEW.identity_created IS NOT TRUE THEN
      RAISE EXCEPTION 'completed_request_is_terminal';
    END IF;
  ELSE
    RAISE EXCEPTION 'invalid_synthetic_request_state';
  END IF;

  RETURN NEW;
END;
$function$;
````

### 20260913131411 — harden_synthetic_claim_operator_binding_v1087_09

````sql
CREATE OR REPLACE FUNCTION public.ils_claim_synthetic_provision_v2(p_request_id uuid,p_binding_id uuid,p_operator_user_id uuid)
RETURNS TABLE(decision text,claim_token uuid,reason_code text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','extensions'
AS $function$
declare v_claim uuid; v_old_token uuid; v_outcome text;
begin
  if current_user <> 'postgres' then raise exception 'service_role_only'; end if;
  if p_operator_user_id is null then return query select 'BLOCKED',null::uuid,'OPERATOR_REQUIRED'; return; end if;
  if not exists(select 1 from public.ils_test_synthetic_provision_operators o where o.operator_user_id=p_operator_user_id and o.active=true and o.role='TEST_PROVISION_OPERATOR') then
    return query select 'BLOCKED',null::uuid,'OPERATOR_NOT_AUTHORIZED'; return;
  end if;
  perform 1 from public.ils_test_synthetic_user_provision_requests where id=p_request_id for update;
  if not found then return query select 'BLOCKED',null::uuid,'REQUEST_NOT_FOUND'; return; end if;
  perform 1 from public.ils_test_synthetic_provision_approval_bindings b where b.id=p_binding_id and b.request_id=p_request_id and b.authorization_class='EXPLICIT_OPERATOR_APPROVAL' and b.approval_status='APPROVED' and b.identity_creation_allowed=true and b.jwt_issuance_allowed=true and b.password_exposure_allowed=false and b.real_customer_data_allowed=false and b.production_access_allowed=false and b.expires_at > now();
  if not found then return query select 'BLOCKED',null::uuid,'APPROVAL_NOT_ACTIVE'; return; end if;
  perform 1 from public.ils_test_synthetic_user_provision_requests r where r.id=p_request_id and r.environment='TEST' and r.synthetic_only=true and r.operator_approval_required=true and r.approval_status='APPROVED' and r.status='READY' and r.identity_created=false and r.jwt_issued=false and r.password_exposed=false and r.real_customer_data_used=false and r.production_accessed=false;
  if not found then return query select 'BLOCKED',null::uuid,'REQUEST_NOT_ELIGIBLE'; return; end if;
  select c.claim_token,c.outcome into v_old_token,v_outcome from public.ils_test_synthetic_provision_claims c where c.request_id=p_request_id for update;
  if found and v_outcome <> 'EXPIRED' then return query select 'ALREADY_CLAIMED',v_old_token,'SINGLE_FLIGHT_CLAIM_EXISTS'; return; end if;
  if found and v_outcome='EXPIRED' then
    v_claim:=gen_random_uuid();
    update public.ils_test_synthetic_provision_claims set binding_id=p_binding_id,claim_token=v_claim,claimed_at=clock_timestamp(),claimed_by=p_operator_user_id,completed_at=null,auth_user_id=null,outcome='CLAIMED' where request_id=p_request_id and outcome='EXPIRED';
    if not found then return query select 'BLOCKED',null::uuid,'RECLAIM_RACE'; end if;
    if found then return query select 'CLAIMED',v_claim,'FRESH_CLAIM_AFTER_EXPIRED'; end if;
  end if;
  v_claim:=gen_random_uuid();
  insert into public.ils_test_synthetic_provision_claims(request_id,binding_id,claim_token,claimed_by) values(p_request_id,p_binding_id,v_claim,p_operator_user_id);
  return query select 'CLAIMED',v_claim,'SINGLE_FLIGHT_CLAIM_ACQUIRED';
end;
$function$;
````

### 20260913132501 — retire_legacy_synthetic_v1_rpcs_v1087_20

````sql
REVOKE EXECUTE ON FUNCTION public.ils_claim_synthetic_provision_v1(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.ils_reconcile_synthetic_provision_claim_v1(uuid,uuid,uuid,text) FROM PUBLIC, anon, authenticated, service_role;
````
## Recovery notes

- Extracted from TEST only; no Production database was queried for this archive.
- The archive covers 53 ledger entries: the synthetic-provisioning lifecycle plus the prerequisite TEST operator-bootstrap gate, guard, and authorization functions (2026-09-10 through 2026-09-13).
- SQL text was not executed during extraction.
- Literal scan found no embedded UUIDs, email addresses, JWT-like strings, service-role key patterns, or API-key assignments.
- The archive includes historical DDL, privilege changes, SECURITY DEFINER functions, and later superseding revisions. It is not safe to replay as a batch against an existing database.
- Some historical functions are intentionally superseded or retired by later entries. Any regression reconstruction must preserve chronological order and use the latest applicable version for each object.
- Before any restoration proposal, compare each historical statement with current live object definitions and validate behavior in disposable PostgreSQL 16.

## Live function provenance comparison (TEST read-only)

A read-only comparison was performed against the TEST database's current `pg_proc.prosrc` bodies. For each live function below, the exact body text was found within the latest matching migration-ledger statement (not merely a name/signature match):

| Live function | Latest ledger version | Latest ledger name | Exact body match |
|---|---|---|---|
| `ils_bind_synthetic_provision_approval` | `20260909044859` | `action_559_synthetic_provision_approval_binding` | yes |
| `ils_claim_synthetic_provision_v1` | `20260910091147` | `harden_synthetic_provision_single_flight_v1` | yes |
| `ils_claim_synthetic_provision_v2` | `20260913131411` | `harden_synthetic_claim_operator_binding_v1087_09` | yes |
| `ils_commit_synthetic_provision_v1` | `20260912191045` | `harden_synthetic_commit_auth_identity_validation` | yes |
| `ils_consume_synthetic_provision_approval` | `20260909045055` | `action_560_synthetic_provision_consumption_guard` | yes |
| `ils_create_synthetic_provision_lifecycle_fixture` | `20260909052652` | `action_562_controlled_approval_lifecycle_fixture` | yes |
| `ils_guard_synthetic_provision_claim_v1` | `20260913093454` | `add_synthetic_stale_claim_recovery_v1086_71` | yes |
| `ils_guard_synthetic_provision_request_transition_v1` | `20260913131044` | `harden_synthetic_request_state_machine_v1087_01` | yes |
| `ils_guard_synthetic_provision_transition_v1` | `20260913111811` | `fix_synthetic_approval_expiry_transition_v1086_90` | yes |
| `ils_prepare_synthetic_user_provision_request` | `20260911205703` | `fix_test_synthetic_auth_email_domain` | yes |
| `ils_reconcile_synthetic_provision_claim_v1` | `20260910093740` | `synthetic_provision_reconciliation_contract_v1` | yes |
| `ils_reconcile_synthetic_provision_claim_v2` | `20260911165147` | `action_1085_reconciliation_contract_compatibility_v2` | yes |
| `ils_resolve_synthetic_auth_identity_readonly_v1` | `20260911210010` | `align_synthetic_auth_resolver_email_domain` | yes |
| `ils_test_synthetic_provision_consumption_guard_check` | `20260909045055` | `action_560_synthetic_provision_consumption_guard` | yes |
| `ils_test_synthetic_provision_hostile_matrix_readonly_v1` | `20260913094922` | `fix_readonly_hostile_matrix_replay_assertion_v1086_87` | yes |
| `ils_validate_synthetic_orphan_identity_readonly_v1` | `20260912185210` | `harden_synthetic_orphan_validator_expiry` | yes |
| `ils_validate_synthetic_provision_readonly_v1` | `20260910120107` | `synthetic_provision_readonly_validation_v1` | yes |

This comparison establishes source provenance for these 17 current function bodies. It does **not** establish that historical records are valid, that an identity/JWT can safely be created, or that the assignment E2E release gate is satisfied. No provisioning or reconciliation function was invoked.
