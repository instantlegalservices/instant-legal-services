'use strict';

// Synthetic-only semantic verifier for a signed IPC envelope.
// All authority/channel inputs are caller-supplied test fixtures, not authenticated trust roots.
const crypto = require('node:crypto');
const { parseJsonNoDuplicateKeys, canonicalize } = require('./trusted-input-adapter.cjs');

const DOMAIN = 'ILS-AES-SYNTHETIC-IPC-ATTESTATION-V1';
const consumed = new Map();
const verifiedObjects = new WeakSet();

function isRecord(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const p = Object.getPrototypeOf(v);
  return p === null || p === Object.prototype;
}
function exactKeys(v, required, optional = []) {
  if (!isRecord(v)) return false;
  const keys = Object.keys(v);
  return required.every(k => Object.hasOwn(v, k)) &&
    keys.every(k => required.includes(k) || optional.includes(k));
}
function validId(v) {
  return typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(v);
}
function validHash(v) {
  return typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
}
function validUtc(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v)) return false;
  const ms = Date.parse(v);
  return Number.isFinite(ms) && new Date(ms).toISOString() === v.replace('Z', '.000Z');
}
function parse(bytes) {
  if (typeof bytes !== 'string' || Buffer.byteLength(bytes, 'utf8') > 256 * 1024) {
    throw new Error('IPC_FRAME_SIZE_INVALID');
  }
  return parseJsonNoDuplicateKeys(bytes);
}
function reject(reason_code) {
  return Object.freeze({ outcome: 'HOLD', reason_code });
}
function signatureBytes(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{86}$/.test(value)) return null;
  const bytes = Buffer.from(value, 'base64url');
  return bytes.length === 64 && bytes.toString('base64url') === value ? bytes : null;
}
function validateScope(scope) {
  return Array.isArray(scope) && scope.length >= 1 && scope.length <= 32 &&
    scope.every(v => typeof v === 'string' && /^[a-z][a-z0-9_.:-]{0,63}$/.test(v)) &&
    new Set(scope).size === scope.length;
}
function verifySyntheticIpcEnvelope(envelopeBytes, authorityBytes, channelBytes) {
  let envelope, authority, channel;
  try {
    envelope = parse(envelopeBytes);
    authority = parse(authorityBytes);
    channel = parse(channelBytes);
  } catch {
    return reject('IPC_FRAME_INVALID');
  }
  if (!exactKeys(envelope, [
    'schema_version', 'message_type', 'request_id', 'attestation_id', 'issuer',
    'key_id', 'audience', 'environment', 'adapter_principal', 'evaluator_principal',
    'channel_binding', 'session_id', 'issued_at', 'expires_at', 'task_hash',
    'policy_hash', 'operation_scope', 'signature'
  ]) || !exactKeys(authority, [
    'schema_version', 'issuer', 'key_id', 'public_key_pem', 'audience',
    'environment', 'max_ttl_seconds', 'generation', 'active', 'revoked'
  ]) || !exactKeys(channel, [
    'schema_version', 'authenticated', 'adapter_principal', 'evaluator_principal',
    'audience', 'environment', 'channel_binding', 'session_id', 'now'
  ])) return reject('IPC_SCHEMA_INVALID');

  if (envelope.schema_version !== '1.0.0' || authority.schema_version !== '1.0.0' ||
      channel.schema_version !== '1.0.0' || envelope.message_type !== 'EVALUATOR_ATTESTATION' ||
      !validId(envelope.request_id) || !validId(envelope.attestation_id) ||
      !validId(envelope.issuer) || !validId(envelope.key_id) ||
      !validId(envelope.adapter_principal) || !validId(envelope.evaluator_principal) ||
      !validId(envelope.session_id) || !validHash(envelope.channel_binding) ||
      !validHash(envelope.task_hash) || !validHash(envelope.policy_hash) ||
      !validUtc(envelope.issued_at) || !validUtc(envelope.expires_at) ||
      !validateScope(envelope.operation_scope) ||
      !validId(authority.issuer) || !validId(authority.key_id) ||
      typeof authority.public_key_pem !== 'string' || authority.public_key_pem.length < 64 ||
      authority.public_key_pem.length > 8192 || !validId(authority.audience) ||
      !validId(authority.environment) || !Number.isSafeInteger(authority.max_ttl_seconds) ||
      authority.max_ttl_seconds < 1 || authority.max_ttl_seconds > 300 ||
      !Number.isSafeInteger(authority.generation) || authority.generation < 1 ||
      typeof authority.active !== 'boolean' || typeof authority.revoked !== 'boolean' ||
      typeof channel.authenticated !== 'boolean' || !validId(channel.adapter_principal) ||
      !validId(channel.evaluator_principal) || !validId(channel.audience) ||
      !validId(channel.environment) || !validHash(channel.channel_binding) ||
      !validId(channel.session_id) || !validUtc(channel.now)) return reject('IPC_FIELD_INVALID');

  if (authority.active !== true || authority.revoked !== false) return reject('IPC_SIGNING_AUTHORITY_INACTIVE');
  if (envelope.issuer !== authority.issuer || envelope.key_id !== authority.key_id) return reject('IPC_ISSUER_KEY_MISMATCH');
  if (envelope.audience !== authority.audience || envelope.environment !== authority.environment) return reject('IPC_AUTHORITY_SCOPE_MISMATCH');
  if (channel.authenticated !== true || envelope.adapter_principal !== channel.adapter_principal ||
      envelope.evaluator_principal !== channel.evaluator_principal ||
      envelope.audience !== channel.audience || envelope.environment !== channel.environment ||
      envelope.channel_binding !== channel.channel_binding || envelope.session_id !== channel.session_id) {
    return reject('IPC_CHANNEL_BINDING_MISMATCH');
  }
  const issued = Date.parse(envelope.issued_at);
  const expires = Date.parse(envelope.expires_at);
  const now = Date.parse(channel.now);
  if (!(issued <= now && now < expires) ||
      expires - issued > authority.max_ttl_seconds * 1000) return reject('IPC_ATTESTATION_TIME_INVALID');

  const signature = signatureBytes(envelope.signature);
  if (!signature) return reject('IPC_SIGNATURE_ENCODING_INVALID');
  const payload = { ...envelope };
  delete payload.signature;
  let valid = false;
  try {
    const key = crypto.createPublicKey(authority.public_key_pem);
    if (key.asymmetricKeyType !== 'ed25519') return reject('IPC_KEY_TYPE_INVALID');
    valid = crypto.verify(null, Buffer.from(canonicalize({ domain: DOMAIN, payload }), 'utf8'), key, signature);
  } catch {
    return reject('IPC_KEY_INVALID');
  }
  if (!valid) return reject('IPC_SIGNATURE_INVALID');

  const replayKey = authority.issuer + ':' + envelope.attestation_id;
  const messageDigest = crypto.createHash('sha256')
    .update(canonicalize({ domain: DOMAIN, payload }), 'utf8').digest('hex');
  if (consumed.has(replayKey)) {
    return reject(consumed.get(replayKey) === messageDigest ? 'IPC_ATTESTATION_REPLAY' : 'IPC_ATTESTATION_ID_CONFLICT');
  }
  if (consumed.size >= 10000) return reject('IPC_REPLAY_CAPACITY_EXCEEDED');
  consumed.set(replayKey, messageDigest);

  const verified = Object.freeze({
    verified: true,
    issuer: envelope.issuer,
    attestation_id: envelope.attestation_id,
    request_id: envelope.request_id,
    audience: envelope.audience,
    environment: envelope.environment,
    task_hash: envelope.task_hash,
    policy_hash: envelope.policy_hash,
    operation_scope: Object.freeze([...envelope.operation_scope]),
    authority_generation: authority.generation,
    trust_level: 'synthetic_fixture_only'
  });
  verifiedObjects.add(verified);
  return verified;
}

function isVerifiedSyntheticIpcEnvelope(value) {
  return Boolean(value && verifiedObjects.has(value));
}

module.exports = { verifySyntheticIpcEnvelope, isVerifiedSyntheticIpcEnvelope };
