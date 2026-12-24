'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  parseJsonNoDuplicateKeys, canonicalize, canonicalTaskDigest, policyDigest, verifyPolicyBundle, createSyntheticPolicyVersionLedger, createSyntheticTransactionalPolicyLedger, createSyntheticSharedPolicyLedgerCoordinator, createSyntheticRestartWitness, createSyntheticRestartAwareCoordinator, verifySyntheticPolicyLedgerSnapshot, createSyntheticSignedCheckpoint, verifySyntheticSignedCheckpoint, isVerifiedSyntheticCheckpoint, verifyApprovalEnvelope,
  createSyntheticApprovalLedger, createSyntheticTransactionalApprovalAuthority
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
    maxApprovalTtlMs: 15 * 60 * 1000,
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
test('duplicate-key JSON parser enforces aggregate node limit', () => {
  const source = '[' + Array(100000).fill('0').join(',') + ']';
  assert.throws(() => parseJsonNoDuplicateKeys(source), /JSON_NODE_LIMIT_EXCEEDED/);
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

test('canonicalization rejects accessor properties without invoking getters', () => {
  let getterCalled = false;
  const value = {};
  Object.defineProperty(value, 'secret', { enumerable: true, get() { getterCalled = true; return 'x'; } });
  assert.throws(() => canonicalize(value), /NON_JSON_OBJECT_PROPERTY/);
  assert.equal(getterCalled, false);
});
test('canonicalization rejects cyclic objects and arrays', () => {
  const object = {}; object.self = object;
  const array = []; array.push(array);
  assert.throws(() => canonicalize(object), /CYCLIC_JSON_VALUE/);
  assert.throws(() => canonicalize(array), /CYCLIC_JSON_VALUE/);
});
test('canonicalization rejects sparse arrays and custom array properties', () => {
  const sparse = []; sparse.length = 2; sparse[1] = 'x';
  const custom = ['x']; custom.extra = true;
  assert.throws(() => canonicalize(sparse), /INVALID_JSON_ARRAY/);
  assert.throws(() => canonicalize(custom), /NON_JSON_ARRAY_PROPERTY/);
});
test('canonicalization rejects symbols and non-plain object instances', () => {
  const symbolKeyed = { a: 1 }; symbolKeyed[Symbol('hidden')] = 2;
  assert.throws(() => canonicalize(symbolKeyed), /NON_JSON_OBJECT_PROPERTY/);
  assert.throws(() => canonicalize(new Date('2026-12-23T00:00:00Z')), /NON_PLAIN_JSON_OBJECT/);
  assert.throws(() => canonicalize(new Map()), /NON_PLAIN_JSON_OBJECT/);
});
test('canonicalization rejects non-finite numbers and invalid Unicode', () => {
  assert.throws(() => canonicalize(NaN), /NON_FINITE_NUMBER/);
  assert.throws(() => canonicalize(Infinity), /NON_FINITE_NUMBER/);
  assert.throws(() => canonicalize('\ud800'), /INVALID_UNICODE/);
});
test('canonicalization normalizes negative zero and preserves finite number semantics', () => {
  assert.equal(canonicalize(-0), '0');
  assert.equal(canonicalize(1e+21), '1e+21');
  assert.equal(canonicalize(1e-7), '1e-7');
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

test('missing approval signing key returns stable untrusted-key reason', () => {
  const f = fixture();
  const result = verifyApprovalEnvelope(f.envelope, f.context, {});
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_KEY_UNTRUSTED');
});

test('approval key registry does not resolve inherited properties', () => {
  const f = fixture();
  const registry = Object.create({
    'ephemeral-test-key': f.keyRegistry['ephemeral-test-key']
  });
  const result = verifyApprovalEnvelope(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_KEY_UNTRUSTED');
});

test('approval verifier rejects Proxy key registry without invoking traps', () => {
  const f = fixture();
  let trapCalled = false;
  const registry = new Proxy(f.keyRegistry, {
    getOwnPropertyDescriptor() { trapCalled = true; throw new Error('trap must not run'); },
    ownKeys() { trapCalled = true; throw new Error('trap must not run'); }
  });
  const result = verifyApprovalEnvelope(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_INPUT_INVALID');
  assert.equal(trapCalled, false);
});

test('approval verifier rejects Proxy key records without invoking traps', () => {
  const f = fixture();
  let trapCalled = false;
  const registry = {
    'ephemeral-test-key': new Proxy(f.keyRegistry['ephemeral-test-key'], {
      getOwnPropertyDescriptor() { trapCalled = true; throw new Error('trap must not run'); }
    })
  };
  const result = verifyApprovalEnvelope(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_KEY_UNTRUSTED');
  assert.equal(trapCalled, false);
});

test('approval key registry rejects accessor properties without invoking getters', () => {
  const f = fixture();
  let getterCalled = false;
  const registry = {};
  Object.defineProperty(registry, 'ephemeral-test-key', {
    enumerable: true,
    get() {
      getterCalled = true;
      return f.keyRegistry['ephemeral-test-key'];
    }
  });
  const result = verifyApprovalEnvelope(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_KEY_UNTRUSTED');
  assert.equal(getterCalled, false);
});

test('approval key metadata rejects accessor properties without invoking getters', () => {
  const f = fixture();
  let getterCalled = false;
  const key = { ...f.keyRegistry['ephemeral-test-key'] };
  delete key.status;
  Object.defineProperty(key, 'status', { get() { getterCalled = true; return 'active'; } });
  const result = verifyApprovalEnvelope(f.envelope, f.context, { 'ephemeral-test-key': key });
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_KEY_UNTRUSTED');
  assert.equal(getterCalled, false);
});

test('approval envelope accessors are rejected before any getter executes', () => {
  const f = fixture();
  let getterCalled = false;
  const envelope = { ...f.envelope };
  delete envelope.approver_role;
  Object.defineProperty(envelope, 'approver_role', {
    enumerable: true, get() { getterCalled = true; return 'security_reviewer'; }
  });
  const result = verifyApprovalEnvelope(envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(getterCalled, false);
});
test('approval context accessors are rejected before authorization evaluation', () => {
  const f = fixture();
  let getterCalled = false;
  const context = { ...f.context };
  delete context.resourceScope;
  Object.defineProperty(context, 'resourceScope', {
    enumerable: true, get() { getterCalled = true; return 'docs/architecture/ils-aes'; }
  });
  const result = verifyApprovalEnvelope(f.envelope, context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(getterCalled, false);
});
test('verified approval attestation is detached from later caller mutation', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(verified.verified, true);
  f.envelope.approval_id = 'mutated-after-verification';
  f.envelope.operations.push('write');
  f.context.taskId = 'mutated-task';
  assert.equal(verified.approvalId, 'approval-test-001');
  assert.deepEqual(verified.operations, ['read', 'analyze']);
  assert.equal(verified.taskId, f.task.task_id);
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
test('approval verifier rejects non-canonical timestamps in envelope, context and key metadata', () => {
  const cases = [
    f => { f.context.now = '2026-12-22T10:05:00+00:00'; },
    f => { f.envelope.issued_at = '2026-12-22T10:00:00+00:00'; },
    f => { f.keyRegistry['ephemeral-test-key'].not_before = '2026-12-22T09:00:00+00:00'; }
  ];
  for (const mutate of cases) {
    const f = fixture();
    mutate(f);
    const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
    assert.equal(result.verified, false);
    assert.ok(['APPROVAL_TIME_INVALID', 'APPROVAL_KEY_UNTRUSTED'].includes(result.reason));
  }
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
test('approval envelope v1 rejects issuer and assurance fields not defined by its schema', () => {
  for (const field of ['issuer_id', 'approval_channel', 'authentication_assurance_ref']) {
    const f = fixture();
    f.envelope[field] = 'untrusted-caller-value';
    const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
    assert.equal(result.verified, false);
    assert.equal(result.reason, 'APPROVAL_FORMAT_INVALID');
  }
});

test('approval envelope v1 rejects unknown extension fields', () => {
  const f = fixture();
  f.envelope.extensions = { issuer: 'claimed-issuer' };
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_FORMAT_INVALID');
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

test('approval authorization rejects duplicate principal records', () => {
  const f = fixture();
  f.context.approverAuthorizations.push({
    principalId: f.envelope.approver_principal_id,
    roles: ['security_reviewer']
  });
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVER_NOT_AUTHORIZED');
});

test('approval authorization rejects malformed records even when another record matches', () => {
  const f = fixture();
  f.context.approverAuthorizations.push({ principalId: '', roles: ['security_reviewer'] });
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVER_NOT_AUTHORIZED');
});

test('approval authorization rejects unknown authorization-record fields', () => {
  const f = fixture();
  f.context.approverAuthorizations[0].authoritySource = 'unverified-extension';
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVER_NOT_AUTHORIZED');
});

test('approval authorization rejects non-canonical principal and role whitespace', () => {
  const mutations = [
    f => { f.envelope.approver_principal_id = ' ' + f.envelope.approver_principal_id; },
    f => { f.envelope.approver_role = f.envelope.approver_role + ' '; },
    f => { f.context.approverAuthorizations[0].principalId += ' '; },
    f => { f.context.approverAuthorizations[0].roles[0] = ' security_reviewer'; }
  ];
  for (const mutate of mutations) {
    const f = fixture();
    mutate(f);
    const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
    assert.equal(result.verified, false);
    assert.ok(['APPROVAL_FORMAT_INVALID', 'APPROVER_NOT_AUTHORIZED'].includes(result.reason));
  }
});

test('approval authorization rejects duplicate and empty roles', () => {
  for (const roles of [['security_reviewer', 'security_reviewer'], ['']]) {
    const f = fixture();
    f.context.approverAuthorizations[0].roles = roles;
    const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
    assert.equal(result.verified, false);
    assert.equal(result.reason, 'APPROVER_NOT_AUTHORIZED');
  }
});

test('approval verification fails closed when maximum TTL policy is missing', () => {
  const f = fixture();
  delete f.context.maxApprovalTtlMs;
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_TTL_POLICY_INVALID');
});

test('approval exceeding the maximum TTL is rejected even with a valid signature', () => {
  const f = fixture();
  f.envelope.expires_at = '2026-12-22T10:30:00Z';
  const unsigned = Object.fromEntries(Object.entries(f.envelope).filter(([key]) => key !== 'signature'));
  f.envelope.signature = crypto.sign(null, Buffer.from(canonicalize(unsigned)), f.pair.privateKey).toString('base64url');
  const result = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_TTL_EXCEEDED');
});

test('public checkUse rejects accessor context without invoking getters', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  let getterCalled = false;
  const context = { ...f.context };
  Object.defineProperty(context, 'now', {
    enumerable: true,
    get() { getterCalled = true; return f.context.now; }
  });
  const result = ledger.checkUse(verified, context);
  assert.equal(result.allowed, false);
  assert.equal(result.reason, 'LEDGER_INPUT_INVALID');
  assert.equal(getterCalled, false);
});

test('public checkUse rejects Proxy context without invoking traps', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  let trapCalled = false;
  const context = new Proxy(f.context, {
    ownKeys() { trapCalled = true; throw new Error('trap must not run'); }
  });
  const result = ledger.checkUse(verified, context);
  assert.equal(result.allowed, false);
  assert.equal(result.reason, 'LEDGER_INPUT_INVALID');
  assert.equal(trapCalled, false);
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
test('approval ledger rejects non-canonical UTC timestamps at consume and use boundaries', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, '2026-12-22T10:05:00+00:00').reason, 'LEDGER_INPUT_INVALID');
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  const result = ledger.checkUse(verified, { ...f.context, now: '2026-12-22T10:06:00+00:00' });
  assert.equal(result.allowed, false);
  assert.equal(result.reason, 'LEDGER_INPUT_INVALID');
});

test('approval and key revocation reject non-canonical identifiers', () => {
  const ledger = createSyntheticApprovalLedger();
  assert.deepEqual(ledger.revoke(' approval-test-001 '), {
    revoked: false, reason: 'REVOCATION_ID_INVALID'
  });
  assert.deepEqual(ledger.revokeKey(' ephemeral-test-key '), {
    revoked: false, reason: 'REVOCATION_KEY_ID_INVALID'
  });
});

function transactionalApprovalFixture(faults = {}) {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  assert.equal(verified.verified, true);
  const digest = canonicalTaskDigest({
    approvalId: verified.approvalId, keyId: verified.keyId, nonce: verified.nonce,
    approverPrincipalId: verified.approverPrincipalId, approverRole: verified.approverRole,
    taskId: verified.taskId, taskSha256: verified.taskSha256,
    sourceRevision: verified.sourceRevision, environment: verified.environment,
    operations: [...verified.operations].sort(), resourceScope: verified.resourceScope,
    expiresAt: verified.expiresAt
  });
  const authority = createSyntheticTransactionalApprovalAuthority({
    initialState: {
      generation: 0,
      approvals: [{ approvalId: verified.approvalId, keyId: verified.keyId,
        nonce: verified.nonce, digest, status: 'ACTIVE' }],
      keys: [{ keyId: verified.keyId, status: 'ACTIVE' }]
    },
    faults
  });
  return { ...f, verified, authority };
}

test('transactional authority serializes consume before revocation; later commit is blocked', async () => {
  const f = transactionalApprovalFixture();
  const consumed = await f.authority.consume(f.verified, 'consume-before-revoke');
  assert.equal(consumed.accepted, true);
  const revoked = await f.authority.revokeApproval(f.verified.approvalId, 'event-approval-1');
  assert.equal(revoked.accepted, true);
  const committed = await f.authority.commitUse(f.verified, 'op-after-revoke', { operation: 'analyze', resource: 'docs/architecture/ils-aes/x' });
  assert.equal(committed.reason, 'APPROVAL_REVOKED_OR_NOT_CONSUMED');
  const snapshot = await f.authority.snapshot();
  assert.equal(snapshot.generation, 1);
  assert.equal(snapshot.operations.length, 0);
});

test('transactional authority serializes revocation before consume; approval is rejected', async () => {
  const f = transactionalApprovalFixture();
  const [revoked, consumed] = await Promise.all([
    f.authority.revokeApproval(f.verified.approvalId, 'event-approval-2'),
    f.authority.consume(f.verified, 'consume-after-revoke')
  ]);
  assert.equal(revoked.accepted, true);
  assert.equal(consumed.reason, 'APPROVAL_REVOKED_OR_UNTRUSTED');
  assert.equal((await f.authority.snapshot()).generation, 1);
});

test('transactional authority reconciles lost consume response by same idempotency key', async () => {
  const f = transactionalApprovalFixture();
  f.authority.setFault('loseConsumeResponseAfterCommit', true);
  const first = await f.authority.consume(f.verified, 'same-consume-id');
  const retry = await f.authority.consume(f.verified, 'same-consume-id');
  assert.equal(first.reason, 'APPROVAL_CONSUME_OUTCOME_UNKNOWN');
  assert.equal(retry.accepted, true);
  assert.equal(retry.idempotent, true);
  assert.equal((await f.authority.snapshot()).consumedNonces.length, 1);
});

test('transactional authority rejects consume idempotency key reuse for another approval', async () => {
  const f = transactionalApprovalFixture();
  assert.equal((await f.authority.consume(f.verified, 'reused-consume-id')).accepted, true);
  const secondEnvelope = { ...f.envelope, approval_id: 'approval-test-002', nonce: 'nonce-test-002' };
  secondEnvelope.signature = crypto.sign(null, Buffer.from(canonicalize(
    Object.fromEntries(Object.entries(secondEnvelope).filter(([key]) => key !== 'signature'))
  )), f.pair.privateKey).toString('base64url');
  const second = verifyApprovalEnvelope(secondEnvelope, f.context, f.keyRegistry);
  assert.equal(second.verified, true);
  assert.equal((await f.authority.consume(second, 'reused-consume-id')).reason,
    'APPROVAL_CONSUME_IDEMPOTENCY_CONFLICT');
});

test('transactional authority permits exactly one concurrent nonce consumption', async () => {
  const f = transactionalApprovalFixture();
  const results = await Promise.all(Array.from({ length: 24 }, (_, i) =>
    f.authority.consume(f.verified, 'consume-race-' + i)));
  assert.equal(results.filter(x => x.accepted).length, 1);
  assert.equal(results.filter(x => x.reason === 'APPROVAL_REPLAY').length, 23);
  assert.deepEqual((await f.authority.snapshot()).consumedNonces, [f.verified.nonce]);
});

test('transactional authority orders key revocation before gated commit', async () => {
  const f = transactionalApprovalFixture();
  assert.equal((await f.authority.consume(f.verified, 'consume-key-race')).accepted, true);
  const [revoked, committed] = await Promise.all([
    f.authority.revokeKey(f.verified.keyId, 'event-key-1'),
    f.authority.commitUse(f.verified, 'operation-key-revoked', { operation: 'analyze', resource: 'docs/architecture/ils-aes/x' })
  ]);
  assert.equal(revoked.accepted, true);
  assert.equal(committed.reason, 'APPROVAL_REVOKED_OR_NOT_CONSUMED');
  assert.equal((await f.authority.snapshot()).operations.length, 0);
});

test('transactional authority preserves a commit ordered before later key revocation', async () => {
  const f = transactionalApprovalFixture();
  assert.equal((await f.authority.consume(f.verified, 'consume-commit-first')).accepted, true);
  const committed = await f.authority.commitUse(f.verified, 'operation-before-revoke', { operation: 'analyze', resource: 'docs/architecture/ils-aes/x' });
  const revoked = await f.authority.revokeKey(f.verified.keyId, 'event-key-2');
  const later = await f.authority.commitUse(f.verified, 'operation-after-revoke', { operation: 'analyze', resource: 'docs/architecture/ils-aes/y' });
  assert.equal(committed.committed, true);
  assert.equal(revoked.generation, 1);
  assert.equal(later.reason, 'APPROVAL_REVOKED_OR_NOT_CONSUMED');
  assert.equal((await f.authority.snapshot()).operations.length, 1);
});

test('transactional authority rejects revocation event ID reuse with changed target', async () => {
  const f = transactionalApprovalFixture();
  assert.equal((await f.authority.revokeApproval(f.verified.approvalId, 'same-event')).accepted, true);
  const conflict = await f.authority.revokeKey(f.verified.keyId, 'same-event');
  assert.equal(conflict.reason, 'APPROVAL_REVOCATION_EVENT_CONFLICT');
  assert.equal((await f.authority.snapshot()).generation, 1);
});

test('transactional authority fails closed during outage and audit failure', async () => {
  const f = transactionalApprovalFixture();
  f.authority.setFault('authorityUnavailable', true);
  assert.equal((await f.authority.consume(f.verified, 'authority-down')).reason, 'APPROVAL_AUTHORITY_UNAVAILABLE');
  f.authority.setFault('authorityUnavailable', false);
  f.authority.setFault('auditUnavailable', true);
  assert.equal((await f.authority.revokeApproval(f.verified.approvalId, 'audit-down')).reason,
    'APPROVAL_AUTHORITY_AUDIT_UNAVAILABLE');
  assert.equal((await f.authority.snapshot()).generation, 0);
});

test('transactional authority reconciles lost commit response by immutable operation ID', async () => {
  const f = transactionalApprovalFixture();
  assert.equal((await f.authority.consume(f.verified, 'consume-lost-response')).accepted, true);
  f.authority.setFault('loseResponseAfterCommit', true);
  const first = await f.authority.commitUse(f.verified, 'same-operation-id', { operation: 'analyze', resource: 'docs/architecture/ils-aes/x' });
  const retry = await f.authority.commitUse(f.verified, 'same-operation-id', { operation: 'analyze', resource: 'docs/architecture/ils-aes/x' });
  assert.equal(first.reason, 'APPROVAL_OPERATION_OUTCOME_UNKNOWN');
  assert.equal(retry.committed, true);
  assert.equal(retry.idempotent, true);
  assert.equal((await f.authority.snapshot()).operations.length, 1);
});

test('transactional authority rejects an operation outside approved operation scope', async () => {
  const f = transactionalApprovalFixture();
  assert.equal((await f.authority.consume(f.verified, 'scope-consume')).accepted, true);
  const result = await f.authority.commitUse(f.verified, 'scope-operation',
    { operation: 'deploy', resource: 'docs/architecture/ils-aes/release' });
  assert.equal(result.reason, 'APPROVAL_OPERATION_OUT_OF_SCOPE');
  assert.equal((await f.authority.snapshot()).operations.length, 0);
});

test('transactional authority rejects encoded, backslash and ambiguous resource paths', async () => {
  const f = transactionalApprovalFixture();
  assert.equal((await f.authority.consume(f.verified, 'ambiguous-path-consume')).accepted, true);
  const candidates = [
    'docs/architecture/ils-aes/%2e%2e/production',
    'docs/architecture/ils-aes\\\\production',
    'docs/architecture/ils-aes//production',
    'docs/architecture/ils-aes/./production'
  ];
  for (const [index, resource] of candidates.entries()) {
    const result = await f.authority.commitUse(f.verified, 'ambiguous-path-' + index,
      { operation: 'analyze', resource });
    assert.equal(result.reason, 'APPROVAL_OPERATION_OUT_OF_SCOPE');
  }
  assert.equal((await f.authority.snapshot()).operations.length, 0);
});

test('transactional authority rejects resource path traversal outside approval scope', async () => {
  const f = transactionalApprovalFixture();
  assert.equal((await f.authority.consume(f.verified, 'path-consume')).accepted, true);
  const result = await f.authority.commitUse(f.verified, 'path-operation',
    { operation: 'analyze', resource: 'docs/architecture/ils-aes/../../production' });
  assert.equal(result.reason, 'APPROVAL_OPERATION_OUT_OF_SCOPE');
  assert.equal((await f.authority.snapshot()).operations.length, 0);
});

test('separate synthetic ledger instances do not share approval replay state', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const firstLedger = createSyntheticApprovalLedger();
  const secondLedger = createSyntheticApprovalLedger();
  assert.equal(firstLedger.consume(verified, f.context.now).accepted, true);
  assert.equal(secondLedger.consume(verified, f.context.now).accepted, true);
});

test('revocation in one synthetic ledger does not propagate to another instance', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const firstLedger = createSyntheticApprovalLedger();
  const secondLedger = createSyntheticApprovalLedger();
  firstLedger.revokeKey(verified.keyId);
  assert.equal(firstLedger.consume(verified, f.context.now).reason, 'APPROVAL_REVOKED');
  assert.equal(secondLedger.consume(verified, f.context.now).accepted, true);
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
test('operation commit rechecks revocation at the side-effect boundary', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  ledger.revoke(verified.approvalId);
  const result = ledger.commitUse(verified, f.context, 'revoked-before-commit', { type: 'write', resource: 'revoked' });
  assert.equal(result.reason, 'APPROVAL_REVOKED');
  assert.equal(ledger.operationSnapshot().length, 0);
});

test('revocation ordered after commit preserves only the already committed journal entry', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  const committed = ledger.commitUse(verified, f.context, 'commit-before-revoke', { type: 'write', resource: 'first' });
  assert.equal(committed.committed, true);
  ledger.revoke(verified.approvalId);
  const later = ledger.commitUse(verified, f.context, 'later-operation', { type: 'write', resource: 'later' });
  assert.equal(later.reason, 'APPROVAL_REVOKED');
  const snapshot = ledger.operationSnapshot();
  assert.equal(snapshot.length, 1);
  assert.equal(snapshot[0].status, 'committed');
});

test('duplicate operation requests with the same key and digest create exactly one journal entry', async () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  const results = await Promise.all(Array.from({ length: 32 }, () =>
    Promise.resolve().then(() => ledger.commitUse(
      verified, f.context, 'duplicate-operation', { type: 'write', resource: 'same' }
    ))
  ));
  assert.equal(ledger.operationSnapshot().length, 1);
  assert.equal(results.filter(x => x.committed).length, 32);
  assert.equal(results.filter(x => x.idempotent === false).length, 1);
  assert.equal(results.filter(x => x.idempotent === true).length, 31);
});

test('commit boundary rejects approval scope drift before journaling an operation', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  const drifted = { ...f.context, operations: ['read', 'update_file'] };
  const result = ledger.commitUse(verified, drifted, 'scope-drift-operation', { type: 'write', resource: 'out-of-scope' });
  assert.equal(result.reason, 'APPROVAL_SCOPE_MISMATCH');
  assert.equal(ledger.operationSnapshot().length, 0);
});

test('operation idempotency key cannot be reused for a different operation digest', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  assert.equal(ledger.commitUse(verified, f.context, 'digest-bound-key', { type: 'write', resource: 'one' }).committed, true);
  const conflict = ledger.commitUse(verified, f.context, 'digest-bound-key', { type: 'write', resource: 'two' });
  assert.equal(conflict.reason, 'OPERATION_IDEMPOTENCY_CONFLICT');
  assert.equal(ledger.operationSnapshot().length, 1);
});

test('key revocation before commit prevents an operation journal entry', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  ledger.revokeKey(verified.keyId);
  const result = ledger.commitUse(verified, f.context, 'revoked-key-operation', { type: 'write', resource: 'key-revoked' });
  assert.equal(result.reason, 'APPROVAL_REVOKED');
  assert.equal(ledger.operationSnapshot().length, 0);
});

test('idempotency binds stable approval scope but excludes changing trusted time', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  const descriptor = { type: 'write', resource: 'bound-context' };
  assert.equal(ledger.commitUse(verified, f.context, 'context-bound-key', descriptor).committed, true);
  const laterTime = { ...f.context, now: '2026-12-22T10:06:00Z' };
  const retry = ledger.commitUse(verified, laterTime, 'context-bound-key', descriptor);
  assert.equal(retry.committed, true);
  assert.equal(retry.idempotent, true);
  const reorderedContext = { ...f.context, operations: [...f.context.operations].reverse() };
  const reorderedRetry = ledger.commitUse(verified, reorderedContext, 'context-bound-key', descriptor);
  assert.equal(reorderedRetry.committed, true);
  assert.equal(reorderedRetry.idempotent, true);
  const changedContext = { ...f.context, taskId: 'different-task' };
  const conflict = ledger.commitUse(verified, changedContext, 'context-bound-key', descriptor);
  assert.equal(conflict.reason, 'OPERATION_IDEMPOTENCY_CONFLICT');
  const changedPolicy = { ...f.context, policyDigest: 'f'.repeat(64), policyVersion: 'v2' };
  assert.equal(
    ledger.commitUse(verified, changedPolicy, 'context-bound-key', descriptor).reason,
    'OPERATION_IDEMPOTENCY_CONFLICT'
  );
  const changedFence = { ...f.context, leaseId: 'replacement-lease', fencingEpoch: 2 };
  assert.equal(
    ledger.commitUse(verified, changedFence, 'context-bound-key', descriptor).reason,
    'OPERATION_IDEMPOTENCY_CONFLICT'
  );
  assert.equal(ledger.operationSnapshot().length, 1);
});

test('approval verifier rejects signing-key metadata with unknown fields', () => {
  const f = fixture();
  const key = f.keyRegistry['ephemeral-test-key'];
  const registry = { ...f.keyRegistry, 'ephemeral-test-key': { ...key, unexpected: true } };
  const result = verifyApprovalEnvelope(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'APPROVAL_KEY_UNTRUSTED');
});

test('canonicalization rejects revoked Proxy values', () => {
  const { canonicalize } = require('./trusted-input-adapter.cjs');
  const revocable = Proxy.revocable({ value: 1 }, {});
  revocable.revoke();
  assert.throws(() => canonicalize(revocable.proxy), /PROXY_JSON_VALUE/);
});

test('canonicalization enforces total string-byte and collection limits', () => {
  const { canonicalize } = require('./trusted-input-adapter.cjs');
  assert.throws(() => canonicalize({ payload: 'x'.repeat(4 * 1024 * 1024 + 1) }), /JSON_SIZE_LIMIT_EXCEEDED/);
  assert.throws(() => canonicalize(new Array(100001).fill(0)), /JSON_COLLECTION_LIMIT_EXCEEDED/);
});

test('canonicalization byte limit counts JSON escaping expansion', () => {
  const { canonicalize } = require('./trusted-input-adapter.cjs');
  const escapedExpansion = '\\u0000'.repeat(700000);
  assert.throws(() => canonicalize({ payload: escapedExpansion }), /JSON_SIZE_LIMIT_EXCEEDED/);
});

test('canonicalization shares aggregate resource budget through object recursion', () => {
  const { canonicalize } = require('./trusted-input-adapter.cjs');
  const nestedObjects = Object.fromEntries(
    Array.from({ length: 50001 }, (_, index) => ['k' + index, [null]])
  );
  assert.throws(() => canonicalize(nestedObjects), /JSON_NODE_LIMIT_EXCEEDED/);
  const nestedEscapes = Object.fromEntries(
    Array.from({ length: 5 }, (_, index) => ['k' + index, '\\u0000'.repeat(150000)])
  );
  assert.throws(() => canonicalize(nestedEscapes), /JSON_SIZE_LIMIT_EXCEEDED/);
});

test('canonicalization treats prototype-sensitive keys as inert own data', () => {
  const { canonicalize, parseJsonNoDuplicateKeys } = require('./trusted-input-adapter.cjs');
  const input = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
  const encoded = canonicalize(input);
  const parsed = parseJsonNoDuplicateKeys(encoded);
  assert.equal(Object.prototype.polluted, undefined);
  assert.equal(Object.hasOwn(parsed, '__proto__'), true);
  assert.equal(Object.hasOwn(parsed, 'constructor'), true);
  assert.equal(Object.prototype.polluted, undefined);
});

test('canonicalization enforces aggregate node limit across nested values', () => {
  const { canonicalize } = require('./trusted-input-adapter.cjs');
  const value = new Array(50001).fill(null).map(() => [null]);
  assert.throws(() => canonicalize(value), /JSON_NODE_LIMIT_EXCEEDED/);
});

test('canonicalization rejects Proxy values before invoking traps', () => {
  const { canonicalize } = require('./trusted-input-adapter.cjs');
  let trapCalled = false;
  const proxy = new Proxy({ safe: true }, {
    ownKeys() { trapCalled = true; throw new Error('trap must not run'); },
    getPrototypeOf() { trapCalled = true; throw new Error('trap must not run'); },
    getOwnPropertyDescriptor() { trapCalled = true; throw new Error('trap must not run'); }
  });
  assert.throws(() => canonicalize(proxy), /PROXY_JSON_VALUE/);
  assert.equal(trapCalled, false);
});

test('operation context rejects nested Proxy values before invoking traps', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  let trapCalled = false;
  const context = { ...f.context, authorityScope: new Proxy({ scope: 'x' }, {
    ownKeys() { trapCalled = true; throw new Error('trap must not run'); }
  }) };
  const result = ledger.commitUse(verified, context, 'proxy-context', {
    type: 'write',
    resource: 'must-not-commit'
  });
  assert.equal(result.reason, 'OPERATION_INPUT_INVALID');
  assert.equal(trapCalled, false);
  assert.equal(ledger.operationSnapshot().length, 0);
});

test('operation context accessors are rejected without invoking getters', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  let getterCalled = false;
  const context = { ...f.context };
  Object.defineProperty(context, 'policyDigest', {
    enumerable: true,
    get() { getterCalled = true; return 'f'.repeat(64); }
  });
  const result = ledger.commitUse(verified, context, 'accessor-context', {
    type: 'write',
    resource: 'must-not-commit'
  });
  assert.equal(result.reason, 'OPERATION_INPUT_INVALID');
  assert.equal(getterCalled, false);
  assert.equal(ledger.operationSnapshot().length, 0);
});

test('operation descriptor accessors are rejected without invoking getters', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  let getterCalled = false;
  const descriptor = {};
  Object.defineProperty(descriptor, 'resource', { enumerable: true, get() { getterCalled = true; return 'unsafe'; } });
  const result = ledger.commitUse(verified, f.context, 'accessor-descriptor', descriptor);
  assert.equal(result.reason, 'OPERATION_INPUT_INVALID');
  assert.equal(getterCalled, false);
  assert.equal(ledger.operationSnapshot().length, 0);
});

test('failure before synthetic commit remains unknown and creates no committed operation', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger({ faults: { failBeforeCommit: true } });
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  const descriptor = { type: 'write', resource: 'not-applied' };
  const first = ledger.commitUse(verified, f.context, 'pre-commit-failure', descriptor);
  const retry = ledger.commitUse(verified, f.context, 'pre-commit-failure', descriptor);
  assert.equal(first.reason, 'OPERATION_OUTCOME_UNKNOWN');
  assert.equal(retry.reason, 'OPERATION_OUTCOME_UNKNOWN');
  const snapshot = ledger.operationSnapshot();
  assert.equal(snapshot.length, 1);
  assert.equal(snapshot[0].status, 'unknown');
});

test('response loss after synthetic commit reconciles without a duplicate operation', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger({ faults: { loseResponseAfterCommit: true } });
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  const descriptor = { type: 'write', resource: 'committed-once' };
  const first = ledger.commitUse(verified, f.context, 'lost-response-key', descriptor);
  const retry = ledger.commitUse(verified, f.context, 'lost-response-key', descriptor);
  assert.equal(first.reason, 'OPERATION_OUTCOME_UNKNOWN');
  assert.equal(retry.committed, true);
  assert.equal(retry.idempotent, true);
  const snapshot = ledger.operationSnapshot();
  assert.equal(snapshot.length, 1);
  assert.equal(snapshot[0].status, 'committed');
});

