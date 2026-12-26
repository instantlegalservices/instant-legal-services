'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { decideJtiLedgerAcceptance } = require('./workload-credential-ledger-acceptance-model.cjs');

const credential = Object.freeze({
  verified: true,
  issuer: 'ils-test-issuer',
  subject: 'runtime:worker:unit-01',
  audience: 'ils-aes-worker',
  environment: 'isolated-test',
  keyId: 'workload-key-01',
  keyGeneration: 7,
  issuedAt: '2026-12-24T23:59:00Z',
  notBefore: '2026-12-24T23:59:00Z',
  expiresAt: '2026-12-25T00:04:00Z',
  jti: 'credential-nonce-0001',
  verification: 'ephemeral_ed25519_signature_and_supplied_registry_only'
});
const digest = 'a'.repeat(64);
const receipt = Object.freeze({
  outcome: 'CONSUMED',
  issuer: credential.issuer,
  jti: credential.jti,
  credentialDigest: digest,
  keyId: credential.keyId,
  keyGeneration: 7,
  ledgerEpoch: 3,
  sequence: 91,
  receiptId: 'ledger-receipt-0091'
});
const decide = (r = receipt, c = credential, d = digest) =>
  decideJtiLedgerAcceptance({ credential: c, receipt: r, credentialDigest: d });

test('matching consumed receipt yields candidate only, never authorization', () => {
  const result = decide();
  assert.equal(result.decision, 'CANDIDATE_FOR_AUTHENTICATED_RECEIPT_AND_COMMIT_FENCE_VALIDATION');
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.hasOwn(result, 'allow'), false);
  assert.equal(Object.hasOwn(result, 'authorized'), false);
});

test('replay, stale key, unavailable ledger and collision fail closed', () => {
  for (const [outcome, reason] of [
    ['REPLAY', 'DENY_REPLAY'],
    ['KEY_STALE', 'DENY_KEY_STALE'],
    ['UNAVAILABLE', 'HOLD_LEDGER_UNAVAILABLE'],
    ['JTI_COLLISION', 'HOLD_JTI_COLLISION'],
    ['UNKNOWN', 'HOLD_UNKNOWN_LEDGER_OUTCOME']
  ]) assert.equal(decide({ ...receipt, outcome }).reason, reason);
});

test('receipt must bind issuer, JTI, digest, key ID and generation exactly', () => {
  for (const patch of [
    { issuer: 'other-issuer' },
    { jti: 'other-jti' },
    { credentialDigest: 'b'.repeat(64) },
    { keyId: 'other-key' },
    { keyGeneration: 8 }
  ]) assert.equal(decide({ ...receipt, ...patch }).reason, 'HOLD_LEDGER_BINDING_MISMATCH');
});

test('invalid ledger epoch, sequence and receipt ID are rejected', () => {
  for (const patch of [
    { ledgerEpoch: 0 }, { ledgerEpoch: Number.MAX_SAFE_INTEGER + 1 },
    { sequence: 0 }, { sequence: 1.5 }, { receiptId: '../receipt' }
  ]) assert.equal(decide({ ...receipt, ...patch }).reason, 'HOLD_LEDGER_POSITION_INVALID');
});

test('malformed credential, digest, extra fields and accessors fail closed', () => {
  assert.equal(decide(receipt, { ...credential, verified: false }).reason,
    'LEDGER_CREDENTIAL_NOT_VERIFIED_OR_MALFORMED');
  assert.equal(decide(receipt, credential, 'not-a-digest').reason, 'LEDGER_CREDENTIAL_NOT_VERIFIED_OR_MALFORMED');
  assert.equal(decide({ ...receipt, extra: true }).reason, 'LEDGER_RECEIPT_MALFORMED');
  let getterCalled = false;
  const hostile = { ...credential };
  Object.defineProperty(hostile, 'issuer', { enumerable: true, get() { getterCalled = true; return credential.issuer; } });
  assert.equal(decide(receipt, hostile).reason, 'LEDGER_CREDENTIAL_NOT_VERIFIED_OR_MALFORMED');
  assert.equal(getterCalled, false);
});

test('proxy inputs are rejected without invoking traps', () => {
  let called = false;
  const hostile = new Proxy({}, { ownKeys() { called = true; throw new Error('trap'); } });
  assert.equal(decideJtiLedgerAcceptance(hostile).reason, 'LEDGER_DECISION_INPUT_INVALID');
  assert.equal(called, false);
});

test('input objects remain unchanged and repeated decisions are deterministic', () => {
  const before = JSON.stringify({ credential, receipt, digest });
  const first = decide();
  const second = decide();
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify({ credential, receipt, digest }), before);
});
