'use strict';

// Offline Ed25519 credential-verification primitive. The caller-supplied key
// registry and clock are synthetic fixtures, not production trust authorities.
const crypto = require('node:crypto');
const {
  parseJsonNoDuplicateKeys,
  canonicalize
} = require('./trusted-input-adapter.cjs');

const DOMAIN = 'ILS-AES-WORKLOAD-CREDENTIAL-V1';
const PURPOSE = 'ils-aes-workload-authentication';
const ALGORITHM = 'Ed25519';
const MAX_CREDENTIAL_BYTES = 16384;
const MAX_LIFETIME_MS = 5 * 60 * 1000;
const verifiedCredentials = new WeakSet();

function hold(reason) {
  return Object.freeze({ verified: false, reason });
}

function strictUtc(value) {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().replace('.000Z', 'Z') === value;
}

function exactKeys(value, expected) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === expected.length && expected.every(key => Object.hasOwn(value, key));
}

function validIdentifier(value) {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
}

function safeEqualText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function credentialSigningBytes(keyId, payload) {
  return Buffer.from(canonicalize({ domain: DOMAIN, key_id: keyId, payload }), 'utf8');
}

function verifyWorkloadCredential(envelopeSource, context, keyRegistry) {
  try {
    if (typeof envelopeSource !== 'string' ||
        Buffer.byteLength(envelopeSource, 'utf8') > MAX_CREDENTIAL_BYTES ||
        typeof context !== 'object' || !context || Array.isArray(context) ||
        typeof keyRegistry !== 'object' || !keyRegistry || Array.isArray(keyRegistry)) {
      return hold('WORKLOAD_CREDENTIAL_INPUT_INVALID');
    }

    const ctx = parseJsonNoDuplicateKeys(canonicalize(context));
    if (!exactKeys(ctx, ['now', 'expectedIssuer', 'expectedSubject', 'expectedAudience', 'expectedEnvironment']) ||
        !strictUtc(ctx.now) ||
        !['expectedIssuer', 'expectedSubject', 'expectedAudience', 'expectedEnvironment'].every(k =>
          typeof ctx[k] === 'string' && ctx[k].length > 0 && ctx[k].length <= 256)) {
      return hold('WORKLOAD_CREDENTIAL_CONTEXT_INVALID');
    }

    const envelope = parseJsonNoDuplicateKeys(envelopeSource);
    if (!exactKeys(envelope, ['key_id', 'algorithm', 'payload', 'signature']) ||
        !validIdentifier(envelope.key_id) ||
        envelope.algorithm !== ALGORITHM || typeof envelope.signature !== 'string' ||
        !envelope.payload || typeof envelope.payload !== 'object' || Array.isArray(envelope.payload)) {
      return hold('WORKLOAD_CREDENTIAL_ENVELOPE_INVALID');
    }

    const payload = envelope.payload;
    const claimFields = ['issuer', 'subject', 'audience', 'environment', 'issued_at',
      'not_before', 'expires_at', 'jti', 'key_generation'];
    if (!exactKeys(payload, claimFields) ||
        !['issuer', 'subject', 'audience', 'environment', 'jti'].every(k =>
          typeof payload[k] === 'string' && payload[k].length > 0 && payload[k].length <= 256) ||
        !validIdentifier(payload.jti) ||
        !Number.isSafeInteger(payload.key_generation) || payload.key_generation < 1 ||
        !strictUtc(payload.issued_at) || !strictUtc(payload.not_before) || !strictUtc(payload.expires_at)) {
      return hold('WORKLOAD_CREDENTIAL_CLAIMS_INVALID');
    }

    const nowMs = Date.parse(ctx.now);
    const issuedMs = Date.parse(payload.issued_at);
    const notBeforeMs = Date.parse(payload.not_before);
    const expiresMs = Date.parse(payload.expires_at);
    if (payload.issuer !== ctx.expectedIssuer ||
        !safeEqualText(payload.subject, ctx.expectedSubject) ||
        !safeEqualText(payload.audience, ctx.expectedAudience) ||
        payload.environment !== ctx.expectedEnvironment) {
      return hold('WORKLOAD_CREDENTIAL_SCOPE_MISMATCH');
    }
    if (issuedMs > nowMs || notBeforeMs > nowMs || expiresMs <= nowMs ||
        expiresMs <= issuedMs || notBeforeMs < issuedMs ||
        expiresMs - issuedMs > MAX_LIFETIME_MS) {
      return hold('WORKLOAD_CREDENTIAL_TIME_INVALID');
    }

    const registry = parseJsonNoDuplicateKeys(canonicalize(keyRegistry));
    if (!registry || typeof registry !== 'object' || Array.isArray(registry) ||
        !Object.hasOwn(registry, envelope.key_id)) {
      return hold('WORKLOAD_CREDENTIAL_KEY_UNKNOWN');
    }
    const key = registry[envelope.key_id];
    if (!exactKeys(key, ['algorithm', 'purpose', 'status', 'generation',
        'public_key_pem', 'not_before', 'expires_at']) ||
        key.algorithm !== ALGORITHM || key.purpose !== PURPOSE ||
        key.status !== 'active' || !Number.isSafeInteger(key.generation) ||
        key.generation < 1 || key.generation !== payload.key_generation ||
        typeof key.public_key_pem !== 'string' ||
        !strictUtc(key.not_before) || !strictUtc(key.expires_at) ||
        nowMs < Date.parse(key.not_before) || nowMs >= Date.parse(key.expires_at) ||
        issuedMs < Date.parse(key.not_before) || expiresMs > Date.parse(key.expires_at)) {
      return hold('WORKLOAD_CREDENTIAL_KEY_STALE_OR_UNTRUSTED');
    }

    const signature = Buffer.from(envelope.signature, 'base64url');
    if (signature.length !== 64 ||
        signature.toString('base64url') !== envelope.signature) {
      return hold('WORKLOAD_CREDENTIAL_SIGNATURE_INVALID');
    }
    let publicKey;
    try { publicKey = crypto.createPublicKey(key.public_key_pem); }
    catch { return hold('WORKLOAD_CREDENTIAL_KEY_MALFORMED'); }
    if (publicKey.asymmetricKeyType !== 'ed25519' ||
        !crypto.verify(null, credentialSigningBytes(envelope.key_id, payload), publicKey, signature)) {
      return hold('WORKLOAD_CREDENTIAL_SIGNATURE_INVALID');
    }

    const result = Object.freeze({
      verified: true,
      issuer: payload.issuer,
      subject: payload.subject,
      audience: payload.audience,
      environment: payload.environment,
      keyId: envelope.key_id,
      keyGeneration: key.generation,
      issuedAt: payload.issued_at,
      notBefore: payload.not_before,
      expiresAt: payload.expires_at,
      jti: payload.jti,
      credentialDigest: crypto.createHash('sha256')
        .update(Buffer.concat([credentialSigningBytes(envelope.key_id, payload), signature]))
        .digest('hex'),
      verification: 'ephemeral_ed25519_signature_and_supplied_registry_only'
    });
    verifiedCredentials.add(result);
    return result;
  } catch {
    return hold('WORKLOAD_CREDENTIAL_VERIFICATION_ERROR');
  }
}

