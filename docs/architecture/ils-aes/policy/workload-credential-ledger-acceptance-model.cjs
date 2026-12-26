'use strict';

// Pure structural decision model for a future durable JTI-ledger adapter.
// It does not authenticate receipts, persist state, or authorize side effects.
const { types } = require('node:util');
const { isVerifiedWorkloadCredential } = require('./workload-credential-verifier-prototype.cjs');

const TOKEN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const DIGEST = /^[a-f0-9]{64}$/;

function plainDataObject(value, expectedKeys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || types.isProxy(value)) return false;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors);
  if (keys.length !== expectedKeys.length || !expectedKeys.every(k => keys.includes(k))) return false;
  return keys.every(k => typeof k === 'string' && descriptors[k].enumerable &&
    Object.hasOwn(descriptors[k], 'value'));
}

function hold(reason) {
  return Object.freeze({ decision: 'HOLD', reason });
}

function decideJtiLedgerAcceptance(input) {
  const inputKeys = ['credential', 'receipt'];
  const credentialKeys = ['verified', 'issuer', 'subject', 'audience', 'environment',
    'keyId', 'keyGeneration', 'issuedAt', 'notBefore', 'expiresAt', 'jti',
    'credentialDigest', 'verification'];
  const receiptKeys = ['outcome', 'issuer', 'jti', 'credentialDigest', 'keyId',
    'keyGeneration', 'ledgerEpoch', 'sequence', 'receiptId'];

  if (!plainDataObject(input, inputKeys)) return hold('LEDGER_DECISION_INPUT_INVALID');
  const { credential, receipt } = input;
  if (!isVerifiedWorkloadCredential(credential) ||
      !plainDataObject(credential, credentialKeys) || credential.verified !== true ||
      credential.verification !== 'ephemeral_ed25519_signature_and_supplied_registry_only' ||
      !TOKEN.test(credential.issuer) || !TOKEN.test(credential.keyId) ||
      !TOKEN.test(credential.jti) || !Number.isSafeInteger(credential.keyGeneration) ||
      credential.keyGeneration < 1 || !DIGEST.test(credential.credentialDigest)) {
    return hold('LEDGER_CREDENTIAL_NOT_VERIFIED_OR_MALFORMED');
  }
  if (!plainDataObject(receipt, receiptKeys)) return hold('LEDGER_RECEIPT_MALFORMED');

  if (receipt.outcome === 'REPLAY') return hold('DENY_REPLAY');
  if (receipt.outcome === 'KEY_STALE') return hold('DENY_KEY_STALE');
  if (receipt.outcome === 'UNAVAILABLE') return hold('HOLD_LEDGER_UNAVAILABLE');
  if (receipt.outcome === 'JTI_COLLISION') return hold('HOLD_JTI_COLLISION');
  if (receipt.outcome !== 'CONSUMED') return hold('HOLD_UNKNOWN_LEDGER_OUTCOME');

  if (receipt.issuer !== credential.issuer || receipt.jti !== credential.jti ||
      receipt.keyId !== credential.keyId ||
      receipt.keyGeneration !== credential.keyGeneration ||
      receipt.credentialDigest !== credential.credentialDigest) {
    return hold('HOLD_LEDGER_BINDING_MISMATCH');
  }
  if (!TOKEN.test(receipt.receiptId) || !Number.isSafeInteger(receipt.ledgerEpoch) ||
      receipt.ledgerEpoch < 1 || !Number.isSafeInteger(receipt.sequence) || receipt.sequence < 1) {
    return hold('HOLD_LEDGER_POSITION_INVALID');
  }

  return Object.freeze({
    decision: 'CANDIDATE_FOR_AUTHENTICATED_RECEIPT_AND_COMMIT_FENCE_VALIDATION',
    issuer: credential.issuer,
    jti: credential.jti,
    keyId: credential.keyId,
    keyGeneration: credential.keyGeneration,
    credentialDigest: credential.credentialDigest,
    receiptId: receipt.receiptId,
    ledgerEpoch: receipt.ledgerEpoch,
    sequence: receipt.sequence
  });
}

module.exports = { decideJtiLedgerAcceptance };
