'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { reconcileCredentialRecovery } = require('./workload-credential-recovery-gate.cjs');

const base = Object.freeze({
  issuerId: 'ils-ci-issuer',
  keyId: 'workload-key-1',
  keyGeneration: 8,
  keyStatus: 'active',
  revocationEpoch: 3,
  jtiSequence: 41,
  jtiHeadHash: 'a'.repeat(64)
});
const run = (restored = { ...base }, witness = { ...base }, witnessAvailable = true) =>
  reconcileCredentialRecovery(restored, witness, { witnessAvailable });

test('matching restored and witness floors pass only the structural recovery gate', () => {
  assert.deepEqual(run(), {
    decision: 'READY_FOR_SEPARATE_VALIDATION',
    reason: 'WITNESS_AND_RESTORED_FLOORS_MATCH'
  });
});

test('unavailable witness fails closed', () => {
  assert.equal(run({ ...base }, { ...base }, false).reason, 'WITNESS_UNAVAILABLE');
});

test('backup predating key revocation is held', () => {
  const restored = { ...base, keyGeneration: 7, keyStatus: 'active', revocationEpoch: 2 };
  const witness = { ...base, keyGeneration: 8, keyStatus: 'revoked', revocationEpoch: 3 };
  assert.equal(run(restored, witness).reason, 'RESTORED_KEY_STATE_BEHIND_WITNESS');
});

test('restored key state ahead of witness is treated as an integrity conflict', () => {
  assert.equal(run({ ...base, keyGeneration: 9 }, base).reason, 'RESTORED_KEY_STATE_AHEAD_OF_WITNESS');
});

test('same generation with conflicting key status is held', () => {
  assert.equal(run({ ...base, keyStatus: 'revoked' }, base).reason, 'KEY_STATUS_CONFLICT');
});

test('backup predating JTI consumption is held', () => {
  assert.equal(run({ ...base, jtiSequence: 40, jtiHeadHash: 'b'.repeat(64) }, base).reason,
    'RESTORED_REPLAY_LEDGER_BEHIND_WITNESS');
});

test('restored JTI ledger ahead of witness is held rather than trusted', () => {
  assert.equal(run({ ...base, jtiSequence: 42 }, base).reason,
    'RESTORED_REPLAY_LEDGER_AHEAD_OF_WITNESS');
});

test('equal sequence with different chain head is held', () => {
  assert.equal(run({ ...base, jtiHeadHash: 'c'.repeat(64) }, base).reason,
    'REPLAY_LEDGER_HEAD_CONFLICT');
});

test('cross-issuer or cross-key snapshot substitution is held', () => {
  assert.equal(run({ ...base, issuerId: 'other-issuer' }, base).reason, 'RECOVERY_IDENTITY_MISMATCH');
  assert.equal(run({ ...base, keyId: 'other-key' }, base).reason, 'RECOVERY_IDENTITY_MISMATCH');
});

test('malformed snapshots fail closed', () => {
  assert.equal(run({ ...base, keyGeneration: 0 }, base).reason, 'RECOVERY_SNAPSHOT_INVALID');
  assert.equal(run({ ...base, jtiHeadHash: 'not-a-hash' }, base).reason, 'RECOVERY_SNAPSHOT_INVALID');
  assert.equal(run({ ...base, extra: true }, base).reason, 'RECOVERY_SNAPSHOT_INVALID');
});

test('accessor and Proxy snapshot inputs are rejected without executing traps', () => {
  let getterCalled = false;
  const accessor = { ...base };
  Object.defineProperty(accessor, 'keyStatus', {
    enumerable: true,
    get() { getterCalled = true; return 'active'; }
  });
  assert.equal(run(accessor, base).reason, 'RECOVERY_SNAPSHOT_INVALID');
  assert.equal(getterCalled, false);

  let trapCalled = false;
  const proxy = new Proxy({ ...base }, {
    ownKeys() { trapCalled = true; throw new Error('trap'); }
  });
  assert.equal(run(proxy, base).reason, 'RECOVERY_SNAPSHOT_INVALID');
  assert.equal(trapCalled, false);
});

test('invalid options fail closed', () => {
  assert.equal(reconcileCredentialRecovery(base, base, {}).reason, 'RECOVERY_INPUT_INVALID');
  assert.equal(reconcileCredentialRecovery(base, base, null).reason, 'RECOVERY_INPUT_INVALID');
});
