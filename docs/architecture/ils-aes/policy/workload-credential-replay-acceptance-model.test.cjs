'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  verifyWorkloadCredential,
  createSyntheticSignedWorkloadCredential
} = require('./workload-credential-verifier-prototype.cjs');
const {
  classifyCredentialReplayDecision
} = require('./workload-credential-replay-acceptance-model.cjs');
const { createSyntheticLeaseAuthority } = require('./lease-authority.cjs');
const { createSyntheticFencedWorkspace } = require('./fenced-workspace-sink.cjs');

const CONTEXT = Object.freeze({
  now: '2026-12-25T00:00:00Z',
  expectedIssuer: 'ils-test-issuer',
  expectedSubject: 'runtime:worker:unit-01',
  expectedAudience: 'ils-aes-worker',
  expectedEnvironment: 'isolated-test'
});

function fixture() {
  const pair = crypto.generateKeyPairSync('ed25519');
  const payload = {
    issuer: CONTEXT.expectedIssuer,
    subject: CONTEXT.expectedSubject,
    audience: CONTEXT.expectedAudience,
    environment: CONTEXT.expectedEnvironment,
    issued_at: '2026-12-24T23:59:00Z',
    not_before: '2026-12-24T23:59:00Z',
    expires_at: '2026-12-25T00:04:00Z',
    jti: 'replay-test-0001',
    key_generation: 4
  };
  const registry = {
    'worker-key-04': {
      algorithm: 'Ed25519',
      purpose: 'ils-aes-workload-authentication',
      status: 'active',
      generation: 4,
      public_key_pem: pair.publicKey.export({ type: 'spki', format: 'pem' }),
      not_before: '2026-12-24T00:00:00Z',
      expires_at: '2027-01-01T00:00:00Z'
    }
  };
  const source = createSyntheticSignedWorkloadCredential(payload, 'worker-key-04', pair.privateKey);
  const credential = verifyWorkloadCredential(source, CONTEXT, registry);
  const operationDescriptor = {
    operation: 'create_file',
    path: 'workspace/report.txt',
    content: 'example'
  };
  const operationBinding = {
    operationId: 'op-replay-test-01',
    operationDescriptor
  };
  const operationDigest = crypto.createHash('sha256')
    .update(require('./trusted-input-adapter.cjs').canonicalize(operationDescriptor), 'utf8')
    .digest('hex');
  const receipt = {
    status: 'CONSUMED',
    issuer: credential.issuer,
    jti: credential.jti,
    keyId: credential.keyId,
    keyGeneration: credential.keyGeneration,
    credentialDigest: credential.credentialDigest,
    ledgerSequence: 18,
    operationId: operationBinding.operationId,
    operationDigest
  };
  return { credential, receipt, operationBinding };
}

test('exact structurally matching consumption receipt advances only to separate commit fence', () => {
  const f = fixture();
  assert.deepEqual(classifyCredentialReplayDecision(f.credential, f.receipt, f.operationBinding), {
    decision: 'READY_FOR_SEPARATE_COMMIT_FENCE',
    reason: 'STRUCTURALLY_MATCHED_CONSUMPTION_RECEIPT_ONLY',
    ledgerSequence: 18
  });
});

test('missing ledger receipt holds and never falls back to local JTI memory', () => {
  const f = fixture();
  assert.equal(classifyCredentialReplayDecision(f.credential, null, f.operationBinding).reason,
    'DURABLE_LEDGER_RECEIPT_UNAVAILABLE');
});

test('matching replay denial is denied', () => {
  const f = fixture();
  assert.equal(classifyCredentialReplayDecision(f.credential, {
    ...f.receipt, status: 'DENY_REPLAY'
  }, f.operationBinding).decision, 'DENY');
});

test('digest, identity, generation and sequence mismatches hold', () => {
  const f = fixture();
  const variants = [
    { credentialDigest: '0'.repeat(64) },
    { issuer: 'other-issuer' },
    { jti: 'other-jti' },
    { keyId: 'other-key' },
    { keyGeneration: 5 },
    { ledgerSequence: 0 }
  ];
  for (const patch of variants) {
    assert.equal(classifyCredentialReplayDecision(f.credential, {
      ...f.receipt, ...patch
    }, f.operationBinding).reason, 'LEDGER_RECEIPT_BINDING_MISMATCH');
  }
});

