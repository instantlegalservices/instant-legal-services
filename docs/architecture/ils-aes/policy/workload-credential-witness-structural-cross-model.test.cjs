'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { decideRetry } = require('./workload-credential-transition-retry-model.cjs');
const { decideCrashRecovery } = require('./workload-credential-crash-recovery-model.cjs');
const { bindResponse } = require('./workload-credential-response-envelope-model.cjs');
const { compareMonotonicTuple } = require('./workload-credential-monotonic-tuple-model.cjs');

const request = Object.freeze({
  protocolVersion: 'v1', domain: 'ils-aes:witness', messageType: 'WITNESS_ADVANCE',
  tenantId: 'tenant-a', witnessAudience: 'witness-a', issuerId: 'issuer-a',
  keyId: 'key-a', keyGeneration: 4, transitionId: 'transition-a',
  requestDigest: 'digest-a', predecessorCheckpointId: 'checkpoint-8',
  predecessorSequence: 8, predecessorHash: 'a'.repeat(64)
});
const response = Object.freeze({
  protocolVersion: 'v1', domain: 'ils-aes:witness', messageType: 'WITNESS_RESPONSE',
  tenantId: 'tenant-a', witnessAudience: 'witness-a', issuerId: 'issuer-a',
  keyId: 'key-a', keyGeneration: 4, transitionId: 'transition-a',
  requestDigest: 'digest-a', predecessorCheckpointId: 'checkpoint-8',
  predecessorSequence: 8, predecessorHash: 'a'.repeat(64),
  decision: 'COMMITTED', outcome: 'FINAL', resultingCheckpointId: 'checkpoint-9',
  resultingSequence: 9, resultingHash: 'b'.repeat(64), witnessTerm: 3,
  fencingEpoch: 11, responseId: 'response-a', trustRootVersion: 2,
  signingKeyId: 'witness-signing-2', algorithm: 'reviewed-suite-v1'
});
const previous = Object.freeze({
  issuerId: 'issuer-a', keyId: 'key-a', keyGeneration: 4, revocationEpoch: 2,
  jtiSequence: 8, witnessTerm: 3, fencingEpoch: 11,
  checkpointId: 'checkpoint-8', checkpointHash: 'a'.repeat(64)
});
const candidate = Object.freeze({
  issuerId: 'issuer-a', keyId: 'key-a', keyGeneration: 4, revocationEpoch: 2,
  jtiSequence: 9, witnessTerm: 3, fencingEpoch: 11,
  checkpointId: 'checkpoint-9', checkpointHash: 'b'.repeat(64)
});

test('structural response binding and monotonic candidate never substitute for authentication', () => {
  const retry = decideRetry(null, {
    transitionId: request.transitionId, requestDigest: request.requestDigest
  });
  assert.equal(retry.decision, 'PREPARE_NEW_INTENT');

  const binding = bindResponse(request, response);
  assert.equal(binding.decision, 'STRUCTURALLY_BOUND_COMMITTED');

  const monotonic = compareMonotonicTuple(previous, candidate);
  assert.equal(monotonic.decision, 'MONOTONIC_ADVANCE_CANDIDATE');

  // A structural match is not authenticated witness evidence. Until a real verifier
  // supplies independently authenticated evidence, crash recovery must remain HOLD.
  const recovery = decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {
    witnessResponseAuthenticated: false,
    witnessCheckpointMatchesIntent: false,
    requestDigestMatches: true
  });
  assert.equal(recovery.decision, 'HOLD_WITNESS_LEDGER_DIVERGENCE');
});

test('retry conflict cannot be repaired by a structurally matching response envelope', () => {
  const stored = { transitionId: 'transition-a', requestDigest: 'digest-a' };
  const changed = { transitionId: 'transition-a', requestDigest: 'digest-mutated' };
  assert.equal(decideRetry(stored, changed).decision, 'HOLD_IDEMPOTENCY_CONFLICT');
  assert.equal(bindResponse(request, response).decision, 'STRUCTURALLY_BOUND_COMMITTED');
  const recovery = decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', {
    sameIntentBindingVerified: false
  });
  assert.equal(recovery.decision, 'HOLD_INTENT_BINDING_UNPROVEN');
});

test('monotonic tuple rollback remains HOLD even when response shape is structurally valid', () => {
  const rollback = Object.freeze({ ...candidate, fencingEpoch: 10 });
  assert.equal(bindResponse(request, response).decision, 'STRUCTURALLY_BOUND_COMMITTED');
  assert.equal(compareMonotonicTuple(previous, rollback).decision, 'HOLD_MONOTONIC_ROLLBACK');
});
