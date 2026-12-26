'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  verifyWorkloadCredential,
  isVerifiedWorkloadCredential,
  createSyntheticSignedWorkloadCredential
} = require('./workload-credential-verifier-prototype.cjs');

const NOW = '2026-12-25T00:00:00Z';
const CONTEXT = Object.freeze({
  now: NOW,
  expectedIssuer: 'ils-test-issuer',
  expectedSubject: 'runtime:worker:unit-01',
  expectedAudience: 'ils-aes-worker',
  expectedEnvironment: 'isolated-test'
});

function fixture() {
  const pair = crypto.generateKeyPairSync('ed25519');
  const payload = {
    issuer: CONTEXT.expectedIssuer,
    subject: 'runtime:worker:unit-01',
    audience: CONTEXT.expectedAudience,
    environment: CONTEXT.expectedEnvironment,
    issued_at: '2026-12-24T23:59:00Z',
    not_before: '2026-12-24T23:59:00Z',
    expires_at: '2026-12-25T00:04:00Z',
    jti: 'credential-nonce-0001',
    key_generation: 7
  };
  const keyRegistry = {
    'workload-key-01': {
      algorithm: 'Ed25519',
      purpose: 'ils-aes-workload-authentication',
      status: 'active',
      generation: 7,
      public_key_pem: pair.publicKey.export({ type: 'spki', format: 'pem' }),
      not_before: '2026-12-24T00:00:00Z',
      expires_at: '2027-01-01T00:00:00Z'
    }
  };
  const source = createSyntheticSignedWorkloadCredential(payload, 'workload-key-01', pair.privateKey);
  return { pair, payload, keyRegistry, source };
}

test('valid Ed25519 workload credential verifies and returns opaque branded result', () => {
  const f = fixture();
  const result = verifyWorkloadCredential(f.source, CONTEXT, f.keyRegistry);
  assert.equal(result.verified, true);
  assert.equal(result.subject, 'runtime:worker:unit-01');
  assert.equal(result.audience, 'ils-aes-worker');
  assert.equal(result.environment, 'isolated-test');
  assert.equal(result.keyGeneration, 7);
  assert.equal(result.verification, 'ephemeral_ed25519_signature_and_supplied_registry_only');
  assert.equal(isVerifiedWorkloadCredential(result), true);
});

test('forged result object and altered signed claims are not verified', () => {
  const f = fixture();
  const valid = verifyWorkloadCredential(f.source, CONTEXT, f.keyRegistry);
  assert.equal(isVerifiedWorkloadCredential({ ...valid }), false);
  const envelope = JSON.parse(f.source);
  envelope.payload.jti = 'credential-nonce-tampered';
  const altered = JSON.stringify(envelope);
  assert.equal(verifyWorkloadCredential(altered, CONTEXT, f.keyRegistry).reason,
    'WORKLOAD_CREDENTIAL_SIGNATURE_INVALID');
});

test('wrong issuer, audience and environment are denied', () => {
  const f = fixture();
  for (const change of [
    { expectedIssuer: 'other-issuer' },
    { expectedAudience: 'other-audience' },
    { expectedEnvironment: 'production' }
  ]) {
    const context = { ...CONTEXT, ...change };
    assert.equal(verifyWorkloadCredential(f.source, context, f.keyRegistry).reason,
      'WORKLOAD_CREDENTIAL_SCOPE_MISMATCH');
  }
});


test('missing expected workload subject fails closed as invalid verifier context', () => {
  const f = fixture();
  const { expectedSubject, ...incomplete } = CONTEXT;
  assert.equal(verifyWorkloadCredential(f.source, incomplete, f.keyRegistry).reason,
    'WORKLOAD_CREDENTIAL_CONTEXT_INVALID');
});

test('wrong workload subject is denied even with valid signature and shared audience', () => {
  const f = fixture();
  const source = createSyntheticSignedWorkloadCredential({
    ...f.payload,
    subject: 'runtime:worker:other-tenant'
  }, 'workload-key-01', f.pair.privateKey);
  assert.equal(verifyWorkloadCredential(source, CONTEXT, f.keyRegistry).reason,
    'WORKLOAD_CREDENTIAL_SCOPE_MISMATCH');
});

test('expired, future-issued, not-yet-valid, inverted and overlong credentials are denied', () => {
  const cases = [
    { issued_at: '2026-12-24T23:50:00Z', not_before: '2026-12-24T23:50:00Z', expires_at: '2026-12-24T23:59:59Z' },
    { issued_at: '2026-12-25T00:00:01Z', not_before: '2026-12-25T00:00:01Z', expires_at: '2026-12-25T00:04:00Z' },
    { issued_at: '2026-12-24T23:59:00Z', not_before: '2026-12-25T00:00:01Z', expires_at: '2026-12-25T00:04:00Z' },
    { issued_at: '2026-12-24T23:59:00Z', not_before: '2026-12-25T00:00:00Z', expires_at: '2026-12-24T23:59:30Z' },
    { issued_at: '2026-12-24T23:00:00Z', not_before: '2026-12-24T23:00:00Z', expires_at: '2026-12-25T00:04:00Z' }
  ];
  for (const patch of cases) {
    const f = fixture();
    const source = createSyntheticSignedWorkloadCredential({ ...f.payload, ...patch },
      'workload-key-01', f.pair.privateKey);
    assert.equal(verifyWorkloadCredential(source, CONTEXT, f.keyRegistry).reason,
      'WORKLOAD_CREDENTIAL_TIME_INVALID');
  }
});

