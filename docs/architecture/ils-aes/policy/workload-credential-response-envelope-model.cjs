'use strict';

// Pure structural binding only. This module does NOT canonicalize, hash, authenticate,
// verify signatures, establish trust, consult time, persist replay state or authorize.
const { types } = require('node:util');

const REQUEST_FIELDS = Object.freeze([
  'protocolVersion', 'domain', 'messageType', 'tenantId', 'witnessAudience',
  'issuerId', 'keyId', 'keyGeneration', 'transitionId', 'requestDigest',
  'predecessorCheckpointId', 'predecessorSequence', 'predecessorHash'
]);
const RESPONSE_FIELDS = Object.freeze([
  'protocolVersion', 'domain', 'messageType', 'tenantId', 'witnessAudience',
  'issuerId', 'keyId', 'keyGeneration', 'transitionId', 'requestDigest',
  'predecessorCheckpointId', 'predecessorSequence', 'predecessorHash',
  'decision', 'outcome', 'resultingCheckpointId', 'resultingSequence',
  'resultingHash', 'witnessTerm', 'fencingEpoch', 'responseId',
  'trustRootVersion', 'signingKeyId', 'algorithm'
]);
const TOKEN_FIELDS = Object.freeze([
  'protocolVersion', 'domain', 'messageType', 'tenantId', 'witnessAudience',
  'issuerId', 'keyId', 'transitionId', 'requestDigest',
  'predecessorCheckpointId', 'predecessorHash', 'resultingCheckpointId',
  'resultingHash', 'responseId', 'signingKeyId', 'algorithm'
]);

function plainExactRecord(value, fields) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)
      || types.isProxy(value) || Object.getPrototypeOf(value) !== Object.prototype) return false;
  const keys = Reflect.ownKeys(value);
  if (keys.length !== fields.length || keys.some((key) => typeof key !== 'string')
      || fields.some((field) => !Object.hasOwn(value, field))) return false;
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || descriptor.enumerable !== true) return false;
  }
  return true;
}

function validToken(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 256
    && value.trim() === value;
}

function validCounter(value, minimum = 0) {
  return Number.isSafeInteger(value) && value >= minimum;
}

function validRequest(request) {
  return plainExactRecord(request, REQUEST_FIELDS)
    && request.messageType === 'WITNESS_ADVANCE'
    && TOKEN_FIELDS.filter((field) => REQUEST_FIELDS.includes(field)).every((field) => validToken(request[field]))
    && validCounter(request.keyGeneration, 1)
    && validCounter(request.predecessorSequence);
}

function validResponse(response) {
  return plainExactRecord(response, RESPONSE_FIELDS)
    && TOKEN_FIELDS.every((field) => validToken(response[field]))
    && validCounter(response.keyGeneration, 1)
    && validCounter(response.predecessorSequence)
    && validCounter(response.resultingSequence)
    && validCounter(response.witnessTerm, 1)
    && validCounter(response.fencingEpoch, 1)
    && validCounter(response.trustRootVersion, 1)
    && ['COMMITTED', 'REJECTED', 'UNKNOWN'].includes(response.decision)
    && ['FINAL', 'UNRESOLVED', 'NO_ADVANCE'].includes(response.outcome);
}

function bindResponse(request, response) {
  if (!validRequest(request) || !validResponse(response)) {
    return Object.freeze({ decision: 'HOLD_INVALID_ENVELOPE' });
  }
  const bindings = [
    'protocolVersion', 'domain', 'tenantId', 'witnessAudience', 'issuerId',
    'keyId', 'keyGeneration', 'transitionId', 'requestDigest',
    'predecessorCheckpointId', 'predecessorSequence', 'predecessorHash'
  ];
  if (bindings.some((field) => request[field] !== response[field])) {
    return Object.freeze({ decision: 'HOLD_REQUEST_RESPONSE_MISMATCH' });
  }
  if (response.messageType !== 'WITNESS_RESPONSE') {
    return Object.freeze({ decision: 'HOLD_RESPONSE_TYPE_MISMATCH' });
  }
  if (response.decision === 'UNKNOWN' || response.outcome === 'UNRESOLVED') {
    return Object.freeze({ decision: 'HOLD_OUTCOME_UNRESOLVED' });
  }
  if (response.decision === 'COMMITTED' && response.outcome !== 'FINAL') {
    return Object.freeze({ decision: 'HOLD_DECISION_STATE_CONFLICT' });
  }
  if (response.decision === 'REJECTED' && response.outcome !== 'NO_ADVANCE') {
    return Object.freeze({ decision: 'HOLD_DECISION_STATE_CONFLICT' });
  }
  if (response.decision === 'COMMITTED'
      && (!Number.isSafeInteger(response.predecessorSequence + 1)
        || response.resultingSequence !== response.predecessorSequence + 1)) {
    return Object.freeze({ decision: 'HOLD_CHECKPOINT_SEQUENCE_INVALID' });
  }
  if (response.decision === 'COMMITTED'
      && (response.resultingCheckpointId === response.predecessorCheckpointId
        || response.resultingHash === response.predecessorHash)) {
    return Object.freeze({ decision: 'HOLD_CHECKPOINT_NOT_ADVANCED' });
  }
  if (response.decision === 'REJECTED'
      && (response.resultingSequence !== response.predecessorSequence
        || response.resultingCheckpointId !== response.predecessorCheckpointId
        || response.resultingHash !== response.predecessorHash)) {
    return Object.freeze({ decision: 'HOLD_REJECTION_ADVANCED_CHECKPOINT' });
  }
  return Object.freeze({ decision: response.decision === 'COMMITTED'
    ? 'STRUCTURALLY_BOUND_COMMITTED'
    : 'STRUCTURALLY_BOUND_REJECTED' });
}

module.exports = { REQUEST_FIELDS, RESPONSE_FIELDS, bindResponse, validRequest, validResponse };
