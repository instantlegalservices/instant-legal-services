'use strict';

// Pure retry-binding decision model. It does not authenticate, hash, persist or authorize.
const { types } = require('node:util');

function plainDataRecord(value) {
  if (value === null || typeof value !== 'object' || types.isProxy(value)
      || Object.getPrototypeOf(value) !== Object.prototype) return false;
  const keys = Reflect.ownKeys(value);
  if (keys.some((key) => typeof key !== 'string')) return false;
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || descriptor.enumerable !== true) return false;
  }
  return true;
}

function hasExactFields(value, expected) {
  const keys = Reflect.ownKeys(value);
  return keys.length === expected.length
    && expected.every((key) => Object.hasOwn(value, key));
}

function validToken(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 256
    && value.trim() === value;
}

function decideRetry(existingIntent, request) {
  if (!plainDataRecord(request)
      || !hasExactFields(request, ['transitionId', 'requestDigest'])
      || !validToken(request.transitionId)
      || !validToken(request.requestDigest)) {
    return Object.freeze({ decision: 'REJECT_INVALID_REQUEST' });
  }

  if (existingIntent === null) {
    return Object.freeze({ decision: 'PREPARE_NEW_INTENT' });
  }
  if (!plainDataRecord(existingIntent)
      || !hasExactFields(existingIntent, ['transitionId', 'requestDigest'])
      || !validToken(existingIntent.transitionId)
      || !validToken(existingIntent.requestDigest)) {
    return Object.freeze({ decision: 'HOLD_INVALID_STORED_INTENT' });
  }

  if (existingIntent.transitionId !== request.transitionId) {
    return Object.freeze({ decision: 'BLOCK_UNRESOLVED_INTENT' });
  }
  if (existingIntent.requestDigest !== request.requestDigest) {
    return Object.freeze({ decision: 'HOLD_IDEMPOTENCY_CONFLICT' });
  }
  return Object.freeze({ decision: 'RECONCILE_SAME_INTENT' });
}

module.exports = { decideRetry };
