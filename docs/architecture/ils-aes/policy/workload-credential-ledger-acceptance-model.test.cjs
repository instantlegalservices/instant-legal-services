'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  verifyWorkloadCredential,
  createSyntheticSignedWorkloadCredential
} = require('./workload-credential-verifier-prototype.cjs');
const { decideJtiLedgerAcceptance } = require('./workload-credential-ledger-acceptance-model.cjs');

function fixture() {
  const pair = crypto.generateKeyPairSync('ed25519');
  const context = {
    now: '2026-12-25T00:00:00Z',
    expectedIssuer: 'ils-test-issuer',
    expectedSubject: 'runtime:worker:unit-01',
    expectedAudience: 'ils-aes-worker',
    expectedEnvironment: 'isolated-test'
  };
  const payload = {
    issuer: context.expectedIssuer,
    subject: context.expectedSubject,
    audience: context.expectedAudience,
    environment: context.expectedEnvironment,
    issued_at: '2026-12-24T23:59:00Z',
    not_before: '2026-12-24T23:59:00Z',
    expires_at: '2026-12-25T00:04:00Z',
    jti: 'credential-nonce-0001',
    key_generation: 7
  };
  const keyRegistry = {
    'workload-key-01': {
      algorithm: 'Ed25519',
      purpose: 'ils-aes-workload-authentication',
      status: 'active',
      generation: 7,
      public_key_pem: pair.publicKey.export({ type: 'spki', format: 'pem' }),
      not_before: '2026-12-24T00:00:00Z',
      expires_at: '2027-01-01T00:00:00Z'
    }
  };
  const source = createSyntheticSignedWorkloadCredential(payload, 'workload-key-01', pair.privateKey);
  const credential = verifyWorkloadCredential(source, context, keyRegistry);
  assert.equal(credential.verified, true);
  const receipt = Object.freeze({
    outcome: 'CONSUMED',
    issuer: credential.issuer,
    jti: credential.jti,
    credentialDigest: credential.credentialDigest,
    keyId: credential.keyId,
    keyGeneration: credential.keyGeneration,
    ledgerEpoch: 3,
    sequence: 91,
    receiptId: 'ledger-receipt-0091'
  });
  return { credential, receipt };
}
const decide = (receiptPatch = {}, credentialPatch = {}) => {
  const f = fixture();
  const credential = Object.keys(credentialPatch).length
    ? { ...f.credential, ...credentialPatch } : f.credential;
  return decideJtiLedgerAcceptance({ credential, receipt: { ...f.receipt, ...receiptPatch } });
};

test('only a real process-local verifier result can reach candidate receipt validation', () => {
  const f = fixture();
  const result = decideJtiLedgerAcceptance({ credential: f.credential, receipt: f.receipt });
  assert.equal(result.decision, 'CANDIDATE_FOR_AUTHENTICATED_RECEIPT_AND_COMMIT_FENCE_VALIDATION');
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.hasOwn(result, 'allow'), false);
  assert.equal(Object.hasOwn(result, 'authorized'), false);
  assert.equal(decideJtiLedgerAcceptance({
    credential: { ...f.credential }, receipt: f.receipt
  }).reason, 'LEDGER_CREDENTIAL_NOT_VERIFIED_OR_MALFORMED');
});

test('replay, stale key, unavailable ledger and collision fail closed', () => {
  for (const [outcome, reason] of [
    ['REPLAY', 'DENY_REPLAY'],
    ['KEY_STALE', 'DENY_KEY_STALE'],
    ['UNAVAILABLE', 'HOLD_LEDGER_UNAVAILABLE'],
    ['JTI_COLLISION', 'HOLD_JTI_COLLISION'],
    ['UNKNOWN', 'HOLD_UNKNOWN_LEDGER_OUTCOME']
  ]) assert.equal(decide({ outcome }).reason, reason);
});

test('receipt must bind issuer, JTI, digest, key ID and generation exactly', () => {
  for (const patch of [
    { issuer: 'other-issuer' },
    { jti: 'other-jti' },
    { credentialDigest: 'b'.repeat(64) },
    { keyId: 'other-key' },
    { keyGeneration: 8 }
  ]) assert.equal(decide(patch).reason, 'HOLD_LEDGER_BINDING_MISMATCH');
});

test('invalid ledger epoch, sequence and receipt ID are rejected', () => {
  for (const patch of [
    { ledgerEpoch: 0 }, { ledgerEpoch: Number.MAX_SAFE_INTEGER + 1 },
    { sequence: 0 }, { sequence: 1.5 }, { receiptId: '../receipt' }
  ]) assert.equal(decide(patch).reason, 'HOLD_LEDGER_POSITION_INVALID');
});

test('credential digest is derived by verifier from exact accepted envelope bytes', () => {
  const f = fixture();
  const otherDigest = f.credential.credentialDigest === 'a'.repeat(64)
    ? 'b'.repeat(64) : 'a'.repeat(64);
  const alteredReceipt = { ...f.receipt, credentialDigest: otherDigest };
  assert.equal(decideJtiLedgerAcceptance({
    credential: f.credential, receipt: alteredReceipt
  }).reason, 'HOLD_LEDGER_BINDING_MISMATCH');
});

test('malformed receipt, extra fields, accessors and proxy inputs fail closed', () => {
  const f = fixture();
  assert.equal(decideJtiLedgerAcceptance({
    credential: f.credential, receipt: { ...f.receipt, extra: true }
  }).reason, 'LEDGER_RECEIPT_MALFORMED');
  let getterCalled = false;
  const hostile = { ...f.receipt };
  Object.defineProperty(hostile, 'issuer', {
    enumerable: true, get() { getterCalled = true; return f.credential.issuer; }
  });
  assert.equal(decideJtiLedgerAcceptance({ credential: f.credential, receipt: hostile }).reason,
    'LEDGER_RECEIPT_MALFORMED');
  assert.equal(getterCalled, false);
  let trapCalled = false;
  const proxy = new Proxy({}, { ownKeys() { trapCalled = true; throw new Error('trap'); } });
  assert.equal(decideJtiLedgerAcceptance(proxy).reason, 'LEDGER_DECISION_INPUT_INVALID');
  assert.equal(trapCalled, false);
});

test('input objects remain unchanged and repeated decisions are deterministic', () => {
  const f = fixture();
  const before = JSON.stringify({ credential: f.credential, receipt: f.receipt });
  const first = decideJtiLedgerAcceptance({ credential: f.credential, receipt: f.receipt });
  const second = decideJtiLedgerAcceptance({ credential: f.credential, receipt: f.receipt });
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify({ credential: f.credential, receipt: f.receipt }), before);
});
