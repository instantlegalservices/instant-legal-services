'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSyntheticLeaseAuthority } = require('./lease-authority.cjs');

const now = '2026-12-25T13:00:00Z';
const expires = '2026-12-25T13:01:00Z';
const taskHash = 'a'.repeat(64);
const sourceRevision = 'b'.repeat(40);
function authority(overrides = {}) {
  return createSyntheticLeaseAuthority(JSON.stringify({
    schema_version: '1.0.0', max_ttl_seconds: 120, max_active_leases: 10, ...overrides
  }));
}
function request(overrides = {}) {
  return JSON.stringify({
    schema_version: '1.0.0',
    decision: { outcome: 'ALLOW', decision_id: 'decision-001' },
    task_id: 'task-001', task_hash: taskHash, source_revision: sourceRevision,
    workspace_id: 'workspace-001', workspace_generation: 1, worker_id: 'worker-001',
    operations: ['read', 'analyze'], allowed_paths: ['src'],
    now, expires_at: expires, ...overrides
  });
}
function issue(a, r = request()) { return a.issue(r); }
function verification(lease, overrides = {}) {
  const { token, ...rest } = lease;
  const { now: verificationNow = now, ...leaseOverrides } = overrides;
  return {
    lease: JSON.stringify({ ...rest, token, operation: 'read', path: 'src/index.js', ...leaseOverrides }),
    context: JSON.stringify({ schema_version: '1.0.0', kill_switch_generation: lease.stop_generation, now: verificationNow })
  };
}
function verify(a, lease, overrides = {}) {
  const v = verification(lease, overrides);
  return a.verify(v.lease, v.context);
}

test('issues opaque task-bound lease and verifies in-scope operation', () => {
  const a = authority(), result = issue(a);
  assert.equal(result.outcome, 'ISSUED');
  assert.equal(verify(a, result.lease).outcome, 'ALLOW');
  assert.equal(a.inspectSyntheticState().active_leases, 1);
});
test('rejects missing, invalid and non-ALLOW decisions', () => {
  const a = authority();
  assert.equal(issue(a, request({ decision: { outcome: 'HOLD', decision_id: 'decision-001' } })).reason_code,
    'LEASE_REQUEST_FIELD_INVALID');
  assert.equal(issue(a, request({ operations: ['run_shell'] })).reason_code, 'LEASE_REQUEST_FIELD_INVALID');
  assert.equal(issue(a, request({ workspace_generation: undefined })).reason_code, 'LEASE_REQUEST_SCHEMA_INVALID');
  assert.equal(issue(a, request({ workspace_generation: 0 })).reason_code, 'LEASE_REQUEST_FIELD_INVALID');
  assert.equal(issue(a, '{bad').reason_code, 'LEASE_REQUEST_INVALID');
});
test('rejects expired, zero and excessive TTL', () => {
  const a = authority();
  assert.equal(issue(a, request({ now: expires, expires_at: expires })).reason_code, 'LEASE_TIME_INVALID');
  assert.equal(issue(a, request({ expires_at: '2026-12-25T13:03:00Z' })).reason_code, 'LEASE_TIME_INVALID');
});
test('binds lease to task, hash, revision, workspace, worker and decision', () => {
  const a = authority(), lease = issue(a).lease;
  for (const override of [
    { task_id: 'task-other' }, { task_hash: 'c'.repeat(64) },
    { workspace_generation: 2 },
    { source_revision: 'd'.repeat(40) }, { workspace_id: 'workspace-other' },
    { worker_id: 'worker-other' }, { decision_id: 'decision-other' }
  ]) assert.notEqual(verify(a, lease, override).outcome, 'ALLOW');
});
test('enforces exact operation and attenuated path scope', () => {
  const a = authority(), lease = issue(a).lease;
  assert.equal(verify(a, lease, { operation: 'update_file' }).reason_code, 'LEASE_OPERATION_OUT_OF_SCOPE');
  assert.equal(verify(a, lease, { path: 'private/secret.js' }).reason_code, 'LEASE_PATH_OUT_OF_SCOPE');
  assert.equal(verify(a, lease, { path: '../escape' }).reason_code, 'LEASE_VERIFICATION_FIELD_INVALID');
});
test('expires at the exact exclusive boundary', () => {
  const a = authority(), lease = issue(a).lease;
  assert.equal(verify(a, lease, { now: expires }).reason_code, 'LEASE_EXPIRED');
});
test('task revocation increments fencing epoch and invalidates old lease', () => {
  const a = authority(), lease = issue(a).lease;
  const revoked = a.revokeTask('task-001');
  assert.equal(revoked.epoch, 2);
  assert.equal(verify(a, lease).reason_code, 'LEASE_UNKNOWN_OR_REVOKED');
  assert.equal(issue(a).lease.epoch, 2);
});
test('kill switch invalidates all leases and blocks new issuance', () => {
  const a = authority(), lease = issue(a).lease;
  assert.equal(a.activateKillSwitch().outcome, 'STOPPED');
  assert.equal(verify(a, lease).reason_code, 'KILL_SWITCH_ACTIVE');
  assert.equal(issue(a).reason_code, 'KILL_SWITCH_ACTIVE');
});
test('capacity bound blocks additional leases', () => {
  const a = authority({ max_active_leases: 1 });
  assert.equal(issue(a).outcome, 'ISSUED');
  assert.equal(issue(a).reason_code, 'LEASE_CAPACITY_EXCEEDED');
});
test('rejects duplicate keys and unknown fields', () => {
  const a = authority();
  assert.equal(a.issue('{"schema_version":"1.0.0","schema_version":"1.0.0"}').reason_code,
    'LEASE_REQUEST_INVALID');
  assert.equal(issue(a, request({ unexpected: true })).reason_code, 'LEASE_REQUEST_SCHEMA_INVALID');
});
test('rejects caller-tampered lease metadata and fencing generation', () => {
  const a = authority(), lease = issue(a).lease;
  assert.equal(verify(a, lease, { epoch: lease.epoch + 1 }).reason_code, 'LEASE_METADATA_MISMATCH');
  assert.equal(verify(a, lease, { workspace_generation: 2 }).reason_code, 'LEASE_METADATA_MISMATCH');
  assert.equal(verify(a, lease, { allowed_paths: ['.'] }).reason_code, 'LEASE_METADATA_MISMATCH');
  assert.equal(verify(a, lease, { stop_generation: lease.stop_generation + 1 }).reason_code, 'LEASE_METADATA_MISMATCH');
});

test('cannot reuse another lease token or alter task scope', () => {
  const a = authority(), one = issue(a).lease, two = issue(a, request({ task_id: 'task-002' })).lease;
  assert.equal(verify(a, one, { token: two.token }).reason_code, 'LEASE_TOKEN_INVALID');
});