function isVerifiedWorkloadCredential(value) {
  return Boolean(value && verifiedCredentials.has(value));
}

function createSyntheticSignedWorkloadCredential(payload, keyId, privateKeyPem) {
  try {
    const safePayload = parseJsonNoDuplicateKeys(canonicalize(payload));
    if (!safePayload || typeof safePayload !== 'object' || Array.isArray(safePayload) ||
        !validIdentifier(keyId) ||
        !(typeof privateKeyPem === 'string' ||
          (privateKeyPem && typeof privateKeyPem === 'object' &&
           privateKeyPem.type === 'private' && privateKeyPem.asymmetricKeyType === 'ed25519'))) {
      throw new Error('WORKLOAD_CREDENTIAL_SIGNING_INPUT_INVALID');
    }
    const signature = crypto.sign(null, credentialSigningBytes(keyId, safePayload), privateKeyPem)
      .toString('base64url');
    return JSON.stringify({
      key_id: keyId,
      algorithm: ALGORITHM,
      payload: safePayload,
      signature
    });
  } catch {
    throw new Error('WORKLOAD_CREDENTIAL_SIGNING_INPUT_INVALID');
  }
}

module.exports = {
  verifyWorkloadCredential,
  isVerifiedWorkloadCredential,
  createSyntheticSignedWorkloadCredential
};
