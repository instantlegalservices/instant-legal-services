'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { bindResponse } = require('./workload-credential-response-envelope-model.cjs');

const request = Object.freeze({
  protocolVersion: 'v1', domain: 'ils-aes:witness', messageType: 'WITNESS_ADVANCE',
  tenantId: 'tenant-a', witnessAudience: 'witness-a', issuerId: 'issuer-a',
  keyId: 'key-a', keyGeneration: 4, transitionId: 'transition-a',
  requestDigest: 'digest-a', predecessorCheckpointId: 'checkpoint-8',
  predecessorSequence: 8, predecessorHash: 'a'.repeat(64)
});
const response = (overrides = {}) => ({
  protocolVersion: 'v1', domain: 'ils-aes:witness', messageType: 'WITNESS_RESPONSE',
  tenantId: 'tenant-a', witnessAudience: 'witness-a', issuerId: 'issuer-a',
  keyId: 'key-a', keyGeneration: 4, transitionId: 'transition-a',
  requestDigest: 'digest-a', predecessorCheckpointId: 'checkpoint-8',
  predecessorSequence: 8, predecessorHash: 'a'.repeat(64),
  decision: 'COMMITTED', outcome: 'FINAL', resultingCheckpointId: 'checkpoint-9',
  resultingSequence: 9, resultingHash: 'b'.repeat(64), witnessTerm: 3,
  fencingEpoch: 11, responseId: 'response-a', trustRootVersion: 2,
  signingKeyId: 'witness-signing-2', algorithm: 'reviewed-suite-v1',
  ...overrides
});

test('exact structural request-response binding is accepted without claiming authentication', () => {
  assert.deepEqual(bindResponse(request, response()),
    { decision: 'STRUCTURALLY_BOUND_COMMITTED' });
});

test('unknown outcome is HOLD and never committed', () => {
  assert.deepEqual(bindResponse(request, response({ decision: 'UNKNOWN', outcome: 'UNRESOLVED' })),
    { decision: 'HOLD_OUTCOME_UNRESOLVED' });
});

test('request digest, tenant, audience, lineage and predecessor substitutions are held', () => {
  for (const field of ['requestDigest', 'tenantId', 'witnessAudience', 'issuerId',
    'keyId', 'keyGeneration', 'transitionId', 'predecessorCheckpointId',
    'predecessorSequence', 'predecessorHash', 'protocolVersion', 'domain']) {
    const changed = response({ [field]: field === 'keyGeneration' || field === 'predecessorSequence'
      ? response()[field] + 1 : 'substituted' });
    assert.equal(bindResponse(request, changed).decision, 'HOLD_REQUEST_RESPONSE_MISMATCH', field);
  }
});

test('unknown decisions, invalid outcome combinations and wrong response type are held', () => {
  assert.equal(bindResponse(request, response({ decision: 'ALLOW' })).decision, 'HOLD_INVALID_ENVELOPE');
  assert.equal(bindResponse(request, response({ decision: 'COMMITTED', outcome: 'NO_ADVANCE' })).decision,
    'HOLD_DECISION_STATE_CONFLICT');
  assert.equal(bindResponse(request, response({ decision: 'REJECTED', outcome: 'FINAL' })).decision,
    'HOLD_DECISION_STATE_CONFLICT');
  assert.equal(bindResponse(request, response({ messageType: 'WITNESS_ADVANCE' })).decision,
    'HOLD_RESPONSE_TYPE_MISMATCH');
});

test('committed response must advance exactly one sequence', () => {
  assert.equal(bindResponse(request, response({ resultingSequence: 10 })).decision,
    'HOLD_CHECKPOINT_SEQUENCE_INVALID');
});

test('rejected response cannot claim a checkpoint advance', () => {
  assert.equal(bindResponse(request, response({
    decision: 'REJECTED', outcome: 'NO_ADVANCE', resultingCheckpointId: 'checkpoint-9',
    resultingSequence: 9, resultingHash: 'b'.repeat(64)
  })).decision, 'HOLD_REJECTION_ADVANCED_CHECKPOINT');
});

test('malformed, extra-field, symbol, accessor and proxy envelopes fail closed', () => {
  assert.equal(bindResponse(request, response({ extra: true })).decision, 'HOLD_INVALID_ENVELOPE');
  const symbol = response(); symbol[Symbol('extra')] = true;
  assert.equal(bindResponse(request, symbol).decision, 'HOLD_INVALID_ENVELOPE');
  const hidden = response(); Object.defineProperty(hidden, 'hidden', { value: true });
  assert.equal(bindResponse(request, hidden).decision, 'HOLD_INVALID_ENVELOPE');
  let getterCalled = false;
  const accessor = response();
  Object.defineProperty(accessor, 'transitionId', {
    enumerable: true, get() { getterCalled = true; return 'transition-a'; }
  });
  assert.equal(bindResponse(request, accessor).decision, 'HOLD_INVALID_ENVELOPE');
  assert.equal(getterCalled, false);
  let trapCalled = false;
  const proxy = new Proxy(response(), {
    ownKeys() { trapCalled = true; throw new Error('trap'); }
  });
  assert.equal(bindResponse(request, proxy).decision, 'HOLD_INVALID_ENVELOPE');
  assert.equal(trapCalled, false);
});

test('request and response inputs are not mutated', () => {
  const r = response(), before = structuredClone(r);
  bindResponse(request, r);
  assert.deepEqual(r, before);
});


test('committed response must advance checkpoint ID and hash as well as sequence', () => {
  assert.equal(bindResponse(request, response({
    resultingCheckpointId: 'checkpoint-8'
  })).decision, 'HOLD_CHECKPOINT_NOT_ADVANCED');
  assert.equal(bindResponse(request, response({
    resultingHash: 'a'.repeat(64)
  })).decision, 'HOLD_CHECKPOINT_NOT_ADVANCED');
});

test('sequence overflow cannot be accepted as a committed advance', () => {
  const maxRequest = Object.freeze({ ...request, predecessorSequence: Number.MAX_SAFE_INTEGER });
  assert.equal(bindResponse(maxRequest, response({
    predecessorSequence: Number.MAX_SAFE_INTEGER,
    resultingSequence: Number.MAX_SAFE_INTEGER
  })).decision, 'HOLD_CHECKPOINT_SEQUENCE_INVALID');
});