test('unknown, revoked, stale-generation, wrong-purpose and expired keys are denied', () => {
  const f = fixture();
  assert.equal(verifyWorkloadCredential(f.source, CONTEXT, {}).reason,
    'WORKLOAD_CREDENTIAL_KEY_UNKNOWN');
  const variants = [
    { status: 'revoked' },
    { generation: 6 },
    { purpose: 'ils-aes-policy-signing' },
    { expires_at: '2026-12-24T23:59:59Z' },
    { algorithm: 'RSA' }
  ];
  for (const patch of variants) {
    const keyRegistry = {
      'workload-key-01': { ...f.keyRegistry['workload-key-01'], ...patch }
    };
    assert.equal(verifyWorkloadCredential(f.source, CONTEXT, keyRegistry).reason,
      'WORKLOAD_CREDENTIAL_KEY_STALE_OR_UNTRUSTED');
  }
});

test('credential issuance and expiry must remain inside the signing key validity window', () => {
  const f = fixture();
  const issuedBeforeActivation = {
    ...f.keyRegistry['workload-key-01'],
    not_before: '2026-12-24T23:59:30Z'
  };
  assert.equal(verifyWorkloadCredential(f.source, CONTEXT, {
    'workload-key-01': issuedBeforeActivation
  }).reason, 'WORKLOAD_CREDENTIAL_KEY_STALE_OR_UNTRUSTED');

  const keyExpiresBeforeCredential = {
    ...f.keyRegistry['workload-key-01'],
    expires_at: '2026-12-25T00:02:00Z'
  };
  assert.equal(verifyWorkloadCredential(f.source, CONTEXT, {
    'workload-key-01': keyExpiresBeforeCredential
  }).reason, 'WORKLOAD_CREDENTIAL_KEY_STALE_OR_UNTRUSTED');
});

test('algorithm confusion, malformed base64url and non-Ed25519 key are denied', () => {
  const f = fixture();
  const envelope = JSON.parse(f.source);
  envelope.algorithm = 'none';
  assert.equal(verifyWorkloadCredential(JSON.stringify(envelope), CONTEXT, f.keyRegistry).reason,
    'WORKLOAD_CREDENTIAL_ENVELOPE_INVALID');
  envelope.algorithm = 'Ed25519';
  envelope.signature = '!!!!';
  assert.equal(verifyWorkloadCredential(JSON.stringify(envelope), CONTEXT, f.keyRegistry).reason,
    'WORKLOAD_CREDENTIAL_SIGNATURE_INVALID');
  const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const keyRegistry = {
    'workload-key-01': { ...f.keyRegistry['workload-key-01'],
      public_key_pem: rsa.publicKey.export({ type: 'spki', format: 'pem' }) }
  };
  assert.equal(verifyWorkloadCredential(f.source, CONTEXT, keyRegistry).reason,
    'WORKLOAD_CREDENTIAL_SIGNATURE_INVALID');
});

test('duplicate JSON keys, unknown envelope and claim fields are rejected', () => {
  const f = fixture();
  assert.equal(verifyWorkloadCredential('{"key_id":"a","key_id":"b"}', CONTEXT, f.keyRegistry).reason,
    'WORKLOAD_CREDENTIAL_VERIFICATION_ERROR');
  const envelope = JSON.parse(f.source);
  envelope.extra = 'unexpected';
  assert.equal(verifyWorkloadCredential(JSON.stringify(envelope), CONTEXT, f.keyRegistry).reason,
    'WORKLOAD_CREDENTIAL_ENVELOPE_INVALID');
  delete envelope.extra;
  envelope.payload.extra = 'unexpected';
  assert.equal(verifyWorkloadCredential(JSON.stringify(envelope), CONTEXT, f.keyRegistry).reason,
    'WORKLOAD_CREDENTIAL_CLAIMS_INVALID');
});

test('invalid context, malformed registry and oversized envelope fail closed', () => {
  const f = fixture();
  assert.equal(verifyWorkloadCredential(f.source, { ...CONTEXT, now: 'invalid' }, f.keyRegistry).reason,
    'WORKLOAD_CREDENTIAL_CONTEXT_INVALID');
  assert.equal(verifyWorkloadCredential(f.source, CONTEXT, null).reason,
    'WORKLOAD_CREDENTIAL_INPUT_INVALID');
  assert.equal(verifyWorkloadCredential('x'.repeat(16385), CONTEXT, f.keyRegistry).reason,
    'WORKLOAD_CREDENTIAL_INPUT_INVALID');
  assert.equal(verifyWorkloadCredential(f.source, CONTEXT, new Proxy({}, {
    ownKeys() { throw new Error('must not execute'); }
  })).reason, 'WORKLOAD_CREDENTIAL_VERIFICATION_ERROR');
});

