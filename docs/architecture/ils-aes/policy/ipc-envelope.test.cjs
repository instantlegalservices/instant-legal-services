'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { canonicalize } = require('./trusted-input-adapter.cjs');
const { verifySyntheticIpcEnvelope, isVerifiedSyntheticIpcEnvelope } = require('./ipc-envelope.cjs');

const DOMAIN = 'ILS-AES-SYNTHETIC-IPC-ATTESTATION-V1';
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const pem = publicKey.export({ type: 'spki', format: 'pem' });
const binding = 'a'.repeat(64);
const taskHash = 'b'.repeat(64);
const policyHash = 'c'.repeat(64);

function authority(overrides = {}) {
  return {
    schema_version: '1.0.0', issuer: 'adapter-issuer', key_id: 'adapter-key-1',
    public_key_pem: pem, audience: 'ils-aes-evaluator', environment: 'synthetic-test',
    max_ttl_seconds: 120, generation: 1, active: true, revoked: false, ...overrides
  };
}
function channel(overrides = {}) {
  return {
    schema_version: '1.0.0', authenticated: true, adapter_principal: 'adapter-workload',
    evaluator_principal: 'evaluator-workload', audience: 'ils-aes-evaluator',
    environment: 'synthetic-test', channel_binding: binding, session_id: 'session-001',
    now: '2026-12-25T12:00:30Z', ...overrides
  };
}
function envelope(overrides = {}) {
  return {
    schema_version: '1.0.0', message_type: 'EVALUATOR_ATTESTATION',
    request_id: 'request-001', attestation_id: 'attestation-001',
    issuer: 'adapter-issuer', key_id: 'adapter-key-1',
    audience: 'ils-aes-evaluator', environment: 'synthetic-test',
    adapter_principal: 'adapter-workload', evaluator_principal: 'evaluator-workload',
    channel_binding: binding, session_id: 'session-001',
    issued_at: '2026-12-25T12:00:00Z', expires_at: '2026-12-25T12:01:00Z',
    task_hash: taskHash, policy_hash: policyHash,
    operation_scope: ['read_metadata', 'validate_task'], ...overrides
  };
}
function sign(payload) {
  const signature = crypto.sign(null, Buffer.from(canonicalize({ domain: DOMAIN, payload }), 'utf8'), privateKey).toString('base64url');
  return { ...payload, signature };
}
function verify(e = envelope(), a = authority(), c = channel()) {
  return verifySyntheticIpcEnvelope(JSON.stringify(sign(e)), JSON.stringify(a), JSON.stringify(c));
}

test('valid Ed25519 envelope verifies and returns an opaque branded result', () => {
  const result = verify();
  assert.equal(result.verified, true);
  assert.equal(result.trust_level, 'synthetic_fixture_only');
  assert.equal(isVerifiedSyntheticIpcEnvelope(result), true);
  assert.equal(isVerifiedSyntheticIpcEnvelope({ ...result }), false);
});
test('signature tampering is rejected', () => {
  const payload = envelope({ task_hash: 'd'.repeat(64) });
  const signed = sign(payload);
  signed.task_hash = 'e'.repeat(64);
  const result = verifySyntheticIpcEnvelope(JSON.stringify(signed), JSON.stringify(authority()), JSON.stringify(channel()));
  assert.equal(result.reason_code, 'IPC_SIGNATURE_INVALID');
});
test('wrong channel binding, session, peer or environment is rejected', () => {
  for (const c of [
    channel({ channel_binding: 'd'.repeat(64) }),
    channel({ session_id: 'session-other' }),
    channel({ adapter_principal: 'attacker' }),
    channel({ environment: 'production' })
  ]) {
    assert.equal(verify(envelope(), authority(), c).reason_code, 'IPC_CHANNEL_BINDING_MISMATCH');
  }
});
test('wrong audience or authority identity is rejected', () => {
  assert.equal(verify(envelope({ audience: 'other-evaluator' })).reason_code, 'IPC_AUTHORITY_SCOPE_MISMATCH');
  assert.equal(verify(envelope({ issuer: 'attacker' })).reason_code, 'IPC_ISSUER_KEY_MISMATCH');
  assert.equal(verify(envelope(), authority({ active: false })).reason_code, 'IPC_SIGNING_AUTHORITY_INACTIVE');
  assert.equal(verify(envelope(), authority({ revoked: true })).reason_code, 'IPC_SIGNING_AUTHORITY_INACTIVE');
});
test('expired, future, and overlong attestations are rejected', () => {
  assert.equal(verify(envelope({ expires_at: '2026-12-25T12:00:30Z' })).reason_code, 'IPC_ATTESTATION_TIME_INVALID');
  assert.equal(verify(envelope({ issued_at: '2026-12-25T12:00:31Z' })).reason_code, 'IPC_ATTESTATION_TIME_INVALID');
  assert.equal(verify(envelope({ expires_at: '2026-12-25T12:05:00Z' })).reason_code, 'IPC_ATTESTATION_TIME_INVALID');
});
test('same attestation ID cannot be consumed twice', () => {
  const first = verify(envelope({ attestation_id: 'att-replay-a' }));
  const second = verify(envelope({ attestation_id: 'att-replay-a' }));
  assert.equal(first.verified, true);
  assert.equal(second.reason_code, 'IPC_ATTESTATION_REPLAY');
});
test('same attestation ID with altered signed message conflicts', () => {
  const first = verify(envelope({ attestation_id: 'att-conflict-a' }));
  assert.equal(first.verified, true);
  const changed = sign(envelope({ attestation_id: 'att-conflict-a', task_hash: 'd'.repeat(64) }));
  const second = verifySyntheticIpcEnvelope(JSON.stringify(changed), JSON.stringify(authority()), JSON.stringify(channel()));
  assert.equal(second.reason_code, 'IPC_ATTESTATION_ID_CONFLICT');
});
test('duplicate JSON keys and malformed frames are rejected', () => {
  assert.equal(verifySyntheticIpcEnvelope('{"schema_version":"1.0.0","schema_version":"1.0.0"}', '{}', '{}').reason_code,
    'IPC_FRAME_INVALID');
  assert.equal(verifySyntheticIpcEnvelope('{bad', '{}', '{}').reason_code, 'IPC_FRAME_INVALID');
});
test('unknown fields and malformed scope are rejected', () => {
  const extra = sign({ ...envelope(), trust_me: true });
  assert.equal(verifySyntheticIpcEnvelope(JSON.stringify(extra), JSON.stringify(authority()), JSON.stringify(channel())).reason_code,
    'IPC_SCHEMA_INVALID');
  assert.equal(verify(envelope({ operation_scope: ['read', 'read'] })).reason_code, 'IPC_FIELD_INVALID');
});
test('key type and signature encoding are strictly checked', () => {
  const { publicKey: ecPublic } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  assert.equal(verify(envelope(), authority({ public_key_pem: ecPublic.export({ type: 'spki', format: 'pem' }).toString() })).reason_code,
    'IPC_KEY_TYPE_INVALID');
  const malformed = { ...envelope(), signature: 'not-base64url' };
  assert.equal(verifySyntheticIpcEnvelope(JSON.stringify(malformed), JSON.stringify(authority()), JSON.stringify(channel())).reason_code,
    'IPC_SIGNATURE_ENCODING_INVALID');
});
