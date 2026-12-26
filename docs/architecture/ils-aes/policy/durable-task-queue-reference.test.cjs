'use strict';

// Static contract checks only. These tests do NOT parse or execute PostgreSQL.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sql = fs.readFileSync(path.join(__dirname, 'durable-task-queue-reference.sql'), 'utf8');
const design = fs.readFileSync(path.join(__dirname, 'durable-task-queue-reference-design.md'), 'utf8');
const smoke = fs.readFileSync(path.join(__dirname, 'durable-task-queue-postgres-smoke.sql'), 'utf8');
const concurrency = fs.readFileSync(path.join(__dirname, 'durable-task-queue-concurrency-smoke.sh'), 'utf8');
const sinkContract = fs.readFileSync(path.join(__dirname, 'side-effect-sink-fencing-contract.md'), 'utf8');
const gatewayContract = fs.readFileSync(path.join(__dirname, 'tool-gateway-execution-contract.md'), 'utf8');

test('reference SQL explicitly identifies itself as non-deployable design', () => {
  assert.match(sql, /NOT A SUPABASE MIGRATION/i);
  assert.match(design, /NOT A MIGRATION, NOT DEPLOYED/i);
});
test('fresh control state is seeded fail-closed before task access', () => {
  const control = sql.indexOf('create table ils_aes_control.control_state');
  const seed = sql.indexOf('insert into ils_aes_control.control_state');
  const tasks = sql.indexOf('create table ils_aes_control.tasks');
  assert.ok(control >= 0 && seed > control && tasks > seed);
  assert.match(sql, /values \(true, true, 0, 0\)/i);
  assert.match(sql, /on conflict \(singleton\) do nothing/i);
});
test('task records bind tenant, immutable source and bounded attempt budget', () => {
  assert.match(sql, /tenant_id uuid not null/i);
  assert.match(sql, /source_revision text not null/i);
  assert.match(sql, /attempt_count <= max_attempts/i);
  assert.match(sql, /unique \(tenant_id, task_id\)/i);
});
test('event history enforces per-task monotonic version uniqueness and append-only trigger', () => {
  assert.match(sql, /unique \(task_id, next_version\)/i);
  assert.match(sql, /next_version = previous_version \+ 1/i);
  assert.match(sql, /before update or delete on ils_aes_control\.task_events/i);
  assert.match(sql, /ILS_AES_EVENT_LOG_APPEND_ONLY/i);
});
test('idempotency is unique per tenant/task and linked to a durable event', () => {
  assert.match(sql, /primary key \(tenant_id, task_id, idempotency_key\)/i);
  assert.match(sql, /references ils_aes_control\.task_events \(task_id, event_id\)/i);
});
test('lease schema binds fencing epoch, owner, token digest and stop generation', () => {
  assert.match(sql, /unique \(task_id, fencing_epoch\)/i);
  assert.match(sql, /worker_principal text not null/i);
  assert.match(sql, /token_digest bytea not null check \(octet_length\(token_digest\) = 32\)/i);
  assert.match(sql, /kill_switch_generation bigint not null/i);
});
test('RLS is enabled on every control table without permissive policies or grants', () => {
  for (const table of ['control_state', 'tasks', 'task_events', 'task_idempotency', 'task_leases', 'claim_idempotency']) {
    assert.match(sql, new RegExp('alter table ils_aes_control\\.' + table + ' enable row level security', 'i'));
  }
  assert.doesNotMatch(sql, /create policy/i);
  assert.doesNotMatch(sql, /\bgrant\b/i);
});
test('renewal response-loss retry reuses event identity and rolls back duplicate event writes', () => {
  assert.match(smoke, /LEASE_RENEWAL_RESPONSE_LOSS_RETRY_NOT_REJECTED/);
  assert.match(smoke, /LEASE_RENEWAL_RETRY_MUTATED_STATE/);
  assert.match(design, /retry after an unknown response MUST reuse the original event ID/i);
  assert.match(design, /dedicated renewal-idempotency ledger/i);
});

