'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSyntheticWorkspace, normalizePath } = require('./workspace-adapter.cjs');

const workspaceId = 'workspace-synthetic-01';
const taskHash = 'a'.repeat(64);
const sourceRevision = '9ccd4b0a855d6411c6d3f3a4efebe8167fcb6c23';

function snapshot(overrides = {}) {
  return {
    schema_version: '1.0.0', workspace_id: workspaceId, generation: 1,
    task_hash: taskHash, source_revision: sourceRevision,
    allowed_paths: ['workspace'], denied_paths: ['workspace/secrets'],
    max_files: 8, max_bytes: 1024,
    initial_files: [{ path: 'workspace/readme.txt', content: 'hello' }],
    symlinks: [{ path: 'workspace/escape', target: 'supabase/migrations' }],
    ...overrides
  };
}
function capability(overrides = {}) {
  return {
    workspace_id: workspaceId, generation: 1, task_hash: taskHash,
    source_revision: sourceRevision, lease_id: 'lease-synthetic-01',
    now: '2026-12-25T12:00:00Z', expires_at: '2026-12-25T12:05:00Z',
    active: true, kill_switch_active: false,
    allowed_operations: ['read', 'create_file', 'update_file'],
    allowed_paths: ['workspace'], ...overrides
  };
}
function operation(overrides = {}) {
  return {
    workspace_id: workspaceId, generation: 1, task_hash: taskHash,
    source_revision: sourceRevision, operation: 'read',
    path: 'workspace/readme.txt', idempotency_key: 'operation-001', ...overrides
  };
}
function run(ws, op = operation(), cap = capability()) {
  return ws.execute(JSON.stringify(op), JSON.stringify(cap));
}
function create(overrides = {}) {
  return createSyntheticWorkspace(JSON.stringify(snapshot(overrides)));
}

test('path normalizer rejects traversal, absolute, encoded, backslash and reserved paths', () => {
  for (const p of ['/etc/passwd', '../secret', 'workspace/../supabase', 'workspace%2fsecret',
    'workspace\\secret', 'workspace/CON.txt', 'workspace/a/..']) {
    assert.equal(normalizePath(p), null);
  }
  assert.equal(normalizePath('workspace/docs/readme.txt'), 'workspace/docs/readme.txt');
});
test('read operation succeeds only within the scoped synthetic workspace', () => {
  const ws = create();
  const result = run(ws);
  assert.equal(result.outcome, 'SUCCESS');
  assert.equal(result.result.content, 'hello');
  assert.equal(ws.inspect().audit_event_count, 1);
});
test('create and update mutate only the in-memory workspace', () => {
  const ws = create();
  const created = run(ws, operation({ operation: 'create_file', path: 'workspace/new.txt',
    content: 'first', idempotency_key: 'operation-create-1' }));
  assert.equal(created.outcome, 'SUCCESS');
  const updated = run(ws, operation({ operation: 'update_file', path: 'workspace/new.txt',
    content: 'second', idempotency_key: 'operation-update-1' }));
  assert.equal(updated.outcome, 'SUCCESS');
  assert.equal(updated.result.version, 2);
  const read = run(ws, operation({ path: 'workspace/new.txt', idempotency_key: 'operation-read-2' }));
  assert.equal(read.result.content, 'second');
});
test('workspace and task identity mismatch are denied', () => {
  const ws = create();
  assert.equal(run(ws, operation({ workspace_id: 'other-workspace' })).reason_code, 'WORKSPACE_BINDING_MISMATCH');
  assert.equal(run(ws, operation({ task_hash: 'b'.repeat(64) })).reason_code, 'WORKSPACE_BINDING_MISMATCH');
});
test('source revision drift is denied', () => {
  const ws = create();
  assert.equal(run(ws, operation(), capability({ source_revision: 'c'.repeat(40) })).reason_code, 'SOURCE_REVISION_MISMATCH');
});
test('inactive, expired and kill-switched capabilities are denied', () => {
  const ws = create();
  assert.equal(run(ws, operation(), capability({ active: false })).reason_code, 'LEASE_INACTIVE');
  assert.equal(run(ws, operation(), capability({ now: '2026-12-25T12:05:00Z' })).reason_code, 'LEASE_EXPIRED');
  assert.equal(run(ws, operation(), capability({ kill_switch_active: true })).reason_code, 'KILL_SWITCH_ACTIVE');
});
test('operation must be explicitly allowed by capability', () => {
  const ws = create();
  assert.equal(run(ws, operation({ operation: 'create_file', path: 'workspace/new.txt', content: 'x' }),
    capability({ allowed_operations: ['read'] })).reason_code, 'OPERATION_NOT_AUTHORIZED');
});
test('capability cannot widen workspace path roots', () => {
  const ws = create();
  assert.equal(run(ws, operation(), capability({ allowed_paths: ['supabase'] })).reason_code,
    'CAPABILITY_PATH_SCOPE_INVALID');
});
test('denied path overrides allowed parent', () => {
  const ws = create();
  assert.equal(run(ws, operation({ path: 'workspace/secrets/key.txt' })).reason_code, 'PATH_DENIED');
});
test('simulated symlink escape is denied after target resolution', () => {
  const ws = create();
  assert.equal(run(ws, operation({ path: 'workspace/escape/migration.sql' })).reason_code,
    'PATH_OUTSIDE_CAPABILITY');
});
test('symlink loops are denied', () => {
  const ws = create({ symlinks: [
    { path: 'workspace/a', target: 'workspace/b' },
    { path: 'workspace/b', target: 'workspace/a' }
  ] });
  assert.equal(run(ws, operation({ path: 'workspace/a/file.txt' })).reason_code, 'SYMLINK_LOOP');
});
test('idempotent retry replays the original result without another write', () => {
  const ws = create();
  const op = operation({ operation: 'create_file', path: 'workspace/new.txt',
    content: 'same', idempotency_key: 'operation-idem-1' });
  const first = run(ws, op);
  const replay = run(ws, op);
  assert.equal(first.outcome, 'SUCCESS');
  assert.equal(replay.outcome, 'REPLAY');
  assert.equal(ws.inspect().version, 1);
});
test('idempotency key reuse with changed content is rejected', () => {
  const ws = create();
  const op = operation({ operation: 'create_file', path: 'workspace/new.txt',
    content: 'first', idempotency_key: 'operation-idem-2' });
  run(ws, op);
  const conflict = run(ws, { ...op, content: 'changed' });
  assert.equal(conflict.reason_code, 'IDEMPOTENCY_CONFLICT');
  assert.equal(ws.inspect().version, 1);
});
test('file and byte quotas prevent partial writes', () => {
  const ws = create({ max_files: 1 });
  const fileLimit = run(ws, operation({ operation: 'create_file', path: 'workspace/new.txt',
    content: 'x', idempotency_key: 'operation-limit-1' }));
  assert.equal(fileLimit.reason_code, 'WORKSPACE_FILE_LIMIT_EXCEEDED');
  const byteWs = create({ max_bytes: 8 });
  const byteLimit = run(byteWs, operation({ operation: 'create_file', path: 'workspace/new.txt',
    content: '1234', idempotency_key: 'operation-limit-2' }));
  assert.equal(byteLimit.reason_code, 'WORKSPACE_BYTE_LIMIT_EXCEEDED');
  assert.equal(byteWs.inspect().file_count, 1);
});
test('create cannot overwrite and update cannot create', () => {
  const ws = create();
  assert.equal(run(ws, operation({ operation: 'create_file', path: 'workspace/readme.txt',
    content: 'replacement', idempotency_key: 'operation-exists-1' })).reason_code, 'FILE_ALREADY_EXISTS');
  assert.equal(run(ws, operation({ operation: 'update_file', path: 'workspace/missing.txt',
    content: 'new', idempotency_key: 'operation-missing-1' })).reason_code, 'FILE_NOT_FOUND');
});
test('malformed operation and duplicate JSON keys are rejected', () => {
  const ws = create();
  assert.equal(ws.execute('{"operation":"read","operation":"update_file"}', '{}').reason_code,
    'INVALID_OPERATION_INPUT');
  assert.equal(ws.execute('{bad', '{}').reason_code, 'INVALID_OPERATION_INPUT');
});
test('destroy clears workspace state and permanently blocks further operations', () => {
  const ws = create();
  assert.equal(ws.destroy(), true);
  assert.equal(ws.inspect().file_count, 0);
  assert.equal(ws.execute(JSON.stringify(operation()), JSON.stringify(capability())).reason_code,
    'WORKSPACE_DESTROYED');
  assert.equal(ws.destroy(), false);
});
test('invalid workspace configuration fails closed at construction', () => {
  assert.throws(() => create({ allowed_paths: ['workspace/../supabase'] }), /WORKSPACE_PATH_POLICY_INVALID/);
  assert.throws(() => create({ initial_files: [{ path: 'workspace/../x', content: 'bad' }] }), /WORKSPACE_INITIAL_FILE_INVALID/);
});

