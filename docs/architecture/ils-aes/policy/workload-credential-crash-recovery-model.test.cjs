'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { STAGES, decideCrashRecovery } = require('./workload-credential-crash-recovery-model.cjs');

test('every documented crash stage has a fail-closed decision', () => {
  assert.deepEqual(STAGES, [
    'BEFORE_INTENT',
    'INTENT_PERSISTED_BEFORE_WITNESS',
    'WITNESS_OUTCOME_UNKNOWN',
    'WITNESS_REJECTED',
    'WITNESS_ADVANCED_LEDGER_PENDING',
    'LEDGER_FINALIZED_RESPONSE_LOST',
    'SINK_FENCING_UNPROVEN'
  ]);
  assert.equal(decideCrashRecovery('BEFORE_INTENT', {}).decision, 'REREAD_CURRENT_STATE');
  assert.equal(decideCrashRecovery('INTENT_PERSISTED_BEFORE_WITNESS', {}).decision,
    'RETRY_SAME_INTENT_ONLY');
  assert.equal(decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', {}).decision,
    'QUERY_WITNESS_BY_SAME_INTENT_ID');
  assert.equal(decideCrashRecovery('SINK_FENCING_UNPROVEN', {}).decision,
    'HOLD_SINK_FENCING_UNPROVEN');
});

test('witness rejection is recorded only when authenticated', () => {
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {}).decision,
    'HOLD_UNAUTHENTICATED_REJECTION');
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {
    authenticatedRejection: true, requestDigestMatches: false
  }).decision, 'HOLD_UNAUTHENTICATED_REJECTION');
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {
    authenticatedRejection: true, requestDigestMatches: true
  }).decision, 'RECORD_REJECTION_NO_ADVANCE');
});

test('witness advance with pending ledger finalizes only on exact checkpoint match', () => {
  assert.equal(decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {}).decision,
    'HOLD_WITNESS_LEDGER_DIVERGENCE');
  assert.equal(decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {
    witnessResponseAuthenticated: true,
    witnessCheckpointMatchesIntent: true,
    requestDigestMatches: false
  }).decision, 'HOLD_WITNESS_LEDGER_DIVERGENCE');
  assert.equal(decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {
    witnessResponseAuthenticated: false,
    witnessCheckpointMatchesIntent: true,
    requestDigestMatches: true
  }).decision, 'HOLD_WITNESS_LEDGER_DIVERGENCE');
  assert.equal(decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {
    witnessResponseAuthenticated: true,
    witnessCheckpointMatchesIntent: true,
    requestDigestMatches: true
  }).decision, 'FINALIZE_SAME_INTENT_ONLY');
});

test('lost response after ledger finalization returns only a matching recorded result', () => {
  assert.equal(decideCrashRecovery('LEDGER_FINALIZED_RESPONSE_LOST', {
    witnessResponseAuthenticated: true,
    witnessCheckpointMatchesLedger: true,
    requestDigestMatches: false
  }).decision, 'HOLD_FINALIZATION_UNPROVEN');
  assert.equal(decideCrashRecovery('LEDGER_FINALIZED_RESPONSE_LOST', {
    witnessResponseAuthenticated: true,
    witnessCheckpointMatchesLedger: true,
    requestDigestMatches: true
  }).decision, 'RETURN_RECORDED_RESULT');
});

test('crash evidence rejects missing, mistyped and unexpected stage fields', () => {
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {}).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', { authenticatedRejection: 'true' }).decision,
    'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {
    authenticatedRejection: true, extra: false
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {
    witnessCheckpointMatchesIntent: true, requestDigestMatches: true
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('LEDGER_FINALIZED_RESPONSE_LOST', {
    witnessCheckpointMatchesLedger: true, requestDigestMatches: true, staleEpoch: false
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('BEFORE_INTENT', { unexpected: true }).decision,
    'HOLD_INVALID_EVIDENCE');
});

test('crash evidence rejects missing, extra and non-boolean fields', () => {
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {
    authenticatedRejection: true
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {
    authenticatedRejection: true,
    requestDigestMatches: true,
    ignored: false
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {
    authenticatedRejection: 'true',
    requestDigestMatches: true
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {
    witnessResponseAuthenticated: true,
    witnessCheckpointMatchesIntent: true,
    requestDigestMatches: 1
  }).decision, 'HOLD_INVALID_EVIDENCE');
});

test('unknown stage and malformed/accessor evidence fail closed without getter execution', () => {
  assert.equal(decideCrashRecovery('UNKNOWN', {}).decision, 'HOLD_INVALID_STAGE');
  assert.equal(decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', null).decision, 'HOLD_INVALID_EVIDENCE');
  let called = false;
  const accessor = {};
  Object.defineProperty(accessor, 'authenticatedRejection', {
    enumerable: true,
    get() { called = true; return true; }
  });
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', accessor).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(called, false);

  let trapCalled = false;
  const proxy = new Proxy({}, {
    getPrototypeOf() { trapCalled = true; throw new Error('unexpected prototype trap'); },
    ownKeys() { trapCalled = true; throw new Error('unexpected keys trap'); }
  });
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', proxy).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(trapCalled, false);
});