test('side-effect sink contract requires commit-time fencing and provider-specific reconciliation', () => {
  assert.match(sinkContract, /NO SINK IMPLEMENTED OR ENABLED/i);
  assert.match(sinkContract, /same transaction locks authoritative task\/lease\/control\/approval rows/i);
  assert.match(sinkContract, /same idempotency key \+ same digest/i);
  assert.match(sinkContract, /same key \+ different digest rejects/i);
  assert.match(sinkContract, /stale worker delayed/i);
  assert.match(sinkContract, /response lost after commit/i);
  assert.match(sinkContract, /provider-supported idempotency/i);
  assert.match(sinkContract, /UPI\/payment processing is explicitly out of scope/i);
  assert.match(sinkContract, /G1-B4 and G1-B6 remain OPEN \/ HOLD/i);
});

test('design requires transactional claim, sink fencing and quarantine-first recovery', () => {
  assert.match(design, /FOR UPDATE SKIP LOCKED/i);
  assert.match(design, /side-effect sink/i);
  assert.match(design, /quarantine/i);
  assert.match(design, /UNKNOWN\/RECONCILIATION_REQUIRED/i);
});
test('design prohibits blind replay of external side effects and protects UPI scope', () => {
  assert.match(design, /Never replay a side effect solely because a worker crashed or timed out/i);
  assert.match(design, /UPI payment handling is out of scope/i);
});

test('PostgreSQL smoke harness asserts constraints and rolls back all fixtures', () => {
  assert.match(smoke, /begin;/i);
  assert.match(smoke, /rollback;/i);
  assert.match(smoke, /CONTROL_STATE_NOT_FAIL_CLOSED/i);
  assert.match(smoke, /DUPLICATE_EVENT_VERSION_ACCEPTED/i);
  assert.match(smoke, /EVENT_MUTATION_ACCEPTED/i);
  assert.match(smoke, /DUPLICATE_IDEMPOTENCY_ACCEPTED/i);
  assert.match(smoke, /DUPLICATE_FENCING_EPOCH_ACCEPTED/i);
});

test('PostgreSQL smoke harness checks RLS posture and tenant-bound event references', () => {
  assert.match(smoke, /RLS_NOT_ENABLED_ON_ALL_TABLES/);
  assert.match(smoke, /UNREVIEWED_RLS_POLICY_PRESENT/);
  assert.match(smoke, /CROSS_TENANT_EVENT_ACCEPTED/);
  assert.match(smoke, /pg_policies/);
  assert.match(smoke, /pg_class/);
});

test('cross-tenant negative fixture avoids colliding with event-version uniqueness first', () => {
  assert.match(smoke, /'88888888-8888-4888-8888-888888888888', v_task, 0, 1/);
});

test('PostgreSQL smoke harness verifies default-deny RLS as a non-owner role', () => {
  assert.match(smoke, /create role ils_aes_app_test nologin nosuperuser nobypassrls/i);
  assert.match(smoke, /grant select, insert on ils_aes_control\.tasks to ils_aes_app_test/i);
  assert.match(smoke, /set local role ils_aes_app_test/i);
  assert.match(smoke, /APP_ROLE_CAN_READ_WITHOUT_TENANT_POLICY/);
  assert.match(smoke, /APP_ROLE_CAN_INSERT_WITHOUT_TENANT_POLICY/);
  assert.match(smoke, /reset role/i);
});

test('PostgreSQL smoke harness uses balanced dollar-quoted DO blocks', () => {
  const opens = smoke.match(/\bdo \$\$/gi) || [];
  const closes = smoke.match(/^\$\$;$/gm) || [];
  assert.equal(opens.length, 6);
  assert.equal(closes.length, 6);
  assert.doesNotMatch(smoke, /\bdo \$(?!\$)/i);
  assert.doesNotMatch(smoke, /^\$;$/m);
});

