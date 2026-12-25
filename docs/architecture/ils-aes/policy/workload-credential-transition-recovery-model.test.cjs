'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { decideRecovery } = require('./workload-credential-transition-recovery-model.cjs');

const base = {
  witnessStatus: 'ADVANCED',
  ledgerStatus: 'NOT_FINALIZED',
  sameIntentVerified: true,
  tupleAgreement: true
};

test('witness advanced but response or ledger finalization was lost: reconcile same intent', () => {
  assert.deepEqual(decideRecovery(base), { decision: 'RECONCILE_LEDGER_SAME_INTENT' });
});

test('ledger and witness finalized consistently: return only the recorded result', () => {
  assert.deepEqual(decideRecovery({
    ...base, ledgerStatus: 'FINALIZED'
  }), { decision: 'RETURN_RECORDED_RESULT' });
});

test('ledger finalized but witness did not advance: HOLD on authority divergence', () => {
  assert.deepEqual(decideRecovery({
    ...base, witnessStatus: 'NOT_ADVANCED', ledgerStatus: 'FINALIZED'
  }), { decision: 'HOLD_AUTHORITY_DIVERGENCE' });
});

test('witness and ledger both prove no advance: retry only the same intent', () => {
  assert.deepEqual(decideRecovery({
    ...base, witnessStatus: 'NOT_ADVANCED', ledgerStatus: 'NOT_FINALIZED'
  }), { decision: 'RETRY_WITNESS_SAME_INTENT' });
});

test('unknown, unavailable or conflicting authority outcomes fail closed', () => {
  for (const input of [
    { ...base, witnessStatus: 'UNKNOWN' },
    { ...base, witnessStatus: 'UNAVAILABLE' },
    { ...base, ledgerStatus: 'UNKNOWN' },
    { ...base, witnessStatus: 'CONFLICT' },
    { ...base, ledgerStatus: 'CONFLICT' }
  ]) assert.match(decideRecovery(input).decision, /^HOLD_/);
});

test('finalized authorities with mismatching tuples enter HOLD', () => {
  assert.deepEqual(decideRecovery({
    ...base, ledgerStatus: 'FINALIZED', tupleAgreement: false
  }), { decision: 'HOLD_TUPLE_MISMATCH' });
});

test('unverified intent never authorizes retry or result return', () => {
  assert.deepEqual(decideRecovery({
    ...base, sameIntentVerified: false, ledgerStatus: 'FINALIZED'
  }), { decision: 'HOLD_INTENT_NOT_VERIFIED' });
});

test('malformed, accessor and proxy inputs fail closed without executing getters or traps', () => {
  assert.deepEqual(decideRecovery(null), { decision: 'HOLD_INVALID_RECOVERY_INPUT' });
  assert.deepEqual(decideRecovery({ ...base, witnessStatus: 'MAYBE' }),
    { decision: 'HOLD_INVALID_RECOVERY_INPUT' });

  let getterCalled = false;
  const accessor = { ...base };
  Object.defineProperty(accessor, 'tupleAgreement', {
    enumerable: true,
    get() { getterCalled = true; return true; }
  });
  assert.deepEqual(decideRecovery(accessor), { decision: 'HOLD_INVALID_RECOVERY_INPUT' });
  assert.equal(getterCalled, false);

  let trapCalled = false;
  const proxy = new Proxy({ ...base }, {
    ownKeys() { trapCalled = true; throw new Error('trap'); }
  });
  assert.deepEqual(decideRecovery(proxy), { decision: 'HOLD_INVALID_RECOVERY_INPUT' });
  assert.equal(trapCalled, false);
});
