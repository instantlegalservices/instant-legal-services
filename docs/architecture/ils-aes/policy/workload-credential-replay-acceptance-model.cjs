'use strict';

// Pure structural classifier. It does not authenticate or persist ledger receipts.
const { types } = require('node:util');
const crypto = require('node:crypto');
const { canonicalize } = require('./trusted-input-adapter.cjs');
const { isVerifiedWorkloadCredential } = require('./workload-credential-verifier-prototype.cjs');

const RECEIPT_KEYS = [
  'status', 'issuer', 'jti', 'keyId', 'keyGeneration',
  'credentialDigest', 'ledgerSequence', 'operationId', 'operationDigest'
];

function hold(reason) {
  return Object.freeze({ decision: 'HOLD', reason });
}

function readExactRecord(value, expectedKeys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      types.isProxy(value)) return null;
  try {
    if (Object.getPrototypeOf(value) !== Object.prototype) return null;
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const keys = Reflect.ownKeys(descriptors);
    if (keys.length !== expectedKeys.length ||
        !expectedKeys.every(key => Object.hasOwn(descriptors, key))) return null;
    const result = {};
    for (const key of expectedKeys) {
      const descriptor = descriptors[key];
      if (!descriptor || !Object.hasOwn(descriptor, 'value') ||
          descriptor.get || descriptor.set || !descriptor.enumerable) return null;
      result[key] = descriptor.value;
    }
    return result;
  } catch {
    return null;
  }
}

function classifyCredentialReplayDecision(credential, ledgerReceipt, operationBinding) {
  if (!isVerifiedWorkloadCredential(credential)) {
    return hold('CREDENTIAL_NOT_VERIFIED_IN_THIS_PROCESS');
  }
  if (ledgerReceipt === null || ledgerReceipt === undefined) {
    return hold('DURABLE_LEDGER_RECEIPT_UNAVAILABLE');
  }
  const receipt = readExactRecord(ledgerReceipt, RECEIPT_KEYS);
  if (!receipt) return hold('LEDGER_RECEIPT_SHAPE_INVALID');
  const operation = readExactRecord(operationBinding, ['operationId', 'operationDescriptor']);
  if (!operation || typeof operation.operationId !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(operation.operationId) ||
      !operation.operationDescriptor || typeof operation.operationDescriptor !== 'object' ||
      Array.isArray(operation.operationDescriptor) || types.isProxy(operation.operationDescriptor)) {
    return hold('OPERATION_BINDING_INVALID');
  }
  let operationDigest;
  try {
    operationDigest = crypto.createHash('sha256')
      .update(canonicalize(operation.operationDescriptor), 'utf8')
      .digest('hex');
  } catch {
    return hold('OPERATION_BINDING_INVALID');
  }

  if (receipt.status !== 'CONSUMED' && receipt.status !== 'DENY_REPLAY') {
    return hold('LEDGER_RECEIPT_STATUS_UNRECOGNIZED');
  }
  if (receipt.issuer !== credential.issuer ||
      receipt.jti !== credential.jti ||
      receipt.keyId !== credential.keyId ||
      receipt.keyGeneration !== credential.keyGeneration ||
      receipt.credentialDigest !== credential.credentialDigest ||
      receipt.operationId !== operation.operationId ||
      receipt.operationDigest !== operationDigest ||
      !Number.isSafeInteger(receipt.ledgerSequence) ||
      receipt.ledgerSequence < 1) {
    return hold('LEDGER_RECEIPT_BINDING_MISMATCH');
  }
  if (receipt.status === 'DENY_REPLAY') {
    return Object.freeze({ decision: 'DENY', reason: 'CREDENTIAL_REPLAY_DETECTED' });
  }
  return Object.freeze({
    decision: 'READY_FOR_SEPARATE_COMMIT_FENCE',
    reason: 'STRUCTURALLY_MATCHED_CONSUMPTION_RECEIPT_ONLY',
    ledgerSequence: receipt.ledgerSequence
  });
}

module.exports = { classifyCredentialReplayDecision };