test('operation commit rejects malformed idempotency, descriptor and extra effect callback inputs', () => {
  const f = fixture();
  const verified = verifyApprovalEnvelope(f.envelope, f.context, f.keyRegistry);
  const ledger = createSyntheticApprovalLedger();
  assert.equal(ledger.consume(verified, f.context.now).accepted, true);
  let callbackCalled = false;
  assert.equal(ledger.commitUse(verified, f.context, '', { type: 'write' }).reason, 'OPERATION_INPUT_INVALID');
  assert.equal(ledger.commitUse(verified, f.context, 'bad-descriptor', null).reason, 'OPERATION_INPUT_INVALID');
  const committed = ledger.commitUse(verified, f.context, 'no-callback-api', { type: 'write' }, () => { callbackCalled = true; });
  assert.equal(committed.committed, true);
  assert.equal(callbackCalled, false);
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

function policyFixture() {
  const pair = crypto.generateKeyPairSync('ed25519');
  const policy = {
    policy_id: 'ils-aes-synthetic-policy',
    allowed_operations: ['read', 'analyze'],
    network: 'deny_all',
    environments: ['synthetic']
  };
  const bundle = {
    policy,
    policy_id: 'ils-aes-synthetic-policy',
    policy_version: '1.0.0',
    policy_sequence: 1,
    policy_sha256: policyDigest(policy),
    key_id: 'ephemeral-policy-key-v1',
    algorithm: 'Ed25519',
    issued_at: '2026-12-22T10:00:00Z',
    expires_at: '2026-12-22T11:00:00Z'
  };
  bundle.signature = crypto.sign(null, Buffer.from(canonicalize(bundle)), pair.privateKey).toString('base64url');
  const context = {
    policyId: bundle.policy_id,
    expectedVersion: bundle.policy_version,
    expectedDigest: bundle.policy_sha256,
    now: '2026-12-22T10:30:00Z'
  };
  const keyRegistry = {
    'ephemeral-policy-key-v1': {
      algorithm: 'Ed25519',
      purpose: 'ils-aes-policy-signing',
      status: 'active',
      not_before: '2026-12-22T09:00:00Z',
      expires_at: '2026-12-23T09:00:00Z',
      publicKeyPem: pair.publicKey.export({ type: 'spki', format: 'pem' })
    }
  };
  return { pair, bundle, context, keyRegistry };
}
function signPolicyBundle(bundle, privateKey) {
  const unsigned = Object.fromEntries(Object.entries(bundle).filter(([key]) => key !== 'signature'));
  return {
    ...bundle,
    signature: crypto.sign(null, Buffer.from(canonicalize(unsigned)), privateKey).toString('base64url')
  };
}

test('valid signed policy bundle verifies digest, version and Ed25519 signature', () => {
  const f = policyFixture();
  const result = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  assert.equal(result.verified, true);
  assert.equal(result.verification, 'signature_digest_version_and_static_time_only');
  assert.equal(result.policySha256, f.bundle.policy_sha256);
});
test('policy verifier rejects malformed context and key registry containers', () => {
  const f = policyFixture();
  assert.equal(verifyPolicyBundle(JSON.stringify(f.bundle), [], f.keyRegistry).reason, 'POLICY_INPUT_INVALID');
  assert.equal(verifyPolicyBundle(JSON.stringify(f.bundle), f.context, []).reason, 'POLICY_INPUT_INVALID');
});

test('policy verifier rejects signing-key metadata with unknown fields', () => {
  const f = policyFixture();
  const key = f.keyRegistry['ephemeral-policy-key-v1'];
  const registry = { ...f.keyRegistry, 'ephemeral-policy-key-v1': { ...key, unexpected: true } };
  const result = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'POLICY_KEY_UNTRUSTED');
});

test('policy object tampering without digest update is rejected', () => {
  const f = policyFixture();
  f.bundle.policy.network = 'allow_all';
  const result = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'POLICY_DIGEST_MISMATCH');
});
test('policy signature tampering is rejected', () => {
  const f = policyFixture();
  f.bundle.signature = Buffer.alloc(64, 7).toString('base64url');
  const result = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'POLICY_SIGNATURE_INVALID');
});
test('wrong policy version or expected digest is rejected', () => {
  const f = policyFixture();
  const version = verifyPolicyBundle(JSON.stringify(f.bundle), { ...f.context, expectedVersion: '2.0.0' }, f.keyRegistry);
  assert.equal(version.reason, 'POLICY_VERSION_OR_BINDING_MISMATCH');
  const digest = verifyPolicyBundle(JSON.stringify(f.bundle), { ...f.context, expectedDigest: '0'.repeat(64) }, f.keyRegistry);
  assert.equal(digest.reason, 'POLICY_VERSION_OR_BINDING_MISMATCH');
});
test('policy verifier rejects non-canonical timestamps in bundle, context and key metadata', () => {
  const cases = [
    f => { f.context.now = '2026-12-22T10:30:00+00:00'; },
    f => { f.bundle.issued_at = '2026-12-22T10:00:00+00:00'; },
    f => { f.keyRegistry['ephemeral-policy-key-v1'].not_before = '2026-12-22T09:00:00+00:00'; }
  ];
  for (const mutate of cases) {
    const f = policyFixture();
    mutate(f);
    const result = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
    assert.equal(result.verified, false);
    assert.ok(['POLICY_TIME_INVALID', 'POLICY_KEY_UNTRUSTED'].includes(result.reason));
  }
});

