'use strict';

// Pure crash-reconciliation decision table. Inputs are untrusted claims, not evidence.
const { types } = require('node:util');

const WITNESS = Object.freeze(['NOT_ADVANCED', 'ADVANCED', 'UNKNOWN', 'UNAVAILABLE', 'CONFLICT']);
const LEDGER = Object.freeze(['NOT_FINALIZED', 'FINALIZED', 'UNKNOWN', 'CONFLICT']);

function plainRecord(value, keys) {
  if (value === null || typeof value !== 'object' || types.isProxy(value)
      || Object.getPrototypeOf(value) !== Object.prototype) return false;
  const own = Reflect.ownKeys(value);
  if (own.length !== keys.length || own.some((key) => typeof key !== 'string' || !keys.includes(key))) {
    return false;
  }
  for (const key of own) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || descriptor.enumerable !== true) return false;
  }
  return true;
}

function decideRecovery(input) {
  const fields = ['witnessStatus', 'ledgerStatus', 'sameIntentVerified', 'tupleAgreement'];
  if (!plainRecord(input, fields)
      || !WITNESS.includes(input.witnessStatus)
      || !LEDGER.includes(input.ledgerStatus)
      || typeof input.sameIntentVerified !== 'boolean'
      || typeof input.tupleAgreement !== 'boolean') {
    return Object.freeze({ decision: 'HOLD_INVALID_RECOVERY_INPUT' });
  }

  if (input.sameIntentVerified !== true) {
    return Object.freeze({ decision: 'HOLD_INTENT_NOT_VERIFIED' });
  }
  if (input.witnessStatus === 'CONFLICT' || input.ledgerStatus === 'CONFLICT') {
    return Object.freeze({ decision: 'HOLD_AUTHORITY_CONFLICT' });
  }
  if (input.witnessStatus === 'UNKNOWN' || input.witnessStatus === 'UNAVAILABLE'
      || input.ledgerStatus === 'UNKNOWN') {
    return Object.freeze({ decision: 'HOLD_OUTCOME_UNKNOWN' });
  }
  if (input.witnessStatus === 'ADVANCED' && input.ledgerStatus === 'FINALIZED') {
    return input.tupleAgreement
      ? Object.freeze({ decision: 'RETURN_RECORDED_RESULT' })
      : Object.freeze({ decision: 'HOLD_TUPLE_MISMATCH' });
  }
  if (input.witnessStatus === 'ADVANCED' && input.ledgerStatus === 'NOT_FINALIZED') {
    return Object.freeze({ decision: 'RECONCILE_LEDGER_SAME_INTENT' });
  }
  if (input.witnessStatus === 'NOT_ADVANCED' && input.ledgerStatus === 'NOT_FINALIZED') {
    return Object.freeze({ decision: 'RETRY_WITNESS_SAME_INTENT' });
  }
  return Object.freeze({ decision: 'HOLD_AUTHORITY_DIVERGENCE' });
}

module.exports = { WITNESS, LEDGER, decideRecovery };
