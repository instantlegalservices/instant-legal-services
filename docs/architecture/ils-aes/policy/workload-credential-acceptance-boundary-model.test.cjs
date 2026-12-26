'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { verifyWorkloadCredential, createSyntheticSignedWorkloadCredential } =
  require('./workload-credential-verifier-prototype.cjs');
const { evaluateCredentialReplayBoundary } =
  require('./workload-credential-acceptance-boundary-model.cjs');

const context = Object.freeze({
  now: '2026-12-25T00:00:00Z',
  expectedIssuer: 'ils-test-issuer',
  expectedSubject: 'runtime:worker:unit-01',
  expectedAudience: 'ils-aes-worker',
  expectedEnvironment: 'isolated-test'
});

function fixture() {
  const pair = crypto.generateKeyPairSync('ed25519');
  const payload = {
    issuer: context.expectedIssuer, subject: context.expectedSubject,
    audience: context.expectedAudience, environment: context.expectedEnvironment,
    issued_at: '2026-12-24T23:59:00Z', not_before: '2026-12-24T23:59:00Z',
    expires_at: '2026-12-25T00:04:00Z', jti: 'jti-boundary-01', key_generation: 3
  };
  const registry = { 'key-boundary-01': {
    algorithm: 'Ed25519', purpose: 'ils-aes-workload-authentication',
    status: 'active', generation: 3,
    public_key_pem: pair.publicKey.export({ type: 'spki', format: 'pem' }),
    not_before: '2026-12-24T00:00:00Z', expires_at: '2027-01-01T00:00:00Z'
  }};
  const source = createSyntheticSignedWorkloadCredential(payload, 'key-boundary-01', pair.privateKey);
  const credential = verifyWorkloadCredential(source, context, registry);
  return { credential };
}

function consumed(credential) {
  return {
    status: 'CONSUMED', issuer: credential.issuer, keyId: credential.keyId,
    keyGeneration: credential.keyGeneration, jti: credential.jti,
    credentialDigest: credential.credentialDigest,
    credentialExpiresAt: credential.expiresAt, consumedAt: '2026-12-25T00:00:00Z'
  };
}

test('matching first-consumption record yields candidate only, never ALLOW', () => {
  const { credential } = fixture();
  const result = evaluateCredentialReplayBoundary(credential, consumed(credential));
  assert.equal(result.decision, 'CANDIDATE_FOR_AUTHENTICATED_COMMIT_ADAPTER');
  assert.match(result.warning, /STRUCTURAL_MATCH_ONLY/);
  assert.equal(Object.hasOwn(result, 'authorized'), false);
});

test('forged or cross-process-shaped verifier result cannot pass', () => {
  const { credential } = fixture();
  assert.equal(evaluateCredentialReplayBoundary({ ...credential }, consumed(credential)).reason,
    'CREDENTIAL_NOT_VERIFIED_IN_THIS_PROCESS');
});

test('replay and JTI collision are denied explicitly', () => {
  const { credential } = fixture();
  assert.equal(evaluateCredentialReplayBoundary(credential,
    { ...consumed(credential), status: 'DENY_REPLAY' }).reason, 'REPLAY_DENIED');
  assert.equal(evaluateCredentialReplayBoundary(credential,
    { ...consumed(credential), status: 'DENY_JTI_COLLISION' }).reason, 'JTI_COLLISION');
});

test('missing, unavailable or non-consumed ledger outcome holds', () => {
  const { credential } = fixture();
  assert.equal(evaluateCredentialReplayBoundary(credential, null).reason,
    'LEDGER_RESPONSE_MALFORMED_OR_UNTRUSTED');
  assert.equal(evaluateCredentialReplayBoundary(credential,
    { ...consumed(credential), status: 'DENY_KEY_STALE_OR_INACTIVE' }).reason,
    'LEDGER_DID_NOT_CONFIRM_FIRST_CONSUMPTION');
});

test('every ledger binding dimension must match the verified credential', () => {
  const { credential } = fixture();
  for (const patch of [
    { issuer: 'other' }, { keyId: 'other' }, { keyGeneration: 4 },
    { jti: 'other' }, { credentialDigest: '0'.repeat(64) },
    { credentialExpiresAt: '2026-12-25T00:05:00Z' },
    { consumedAt: 'not-a-time' }
  ]) {
    assert.equal(evaluateCredentialReplayBoundary(credential,
      { ...consumed(credential), ...patch }).reason, 'LEDGER_BINDING_MISMATCH');
  }
});

test('ledger proxies and accessor properties are rejected without executing traps', () => {
  const { credential } = fixture();
  let proxyTrap = false;
  const proxy = new Proxy(consumed(credential), {
    ownKeys() { proxyTrap = true; throw new Error('trap'); }
  });
  assert.equal(evaluateCredentialReplayBoundary(credential, proxy).reason,
    'LEDGER_RESPONSE_MALFORMED_OR_UNTRUSTED');
  assert.equal(proxyTrap, false);

  let getterCalled = false;
  const accessor = consumed(credential);
  Object.defineProperty(accessor, 'credentialDigest', {
    enumerable: true, configurable: true,
    get() { getterCalled = true; return credential.credentialDigest; }
  });
  assert.equal(evaluateCredentialReplayBoundary(credential, accessor).reason,
    'LEDGER_RESPONSE_MALFORMED_OR_UNTRUSTED');
  assert.equal(getterCalled, false);
});

test('unknown and extra ledger fields fail closed', () => {
  const { credential } = fixture();
  assert.equal(evaluateCredentialReplayBoundary(credential,
    { ...consumed(credential), extra: true }).reason,
    'LEDGER_RESPONSE_MALFORMED_OR_UNTRUSTED');
});