test('expired policy bundle is rejected', () => {
  const f = policyFixture();
  const result = verifyPolicyBundle(JSON.stringify(f.bundle), { ...f.context, now: '2026-12-22T11:00:00Z' }, f.keyRegistry);
  assert.equal(result.reason, 'POLICY_TIME_INVALID');
});
test('policy key registry rejects accessor entries without invoking getters', () => {
  const f = policyFixture();
  let getterCalled = false;
  const registry = {};
  Object.defineProperty(registry, 'ephemeral-policy-key-v1', {
    get() { getterCalled = true; return f.keyRegistry['ephemeral-policy-key-v1']; }
  });
  const result = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'POLICY_KEY_UNTRUSTED');
  assert.equal(getterCalled, false);
});
test('policy key metadata rejects accessor properties without invoking getters', () => {
  const f = policyFixture();
  let getterCalled = false;
  const key = { ...f.keyRegistry['ephemeral-policy-key-v1'] };
  delete key.status;
  Object.defineProperty(key, 'status', { get() { getterCalled = true; return 'active'; } });
  const result = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, { 'ephemeral-policy-key-v1': key });
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'POLICY_KEY_UNTRUSTED');
  assert.equal(getterCalled, false);
});
test('wrong-purpose or revoked policy signing key is rejected', () => {
  const f = policyFixture();
  f.keyRegistry['ephemeral-policy-key-v1'].purpose = 'ils-aes-human-approval';
  const wrongPurpose = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  assert.equal(wrongPurpose.reason, 'POLICY_KEY_UNTRUSTED');
  f.keyRegistry['ephemeral-policy-key-v1'].purpose = 'ils-aes-policy-signing';
  f.keyRegistry['ephemeral-policy-key-v1'].status = 'revoked';
  const revoked = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  assert.equal(revoked.reason, 'POLICY_KEY_UNTRUSTED');
});
test('policy key rotation accepts the new key and rejects the revoked old key', () => {
  const f = policyFixture();
  const newPair = crypto.generateKeyPairSync('ed25519');
  const rotated = {
    ...f.bundle,
    key_id: 'ephemeral-policy-key-v2'
  };
  const newBundle = signPolicyBundle(rotated, newPair.privateKey);
  const registry = {
    ...f.keyRegistry,
    'ephemeral-policy-key-v1': { ...f.keyRegistry['ephemeral-policy-key-v1'], status: 'revoked' },
    'ephemeral-policy-key-v2': {
      algorithm: 'Ed25519',
      purpose: 'ils-aes-policy-signing',
      status: 'active',
      not_before: '2026-12-22T10:00:00Z',
      expires_at: '2026-12-24T10:00:00Z',
      publicKeyPem: newPair.publicKey.export({ type: 'spki', format: 'pem' })
    }
  };
  const oldRejected = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, registry);
  assert.equal(oldRejected.reason, 'POLICY_KEY_UNTRUSTED');
  const newContext = { ...f.context, expectedVersion: newBundle.policy_version, expectedDigest: newBundle.policy_sha256 };
  const newAccepted = verifyPolicyBundle(JSON.stringify(newBundle), newContext, registry);
  assert.equal(newAccepted.verified, true);
  assert.equal(newAccepted.keyId, 'ephemeral-policy-key-v2');
});
test('duplicate keys in policy bundle JSON are rejected', () => {
  const f = policyFixture();
  const source = JSON.stringify(f.bundle).replace('"policy_version":"1.0.0"', '"policy_version":"1.0.0","policy_version":"9.9.9"');
  const result = verifyPolicyBundle(source, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'DUPLICATE_JSON_KEY');
});
test('verified policy snapshot is deeply frozen', () => {
  const f = policyFixture();
  const result = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  assert.equal(result.verified, true);
  assert.equal(Object.isFrozen(result.policy), true);
  assert.equal(Object.isFrozen(result.policy.allowed_operations), true);
});