test('synthetic signer rejects invalid signing input', () => {
  const f = fixture();
  assert.throws(() => createSyntheticSignedWorkloadCredential(null, 'key', f.pair.privateKey),
    /WORKLOAD_CREDENTIAL_SIGNING_INPUT_INVALID/);
});


test('verifier context and registry reject proxies without invoking traps', () => {
  const f = fixture();
  let contextTrapCalled = false;
  const contextProxy = new Proxy(CONTEXT, {
    ownKeys() { contextTrapCalled = true; throw new Error('context trap'); },
    getPrototypeOf() { contextTrapCalled = true; throw new Error('context prototype trap'); }
  });
  assert.equal(verifyWorkloadCredential(f.source, contextProxy, f.keyRegistry).verified, false);
  assert.equal(contextTrapCalled, false);

  let registryTrapCalled = false;
  const registryProxy = new Proxy(f.keyRegistry, {
    ownKeys() { registryTrapCalled = true; throw new Error('registry trap'); },
    getPrototypeOf() { registryTrapCalled = true; throw new Error('registry prototype trap'); }
  });
  assert.equal(verifyWorkloadCredential(f.source, CONTEXT, registryProxy).verified, false);
  assert.equal(registryTrapCalled, false);
});

test('context and registry accessors are rejected without invoking getters', () => {
  const f = fixture();
  let contextGetterCalled = false;
  const context = { ...CONTEXT };
  Object.defineProperty(context, 'expectedIssuer', {
    enumerable: true, get() { contextGetterCalled = true; return CONTEXT.expectedIssuer; }
  });
  assert.equal(verifyWorkloadCredential(f.source, context, f.keyRegistry).verified, false);
  assert.equal(contextGetterCalled, false);

  let keyGetterCalled = false;
  const key = { ...f.keyRegistry['workload-key-01'] };
  Object.defineProperty(key, 'public_key_pem', {
    enumerable: true, get() { keyGetterCalled = true; return f.keyRegistry['workload-key-01'].public_key_pem; }
  });
  const registry = { 'workload-key-01': key };
  assert.equal(verifyWorkloadCredential(f.source, CONTEXT, registry).verified, false);
  assert.equal(keyGetterCalled, false);
});

test('registry and context with non-plain prototypes or hidden properties are rejected', () => {
  const f = fixture();
  const context = Object.assign(Object.create({ inherited: true }), CONTEXT);
  assert.equal(verifyWorkloadCredential(f.source, context, f.keyRegistry).verified, false);

  const key = { ...f.keyRegistry['workload-key-01'] };
  Object.defineProperty(key, 'hidden', { value: true, enumerable: false });
  assert.equal(verifyWorkloadCredential(f.source, CONTEXT, {
    'workload-key-01': key
  }).verified, false);
});


test('key identifiers and JTI values use bounded ASCII tokens', () => {
  const f = fixture();
  for (const keyId of ['', ' bad-key', 'bad key', 'bad/key', 'x'.repeat(129), 'bad\\nkey']) {
    const envelope = JSON.parse(f.source);
    envelope.key_id = keyId;
    assert.equal(verifyWorkloadCredential(JSON.stringify(envelope), CONTEXT, f.keyRegistry).reason,
      'WORKLOAD_CREDENTIAL_ENVELOPE_INVALID');
  }
  for (const jti of ['', 'bad token', 'bad/token', 'x'.repeat(129), 'bad\\nnonce']) {
    const source = createSyntheticSignedWorkloadCredential({ ...f.payload, jti },
      'workload-key-01', f.pair.privateKey);
    assert.equal(verifyWorkloadCredential(source, CONTEXT, f.keyRegistry).reason,
      'WORKLOAD_CREDENTIAL_CLAIMS_INVALID');
  }
  assert.throws(() => createSyntheticSignedWorkloadCredential(f.payload, 'bad/key', f.pair.privateKey),
    /WORKLOAD_CREDENTIAL_SIGNING_INPUT_INVALID/);
});

test('credential key identifier is cryptographically bound and cannot be replaced by an alias', () => {
  const f = fixture();
  const envelope = JSON.parse(f.source);
  const alias = 'workload-key-alias-02';
  const registry = {
    ...f.keyRegistry,
    [alias]: { ...f.keyRegistry['workload-key-01'] }
  };
  envelope.key_id = alias;
  const result = verifyWorkloadCredential(JSON.stringify(envelope), CONTEXT, registry);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'WORKLOAD_CREDENTIAL_SIGNATURE_INVALID');
});
