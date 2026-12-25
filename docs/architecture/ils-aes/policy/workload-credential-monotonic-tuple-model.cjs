'use strict';

// Pure tuple comparison only. It authenticates neither input nor witness/anchor state.
const { types } = require('node:util');

const FIELDS = Object.freeze([
  'issuerId', 'keyId', 'keyGeneration', 'revocationEpoch',
  'jtiSequence', 'witnessTerm', 'fencingEpoch', 'checkpointId', 'checkpointHash'
]);
const COUNTERS = Object.freeze([
  'keyGeneration', 'revocationEpoch', 'jtiSequence', 'witnessTerm', 'fencingEpoch'
]);

function validTuple(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)
      || types.isProxy(value) || Object.getPrototypeOf(value) !== Object.prototype) return false;
  const keys = Reflect.ownKeys(value);
  if (keys.length !== FIELDS.length || keys.some((key) => typeof key !== 'string')
      || FIELDS.some((field) => !Object.hasOwn(value, field))) return false;
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || descriptor.enumerable !== true) return false;
  }
  if (!['issuerId', 'keyId', 'checkpointId'].every((field) =>
    typeof value[field] === 'string' && value[field].length > 0
      && value[field].length <= 256 && value[field].trim() === value[field])) return false;
  if (COUNTERS.some((field) => !Number.isSafeInteger(value[field]) || value[field] < 0)) return false;
  return typeof value.checkpointHash === 'string' && /^[a-f0-9]{64}$/.test(value.checkpointHash);
}

function compareMonotonicTuple(previous, candidate) {
  if (!validTuple(previous) || !validTuple(candidate)) {
    return Object.freeze({ decision: 'HOLD_INVALID_TUPLE' });
  }
  if (previous.issuerId !== candidate.issuerId || previous.keyId !== candidate.keyId) {
    return Object.freeze({ decision: 'HOLD_LINEAGE_MISMATCH' });
  }
  if (COUNTERS.some((field) => candidate[field] < previous[field])) {
    return Object.freeze({ decision: 'HOLD_MONOTONIC_ROLLBACK' });
  }
  const changed = COUNTERS.filter((field) => candidate[field] !== previous[field]);
  if (changed.length === 0) {
    return previous.checkpointId === candidate.checkpointId
      && previous.checkpointHash === candidate.checkpointHash
      ? Object.freeze({ decision: 'TUPLE_UNCHANGED' })
      : Object.freeze({ decision: 'HOLD_CHECKPOINT_EQUIVOCATION' });
  }
  if (candidate.jtiSequence === previous.jtiSequence
      && candidate.checkpointHash !== previous.checkpointHash) {
    return Object.freeze({ decision: 'HOLD_CHECKPOINT_EQUIVOCATION' });
  }
  if (candidate.checkpointId === previous.checkpointId
      || candidate.checkpointHash === previous.checkpointHash) {
    return Object.freeze({ decision: 'HOLD_CHECKPOINT_NOT_ADVANCED' });
  }
  return Object.freeze({
    decision: 'MONOTONIC_ADVANCE_CANDIDATE',
    advancedDimensions: Object.freeze(changed)
  });
}

module.exports = { FIELDS, COUNTERS, compareMonotonicTuple };