test('receipt must bind the exact operation identity and canonical operation digest', () => {
  const f = fixture();
  assert.equal(classifyCredentialReplayDecision(f.credential, f.receipt, {
    ...f.operationBinding, operationId: 'other-operation'
  }).reason, 'LEDGER_RECEIPT_BINDING_MISMATCH');
  assert.equal(classifyCredentialReplayDecision(f.credential, {
    ...f.receipt, operationDigest: 'd'.repeat(64)
  }, f.operationBinding).reason, 'LEDGER_RECEIPT_BINDING_MISMATCH');
  assert.equal(classifyCredentialReplayDecision(f.credential, f.receipt, {
    ...f.operationBinding, operationDescriptor: { operation: 'delete_file' }
  }).reason, 'LEDGER_RECEIPT_BINDING_MISMATCH');
  assert.equal(classifyCredentialReplayDecision(f.credential, f.receipt, {
    ...f.operationBinding, operationDescriptor: null
  }).reason, 'OPERATION_BINDING_INVALID');
});

test('unbranded or copied verifier result cannot enter replay acceptance', () => {
  const f = fixture();
  assert.equal(classifyCredentialReplayDecision({ ...f.credential }, f.receipt, f.operationBinding).reason,
    'CREDENTIAL_NOT_VERIFIED_IN_THIS_PROCESS');
});

test('unknown status and extra or missing fields hold', () => {
  const f = fixture();
  assert.equal(classifyCredentialReplayDecision(f.credential, {
    ...f.receipt, status: 'PENDING'
  }, f.operationBinding).reason, 'LEDGER_RECEIPT_STATUS_UNRECOGNIZED');
  const { credentialDigest, ...missing } = f.receipt;
  assert.equal(classifyCredentialReplayDecision(f.credential, missing, f.operationBinding).reason,
    'LEDGER_RECEIPT_SHAPE_INVALID');
  assert.equal(classifyCredentialReplayDecision(f.credential, {
    ...f.receipt, extra: true
  }, f.operationBinding).reason, 'LEDGER_RECEIPT_SHAPE_INVALID');
});

test('proxy and accessor receipts are rejected without invoking traps or getters', () => {
  const f = fixture();
  let trapCalled = false;
  const proxy = new Proxy(f.receipt, {
    ownKeys() { trapCalled = true; throw new Error('trap'); }
  });
  assert.equal(classifyCredentialReplayDecision(f.credential, proxy, f.operationBinding).reason,
    'LEDGER_RECEIPT_SHAPE_INVALID');
  assert.equal(trapCalled, false);

  let getterCalled = false;
  const accessor = { ...f.receipt };
  Object.defineProperty(accessor, 'credentialDigest', {
    enumerable: true, get() { getterCalled = true; return f.receipt.credentialDigest; }
  });
  assert.equal(classifyCredentialReplayDecision(f.credential, accessor, f.operationBinding).reason,
    'LEDGER_RECEIPT_SHAPE_INVALID');
  assert.equal(getterCalled, false);
});

test('replay receipt classification alone cannot authorize a fenced workspace mutation', () => {
  const f = fixture();
  const replayDecision = classifyCredentialReplayDecision(f.credential, f.receipt, f.operationBinding);
  assert.equal(replayDecision.decision, 'READY_FOR_SEPARATE_COMMIT_FENCE');

  const workspaceId = 'workspace-replay-boundary-01';
  const taskHash = 'a'.repeat(64);
  const sourceRevision = 'b'.repeat(40);
  const now = '2026-12-25T00:00:00Z';
  const authority = createSyntheticLeaseAuthority(JSON.stringify({
    schema_version: '1.0.0', max_ttl_seconds: 120, max_active_leases: 10
  }));
  const target = createSyntheticFencedWorkspace(JSON.stringify({
    schema_version: '1.0.0', workspace_id: workspaceId, generation: 1,
    task_hash: taskHash, source_revision: sourceRevision,
    allowed_paths: ['workspace'], denied_paths: ['workspace/secrets'],
    max_files: 8, max_bytes: 1024,
    initial_files: [{ path: 'workspace/readme.txt', content: 'hello' }],
    symlinks: []
  }), authority);
  const result = target.execute(JSON.stringify({
    workspace_id: workspaceId, generation: 1, task_hash: taskHash,
    source_revision: sourceRevision, operation: 'create_file',
    path: 'workspace/new.txt', content: 'must-not-write',
    idempotency_key: 'replay-boundary-effect-01'
  }), JSON.stringify(replayDecision), JSON.stringify({
    schema_version: '1.0.0', kill_switch_generation: 0, now
  }));

  assert.equal(result.outcome, 'DENY');
  assert.equal(target.inspect().version, 0);
  assert.equal(target.inspect().file_count, 1);
  assert.equal(target.auditTrail()[0].outcome, 'DENY');
});