test('policy sequence must be a positive safe integer', () => {
  const f = policyFixture();
  f.bundle.policy_sequence = 0;
  f.bundle = signPolicyBundle(f.bundle, f.pair.privateKey);
  const result = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'POLICY_FORMAT_INVALID');
});
test('minimum trusted policy sequence rejects a stale signed bundle', () => {
  const f = policyFixture();
  const result = verifyPolicyBundle(JSON.stringify(f.bundle), { ...f.context, minimumSequence: 2 }, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'POLICY_VERSION_OR_BINDING_MISMATCH');
});
test('policy ledger advances monotonically and rejects rollback', () => {
  const f = policyFixture();
  const ledger = createSyntheticPolicyVersionLedger({ [f.bundle.policy_id]: 0 });
  const v1 = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  assert.equal(ledger.advance(v1).accepted, true);
  assert.equal(ledger.snapshot(f.bundle.policy_id).sequence, 1);
  const newerBundle = signPolicyBundle({ ...f.bundle, policy_version: '1.1.0', policy_sequence: 2 }, f.pair.privateKey);
  const v2 = verifyPolicyBundle(JSON.stringify(newerBundle), {
    ...f.context, expectedVersion: '1.1.0', minimumSequence: 2
  }, f.keyRegistry);
  assert.equal(v2.verified, true);
  assert.equal(ledger.advance(v2).highestSequence, 2);
  assert.equal(ledger.advance(v1).reason, 'POLICY_ROLLBACK_REJECTED');
  assert.equal(ledger.check(v1).reason, 'POLICY_ROLLBACK_REJECTED');
});
test('same policy sequence is idempotent only for the exact same version and digest', () => {
  const f = policyFixture();
  const ledger = createSyntheticPolicyVersionLedger();
  const verified = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  assert.equal(ledger.advance(verified).accepted, true);
  const again = ledger.advance(verified);
  assert.equal(again.accepted, true);
  assert.equal(again.idempotent, true);
  const conflictingBundle = signPolicyBundle({
    ...f.bundle,
    policy: { ...f.bundle.policy, network: 'restricted' },
    policy_sha256: policyDigest({ ...f.bundle.policy, network: 'restricted' })
  }, f.pair.privateKey);
  const conflict = verifyPolicyBundle(JSON.stringify(conflictingBundle), {
    ...f.context,
    expectedDigest: conflictingBundle.policy_sha256
  }, f.keyRegistry);
  assert.equal(conflict.verified, true);
  assert.equal(ledger.advance(conflict).reason, 'POLICY_SEQUENCE_CONFLICT');
});
test('policy ledger rejects a forged copy of a verified attestation', () => {
  const f = policyFixture();
  const verified = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  const ledger = createSyntheticPolicyVersionLedger();
  assert.equal(ledger.advance({ ...verified }).reason, 'POLICY_LEDGER_INPUT_INVALID');
});
test('policy ledger initial floor prevents rollback below pre-established sequence', () => {
  const f = policyFixture();
  const ledger = createSyntheticPolicyVersionLedger({ [f.bundle.policy_id]: 4 });
  const verified = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  assert.equal(ledger.advance(verified).reason, 'POLICY_ROLLBACK_REJECTED');
  assert.equal(ledger.snapshot(f.bundle.policy_id).sequence, 4);
});
test('policy ledger isolates sequence state by policy id', () => {
  const f = policyFixture();
  const ledger = createSyntheticPolicyVersionLedger();
  const first = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  assert.equal(ledger.advance(first).accepted, true);
  const secondBundle = signPolicyBundle({ ...f.bundle, policy_id: 'ils-aes-other-policy' }, f.pair.privateKey);
  const second = verifyPolicyBundle(JSON.stringify(secondBundle), {
    ...f.context, policyId: 'ils-aes-other-policy'
  }, f.keyRegistry);
  assert.equal(second.verified, true);
  assert.equal(ledger.snapshot('ils-aes-other-policy').sequence, 0);
  assert.equal(ledger.advance(second).accepted, true);
});

