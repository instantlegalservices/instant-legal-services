'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  parseJsonNoDuplicateKeys, canonicalize, canonicalTaskDigest, verifyApprovalEnvelope,
  createSyntheticApprovalLedger
} = require('./trusted-input-adapter.cjs');

function fixture() {
  const pair = crypto.generateKeyPairSync('ed25519');
  const task = {
    task_id: 'ils-aes-test-task-0001',
    source_revision: 'a'.repeat(40),
    environment: 'synthetic',
    operations: ['read', 'analyze'],
    scope: ['docs/architecture/ils-aes']
  };
  const taskSha256 = canonicalTaskDigest(task);
  const envelope = {
    approval_id: 'approval-test-001',
    schema_version: '1.0.0',
    key_id: 'ephemeral-test-key',
    algorithm: 'Ed25519',
    approver_principal_id: 'synthetic-human-approver-01',
    approver_role: 'security_reviewer',
    task_id: task.task_id,
    task_sha256: taskSha256,
    source_revision: task.source_revision,
    environment: task.environment,
    operations: [...task.operations],
    resource_scope: 'docs/architecture/ils-aes',
    decision: 'APPROVE',
    issued_at: '2026-12-22T10:00:00Z',
    expires_at: '2026-12-22T10:10:00Z',
    nonce: 'one-time-test-nonce-001'
  };
  envelope.signature = crypto.sign(null, Buffer.from(canonicalize(envelope)), pair.privateKey).toString('base64url');
  const context = {
    taskId: task.task_id,
    taskSha256,
    sourceRevision: task.source_revision,
    environment: task.environment,
    operations: [...task.operations],
    resourceScope: 'docs/architecture/ils-aes',
    now: '2026-12-22T10:05:00Z',
    approverAuthorizations: [{ principalId: envelope.approver_principal_id, roles: ['security_reviewer'] }]
  };
  const keyRegistry = {
    'ephemeral-test-key': {
      algorithm: 'Ed25519',
      purpose: 'ils-aes-human-approval',
      status: 'active',
      not_before: '2026-12-22T09:00:00Z',
      expires_at: '2026-12-23T09:00:00Z',
      publicKeyPem: pair.publicKey.export({ type: 'spki', format: 'pem' })
    }
  };
  return { task, envelope, context, keyRegistry, pair };
}

test('duplicate object keys are rejected before JSON parsing', () => {
  assert.throws(() => parseJsonNoDuplicateKeys('{"task_id":"a","task_id":"b"}'), /DUPLICATE_JSON_KEY/);
});
test('nested duplicate object keys are rejected', () => {
  assert.throws(() => parseJsonNoDuplicateKeys('{"outer":{"x":1,"x":2}}'), /DUPLICATE_JSON_KEY/);
});
test('valid JSON is parsed and canonicalized deterministically', () => {
  const value = parseJsonNoDuplicateKeys(' { "z": 1, "a": [true, null, "ok"] } ');
  assert.equal(canonicalize(value), '{"a":[true,null,"ok"],"z":1}');
});
test('trailing content and malformed JSON are rejected', () => {
  assert.throws(() => parseJsonNoDuplicateKeys('{"x":1} false'));
  assert.throws(() => parseJsonNoDuplicateKeys('{"x":'));
});
test('lone surrogate escapes are rejected', () => {
  assert.throws(() => parseJsonNoDuplicateKeys('"\\ud800"'), /INVALID_UNICODE/);
});
test('canonical task digest is stable and changes with task content', () => {
  const task = { b: 2, a: 1 };
  assert.equal(canonicalTaskDigest(task), canonicalTaskDigest({ a: 1, b: 2 }));
  assert.notEqual(canonicalTaskDigest(task), canonicalTaskDigest({ a: 1, b: 3 }));
});
test('valid ephemeral Ed25519 approval signature verifies for exact synthetic scope', () => {
  const f = fixture();
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, true);
  assert.equal(result.verification, 'signature_and_static_scope_only');
});
test('tampered signed approval is rejected', () => {
  const f = fixture();
  f.envelope.resource_scope = 'supabase';
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_SCOPE_MISMATCH');
});
test('signature bytes altered after signing are rejected', () => {
  const f = fixture();
  f.envelope.approver_role = 'admin';
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
});
test('unknown or wrong-purpose signing key is rejected', () => {
  const f = fixture();
  f.keyRegistry['ephemeral-test-key'].purpose = 'other-purpose';
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_KEY_UNTRUSTED');
});
test('task digest mismatch is rejected', () => {
  const f = fixture();
  f.context.taskSha256 = '0'.repeat(64);
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_SCOPE_MISMATCH');
});
test('operation expansion is rejected', () => {
  const f = fixture();
  f.context.operations.push('update_file');
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_SCOPE_MISMATCH');
});
test('expired approval is rejected', () => {
  const f = fixture();
  f.context.now = '2026-12-22T10:10:00Z';
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_TIME_INVALID');
});
test('Production approval is always rejected by autonomous adapter', () => {
  const f = fixture();
  f.context.environment = 'production';
  f.envelope.environment = 'production';
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'PRODUCTION_AUTONOMOUS_APPROVAL_FORBIDDEN');
});
test('malformed signature encoding is rejected', () => {
  const f = fixture();
  f.envelope.signature = '***';
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
});

