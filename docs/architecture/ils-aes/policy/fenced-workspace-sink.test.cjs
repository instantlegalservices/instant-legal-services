'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSyntheticLeaseAuthority } = require('./lease-authority.cjs');
const { createSyntheticFencedWorkspace } = require('./fenced-workspace-sink.cjs');

const workspaceId = 'workspace-fenced-01';
const taskHash = 'a'.repeat(64);
const sourceRevision = 'b'.repeat(40);
const now = '2026-12-25T13:00:00Z';
const expires = '2026-12-25T13:01:00Z';

function snapshot(overrides = {}) {
  return {
    schema_version: '1.0.0', workspace_id: workspaceId, generation: 4,
    task_hash: taskHash, source_revision: sourceRevision,
    allowed_paths: ['workspace'], denied_paths: ['workspace/secrets'],
    max_files: 8, max_bytes: 1024,
    initial_files: [{ path: 'workspace/readme.txt', content: 'hello' }],
    symlinks: [], ...overrides
  };
}
function authority() {
  return createSyntheticLeaseAuthority(JSON.stringify({
    schema_version: '1.0.0', max_ttl_seconds: 120, max_active_leases: 10
  }));
}
function issue(a, overrides = {}) {
  const result = a.issue(JSON.stringify({
    schema_version: '1.0.0',
    decision: { outcome: 'ALLOW', decision_id: 'decision-fenced-01' },
    task_id: 'task-fenced-01', task_hash: taskHash, source_revision: sourceRevision,
    workspace_id: workspaceId, workspace_generation: 4, worker_id: 'worker-fenced-01',
    operations: ['read', 'create_file', 'update_file'], allowed_paths: ['workspace'],
    now, expires_at: expires, ...overrides
  }));
  assert.equal(result.outcome, 'ISSUED');
  return result.lease;
}
function operation(overrides = {}) {
  return JSON.stringify({
    workspace_id: workspaceId, generation: 4, task_hash: taskHash,
    source_revision: sourceRevision, operation: 'create_file',
    path: 'workspace/new.txt', content: 'created',
    idempotency_key: 'effect-001', ...overrides
  });
}
function context(lease, overrides = {}) {
  return JSON.stringify({
    schema_version: '1.0.0', kill_switch_generation: lease.stop_generation,
    now, ...overrides
  });
}
function sink(snapshotValue, a) {
  return createSyntheticFencedWorkspace(JSON.stringify(snapshotValue), a);
}

test('current lease is verified immediately before the private workspace mutation', () => {
  const a = authority(), lease = issue(a), target = sink(snapshot(), a);
  const result = target.execute(operation(), JSON.stringify(lease), context(lease));
  assert.equal(result.outcome, 'SUCCESS');
  assert.equal(target.inspect().version, 1);
  assert.equal(target.inspect().file_count, 2);
  assert.equal(target.auditTrail()[0].outcome, 'SUCCESS');
});

test('revoked lease is rejected at sink entry with zero mutation', () => {
  const a = authority(), lease = issue(a), target = sink(snapshot(), a);
  a.revokeTask('task-fenced-01');
  const result = target.execute(operation(), JSON.stringify(lease), context(lease));
  assert.equal(result.outcome, 'DENY');
  assert.equal(result.reason_code, 'LEASE_UNKNOWN_OR_REVOKED');
  assert.equal(target.inspect().version, 0);
  assert.equal(target.inspect().file_count, 1);
  assert.equal(target.auditTrail()[0].outcome, 'DENY');
});

test('kill switch and expiry are checked by the current authority, not caller booleans', () => {
  const stoppedAuthority = authority(), stoppedLease = issue(stoppedAuthority);
  const stoppedTarget = sink(snapshot(), stoppedAuthority);
  stoppedAuthority.activateKillSwitch();
  assert.equal(stoppedTarget.execute(operation(), JSON.stringify(stoppedLease),
    context(stoppedLease, { kill_switch_generation: stoppedLease.stop_generation })).reason_code,
  'KILL_SWITCH_ACTIVE');
  assert.equal(stoppedTarget.inspect().version, 0);

  const expiredAuthority = authority(), expiredLease = issue(expiredAuthority);
  const expiredTarget = sink(snapshot(), expiredAuthority);
  assert.equal(expiredTarget.execute(operation(), JSON.stringify(expiredLease),
    context(expiredLease, { now: expires })).reason_code, 'LEASE_EXPIRED');
  assert.equal(expiredTarget.inspect().version, 0);
});

test('operation and path are bound to the lease before the sink is reached', () => {
  const a = authority(), lease = issue(a), target = sink(snapshot(), a);
  const outOfScope = target.execute(operation({ path: 'supabase/private.txt' }),
    JSON.stringify(lease), context(lease));
  assert.equal(outOfScope.reason_code, 'LEASE_PATH_OUT_OF_SCOPE');
  assert.equal(target.inspect().version, 0);
  const wrongOperation = target.execute(operation({ operation: 'delete_file' }),
    JSON.stringify(lease), context(lease));
  assert.equal(wrongOperation.reason_code, 'LEASE_VERIFICATION_FIELD_INVALID');
  assert.equal(target.inspect().version, 0);
});


test('lease from a different workspace generation cannot mutate this workspace', () => {
  const a = authority(), oldGenerationLease = issue(a, { workspace_generation: 3 });
  const target = sink(snapshot({ generation: 4 }), a);
  const result = target.execute(operation(), JSON.stringify(oldGenerationLease), context(oldGenerationLease));
  assert.equal(result.outcome, 'DENY');
  assert.equal(result.reason_code, 'WORKSPACE_GENERATION_MISMATCH');
  assert.equal(target.inspect().version, 0);
  assert.equal(target.inspect().file_count, 1);
});

test('response-loss retry returns the original receipt without a second mutation', () => {
  const a = authority(), lease = issue(a), target = sink(snapshot(), a);
  const request = operation();
  const first = target.execute(request, JSON.stringify(lease), context(lease));
  const retry = target.execute(request, JSON.stringify(lease), context(lease));
  assert.equal(first.outcome, 'SUCCESS');
  assert.equal(retry.outcome, 'REPLAY');
  assert.deepEqual(retry.result, first.result);
  assert.equal(target.inspect().version, 1);
  assert.equal(target.inspect().audit_event_count, 1);
});

test('same idempotency key with changed payload cannot create a second effect', () => {
  const a = authority(), lease = issue(a), target = sink(snapshot(), a);
  target.execute(operation(), JSON.stringify(lease), context(lease));
  const conflict = target.execute(operation({ content: 'different' }),
    JSON.stringify(lease), context(lease));
  assert.equal(conflict.reason_code, 'IDEMPOTENCY_CONFLICT');
  assert.equal(target.inspect().version, 1);
  assert.equal(target.inspect().file_count, 2);
});

test('fenced sink exposes no raw workspace mutation interface', () => {
  const a = authority(), target = sink(snapshot(), a);
  assert.deepEqual(Object.keys(target).sort(), ['auditTrail', 'destroy', 'execute', 'inspect']);
  assert.equal(Object.hasOwn(target, 'workspace'), false);
});

test('missing authority and malformed inputs fail closed', () => {
  assert.throws(() => createSyntheticFencedWorkspace(JSON.stringify(snapshot()), null),
    /FENCED_WORKSPACE_AUTHORITY_REQUIRED/);
  const a = authority(), target = sink(snapshot(), a);
  assert.equal(target.execute('{bad', '{}', '{}').reason_code, 'SINK_INPUT_INVALID');
  assert.equal(target.inspect().version, 0);
});
