'use strict';

// Structural join between the process-local Ed25519 verifier result and a
// separately obtained replay-ledger response. This is NOT an authorization
// decision: ledger responses are caller-supplied and unauthenticated here.
const { types } = require('node:util');
const { isVerifiedWorkloadCredential } = require('./workload-credential-verifier-prototype.cjs');

const LEDGER_FIELDS = [
  'status', 'issuer', 'keyId', 'keyGeneration', 'jti',
  'credentialDigest', 'credentialExpiresAt', 'consumedAt'
];

function hold(reason) {
  return Object.freeze({ decision: 'HOLD', reason });
}

function plainDataRecord(value, expected) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || types.isProxy(value)) return false;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  const keys = Reflect.ownKeys(value);
  if (keys.length !== expected.length || !expected.every(k => keys.includes(k))) return false;
  for (const key of expected) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') ||
        descriptor.enumerable !== true || descriptor.configurable !== true) return false;
  }
  return true;
}

function evaluateCredentialReplayBoundary(credential, ledger) {
  try {
    if (!isVerifiedWorkloadCredential(credential)) {
      return hold('CREDENTIAL_NOT_VERIFIED_IN_THIS_PROCESS');
    }
    if (!plainDataRecord(ledger, LEDGER_FIELDS)) {
      return hold('LEDGER_RESPONSE_MALFORMED_OR_UNTRUSTED');
    }
    const values = Object.fromEntries(LEDGER_FIELDS.map(k =>
      [k, Object.getOwnPropertyDescriptor(ledger, k).value]));
    if (values.status === 'DENY_REPLAY') return hold('REPLAY_DENIED');
    if (values.status === 'DENY_JTI_COLLISION') return hold('JTI_COLLISION');
    if (values.status !== 'CONSUMED') return hold('LEDGER_DID_NOT_CONFIRM_FIRST_CONSUMPTION');
    if (values.issuer !== credential.issuer ||
        values.keyId !== credential.keyId ||
        values.keyGeneration !== credential.keyGeneration ||
        values.jti !== credential.jti ||
        values.credentialDigest !== credential.credentialDigest ||
        values.credentialExpiresAt !== credential.expiresAt ||
        typeof values.consumedAt !== 'string' ||
        !/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?Z$/.test(values.consumedAt) ||
        !Number.isFinite(Date.parse(values.consumedAt))) {
      return hold('LEDGER_BINDING_MISMATCH');
    }
    return Object.freeze({
      decision: 'CANDIDATE_FOR_AUTHENTICATED_COMMIT_ADAPTER',
      credentialDigest: credential.credentialDigest,
      jti: credential.jti,
      warning: 'STRUCTURAL_MATCH_ONLY_LEDGER_AUTHORITY_AND_SINK_FENCING_UNPROVEN'
    });
  } catch {
    return hold('BOUNDARY_EVALUATION_ERROR');
  }
}

module.exports = { evaluateCredentialReplayBoundary };