function transactionalPolicyFixture() {
  const f = policyFixture();
  f.bundle.policy_version = '1.1.0';
  f.bundle.policy_sequence = 2;
  f.bundle.policy_sha256 = policyDigest(f.bundle.policy);
  f.bundle = signPolicyBundle(f.bundle, f.pair.privateKey);
  f.context.expectedVersion = '1.1.0';
  f.context.expectedDigest = f.bundle.policy_sha256;
  const verified = verifyPolicyBundle(JSON.stringify(f.bundle), f.context, f.keyRegistry);
  assert.equal(verified.verified, true);
  const base = { sequence: 1, version: '1.0.0', digest: 'a'.repeat(64) };
  const ledger = createSyntheticTransactionalPolicyLedger({
    initialState: { [f.bundle.policy_id]: base },
    witnessState: { [f.bundle.policy_id]: base }
  });
  return { ...f, verified, ledger, base };
}
test('synthetic transactional ledger serializes competing CAS advances; exactly one wins', async () => {
  const f = transactionalPolicyFixture();
  const results = await Promise.all([
    f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'race-a' }),
    f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'race-b' })
  ]);
  assert.equal(results.filter(x => x.accepted).length, 1);
  assert.equal(results.filter(x => x.reason === 'POLICY_CAS_CONFLICT').length, 1);
  assert.equal((await f.ledger.read(f.bundle.policy_id)).current.sequence, 2);
  assert.equal((await f.ledger.historySnapshot()).length, 1);
});
test('concurrent identical idempotent retries create one transition', async () => {
  const f = transactionalPolicyFixture();
  const results = await Promise.all(Array.from({ length: 20 }, () =>
    f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'same-request' })));
  assert.equal(results.every(x => x.accepted), true);
  assert.equal(results.filter(x => x.idempotent === false).length, 1);
  assert.equal((await f.ledger.historySnapshot()).length, 1);
});
test('reusing an idempotency key with a different policy digest is rejected', async () => {
  const f = transactionalPolicyFixture();
  const first = await f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'fixed-key' });
  assert.equal(first.accepted, true);
  const altered = signPolicyBundle({
    ...f.bundle,
    policy: { ...f.bundle.policy, network: 'restricted' },
    policy_sha256: policyDigest({ ...f.bundle.policy, network: 'restricted' })
  }, f.pair.privateKey);
  const other = verifyPolicyBundle(JSON.stringify(altered), {
    ...f.context, expectedDigest: altered.policy_sha256
  }, f.keyRegistry);
  assert.equal(other.verified, true);
  const conflict = await f.ledger.advance({ verified: other, expectedCurrentSequence: 1, idempotencyKey: 'fixed-key' });
  assert.equal(conflict.reason, 'POLICY_IDEMPOTENCY_CONFLICT');
});
test('pre-commit crash injection leaves current state and history unchanged', async () => {
  const f = transactionalPolicyFixture();
  f.ledger.setFault('failBeforeCommit', true);
  const result = await f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'crash-before' });
  assert.equal(result.reason, 'POLICY_TRANSACTION_ABORTED');
  assert.equal((await f.ledger.read(f.bundle.policy_id)).current.sequence, 1);
  assert.equal((await f.ledger.historySnapshot()).length, 0);
});
test('audit failure aborts the whole synthetic transaction', async () => {
  const f = transactionalPolicyFixture();
  f.ledger.setFault('auditUnavailable', true);
  const result = await f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'audit-fail' });
  assert.equal(result.reason, 'POLICY_HISTORY_INTEGRITY_FAILED');
  assert.equal((await f.ledger.read(f.bundle.policy_id)).current.sequence, 1);
  assert.equal((await f.ledger.historySnapshot()).length, 0);
});
test('witness outage fails closed for both read and advance', async () => {
  const f = transactionalPolicyFixture();
  f.ledger.setFault('witnessUnavailable', true);
  assert.equal((await f.ledger.read(f.bundle.policy_id)).reason, 'POLICY_WITNESS_UNAVAILABLE');
  const result = await f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'witness-down' });
  assert.equal(result.reason, 'POLICY_WITNESS_UNAVAILABLE');
});
test('unknown response after commit is reconciled by retrying the same idempotency key', async () => {
  const f = transactionalPolicyFixture();
  f.ledger.setFault('loseResponseAfterCommit', true);
  const first = await f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'lost-response' });
  assert.equal(first.reason, 'POLICY_STATE_UNKNOWN');
  const retry = await f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'lost-response' });
  assert.equal(retry.accepted, true);
  assert.equal(retry.idempotent, true);
  assert.equal((await f.ledger.historySnapshot()).length, 1);
});
test('idempotent retry remains HOLD while witness or ledger is unavailable', async () => {
  const f = transactionalPolicyFixture();
  f.ledger.setFault('loseResponseAfterCommit', true);
  const first = await f.ledger.advance({
    verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'retry-after-outage'
  });
  assert.equal(first.reason, 'POLICY_STATE_UNKNOWN');

  f.ledger.setFault('witnessUnavailable', true);
  const witnessDown = await f.ledger.advance({
    verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'retry-after-outage'
  });
  assert.equal(witnessDown.accepted, false);
  assert.equal(witnessDown.reason, 'POLICY_WITNESS_UNAVAILABLE');

  f.ledger.setFault('witnessUnavailable', false);
  f.ledger.setFault('ledgerUnavailable', true);
  const ledgerDown = await f.ledger.advance({
    verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'retry-after-outage'
  });
  assert.equal(ledgerDown.accepted, false);
  assert.equal(ledgerDown.reason, 'POLICY_LEDGER_UNAVAILABLE');

  f.ledger.setFault('ledgerUnavailable', false);
  const reconciled = await f.ledger.advance({
    verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'retry-after-outage'
  });
  assert.equal(reconciled.accepted, true);
  assert.equal(reconciled.idempotent, true);
  assert.equal(reconciled.current.sequence, 2);
  assert.equal((await f.ledger.historySnapshot()).length, 1);
});

test('sequence gaps are rejected without changing the ledger', async () => {
  const f = transactionalPolicyFixture();
  const gapBundle = signPolicyBundle({ ...f.bundle, policy_sequence: 3 }, f.pair.privateKey);
  const gap = verifyPolicyBundle(JSON.stringify(gapBundle), {
    ...f.context, minimumSequence: 3
  }, f.keyRegistry);
  assert.equal(gap.verified, true);
  const result = await f.ledger.advance({ verified: gap, expectedCurrentSequence: 1, idempotencyKey: 'gap' });
  assert.equal(result.reason, 'POLICY_SEQUENCE_GAP');
  assert.equal((await f.ledger.read(f.bundle.policy_id)).current.sequence, 1);
});
test('synthetic policy bootstrap rejects accessors without invoking getters', () => {
  let getterCalls = 0;
  const floors = {};
  Object.defineProperty(floors, 'policy', {
    enumerable: true,
    get() { getterCalls += 1; return 4; }
  });
  assert.throws(() => createSyntheticPolicyVersionLedger(floors), /POLICY_LEDGER_INITIAL_FLOORS_INVALID/);
  const initialState = {};
  Object.defineProperty(initialState, 'policy', {
    enumerable: true,
    get() { getterCalls += 1; return { sequence: 1, version: '1.0.0', digest: 'a'.repeat(64) }; }
  });
  const witnessState = { policy: { sequence: 1, version: '1.0.0', digest: 'a'.repeat(64) } };
  assert.throws(() => createSyntheticTransactionalPolicyLedger({ initialState, witnessState }), /SYNTHETIC_LEDGER_INITIAL_STATE_INVALID/);
  assert.throws(() => createSyntheticSharedPolicyLedgerCoordinator({ initialState, witnessState }), /SYNTHETIC_LEDGER_INITIAL_STATE_INVALID/);
  assert.equal(getterCalls, 0);
});

test('synthetic policy bootstrap rejects Proxy inputs without invoking traps', () => {
  let trapCalls = 0;
  const proxy = new Proxy({}, {
    ownKeys() { trapCalls += 1; throw new Error('unexpected ownKeys'); },
    getPrototypeOf() { trapCalls += 1; throw new Error('unexpected getPrototypeOf'); },
    getOwnPropertyDescriptor() { trapCalls += 1; throw new Error('unexpected descriptor'); }
  });
  const base = { policy: { sequence: 1, version: '1.0.0', digest: 'a'.repeat(64) } };
  assert.throws(() => createSyntheticPolicyVersionLedger(proxy), /POLICY_LEDGER_INITIAL_FLOORS_INVALID/);
  assert.throws(() => createSyntheticTransactionalPolicyLedger({ initialState: proxy, witnessState: base }), /SYNTHETIC_LEDGER_INITIAL_STATE_INVALID/);
  assert.throws(() => createSyntheticSharedPolicyLedgerCoordinator({ initialState: proxy, witnessState: base }), /SYNTHETIC_LEDGER_INITIAL_STATE_INVALID/);
  assert.throws(() => createSyntheticRestartWitness(proxy), /SYNTHETIC_WITNESS_STATE_INVALID/);
  assert.equal(trapCalls, 0);
});

test('synthetic ledger refuses bootstrap when ledger and witness disagree', () => {
  const base = { sequence: 2, version: '1.1.0', digest: 'a'.repeat(64) };
  const lower = { sequence: 1, version: '1.0.0', digest: 'b'.repeat(64) };
  assert.throws(() => createSyntheticTransactionalPolicyLedger({
    initialState: { policy: base }, witnessState: { policy: lower }
  }), /SYNTHETIC_LEDGER_BOOTSTRAP_WITNESS_MISMATCH/);
});

test('synthetic append-only history detects a modified transition record', async () => {
  const f = transactionalPolicyFixture();
  await f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'history-integrity' });
  assert.equal((await f.ledger.verifyHistory()).valid, true);
  const snapshot = await f.ledger.exportSnapshot();
  const tampered = {
    ...snapshot,
    history: snapshot.history.map((entry, index) => index === 0
      ? { ...entry, next: { ...entry.next, sequence: 99 } }
      : entry)
  };
  const witness = {
    [f.bundle.policy_id]: {
      sequence: 2, version: f.bundle.policy_version, digest: f.bundle.policy_sha256
    }
  };
  assert.equal(verifySyntheticPolicyLedgerSnapshot(tampered, witness).reason, 'POLICY_HISTORY_INTEGRITY_FAILED');
});
test('snapshot verifier rejects rehashed history that does not replay to witnessed state', async () => {
  const f = transactionalPolicyFixture();
  await f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'replay-check' });
  const snapshot = await f.ledger.exportSnapshot();
  const witness = {
    [f.bundle.policy_id]: {
      sequence: 2, version: f.bundle.policy_version, digest: f.bundle.policy_sha256
    }
  };
  const original = snapshot.history[0];
  const { entryHash: ignored, ...body } = original;
  const forgedBody = {
    ...body,
    next: { ...body.next, sequence: 99 }
  };
  const forgedHash = crypto.createHash('sha256').update(canonicalize(forgedBody)).digest('hex');
  const forged = {
    ...snapshot,
    history: [{ ...forgedBody, entryHash: forgedHash }],
    historyHead: forgedHash
  };
  assert.equal(verifySyntheticPolicyLedgerSnapshot(forged, witness).reason, 'POLICY_HISTORY_INTEGRITY_FAILED');
});

test('snapshot verifier rejects discontinuous per-policy history transitions', async () => {
  const f = transactionalPolicyFixture();
  await f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'first-transition' });
  const nextBundle = signPolicyBundle({
    ...f.bundle,
    policy_version: '1.2.0',
    policy_sequence: 3
  }, f.pair.privateKey);
  nextBundle.policy_sha256 = policyDigest(nextBundle.policy);
  const resigned = signPolicyBundle(nextBundle, f.pair.privateKey);
  const nextVerified = verifyPolicyBundle(JSON.stringify(resigned), {
    ...f.context,
    expectedVersion: '1.2.0',
    expectedDigest: resigned.policy_sha256,
    minimumSequence: 3
  }, f.keyRegistry);
  assert.equal(nextVerified.verified, true);
  // Build a structurally valid but discontinuous second transition and rehash it.
  const snapshot = await f.ledger.exportSnapshot();
  const first = snapshot.history[0];
  const secondBody = {
    checkpoint: 'synthetic-checkpoint-2',
    previous: { policyId: f.bundle.policy_id, sequence: 7, version: '1.2.0', digest: resigned.policy_sha256 },
    next: { policyId: f.bundle.policy_id, sequence: 8, version: '1.3.0', digest: '8'.repeat(64) },
    idempotencyKey: 'discontinuous',
    previousHash: first.entryHash
  };
  const secondHash = crypto.createHash('sha256').update(canonicalize(secondBody)).digest('hex');
  const forged = {
    ...snapshot,
    history: [...snapshot.history, { ...secondBody, entryHash: secondHash }],
    historyHead: secondHash
  };
  assert.equal(verifySyntheticPolicyLedgerSnapshot(forged, {
    [f.bundle.policy_id]: snapshot.state[f.bundle.policy_id]
  }).reason, 'POLICY_HISTORY_INTEGRITY_FAILED');
});

