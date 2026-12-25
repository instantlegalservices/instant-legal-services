'use strict';

// Synthetic structural recovery gate only. It authenticates no witness, archive,
// database connection, signature, clock, or workload. It performs no repair/write.
const { types } = require('node:util');

const FIELDS = Object.freeze([
  'issuerId',
  'keyId',
  'keyGeneration',
  'keyStatus',
  'revocationEpoch',
  'jtiSequence',
  'jtiHeadHash'
]);

function isPlainRecord(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value) || types.isProxy(value)) return false;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  const keys = Reflect.ownKeys(value);
  if (keys.length !== FIELDS.length || keys.some((key) => typeof key !== 'string' || !FIELDS.includes(key))) return false;
  return FIELDS.every((key) => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && Object.hasOwn(descriptor, 'value') && descriptor.enumerable === true;
  });
}

function validSnapshot(value) {
  if (!isPlainRecord(value)) return false;
  return typeof value.issuerId === 'string' && value.issuerId.length > 0 && value.issuerId.length <= 256
    && typeof value.keyId === 'string' && value.keyId.length > 0 && value.keyId.length <= 256
    && Number.isSafeInteger(value.keyGeneration) && value.keyGeneration > 0
    && ['active', 'revoked', 'retired'].includes(value.keyStatus)
    && Number.isSafeInteger(value.revocationEpoch) && value.revocationEpoch >= 0
    && Number.isSafeInteger(value.jtiSequence) && value.jtiSequence >= 0
    && typeof value.jtiHeadHash === 'string' && /^[a-f0-9]{64}$/.test(value.jtiHeadHash);
}

function reconcileCredentialRecovery(restored, witness, options = {}) {
  if (types.isProxy(options) || options === null || typeof options !== 'object'
      || Object.getPrototypeOf(options) !== Object.prototype
      || Reflect.ownKeys(options).length !== 1
      || !Object.hasOwn(options, 'witnessAvailable')
      || typeof options.witnessAvailable !== 'boolean') {
    return Object.freeze({ decision: 'HOLD', reason: 'RECOVERY_INPUT_INVALID' });
  }
  if (!options.witnessAvailable) {
    return Object.freeze({ decision: 'HOLD', reason: 'WITNESS_UNAVAILABLE' });
  }
  if (!validSnapshot(restored) || !validSnapshot(witness)) {
    return Object.freeze({ decision: 'HOLD', reason: 'RECOVERY_SNAPSHOT_INVALID' });
  }
  if (restored.issuerId !== witness.issuerId || restored.keyId !== witness.keyId) {
    return Object.freeze({ decision: 'HOLD', reason: 'RECOVERY_IDENTITY_MISMATCH' });
  }
  if (restored.keyGeneration < witness.keyGeneration || restored.revocationEpoch < witness.revocationEpoch) {
    return Object.freeze({ decision: 'HOLD', reason: 'RESTORED_KEY_STATE_BEHIND_WITNESS' });
  }
  if (restored.keyGeneration > witness.keyGeneration || restored.revocationEpoch > witness.revocationEpoch) {
    return Object.freeze({ decision: 'HOLD', reason: 'RESTORED_KEY_STATE_AHEAD_OF_WITNESS' });
  }
  if (restored.keyStatus !== witness.keyStatus) {
    return Object.freeze({ decision: 'HOLD', reason: 'KEY_STATUS_CONFLICT' });
  }
  if (restored.jtiSequence < witness.jtiSequence) {
    return Object.freeze({ decision: 'HOLD', reason: 'RESTORED_REPLAY_LEDGER_BEHIND_WITNESS' });
  }
  if (restored.jtiSequence > witness.jtiSequence) {
    return Object.freeze({ decision: 'HOLD', reason: 'RESTORED_REPLAY_LEDGER_AHEAD_OF_WITNESS' });
  }
  if (restored.jtiHeadHash !== witness.jtiHeadHash) {
    return Object.freeze({ decision: 'HOLD', reason: 'REPLAY_LEDGER_HEAD_CONFLICT' });
  }
  return Object.freeze({ decision: 'READY_FOR_SEPARATE_VALIDATION', reason: 'WITNESS_AND_RESTORED_FLOORS_MATCH' });
}

module.exports = { reconcileCredentialRecovery };
