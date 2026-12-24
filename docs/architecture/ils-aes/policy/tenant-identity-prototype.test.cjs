'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  createSyntheticTenantAssertion,
  verifySyntheticTenantMembership,
  isVerifiedSyntheticTenantAttestation
} = require('./tenant-identity-prototype.cjs');

function fixture() {
  const pair = crypto.generateKeyPairSync('ed25519');
  const now = '2026-12-25T00:00:00Z';
  const payload = {
    issuer_id: 'synthetic-ils-idp',
    subject_id: 'synthetic-user-a',
    audience: 'ils-aes-test',
    tenant_id: 'tenant-a',
    membership_id: 'membership-a-01',
    role: 'matter_reader',
    session_id: 'session-a-01',
    issued_at: '2026-12-25T00:00:00Z',
    expires_at: '2026-12-25T00:05:00Z',
    nonce: 'nonce-a-01',
    membership_generation: 7
  };
  const envelope = createSyntheticTenantAssertion(payload, 'tenant-key-1',
    pair.privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const context = { now, expectedAudience: 'ils-aes-test', requestedTenantId: 'tenant-a', maxAssertionTtlMs: 300000 };
  const issuerRegistry = {
    'synthetic-ils-idp': {
      issuer_id: 'synthetic-ils-idp',
      audience: 'ils-aes-test',
      status: 'active',
      keys: {
        'tenant-key-1': {
          algorithm: 'Ed25519', purpose: 'ils-aes-tenant-identity', status: 'active',
          not_before: '2026-12-24T00:00:00Z', expires_at: '2026-12-26T00:00:00Z',
          publicKeyPem: pair.publicKey.export({ type: 'spki', format: 'pem' })
        }
      }
    }
  };
  const membershipRecords = [{
    subject_id: 'synthetic-user-a', tenant_id: 'tenant-a', membership_id: 'membership-a-01',
    role: 'matter_reader', status: 'active', generation: 7, audience: 'ils-aes-test',
    expires_at: '2026-12-26T00:00:00Z'
  }];
  return { envelope, context, issuerRegistry, membershipRecords, pair };
}

test('valid signed identity plus current server-side membership produces a verified synthetic attestation', () => {
  const f = fixture();
  const result = verifySyntheticTenantMembership(f.envelope, f.context, f.issuerRegistry, f.membershipRecords);
  assert.equal(result.verified, true);
  assert.equal(result.tenantId, 'tenant-a');
  assert.equal(result.role, 'matter_reader');
  assert.equal(isVerifiedSyntheticTenantAttestation(result), true);
});

test('caller-selected tenant B cannot override the signed tenant A assertion', () => {
  const f = fixture();
  f.context.requestedTenantId = 'tenant-b';
  const result = verifySyntheticTenantMembership(f.envelope, f.context, f.issuerRegistry, f.membershipRecords);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'TENANT_ASSERTION_SCOPE_MISMATCH');
});

test('valid signature without an authoritative membership row is denied', () => {
  const f = fixture();
  f.membershipRecords = [];
  const result = verifySyntheticTenantMembership(f.envelope, f.context, f.issuerRegistry, f.membershipRecords);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'TENANT_MEMBERSHIP_NOT_UNIQUE_OR_MISSING');
});

test('inactive membership is denied even with a valid signed assertion', () => {
  const f = fixture();
  f.membershipRecords[0].status = 'revoked';
  const result = verifySyntheticTenantMembership(f.envelope, f.context, f.issuerRegistry, f.membershipRecords);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'TENANT_MEMBERSHIP_INACTIVE_OR_STALE');
});

test('membership generation mismatch rejects stale assertion after membership change', () => {
  const f = fixture();
  f.membershipRecords[0].generation = 8;
  const result = verifySyntheticTenantMembership(f.envelope, f.context, f.issuerRegistry, f.membershipRecords);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'TENANT_MEMBERSHIP_INACTIVE_OR_STALE');
});