test('unresolved or unauthorized approver role is rejected', () => {
  const f = fixture();
  f.context.approverAuthorizations = [];
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVER_NOT_AUTHORIZED');
});

test('synthetic ledger consumes an approval once and checks exact bound use', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  assert.equal(ledger.checkUse(verified, f.context).allowed, true);
  assert.equal(ledger.consume(verified, f.context.now).reason, 'APPROVAL_REPLAY');
});
test('concurrent replay attempts allow exactly one process-local consume', async () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  const results = await Promise.all(Array.from({ length: 32 }, () => Promise.resolve().then(() => ledger.consume(verified, f.context.now))));
  assert.equal(results.filter(x => x.accepted).length, 1);
  assert.equal(results.filter(x => x.reason === 'APPROVAL_REPLAY').length, 31);
});
test('nonce reuse across different signed approval ids is rejected', () => {
  const f = fixture();
  const ledger = createSyntheticApprovalLedger();
  const first = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const secondEnvelope = { ...f.envelope, approval_id: 'approval-test-002' };
  secondEnvelope.signature = crypto.sign(null, Buffer.from(canonicalize(
    Object.fromEntries(Object.entries(secondEnvelope).filter(([key]) => key !== 'signature'))
  )), f.pair.privateKey).toString('base64url');
  const second = verifyApprovalEnvelope(secondEnvelope, f.context, f.keyRegistry);
  assert.equal(first.verified, true);
  assert.equal(second.verified, true);
  assert.equal(ledger.consume(first, f.context.now).accepted, true);
  assert.equal(ledger.consume(second, f.context.now).reason, 'APPROVAL_REPLAY');
});
test('revocation blocks consumption and later use', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  ledger.revoke(verified.approvalId);
  assert.equal(ledger.consume(verified, f.context.now).reason, 'APPROVAL_REVOKED');
});
test('revocation after consumption blocks subsequent use', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  ledger.revoke(verified.approvalId);
  assert.equal(ledger.checkUse(verified, f.context).reason, 'APPROVAL_REVOKED');
});
test('expired approval cannot be consumed or used', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, '2026-12-22T10:10:00Z').reason, 'APPROVAL_EXPIRED');
});
test('use-time task or operation drift is rejected after consumption', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  const drifted = { ...f.context, operations: ['read', 'update_file'] };
  assert.equal(ledger.checkUse(verified, drifted).reason, 'APPROVAL_SCOPE_MISMATCH');
});
test('unverified caller object cannot be consumed', () => {
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume({ verified: true, approvalId: 'x', nonce: 'n' }, '2026-12-22T10:05:00Z').reason, 'LEDGER_INPUT_INVALID');
});

test('copying public fields from a verified attestation does not forge provenance', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const forgedCopy = { ...verified };
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(forgedCopy, f.context.now).reason, 'LEDGER_INPUT_INVALID');
});
test('empty approval identity, role, id or nonce is rejected', () => {
  for (const field of ['approval_id', 'approver_principal_id', 'approver_role', 'nonce']) {
    const f = fixture();
    f.envelope[field] = '';
    const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
    assert.equal(result.verified, false, field);
    assert.equal(result.reason, 'APPROVAL_FORMAT_INVALID', field);
  }
});

test('signing-key revocation blocks consumption of a valid approval', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  ledger.revokeKey(verified.keyId);
  assert.equal(ledger.consume(verified, f.context.now).reason, 'APPROVAL_REVOKED');
});
test('signing-key revocation after consumption blocks subsequent use', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  ledger.revokeKey(verified.keyId);
  assert.equal(ledger.checkUse(verified, f.context).reason, 'APPROVAL_REVOKED');
});
test('empty signing-key revocation reference is rejected', () => {
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.revokeKey('').reason, 'REVOCATION_KEY_ID_INVALID');
});