test('denied operations append sanitized audit evidence without content', () => {
  const ws = create();
  const result = run(ws, operation(), capability({ kill_switch_active: true }));
  assert.equal(result.reason_code, 'KILL_SWITCH_ACTIVE');
  assert.equal(ws.inspect().audit_event_count, 1);
  const event = ws.auditTrail()[0];
  assert.equal(event.outcome, 'DENY');
  assert.equal(event.reason_code, 'KILL_SWITCH_ACTIVE');
  assert.equal(Object.hasOwn(event, 'content'), false);
});
test('safe in-scope symlink resolves to its target before file lookup', () => {
  const ws = create({ symlinks: [{ path: 'workspace/shortcut', target: 'workspace/readme.txt' }] });
  const result = run(ws, operation({ path: 'workspace/shortcut' }));
  assert.equal(result.outcome, 'SUCCESS');
  assert.equal(result.result.path, 'workspace/readme.txt');
  assert.equal(result.result.content, 'hello');
});
test('symlink resolving into a denied root is denied', () => {
  const ws = create({ symlinks: [{ path: 'workspace/secret-link', target: 'workspace/secrets' }] });
  assert.equal(run(ws, operation({ path: 'workspace/secret-link/key.txt' })).reason_code, 'PATH_DENIED');
});
test('idempotency digest binds the capability scope', () => {
  const ws = create();
  const op = operation({ idempotency_key: 'operation-scope-bind' });
  run(ws, op, capability({ allowed_operations: ['read', 'create_file'] }));
  const changedScope = run(ws, op, capability({ allowed_operations: ['read', 'create_file', 'update_file'] }));
  assert.equal(changedScope.reason_code, 'IDEMPOTENCY_CONFLICT');
});
test('exact replay does not append another audit event', () => {
  const ws = create();
  const op = operation({ operation: 'create_file', path: 'workspace/new.txt',
    content: 'same', idempotency_key: 'operation-audit-replay' });
  run(ws, op);
  run(ws, op);
  assert.equal(ws.inspect().audit_event_count, 1);
});