test('policy snapshot verifier rejects accessors and Proxies without executing traps', () => {
  let getterCalls = 0;
  const accessorSnapshot = {};
  Object.defineProperty(accessorSnapshot, 'state', {
    enumerable: true,
    get() { getterCalls += 1; return {}; }
  });
  const proxy = new Proxy({}, {
    ownKeys() { getterCalls += 1; throw new Error('unexpected ownKeys'); },
    getPrototypeOf() { getterCalls += 1; throw new Error('unexpected getPrototypeOf'); }
  });
  const validWitness = { policy: { sequence: 1, version: '1.0.0', digest: 'a'.repeat(64) } };
  assert.equal(verifySyntheticPolicyLedgerSnapshot(accessorSnapshot, validWitness).reason, 'POLICY_SNAPSHOT_INVALID');
  assert.equal(verifySyntheticPolicyLedgerSnapshot({}, proxy).reason, 'POLICY_SNAPSHOT_INVALID');
  assert.equal(getterCalls, 0);
});

test('snapshot verification rejects an older restored backup against a newer witness', async () => {
  const f = transactionalPolicyFixture();
  const staleSnapshot = await f.ledger.exportSnapshot();
  const newerWitness = {
    [f.bundle.policy_id]: {
      sequence: 2, version: f.bundle.policy_version, digest: f.bundle.policy_sha256
    }
  };
  assert.equal(verifySyntheticPolicyLedgerSnapshot(staleSnapshot, newerWitness).reason, 'POLICY_ROLLBACK_REJECTED');
  assert.throws(() => createSyntheticTransactionalPolicyLedger({
    initialState: staleSnapshot.state,
    witnessState: newerWitness
  }), /SYNTHETIC_LEDGER_BOOTSTRAP_WITNESS_MISMATCH/);
});
test('snapshot verifier rejects truncated history for a nonzero policy state', async () => {
  const f = transactionalPolicyFixture();
  await f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'history-truncation' });
  const snapshot = await f.ledger.exportSnapshot();
  const witness = {
    [f.bundle.policy_id]: {
      sequence: 2, version: f.bundle.policy_version, digest: f.bundle.policy_sha256
    }
  };
  const truncated = {
    ...snapshot,
    history: [],
    historyHead: '0'.repeat(64)
  };
  assert.equal(verifySyntheticPolicyLedgerSnapshot(truncated, witness).reason, 'POLICY_HISTORY_INTEGRITY_FAILED');
});

test('current synthetic snapshot verifies against matching witness and history head', async () => {
  const f = transactionalPolicyFixture();
  await f.ledger.advance({ verified: f.verified, expectedCurrentSequence: 1, idempotencyKey: 'snapshot-ok' });
  const snapshot = await f.ledger.exportSnapshot();
  const witness = {
    [f.bundle.policy_id]: {
      sequence: 2, version: f.bundle.policy_version, digest: f.bundle.policy_sha256
    }
  };
  const result = verifySyntheticPolicyLedgerSnapshot(snapshot, witness);
  assert.equal(result.valid, true);
  assert.equal(result.historyEntries, 1);
});

test('independent synthetic ledger clients share one CAS winner', async () => {
  const f = transactionalPolicyFixture();
  const coordinator = createSyntheticSharedPolicyLedgerCoordinator({
    initialState: { [f.bundle.policy_id]: f.base },
    witnessState: { [f.bundle.policy_id]: f.base }
  });
  const clientA = coordinator.createClient('client-A');
  const clientB = coordinator.createClient('client-B');
  assert.notEqual(clientA, clientB);
  const results = await Promise.all([
    clientA.advance(f.verified, 1, 'client-A-advance'),
    clientB.advance(f.verified, 1, 'client-B-advance')
  ]);
  assert.equal(results.filter(x => x.accepted).length, 1);
  assert.equal(results.filter(x => x.reason === 'POLICY_CAS_CONFLICT').length, 1);
  assert.equal((await clientA.read(f.bundle.policy_id)).current.sequence, 2);
  assert.equal((await clientB.read(f.bundle.policy_id)).current.sequence, 2);
  assert.equal((await coordinator.historySnapshot()).length, 1);
});
test('shared coordinator enforces idempotency key binding and exact retry reconciliation', async () => {
  const f = transactionalPolicyFixture();
  const coordinator = createSyntheticSharedPolicyLedgerCoordinator({
    initialState: { [f.bundle.policy_id]: f.base },
    witnessState: { [f.bundle.policy_id]: f.base }
  });
  const client = coordinator.createClient('idempotency-client');
  const first = await client.advance(f.verified, 1, 'shared-fixed-key');
  assert.equal(first.accepted, true);
  assert.equal(first.idempotent, false);

  const retry = await client.advance(f.verified, 1, 'shared-fixed-key');
  assert.equal(retry.accepted, true);
  assert.equal(retry.idempotent, true);
  assert.equal(retry.entryHash, first.entryHash);

  const nextBundle = signPolicyBundle({
    ...f.bundle,
    policy_version: '1.2.0',
    policy_sequence: 3
  }, f.pair.privateKey);
  nextBundle.policy_sha256 = policyDigest(nextBundle.policy);
  const resigned = signPolicyBundle(nextBundle, f.pair.privateKey);
  const next = verifyPolicyBundle(JSON.stringify(resigned), {
    ...f.context,
    expectedVersion: '1.2.0',
    expectedDigest: resigned.policy_sha256,
    minimumSequence: 3
  }, f.keyRegistry);
  assert.equal(next.verified, true);
  const conflict = await client.advance(next, 2, 'shared-fixed-key');
  assert.equal(conflict.accepted, false);
  assert.equal(conflict.reason, 'POLICY_IDEMPOTENCY_CONFLICT');
  assert.equal((await coordinator.historySnapshot()).length, 1);
});

test('shared synthetic coordinator rejects forged attestation from another client', async () => {
  const f = transactionalPolicyFixture();
  const coordinator = createSyntheticSharedPolicyLedgerCoordinator({
    initialState: { [f.bundle.policy_id]: f.base },
    witnessState: { [f.bundle.policy_id]: f.base }
  });
  const client = coordinator.createClient('client-A');
  const forged = { ...f.verified };
  const result = await client.advance(forged, 1, 'forged-client-attempt');
  assert.equal(result.reason, 'POLICY_LEDGER_INPUT_INVALID');
});
test('shared synthetic coordinator rejects a stale client expected sequence', async () => {
  const f = transactionalPolicyFixture();
  const coordinator = createSyntheticSharedPolicyLedgerCoordinator({
    initialState: { [f.bundle.policy_id]: f.base },
    witnessState: { [f.bundle.policy_id]: f.base }
  });
  const a = coordinator.createClient('client-A');
  const b = coordinator.createClient('client-B');
  assert.equal((await a.advance(f.verified, 1, 'client-A')).accepted, true);
  const stale = await b.advance(f.verified, 1, 'client-B');
  assert.equal(stale.reason, 'POLICY_CAS_CONFLICT');
});

test('recreating a client id fences the stale client from reads and writes', async () => {
  const f = transactionalPolicyFixture();
  const coordinator = createSyntheticSharedPolicyLedgerCoordinator({
    initialState: { [f.bundle.policy_id]: f.base },
    witnessState: { [f.bundle.policy_id]: f.base }
  });
  const stale = coordinator.createClient('worker-7');
  const replacement = coordinator.createClient('worker-7');
  assert.ok(replacement.epoch > stale.epoch);
  const staleRead = await stale.read(f.bundle.policy_id);
  assert.equal(staleRead.reason, 'POLICY_CLIENT_FENCED');
  const staleWrite = await stale.advance(f.verified, 1, 'stale-worker-write');
  assert.equal(staleWrite.reason, 'POLICY_CLIENT_FENCED');
  const accepted = await replacement.advance(f.verified, 1, 'replacement-worker-write');
  assert.equal(accepted.accepted, true);
});
test('client epochs are isolated by client identity', async () => {
  const f = transactionalPolicyFixture();
  const coordinator = createSyntheticSharedPolicyLedgerCoordinator({
    initialState: { [f.bundle.policy_id]: f.base },
    witnessState: { [f.bundle.policy_id]: f.base }
  });
  const workerA = coordinator.createClient('worker-A');
  const workerB = coordinator.createClient('worker-B');
  const result = await workerB.advance(f.verified, 1, 'worker-B-advance');
  assert.equal(result.accepted, true);
  const workerARead = await workerA.read(f.bundle.policy_id);
  assert.equal(workerARead.available, true);
  assert.equal(workerARead.current.sequence, 2);
});

test('restart-aware coordinator reconciles exact idempotent retry and rejects key reuse', async () => {
  const f = transactionalPolicyFixture();
  const witness = createSyntheticRestartWitness({ [f.bundle.policy_id]: f.base });
  const coordinator = createSyntheticRestartAwareCoordinator({
    initialState: { [f.bundle.policy_id]: f.base }, witnessAuthority: witness
  });
  const client = coordinator.createClient('restart-idempotency-worker');
  const first = await client.advance(f.verified, 1, 'restart-fixed-key');
  assert.equal(first.accepted, true);
  assert.equal(first.idempotent, false);

  const retry = await client.advance(f.verified, 1, 'restart-fixed-key');
  assert.equal(retry.accepted, true);
  assert.equal(retry.idempotent, true);
  assert.equal(retry.entryHash, first.entryHash);

  const conflict = await client.advance(f.verified, 0, 'restart-fixed-key');
  assert.equal(conflict.accepted, false);
  assert.equal(conflict.reason, 'POLICY_IDEMPOTENCY_CONFLICT');
  const snapshot = await coordinator.snapshot();
  assert.equal(snapshot.history.length, 1);
});

test('restart-aware coordinator accepts only one concurrent checkpoint transition from the same predecessor', async () => {
  const f = transactionalPolicyFixture();
  const witness = createSyntheticRestartWitness({ [f.bundle.policy_id]: f.base });
  const coordinator = createSyntheticRestartAwareCoordinator({
    initialState: { [f.bundle.policy_id]: f.base }, witnessAuthority: witness
  });
  const workerA = coordinator.createClient('checkpoint-racer-A');
  const workerB = coordinator.createClient('checkpoint-racer-B');
  const results = await Promise.all([
    workerA.advance(f.verified, 1, 'checkpoint-race-A'),
    workerB.advance(f.verified, 1, 'checkpoint-race-B')
  ]);
  assert.equal(results.filter(result => result.accepted).length, 1);
  assert.equal(results.filter(result => result.reason === 'POLICY_CAS_CONFLICT').length, 1);
  const snapshot = await coordinator.snapshot();
  assert.equal(snapshot.state[f.bundle.policy_id].sequence, 2);
  assert.equal(snapshot.history.length, 1);
});

test('restart-aware coordinator reconciles concurrent exact retries to one history entry', async () => {
  const f = transactionalPolicyFixture();
  const witness = createSyntheticRestartWitness({ [f.bundle.policy_id]: f.base });
  const coordinator = createSyntheticRestartAwareCoordinator({
    initialState: { [f.bundle.policy_id]: f.base }, witnessAuthority: witness
  });
  const workerA = coordinator.createClient('checkpoint-retry-A');
  const workerB = coordinator.createClient('checkpoint-retry-B');
  const results = await Promise.all([
    workerA.advance(f.verified, 1, 'checkpoint-shared-idempotency'),
    workerB.advance(f.verified, 1, 'checkpoint-shared-idempotency')
  ]);
  assert.equal(results.filter(result => result.accepted && !result.idempotent).length, 1);
  assert.equal(results.filter(result => result.accepted && result.idempotent).length, 1);
  assert.equal(results[0].entryHash, results[1].entryHash);
  const snapshot = await coordinator.snapshot();
  assert.equal(snapshot.state[f.bundle.policy_id].sequence, 2);
  assert.equal(snapshot.history.length, 1);
});