test('tenant design rejects caller-controlled GUC as sole authorization authority', () => {
  const tenantDesign = fs.readFileSync(path.join(__dirname, 'g1-multi-tenant-isolation-data-boundaries-and-cross-tenant-access-prevention.md'), 'utf8');
  assert.match(tenantDesign, /Never treat a caller-settable PostgreSQL GUC as the sole tenant authority/i);
  assert.match(tenantDesign, /tenant_id = current_setting\('app\.tenant_id'\)::uuid/i);
  assert.match(tenantDesign, /Untrusted application role attempts/i);
  assert.match(tenantDesign, /SECURITY DEFINER/i);
  assert.match(tenantDesign, /does not yet test a trusted tenant context/i);
  assert.doesNotMatch(sql, /current_setting\s*\(\s*'app\.tenant_id'/i);
  assert.doesNotMatch(sql, /create policy/i);
});

test('caller-set tenant GUC cannot bypass default-deny RLS in PostgreSQL smoke', () => {
  assert.match(smoke, /set_config\('app\.tenant_id',[\s\S]*?,\s*true\)/i);
  assert.match(smoke, /APP_ROLE_CAN_READ_WITHOUT_TENANT_POLICY/);
  assert.match(smoke, /APP_ROLE_CAN_INSERT_WITHOUT_TENANT_POLICY/);
});

test('control state prevents direct stop clearing, generation rollback and singleton deletion', () => {
  assert.match(sql, /enforce_control_state_monotonicity/i);
  assert.match(sql, /ILS_AES_KILL_SWITCH_GENERATION_ROLLBACK/i);
  assert.match(sql, /ILS_AES_POLICY_GENERATION_ROLLBACK/i);
  assert.match(sql, /ILS_AES_KILL_SWITCH_CLEAR_REQUIRES_APPROVED_PROTOCOL/i);
  assert.match(sql, /control_state_no_delete/i);
  assert.match(sql, /ILS_AES_CONTROL_STATE_DELETE_FORBIDDEN/i);
  assert.match(smoke, /KILL_SWITCH_GENERATION_ROLLBACK_ACCEPTED/);
  assert.match(smoke, /POLICY_GENERATION_ROLLBACK_ACCEPTED/);
  assert.match(smoke, /KILL_SWITCH_CLEAR_ACCEPTED/);
  assert.match(smoke, /CONTROL_STATE_DELETE_ACCEPTED/);
});

test('atomic claim procedure locks stop state and claims one eligible task with SKIP LOCKED', () => {
  assert.match(sql, /create function ils_aes_control\.claim_next_task/i);
  assert.match(sql, /for share/i);
  assert.match(sql, /limit 1\s+for update skip locked/i);
  assert.match(sql, /kill_switch_active/i);
  assert.match(sql, /minimum_policy_generation/i);
  assert.match(sql, /current_lease_epoch = v_epoch/i);
  assert.match(sql, /state_version = v_next_version/i);
  assert.match(sql, /revoke all on function ils_aes_control\.claim_next_task[\s\S]*?from public/i);
  assert.doesNotMatch(sql, /security definer/i);
});
test('claim idempotency serializes duplicate worker keys and never persists raw lease token', () => {
  assert.match(sql, /create table ils_aes_control\.claim_idempotency/i);
  assert.match(sql, /pg_advisory_xact_lock/i);
  assert.match(sql, /ILS_AES_CLAIM_IDEMPOTENCY_CONFLICT/i);
  assert.match(sql, /REPLAY_TOKEN_NOT_RETAINED/i);
  assert.match(sql, /token_digest bytea/i);
  assert.match(smoke, /CLAIM_REPLAY_CREATED_SECOND_LEASE/i);
  assert.match(smoke, /CLAIM_IDEMPOTENCY_CONFLICT_ACCEPTED/i);
});
test('PostgreSQL smoke validates stopped claim, successful atomic claim and replay', () => {
  assert.match(smoke, /CLAIM_IGNORED_ACTIVE_KILL_SWITCH/i);
  assert.match(smoke, /ATOMIC_CLAIM_RESULT_INVALID/i);
  assert.match(smoke, /ATOMIC_CLAIM_DID_NOT_COMMIT_ONCE/i);
  assert.match(smoke, /CLAIM_IDEMPOTENT_REPLAY_INVALID/i);
  assert.match(smoke, /alter table ils_aes_control\.control_state disable trigger/i);
});

test('claim eligibility enforces the policy floor and smoke fixture meets it', () => {
  assert.match(sql, /t\.policy_generation >= v_control\.minimum_policy_generation/i);
  assert.match(smoke, /decode\(repeat\('d', 64\), 'hex'\), repeat\('d', 40\), 1, 'QUEUED'/i);
});

test('concurrent PostgreSQL smoke holds worker A lease while worker B must skip the locked task', () => {
  assert.match(concurrency, /PGAPPNAME=ils_aes_claim_worker_a/);
  assert.match(concurrency, /PGAPPNAME=ils_aes_claim_worker_b/);
  assert.match(concurrency, /PGAPPNAME=ils_aes_stop_writer/);
  assert.match(concurrency, /STOP_WRITER_DID_NOT_WAIT_FOR_ACTIVE_CLAIM/);
  assert.match(concurrency, /POST_STOP_CLAIM_WAS_NOT_HELD/);
  assert.match(concurrency, /pg_stat_activity/);
  assert.match(concurrency, /select pg_sleep\(3\)/);
  assert.match(concurrency, /SECOND_WORKER_DID_NOT_SKIP_LOCKED_TASK/);
  assert.match(concurrency, /CONCURRENT_CLAIM_SKIP_LOCKED_AND_STOP_ORDERING_PASS/);
  assert.match(concurrency, /1\|2\|LEASED\|1\|1/);
  assert.match(concurrency, /PGAPPNAME=ils_aes_renew_worker_a/);
  assert.match(concurrency, /PGAPPNAME=ils_aes_renew_worker_b/);
  assert.match(concurrency, /DUPLICATE_RENEWAL_DID_NOT_WAIT_ON_IDEMPOTENCY_LOCK/);
  assert.match(concurrency, /CONCURRENT_RENEWAL_IDEMPOTENCY_SERIALIZATION_PASS/);
  assert.match(concurrency, /RENEWAL_STATE.*!=/);
});

test('expired lease reclaim revokes the old lease and advances the fencing epoch', () => {
  assert.match(sql, /create function ils_aes_control\.reclaim_expired_lease/i);
  assert.match(sql, /l\.fencing_epoch = v_task\.current_lease_epoch/i);
  assert.match(sql, /v_lease\.expires_at > v_now/i);
  assert.match(sql, /set revoked_at = v_now/i);
  assert.match(sql, /current_lease_epoch = v_new_epoch/i);
  assert.match(sql, /RETRY_WAIT/i);
  assert.match(sql, /revoke all on function ils_aes_control\.reclaim_expired_lease[\s\S]*?from public/i);
  assert.match(smoke, /EXPIRED_LEASE_RECLAIM_RESULT_INVALID/);
  assert.match(smoke, /EXPIRED_LEASE_NOT_REVOKED_AND_FENCED/);
  assert.match(smoke, /EXPIRED_LEASE_RECLAIM_NOT_IDEMPOTENT/);
  assert.match(smoke, /RECLAIMED_TASK_REPLACEMENT_CLAIM_INVALID/);
  assert.match(concurrency, /EXPIRED_DURING_LOCK_WAIT_RECLAIMED_PASS/);
});


test('lease renewal is bound to current owner, token, epoch, stop generation and task deadline', () => {
  assert.match(sql, /create function ils_aes_control\.renew_task_lease/i);
  assert.match(sql, /l\.worker_principal = p_worker_principal/i);
  assert.match(sql, /l\.token_digest = p_token_digest/i);
  assert.match(sql, /l\.fencing_epoch = p_expected_fencing_epoch/i);
  assert.match(sql, /l\.kill_switch_generation = v_control\.kill_switch_generation/i);
  assert.match(sql, /l\.revoked_at is null/i);
  assert.match(sql, /v_lease\.expires_at <= v_now/i);
  assert.match(sql, /least\(v_now \+ p_lease_ttl, v_task\.expires_at\)/i);
  assert.match(sql, /revoke all on function ils_aes_control\.renew_task_lease[\s\S]*?from public/i);
  assert.match(smoke, /LEASE_RENEWAL_RESULT_INVALID/);
  assert.match(smoke, /LEASE_RENEWAL_ACCEPTED_WRONG_TOKEN/);
  assert.match(smoke, /INVALID_LEASE_RENEWAL_MUTATED_STATE/);
});


test('expired lease reclaim samples trusted database time only after task and lease serialization locks', () => {
  const start = sql.indexOf('create function ils_aes_control.reclaim_expired_lease(');
  const end = sql.indexOf('revoke all on function ils_aes_control.reclaim_expired_lease(', start);
  assert.ok(start >= 0 && end > start, 'reclaim function must be present');
  const body = sql.slice(start, end);
  const taskLock = body.indexOf('for update;');
  const leaseLock = body.indexOf('for update;', taskLock + 1);
  const clockSample = body.indexOf('v_now := clock_timestamp();');
  const expiryCheck = body.indexOf('v_lease.expires_at > v_now');
  assert.ok(taskLock >= 0 && leaseLock > taskLock && clockSample > leaseLock && expiryCheck > clockSample,
    'reclaim must lock task and lease before sampling time and checking expiry');
  assert.doesNotMatch(body.slice(0, leaseLock), /v_now := clock_timestamp\(\)/);
});

test('lease renewal samples trusted database time only after task and lease serialization locks', () => {
  const start = sql.indexOf('create function ils_aes_control.renew_task_lease(');
  const end = sql.indexOf('revoke all on function ils_aes_control.renew_task_lease(', start);
  assert.ok(start >= 0 && end > start, 'renewal function must be present');
  const body = sql.slice(start, end);
  const taskLock = body.indexOf('for update;');
  const leaseLock = body.indexOf('for update;', taskLock + 1);
  const clockSample = body.indexOf('v_now := clock_timestamp();');
  const expiryCheck = body.indexOf('v_lease.expires_at <= v_now');
  assert.ok(taskLock >= 0 && leaseLock > taskLock, 'task then lease locks must serialize renewal');
  assert.ok(clockSample > leaseLock, 'trusted time must be sampled after both locks');
  assert.ok(expiryCheck > clockSample, 'lease expiry must be rechecked using post-lock time');
  assert.doesNotMatch(body.slice(0, leaseLock), /v_now := clock_timestamp\(\)/);
});

test('successful lease renewal uses a durable worker-key idempotency receipt', () => {
  assert.match(sql, /create table ils_aes_control\.lease_renewal_idempotency/i);
  assert.match(sql, /primary key \(worker_principal, idempotency_key\)/i);
  assert.match(sql, /token_digest bytea not null check \(octet_length\(token_digest\) = 32\)/i);
  assert.match(sql, /create function ils_aes_control\.renew_task_lease_idempotent/i);
  assert.match(sql, /pg_advisory_xact_lock\(hashtextextended/i);
  assert.match(sql, /ILS_AES_RENEW_IDEMPOTENCY_CONFLICT/i);
  assert.match(sql, /renewal_status = 'RENEWED'/i);
  assert.match(sql, /return query select 'REPLAY'::text/i);
  assert.match(sql, /revoke all on function ils_aes_control\.renew_task_lease_idempotent[\s\S]*?from public/i);
  assert.match(smoke, /LEASE_RENEWAL_IDEMPOTENT_FIRST_RESULT_INVALID/);
  assert.match(smoke, /LEASE_RENEWAL_IDEMPOTENT_REPLAY_INVALID/);
  assert.match(smoke, /LEASE_RENEWAL_IDEMPOTENCY_CONFLICT_ACCEPTED/);
  assert.match(smoke, /LEASE_RENEWAL_IDEMPOTENCY_CONFLICT_MUTATED_STATE/);
});

test('renewal idempotency ledger remains default-deny under RLS', () => {
  assert.match(sql, /alter table ils_aes_control\.lease_renewal_idempotency enable row level security/i);
  assert.match(smoke, /'lease_renewal_idempotency'/i);
  assert.match(smoke, /v_rls_count <> 7/);
});


test('tool gateway remains design-only and cannot be treated as a bearer authorization', () => {
  assert.match(gatewayContract, /DESIGN \/ REVIEW ARTIFACT ONLY — NO GATEWAY IMPLEMENTED OR ENABLED/);
  assert.match(gatewayContract, /gateway ALLOW\/preflight result is descriptive and cannot be replayed as a bearer credential/i);
  assert.match(gatewayContract, /No runtime gateway, provider, tool catalog, workload identity issuer/i);
  assert.match(gatewayContract, /caller-supplied worker or tenant IDs are selectors only/i);
  assert.match(gatewayContract, /Tool discovery results are informational/i);
  assert.match(gatewayContract, /G1-B1 through G1-B6 remain OPEN \/ HOLD/i);
});

test('tool gateway uses deny-by-default tool registration, typed scope and capability attenuation', () => {
  assert.match(gatewayContract, /versioned, owner-approved registry record/i);
  assert.match(gatewayContract, /Unknown tool IDs, unknown operation names, schema drift/i);
  assert.match(gatewayContract, /arbitrary URLs, arbitrary SQL, arbitrary shell\/code/i);
  assert.match(gatewayContract, /Capabilities are attenuated at each hop/i);
  assert.match(gatewayContract, /canonical request digest and schema digest/i);
  assert.match(gatewayContract, /Reject duplicate keys, ambiguous Unicode\/number encodings/i);
});

test('tool gateway holds consequential writes and excludes financial and production actions', () => {
  assert.match(gatewayContract, /R3 — consequential external write[\s\S]*?HOLD/i);
  assert.match(gatewayContract, /R4 — financial\/security\/irreversible[\s\S]*?Excluded from autonomous execution/i);
  assert.match(gatewayContract, /Existing UPI\/payment flow is excluded and must remain untouched/i);
  assert.match(gatewayContract, /merge, release and deployment remain separate approval gates/i);
});

test('tool gateway response loss remains UNKNOWN until authoritative sink reconciliation', () => {
  assert.match(gatewayContract, /response timeout, process crash or connection loss after dispatch means UNKNOWN/i);
  assert.match(gatewayContract, /same key \+ same digest returns the original result/i);
  assert.match(gatewayContract, /same key \+ different digest is a hard conflict/i);
  assert.match(gatewayContract, /zero tool dispatch and zero target mutation/i);
  assert.match(gatewayContract, /chained tool execution without a fresh policy decision/i);
});


test('PostgreSQL concurrency harness rejects lease renewal after expiry during task-lock wait', () => {
  assert.match(concurrency, /ils_aes_expiry_lock_holder/);
  assert.match(concurrency, /ils_aes_expiry_renewal/);
  assert.match(concurrency, /EXPIRED_DURING_LOCK_WAIT_LEASE_WAS_RENEWED/);
  assert.match(concurrency, /EXPIRED_DURING_LOCK_WAIT_MUTATED_LEASE/);
  assert.match(concurrency, /EXPIRED_DURING_LOCK_WAIT_RENEWAL_REJECTED_PASS/);
});

test('renewal wins task-lock ordering before reclaim and preserves the current lease', () => {
  assert.match(concurrency, /ils_aes_renew_before_reclaim/);
  assert.match(concurrency, /ils_aes_reclaim_after_renew/);
  assert.match(concurrency, /RENEWAL_BEFORE_RECLAIM_SERIALIZATION_PASS/);
  assert.match(concurrency, /RECLAIM_IGNORED_COMMITTED_RENEWAL/);
  assert.match(concurrency, /RENEW_RECLAIM_RACE_STATE_INVALID/);
});

test('expired lease reclaim and kill-switch stop serialize in both lock orders', () => {
  assert.match(concurrency, /ils_aes_reclaim_worker_a/);
  assert.match(concurrency, /ils_aes_reclaim_stop_a/);
  assert.match(concurrency, /RECLAIM_FIRST_ORDER_STATE_INVALID/);
  assert.match(concurrency, /ils_aes_reclaim_stop_b/);
  assert.match(concurrency, /ils_aes_reclaim_worker_b/);
  assert.match(concurrency, /STOP_FIRST_RECLAIM_STATE_INVALID/);
  assert.match(concurrency, /CONCURRENT_RECLAIM_STOP_ORDERING_PASS/);
});
