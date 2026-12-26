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
  const receipt = {
    status: 'CONSUMED',
    issuer: credential.issuer,
    jti: credential.jti,
    keyId: credential.keyId,
    keyGeneration: credential.keyGeneration,
    credentialDigest: credential.credentialDigest,
    ledgerSequence: 18
  };
  return { credential, receipt };
}

test('exact structurally matching consumption receipt advances only to separate commit fence', () => {
  const f = fixture();
  assert.deepEqual(classifyCredentialReplayDecision(f.credential, f.receipt), {
    decision: 'READY_FOR_SEPARATE_COMMIT_FENCE',
    reason: 'STRUCTURALLY_MATCHED_CONSUMPTION_RECEIPT_ONLY',
    ledgerSequence: 18
  });
});

test('missing ledger receipt holds and never falls back to local JTI memory', () => {
  const f = fixture();
  assert.equal(classifyCredentialReplayDecision(f.credential, null).reason,
    'DURABLE_LEDGER_RECEIPT_UNAVAILABLE');
});

test('matching replay denial is denied', () => {
  const f = fixture();
  assert.equal(classifyCredentialReplayDecision(f.credential, {
    ...f.receipt, status: 'DENY_REPLAY'
  }).decision, 'DENY');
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
    }).reason, 'LEDGER_RECEIPT_BINDING_MISMATCH');
  }
});

test('unbranded or copied verifier result cannot enter replay acceptance', () => {
  const f = fixture();
  assert.equal(classifyCredentialReplayDecision({ ...f.credential }, f.receipt).reason,
    'CREDENTIAL_NOT_VERIFIED_IN_THIS_PROCESS');
});

test('unknown status and extra or missing fields hold', () => {
  const f = fixture();
  assert.equal(classifyCredentialReplayDecision(f.credential, {
    ...f.receipt, status: 'PENDING'
  }).reason, 'LEDGER_RECEIPT_STATUS_UNRECOGNIZED');
  const { credentialDigest, ...missing } = f.receipt;
  assert.equal(classifyCredentialReplayDecision(f.credential, missing).reason,
    'LEDGER_RECEIPT_SHAPE_INVALID');
  assert.equal(classifyCredentialReplayDecision(f.credential, {
    ...f.receipt, extra: true
  }).reason, 'LEDGER_RECEIPT_SHAPE_INVALID');
});

test('proxy and accessor receipts are rejected without invoking traps or getters', () => {
  const f = fixture();
  let trapCalled = false;
  const proxy = new Proxy(f.receipt, {
    ownKeys() { trapCalled = true; throw new Error('trap'); }
  });
  assert.equal(classifyCredentialReplayDecision(f.credential, proxy).reason,
    'LEDGER_RECEIPT_SHAPE_INVALID');
  assert.equal(trapCalled, false);

  let getterCalled = false;
  const accessor = { ...f.receipt };
  Object.defineProperty(accessor, 'credentialDigest', {
    enumerable: true, get() { getterCalled = true; return f.receipt.credentialDigest; }
  });
  assert.equal(classifyCredentialReplayDecision(f.credential, accessor).reason,
    'LEDGER_RECEIPT_SHAPE_INVALID');
  assert.equal(getterCalled, false);
});