test('restart-aware witness generation rejects stale restore and authority mismatch', async () => {
  const f = transactionalPolicyFixture();
  const witness = createSyntheticRestartWitness({ [f.bundle.policy_id]: f.base });
  const coordinator = createSyntheticRestartAwareCoordinator({
    initialState: { [f.bundle.policy_id]: f.base }, witnessAuthority: witness, witnessGeneration: 0
  });
  const staleSnapshot = await coordinator.snapshot();
  assert.equal(staleSnapshot.witnessGeneration, 0);
  const client = coordinator.createClient('generation-worker');
  assert.equal((await client.advance(f.verified, 1, 'generation-advance')).accepted, true);
  const currentSnapshot = await coordinator.snapshot();
  assert.equal(currentSnapshot.witnessGeneration, 1);
  const exactRetry = await client.advance(f.verified, 1, 'generation-advance');
  assert.equal(exactRetry.accepted, true);
  assert.equal(exactRetry.idempotent, true);
  assert.equal((await coordinator.snapshot()).witnessGeneration, 1);
  assert.throws(() => createSyntheticRestartAwareCoordinator({
    initialState: staleSnapshot.state, witnessAuthority: witness,
    witnessGeneration: staleSnapshot.witnessGeneration
  }), /SYNTHETIC_WITNESS_GENERATION_MISMATCH/);
  assert.throws(() => createSyntheticRestartAwareCoordinator({
    initialState: currentSnapshot.state, witnessAuthority: witness, witnessGeneration: 0
  }), /SYNTHETIC_WITNESS_GENERATION_MISMATCH/);
  const recovered = createSyntheticRestartAwareCoordinator({
    initialState: currentSnapshot.state, witnessAuthority: witness,
    witnessGeneration: currentSnapshot.witnessGeneration
  });
  assert.equal((await recovered.snapshot()).witnessGeneration, 1);
});

test('restart-aware witness rejects restoring a stale pre-advance snapshot', async () => {
  const f = transactionalPolicyFixture();
  const witness = createSyntheticRestartWitness({ [f.bundle.policy_id]: f.base });
  const coordinator = createSyntheticRestartAwareCoordinator({
    initialState: { [f.bundle.policy_id]: f.base }, witnessAuthority: witness
  });
  const staleSnapshot = await coordinator.snapshot();
  const client = coordinator.createClient('restart-worker');
  assert.equal((await client.advance(f.verified, 1, 'advance-before-restart')).accepted, true);
  assert.throws(() => createSyntheticRestartAwareCoordinator({
    initialState: staleSnapshot.state, witnessAuthority: witness
  }), /SYNTHETIC_RESTORE_WITNESS_MISMATCH/);
});
test('restart-aware witness fences old clients after coordinator recreation', async () => {
  const f = transactionalPolicyFixture();
  const witness = createSyntheticRestartWitness({ [f.bundle.policy_id]: f.base });
  const first = createSyntheticRestartAwareCoordinator({
    initialState: { [f.bundle.policy_id]: f.base }, witnessAuthority: witness
  });
  const oldClient = first.createClient('restart-worker');
  const accepted = await oldClient.advance(f.verified, 1, 'advance-before-restart');
  assert.equal(accepted.accepted, true);
  const recovered = createSyntheticRestartAwareCoordinator({
    initialState: { [f.bundle.policy_id]: {
      sequence: 2, version: f.bundle.policy_version, digest: f.bundle.policy_sha256
    } }, witnessAuthority: witness
  });
  const newClient = recovered.createClient('restart-worker');
  assert.ok(newClient.epoch > oldClient.epoch);
  assert.equal((await oldClient.read(f.bundle.policy_id)).reason, 'POLICY_CLIENT_FENCED');
  assert.equal((await oldClient.advance(f.verified, 1, 'old-worker-replay')).reason, 'POLICY_CLIENT_FENCED');
  const current = await newClient.read(f.bundle.policy_id);
  assert.equal(current.available, true);
  assert.equal(current.current.sequence, 2);

  const retry = await newClient.advance(f.verified, 1, 'advance-before-restart');
  assert.equal(retry.accepted, true);
  assert.equal(retry.idempotent, true);
  assert.equal(retry.entryHash, accepted.entryHash);
  const recoveredSnapshot = await recovered.snapshot();
  assert.equal(recoveredSnapshot.history.length, 1);
});
test('restart-aware coordinator rejects a forged witness authority object', () => {
  const base = { sequence: 1, version: '1.0.0', digest: 'a'.repeat(64) };
  assert.throws(() => createSyntheticRestartAwareCoordinator({
    initialState: { policy: base }, witnessAuthority: { kind: 'synthetic-independent-witness' }
  }), /SYNTHETIC_WITNESS_AUTHORITY_REQUIRED/);
});
test('restart-aware witness is separate from coordinator state across instances', async () => {
  const f = transactionalPolicyFixture();
  const witness = createSyntheticRestartWitness({ [f.bundle.policy_id]: f.base });
  const a = createSyntheticRestartAwareCoordinator({
    initialState: { [f.bundle.policy_id]: f.base }, witnessAuthority: witness
  });
  const worker = a.createClient('worker-A');
  assert.equal((await worker.advance(f.verified, 1, 'first-advance')).accepted, true);
  const snap = await a.snapshot();
  const b = createSyntheticRestartAwareCoordinator({
    initialState: snap.state, witnessAuthority: witness
  });
  const reader = b.createClient('worker-B');
  assert.equal((await reader.read(f.bundle.policy_id)).current.sequence, 2);
});


function signedCheckpointFixture() {
  const signer = crypto.generateKeyPairSync('ed25519');
  const other = crypto.generateKeyPairSync('ed25519');
  const payload = {
    checkpoint_id: 'checkpoint-test-0007',
    witness_id: 'synthetic-witness-A',
    policy_id: 'ils-aes-policy',
    sequence: 7,
    version: '1.7.0',
    digest: '7'.repeat(64),
    epoch: 3,
    previous_checkpoint_hash: '6'.repeat(64),
    issued_at: '2026-12-22T18:00:00Z'
  };
  const envelope = createSyntheticSignedCheckpoint(
    payload, 'ephemeral-checkpoint-key',
    signer.privateKey.export({ type: 'pkcs8', format: 'pem' })
  );
  const keyRegistry = {
    'ephemeral-checkpoint-key': {
      algorithm: 'Ed25519',
      purpose: 'ils-aes-policy-checkpoint',
      status: 'active',
      not_before: '2026-12-22T17:00:00Z',
      expires_at: '2026-12-23T18:00:00Z',
      publicKeyPem: signer.publicKey.export({ type: 'spki', format: 'pem' })
    }
  };
  const context = {
    witnessId: payload.witness_id,
    policyId: payload.policy_id,
    expectedSequence: 7,
    minimumSequence: 7,
    expectedVersion: payload.version,
    expectedDigest: payload.digest,
    expectedEpoch: payload.epoch,
    expectedPreviousCheckpointHash: payload.previous_checkpoint_hash,
    now: '2026-12-22T18:05:00Z',
    maximumAgeMs: 10 * 60 * 1000
  };
  return { signer, other, payload, envelope, keyRegistry, context };
}

test('checkpoint signer rejects accessor payload without invoking getter', () => {
  const f = signedCheckpointFixture();
  let getterCalls = 0;
  const payload = { ...f.payload };
  delete payload.checkpoint_id;
  Object.defineProperty(payload, 'checkpoint_id', {
    enumerable: true,
    get() { getterCalls += 1; return f.payload.checkpoint_id; }
  });
  assert.throws(() => createSyntheticSignedCheckpoint(payload, 'ephemeral-checkpoint-key',
    f.signer.privateKey.export({ type: 'pkcs8', format: 'pem' })), /SYNTHETIC_CHECKPOINT_PAYLOAD_INVALID/);
  assert.equal(getterCalls, 0);
});

test('checkpoint signer rejects Proxy payload without invoking traps', () => {
  const f = signedCheckpointFixture();
  let trapCalls = 0;
  const payload = new Proxy(f.payload, {
    ownKeys() { trapCalls += 1; throw new Error('unexpected ownKeys'); },
    getOwnPropertyDescriptor() { trapCalls += 1; throw new Error('unexpected descriptor'); }
  });
  assert.throws(() => createSyntheticSignedCheckpoint(payload, 'ephemeral-checkpoint-key',
    f.signer.privateKey.export({ type: 'pkcs8', format: 'pem' })), /SYNTHETIC_CHECKPOINT_SIGNING_INPUT_INVALID/);
  assert.equal(trapCalls, 0);
});

test('valid ephemeral Ed25519 checkpoint verifies against exact witness and chain context', () => {
  const f = signedCheckpointFixture();
  const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, f.keyRegistry);
  assert.equal(result.verified, true);
  assert.equal(result.sequence, 7);
  assert.equal(isVerifiedSyntheticCheckpoint(result), true);
});