test('role mismatch cannot elevate privileges', () => {
  const f = fixture();
  f.membershipRecords[0].role = 'tenant_admin';
  const result = verifySyntheticTenantMembership(f.envelope, f.context, f.issuerRegistry, f.membershipRecords);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'TENANT_MEMBERSHIP_INACTIVE_OR_STALE');
});

test('wrong audience and inactive issuer are denied', () => {
  const a = fixture();
  a.context.expectedAudience = 'other-service';
  assert.equal(verifySyntheticTenantMembership(a.envelope, a.context, a.issuerRegistry, a.membershipRecords).verified, false);
  const b = fixture();
  b.issuerRegistry['synthetic-ils-idp'].status = 'revoked';
  assert.equal(verifySyntheticTenantMembership(b.envelope, b.context, b.issuerRegistry, b.membershipRecords).reason, 'TENANT_ISSUER_UNTRUSTED');
});

test('expired assertion and expired signing key are denied', () => {
  const a = fixture();
  a.context.now = '2026-12-25T00:06:00Z';
  assert.equal(verifySyntheticTenantMembership(a.envelope, a.context, a.issuerRegistry, a.membershipRecords).reason, 'TENANT_ASSERTION_EXPIRED_OR_TIME_INVALID');
  const b = fixture();
  b.issuerRegistry['synthetic-ils-idp'].keys['tenant-key-1'].expires_at = '2026-12-24T23:59:59Z';
  assert.equal(verifySyntheticTenantMembership(b.envelope, b.context, b.issuerRegistry, b.membershipRecords).reason, 'TENANT_SIGNING_KEY_UNTRUSTED');
});

test('tampered tenant claim invalidates signature', () => {
  const f = fixture();
  f.envelope = { ...f.envelope, payload: { ...f.envelope.payload, tenant_id: 'tenant-b' } };
  const result = verifySyntheticTenantMembership(f.envelope, f.context, f.issuerRegistry, f.membershipRecords);
  assert.equal(result.verified, false);
});

test('custom GUC or request metadata is not an input to the trusted membership decision', () => {
  const f = fixture();
  f.context.appTenantGuc = 'tenant-b';
  f.context.requestTenantHeader = 'tenant-b';
  const result = verifySyntheticTenantMembership(f.envelope, f.context, f.issuerRegistry, f.membershipRecords);
  assert.equal(result.verified, true);
  assert.equal(result.tenantId, 'tenant-a');
});

test('forged attestation object cannot pass the private provenance check', () => {
  assert.equal(isVerifiedSyntheticTenantAttestation({ verified: true, tenantId: 'tenant-a' }), false);
});

test('Proxy-backed inputs fail closed without invoking traps', () => {
  const f = fixture();
  let trapped = false;
  const proxy = new Proxy(f.issuerRegistry, {
    getOwnPropertyDescriptor() { trapped = true; throw new Error('trap'); },
    ownKeys() { trapped = true; throw new Error('trap'); }
  });
  const result = verifySyntheticTenantMembership(f.envelope, f.context, proxy, f.membershipRecords);
  assert.equal(result.verified, false);
  assert.equal(trapped, false);
});

test('membership accessor properties are rejected without invoking getters', () => {
  const f = fixture();
  let getterCalled = false;
  const row = { ...f.membershipRecords[0] };
  Object.defineProperty(row, 'role', { enumerable: true, get() { getterCalled = true; return 'tenant_admin'; } });
  f.membershipRecords = [row];
  const result = verifySyntheticTenantMembership(f.envelope, f.context, f.issuerRegistry, f.membershipRecords);
  assert.equal(result.verified, false);
  assert.equal(getterCalled, false);
});

test('duplicate matching membership records fail closed', () => {
  const f = fixture();
  f.membershipRecords.push({ ...f.membershipRecords[0] });
  const result = verifySyntheticTenantMembership(f.envelope, f.context, f.issuerRegistry, f.membershipRecords);
  assert.equal(result.reason, 'TENANT_MEMBERSHIP_NOT_UNIQUE_OR_MISSING');
});