test('checkpoint payload tampering is rejected by signature verification', () => {
  const f = signedCheckpointFixture();
  const tampered = { ...f.envelope, payload: { ...f.payload, checkpoint_id: 'checkpoint-tampered' } };
  const result = verifySyntheticSignedCheckpoint(tampered, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_SIGNATURE_INVALID');
});

test('checkpoint envelope rejects unsigned extension fields', () => {
  const f = signedCheckpointFixture();
  const result = verifySyntheticSignedCheckpoint({
    ...f.envelope, unsigned_metadata: 'not covered by signature'
  }, f.context, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_ENVELOPE_INVALID');
});

test('checkpoint key registry rejects accessor entries without invoking getters', () => {
  const f = signedCheckpointFixture();
  let getterCalled = false;
  const registry = {};
  Object.defineProperty(registry, 'ephemeral-checkpoint-key', {
    get() { getterCalled = true; return f.keyRegistry['ephemeral-checkpoint-key']; }
  });
  const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');
  assert.equal(getterCalled, false);
});
test('checkpoint key metadata rejects accessor properties without invoking getters', () => {
  const f = signedCheckpointFixture();
  let getterCalled = false;
  const key = { ...f.keyRegistry['ephemeral-checkpoint-key'] };
  delete key.status;
  Object.defineProperty(key, 'status', { get() { getterCalled = true; return 'active'; } });
  const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, { 'ephemeral-checkpoint-key': key });
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');
  assert.equal(getterCalled, false);
});
test('checkpoint verifier rejects array-shaped context records', () => {
  const f = signedCheckpointFixture();
  const result = verifySyntheticSignedCheckpoint(f.envelope, [], f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_INPUT_INVALID');
});

test('checkpoint verifier rejects array-shaped key registries', () => {
  const f = signedCheckpointFixture();
  const registry = [];
  Object.defineProperty(registry, 'ephemeral-checkpoint-key', {
    value: f.keyRegistry['ephemeral-checkpoint-key'],
    enumerable: true
  });
  const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_INPUT_INVALID');
});

test('checkpoint verifier rejects Proxy-backed key registry without invoking traps', () => {
  const f = signedCheckpointFixture();
  let trapCalled = false;
  const registry = new Proxy(f.keyRegistry, {
    ownKeys() { trapCalled = true; throw new Error('unexpected ownKeys'); },
    getOwnPropertyDescriptor() { trapCalled = true; throw new Error('unexpected descriptor'); }
  });
  const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_INPUT_INVALID');
  assert.equal(trapCalled, false);
});

test('checkpoint verifier rejects signing-key metadata with unknown extension fields', () => {
  const f = signedCheckpointFixture();
  const key = f.keyRegistry['ephemeral-checkpoint-key'];
  const registry = {
    ...f.keyRegistry,
    'ephemeral-checkpoint-key': { ...key, unexpected: 'ignored-field' }
  };
  const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');
});

test('checkpoint verifier rejects Proxy-backed key metadata without invoking traps', () => {
  const f = signedCheckpointFixture();
  let trapCalled = false;
  const key = new Proxy(f.keyRegistry['ephemeral-checkpoint-key'], {
    getOwnPropertyDescriptor() { trapCalled = true; throw new Error('unexpected descriptor'); }
  });
  const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, {
    'ephemeral-checkpoint-key': key
  });
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');
  assert.equal(trapCalled, false);
});

test('checkpoint verifier rejects non-string and non-canonical key validity bounds', () => {
  const f = signedCheckpointFixture();
  for (const bounds of [
    { not_before: new Date('2026-12-22T17:00:00Z'), expires_at: f.keyRegistry['ephemeral-checkpoint-key'].expires_at },
    { not_before: 123, expires_at: f.keyRegistry['ephemeral-checkpoint-key'].expires_at },
    { not_before: '2026-12-22T17:00:00+00:00', expires_at: f.keyRegistry['ephemeral-checkpoint-key'].expires_at },
    { not_before: f.keyRegistry['ephemeral-checkpoint-key'].not_before, expires_at: '2026-12-23T18:00:00' }
  ]) {
    const key = { ...f.keyRegistry['ephemeral-checkpoint-key'], ...bounds };
    const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, {
      'ephemeral-checkpoint-key': key
    });
    assert.equal(result.verified, false);
    assert.equal(result.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');
  }
});

test('checkpoint key registry does not resolve inherited properties', () => {
  const f = signedCheckpointFixture();
  const registry = Object.create({
    'ephemeral-checkpoint-key': f.keyRegistry['ephemeral-checkpoint-key']
  });
  const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');
});

test('checkpoint key identifier is cryptographically bound to the signed envelope', () => {
  const f = signedCheckpointFixture();
  const substituted = {
    ...f.envelope,
    key_id: 'unregistered-substitute-key'
  };
  const registry = {
    ...f.keyRegistry,
    'unregistered-substitute-key': {
      ...f.keyRegistry['ephemeral-checkpoint-key']
    }
  };
  const result = verifySyntheticSignedCheckpoint(substituted, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_SIGNATURE_INVALID');
});

test('checkpoint signed by a different key is rejected', () => {
  const f = signedCheckpointFixture();
  const wrongRegistry = {
    ...f.keyRegistry,
    'ephemeral-checkpoint-key': {
      ...f.keyRegistry['ephemeral-checkpoint-key'],
      publicKeyPem: f.other.publicKey.export({ type: 'spki', format: 'pem' })
    }
  };
  const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, wrongRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_SIGNATURE_INVALID');
});

test('stale checkpoint sequence is rejected against the expected next sequence', () => {
  const f = signedCheckpointFixture();
  const result = verifySyntheticSignedCheckpoint(f.envelope, {
    ...f.context, expectedSequence: 8, minimumSequence: 8
  }, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_STALE_OR_REPLAYED');
});

test('replaying an already accepted checkpoint is rejected by advanced sequence context', () => {
  const f = signedCheckpointFixture();
  const first = verifySyntheticSignedCheckpoint(f.envelope, f.context, f.keyRegistry);
  assert.equal(first.verified, true);
  const replay = verifySyntheticSignedCheckpoint(f.envelope, {
    ...f.context, expectedSequence: 8, minimumSequence: 8,
    expectedPreviousCheckpointHash: '9'.repeat(64)
  }, f.keyRegistry);
  assert.equal(replay.verified, false);
  assert.equal(replay.reason, 'CHECKPOINT_STALE_OR_REPLAYED');
});

test('expired checkpoint is rejected even when signature and chain context are valid', () => {
  const f = signedCheckpointFixture();
  const result = verifySyntheticSignedCheckpoint(f.envelope, {
    ...f.context, now: '2026-12-22T18:20:00Z', maximumAgeMs: 5 * 60 * 1000
  }, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_EXPIRED');
});

test('checkpoint time policy fails closed when maximum age is missing', () => {
  const f = signedCheckpointFixture();
  const { maximumAgeMs, ...incomplete } = f.context;
  const result = verifySyntheticSignedCheckpoint(f.envelope, incomplete, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_TIME_INVALID');
});

test('checkpoint previous-hash mismatch is rejected', () => {
  const f = signedCheckpointFixture();
  const result = verifySyntheticSignedCheckpoint(f.envelope, {
    ...f.context, expectedPreviousCheckpointHash: 'a'.repeat(64)
  }, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_CHAIN_MISMATCH');
});

test('checkpoint policy version or digest must match the authoritative expected state', () => {
  const f = signedCheckpointFixture();
  const wrongVersion = verifySyntheticSignedCheckpoint(f.envelope, {
    ...f.context, expectedVersion: '1.6.9'
  }, f.keyRegistry);
  assert.equal(wrongVersion.verified, false);
  assert.equal(wrongVersion.reason, 'CHECKPOINT_STATE_MISMATCH');
  const wrongDigest = verifySyntheticSignedCheckpoint(f.envelope, {
    ...f.context, expectedDigest: '8'.repeat(64)
  }, f.keyRegistry);
  assert.equal(wrongDigest.verified, false);
  assert.equal(wrongDigest.reason, 'CHECKPOINT_STATE_MISMATCH');
});

test('checkpoint epoch must match the authoritative witness epoch', () => {
  const f = signedCheckpointFixture();
  const result = verifySyntheticSignedCheckpoint(f.envelope, {
    ...f.context, expectedEpoch: 4
  }, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_EPOCH_MISMATCH');
});

test('checkpoint verification fails closed when expected state is missing', () => {
  const f = signedCheckpointFixture();
  const { expectedDigest, ...incomplete } = f.context;
  const result = verifySyntheticSignedCheckpoint(f.envelope, incomplete, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_EXPECTED_STATE_INVALID');
});

test('checkpoint witness or policy substitution is rejected', () => {
  const f = signedCheckpointFixture();
  const result = verifySyntheticSignedCheckpoint(f.envelope, {
    ...f.context, witnessId: 'other-witness'
  }, f.keyRegistry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_SCOPE_MISMATCH');
});

test('checkpoint verifier rejects a fresh acceptance attempt after signing-key revocation', () => {
  const f = signedCheckpointFixture();
  const beforeRevocation = verifySyntheticSignedCheckpoint(f.envelope, f.context, f.keyRegistry);
  assert.equal(beforeRevocation.verified, true);

  f.keyRegistry['ephemeral-checkpoint-key'].status = 'revoked';
  const afterRevocation = verifySyntheticSignedCheckpoint(f.envelope, f.context, f.keyRegistry);
  assert.equal(afterRevocation.verified, false);
  assert.equal(afterRevocation.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');
});

test('checkpoint verification primitive does not revoke an already-issued attestation', () => {
  const f = signedCheckpointFixture();
  const attestation = verifySyntheticSignedCheckpoint(f.envelope, f.context, f.keyRegistry);
  assert.equal(attestation.verified, true);
  assert.equal(isVerifiedSyntheticCheckpoint(attestation), true);

  f.keyRegistry['ephemeral-checkpoint-key'].status = 'revoked';
  const fresh = verifySyntheticSignedCheckpoint(f.envelope, f.context, f.keyRegistry);
  assert.equal(fresh.verified, false);
  assert.equal(fresh.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');

  // Characterizes the verifier-only API: it has no revocation authority over prior attestations.
  assert.equal(isVerifiedSyntheticCheckpoint(attestation), true);
});

test('checkpoint verification primitive alone does not prevent replay with caller-reused context', () => {
  const f = signedCheckpointFixture();
  const first = verifySyntheticSignedCheckpoint(f.envelope, f.context, f.keyRegistry);
  const replay = verifySyntheticSignedCheckpoint(f.envelope, f.context, f.keyRegistry);
  assert.equal(first.verified, true);
  assert.equal(replay.verified, true);
  assert.equal(first.checkpointId, replay.checkpointId);
  assert.equal(first.sequence, replay.sequence);
  // Replay prevention belongs to a durable authoritative acceptance transaction, not this verifier.
});

test('checkpoint key rotation accepts the new active key and rejects the revoked old key', () => {
  const f = signedCheckpointFixture();
  const rotated = crypto.generateKeyPairSync('ed25519');
  const rotatedKeyId = 'ephemeral-checkpoint-key-v2';
  const rotatedEnvelope = createSyntheticSignedCheckpoint(
    f.payload,
    rotatedKeyId,
    rotated.privateKey.export({ type: 'pkcs8', format: 'pem' })
  );
  const rotatedRegistry = {
    'ephemeral-checkpoint-key': {
      ...f.keyRegistry['ephemeral-checkpoint-key'],
      status: 'revoked'
    },
    [rotatedKeyId]: {
      algorithm: 'Ed25519',
      purpose: 'ils-aes-policy-checkpoint',
      status: 'active',
      not_before: '2026-12-22T17:00:00Z',
      expires_at: '2026-12-23T18:00:00Z',
      publicKeyPem: rotated.publicKey.export({ type: 'spki', format: 'pem' })
    }
  };

  const oldResult = verifySyntheticSignedCheckpoint(f.envelope, f.context, rotatedRegistry);
  assert.equal(oldResult.verified, false);
  assert.equal(oldResult.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');

  const newResult = verifySyntheticSignedCheckpoint(rotatedEnvelope, f.context, rotatedRegistry);
  assert.equal(newResult.verified, true);
  assert.equal(newResult.checkpointId, f.payload.checkpoint_id);
});

test('checkpoint signing key validity window includes not-before and excludes expiry', () => {
  const f = signedCheckpointFixture();
  const key = f.keyRegistry['ephemeral-checkpoint-key'];
  const notBeforeRegistry = {
    ...f.keyRegistry,
    'ephemeral-checkpoint-key': { ...key, not_before: f.context.now }
  };
  const atNotBefore = verifySyntheticSignedCheckpoint(f.envelope, f.context, notBeforeRegistry);
  assert.equal(atNotBefore.verified, true);

  const expiryRegistry = {
    ...f.keyRegistry,
    'ephemeral-checkpoint-key': { ...key, expires_at: f.context.now }
  };
  const atExpiry = verifySyntheticSignedCheckpoint(f.envelope, f.context, expiryRegistry);
  assert.equal(atExpiry.verified, false);
  assert.equal(atExpiry.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');
});

test('checkpoint signing key with malformed validity bounds is rejected', () => {
  const f = signedCheckpointFixture();
  const registry = {
    ...f.keyRegistry,
    'ephemeral-checkpoint-key': {
      ...f.keyRegistry['ephemeral-checkpoint-key'],
      not_before: 'not-a-timestamp'
    }
  };
  const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');
});

test('checkpoint signer rejects non-canonical or impossible UTC issued_at timestamps', () => {
  const f = signedCheckpointFixture();
  for (const issuedAt of [
    '2026-12-22',
    'December 22, 2026 18:00:00 UTC',
    '2026-02-30T18:00:00Z',
    '2026-12-22T18:00:00+00:00',
    '2026-12-22T18:00:00'
  ]) {
    assert.throws(() => createSyntheticSignedCheckpoint(
      { ...f.payload, issued_at: issuedAt },
      'ephemeral-checkpoint-key',
      f.signer.privateKey.export({ type: 'pkcs8', format: 'pem' })
    ), /SYNTHETIC_CHECKPOINT_PAYLOAD_INVALID/);
  }
});

test('checkpoint verifier rejects non-canonical current-time timestamps', () => {
  const f = signedCheckpointFixture();
  for (const now of [
    'December 22, 2026 18:05:00 UTC',
    '2026-12-22T18:05:00+00:00',
    '2026-12-22T18:05:00'
  ]) {
    const result = verifySyntheticSignedCheckpoint(f.envelope, {
      ...f.context, now
    }, f.keyRegistry);
    assert.equal(result.verified, false);
    assert.equal(result.reason, 'CHECKPOINT_TIME_INVALID');
  }
});

test('checkpoint verifier rejects impossible key validity timestamps', () => {
  const f = signedCheckpointFixture();
  const registry = {
    ...f.keyRegistry,
    'ephemeral-checkpoint-key': {
      ...f.keyRegistry['ephemeral-checkpoint-key'],
      expires_at: '2026-02-30T18:00:00Z'
    }
  };
  const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');
});

test('checkpoint key with wrong purpose or revoked status is rejected', () => {
  const f = signedCheckpointFixture();
  const registry = {
    ...f.keyRegistry,
    'ephemeral-checkpoint-key': {
      ...f.keyRegistry['ephemeral-checkpoint-key'],
      purpose: 'ils-aes-human-approval',
      status: 'revoked'
    }
  };
  const result = verifySyntheticSignedCheckpoint(f.envelope, f.context, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'CHECKPOINT_SIGNING_KEY_UNTRUSTED');
});

test('forged checkpoint attestation copy has no private verification provenance', () => {
  const f = signedCheckpointFixture();
  const verified = verifySyntheticSignedCheckpoint(f.envelope, f.context, f.keyRegistry);
  assert.equal(isVerifiedSyntheticCheckpoint(verified), true);
  assert.equal(isVerifiedSyntheticCheckpoint({ ...verified }), false);
});
