'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {
  generateSyntheticTenantNonce,
  createSyntheticTenantAssertion,
  verifySyntheticTenantMembership,
  isVerifiedSyntheticTenantAttestation,
  revalidateSyntheticTenantMembership,
  createSyntheticTenantNonceLedger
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
    nonce: 'Q2hhbmdlTWVub25jZUZvclRlc3QxMjM',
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

test('tenant assertion nonce generator returns independent 256-bit base64url values', () => {
  const first = generateSyntheticTenantNonce();
  const second = generateSyntheticTenantNonce();
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.match(second, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);
});

test('valid signed identity plus current server-side membership produces a verified synthetic attestation', () => {
  const f = fixture();
  const result = verifySyntheticTenantMembership(f.envelope, f.context, f.issuerRegistry, f.membershipRecords);
  assert.equal(result.verified, true);
  assert.equal(result.tenantId, 'tenant-a');
  assert.equal(result.role, 'matter_reader');
  assert.equal(isVerifiedSyntheticTenantAttestation(result), true);
});

test('short or low-entropy nonce is rejected before an attestation is issued', () => {
  const f = fixture();
  const payload = { ...f.envelope.payload, nonce: 'short' };
  const envelope = createSyntheticTenantAssertion(payload, 'tenant-key-1',
    f.pair.privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const result = verifySyntheticTenantMembership(envelope, f.context, f.issuerRegistry, f.membershipRecords);
  assert.equal(result.verified, false);
  assert.equal(result.reason, 'TENANT_ASSERTION_INVALID');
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


function verifiedAttestation(f = fixture()) {
  return verifySyntheticTenantMembership(f.envelope, f.context, f.issuerRegistry, f.membershipRecords);
}

test('synthetic nonce ledger consumes a verified assertion exactly once', () => {
  const ledger = createSyntheticTenantNonceLedger();
  const attestation = verifiedAttestation();
  assert.equal(attestation.verified, true);
  assert.deepEqual(ledger.consume(attestation, '2026-12-25T00:00:01Z'),
    { consumed: true, reason: 'TENANT_NONCE_ACCEPTED' });
  assert.deepEqual(ledger.consume(attestation, '2026-12-25T00:00:02Z'),
    { consumed: false, reason: 'TENANT_NONCE_REPLAY' });
  assert.equal(ledger.size, 1);
});

test('synthetic nonce ledger rejects forged attestations', () => {
  const ledger = createSyntheticTenantNonceLedger();
  assert.equal(ledger.consume({ verified: true, nonce: 'forged', expiresAt: '2026-12-25T00:05:00Z' },
    '2026-12-25T00:00:01Z').reason, 'TENANT_NONCE_ATTESTATION_UNTRUSTED');
});

test('synthetic nonce ledger rejects expired verified attestations', () => {
  const ledger = createSyntheticTenantNonceLedger();
  const attestation = verifiedAttestation();
  assert.equal(ledger.consume(attestation, '2026-12-25T00:05:00Z').reason, 'TENANT_NONCE_EXPIRED');
  assert.equal(ledger.size, 0);
});

test('nonce collision across separate signed assertions is rejected as replay', () => {
  const ledger = createSyntheticTenantNonceLedger();
  const first = verifiedAttestation(fixture());
  const second = verifiedAttestation(fixture());
  assert.equal(first.verified, true);
  assert.equal(second.verified, true);
  assert.equal(ledger.consume(first, '2026-12-25T00:00:01Z').consumed, true);
  assert.equal(ledger.consume(second, '2026-12-25T00:00:01Z').reason, 'TENANT_NONCE_REPLAY');
});

test('synthetic nonce ledger fails closed at capacity without evicting live nonces', () => {
  const ledger = createSyntheticTenantNonceLedger({ maxEntries: 1 });
  const first = verifiedAttestation();
  const secondFixture = fixture();
  secondFixture.envelope = createSyntheticTenantAssertion(
    { ...secondFixture.envelope.payload, nonce: 'Q2hhbmdlTWVub25jZUZvclRlc3QxMjQ' },
    'tenant-key-1',
    secondFixture.pair.privateKey.export({ type: 'pkcs8', format: 'pem' })
  );
  const second = verifiedAttestation(secondFixture);
  assert.equal(ledger.consume(first, '2026-12-25T00:00:01Z').consumed, true);
  assert.equal(ledger.consume(second, '2026-12-25T00:00:01Z').reason, 'TENANT_NONCE_LEDGER_FULL');
  assert.equal(ledger.size, 1);
});


test('combined authorization rejects revoked membership without consuming the nonce', () => {
  const f = fixture();
  const attestation = verifiedAttestation(f);
  const ledger = createSyntheticTenantNonceLedger();
  f.membershipRecords[0].status = 'revoked';
  const denied = ledger.authorizeAndConsume(attestation, f.membershipRecords, '2026-12-25T00:00:02Z');
  assert.equal(denied.authorized, false);
  assert.equal(denied.reason, 'TENANT_REVALIDATION_MEMBERSHIP_INACTIVE_OR_STALE');
  assert.equal(ledger.size, 0);
});

test('combined authorization revalidates membership and consumes a nonce exactly once', () => {
  const f = fixture();
  const attestation = verifiedAttestation(f);
  const ledger = createSyntheticTenantNonceLedger();
  const first = ledger.authorizeAndConsume(attestation, f.membershipRecords, '2026-12-25T00:00:02Z');
  assert.deepEqual(first, { authorized: true, reason: 'TENANT_AUTHORIZED_NONCE_CONSUMED' });
  const replay = ledger.authorizeAndConsume(attestation, f.membershipRecords, '2026-12-25T00:00:02Z');
  assert.deepEqual(replay, { authorized: false, reason: 'TENANT_NONCE_REPLAY' });
  assert.equal(ledger.size, 1);
});

test('combined authorization rejects stale membership generation before nonce consumption', () => {
  const f = fixture();
  const attestation = verifiedAttestation(f);
  const ledger = createSyntheticTenantNonceLedger();
  f.membershipRecords[0].generation += 1;
  const result = ledger.authorizeAndConsume(attestation, f.membershipRecords, '2026-12-25T00:00:02Z');
  assert.equal(result.authorized, false);
  assert.equal(ledger.size, 0);
});

test('use-time revalidation rejects membership revoked after assertion issuance', () => {
  const f = fixture();
  const attestation = verifiedAttestation(f);
  assert.equal(attestation.verified, true);
  f.membershipRecords[0].status = 'revoked';
  assert.deepEqual(revalidateSyntheticTenantMembership(attestation, f.membershipRecords, '2026-12-25T00:00:02Z'),
    { authorized: false, reason: 'TENANT_REVALIDATION_MEMBERSHIP_INACTIVE_OR_STALE' });
});

test('use-time revalidation rejects membership generation changes after issuance', () => {
  const f = fixture();
  const attestation = verifiedAttestation(f);
  f.membershipRecords[0].generation += 1;
  assert.equal(revalidateSyntheticTenantMembership(attestation, f.membershipRecords, '2026-12-25T00:00:02Z').authorized, false);
});

test('use-time revalidation rejects duplicate or missing membership rows', () => {
  const f = fixture();
  const attestation = verifiedAttestation(f);
  f.membershipRecords.push({ ...f.membershipRecords[0] });
  assert.equal(revalidateSyntheticTenantMembership(attestation, f.membershipRecords, '2026-12-25T00:00:02Z').reason,
    'TENANT_REVALIDATION_MEMBERSHIP_NOT_UNIQUE_OR_MISSING');
});

test('use-time revalidation rejects forged and expired attestations', () => {
  const f = fixture();
  const attestation = verifiedAttestation(f);
  assert.equal(revalidateSyntheticTenantMembership({ ...attestation }, f.membershipRecords, '2026-12-25T00:00:02Z').reason,
    'TENANT_REVALIDATION_ATTESTATION_UNTRUSTED');
  assert.equal(revalidateSyntheticTenantMembership(attestation, f.membershipRecords, '2026-12-25T00:05:00Z').reason,
    'TENANT_REVALIDATION_ASSERTION_EXPIRED');
});

test('use-time revalidation rejects membership accessor rows without invoking getters', () => {
  const f = fixture();
  const attestation = verifiedAttestation(f);
  let getterCalled = false;
  const row = { ...f.membershipRecords[0] };
  Object.defineProperty(row, 'status', {
    enumerable: true,
    get() { getterCalled = true; return 'active'; }
  });
  const result = revalidateSyntheticTenantMembership(attestation, [row], '2026-12-25T00:00:02Z');
  assert.equal(result.authorized, false);
  assert.equal(result.reason, 'TENANT_REVALIDATION_MEMBERSHIP_INVALID');
  assert.equal(getterCalled, false);
});

test('use-time revalidation rejects Proxy-backed membership collections without invoking traps', () => {
  const f = fixture();
  const attestation = verifiedAttestation(f);
  let trapCalled = false;
  const rows = new Proxy(f.membershipRecords, {
    get() { trapCalled = true; throw new Error('trap'); },
    ownKeys() { trapCalled = true; throw new Error('trap'); }
  });
  const result = revalidateSyntheticTenantMembership(attestation, rows, '2026-12-25T00:00:02Z');
  assert.equal(result.authorized, false);
  assert.equal(result.reason, 'TENANT_REVALIDATION_INPUT_INVALID');
  assert.equal(trapCalled, false);
});

test('use-time revalidation rejects a membership bound to another tenant', () => {
  const f = fixture();
  const attestation = verifiedAttestation(f);
  f.membershipRecords[0].tenant_id = 'tenant-b';
  const result = revalidateSyntheticTenantMembership(attestation, f.membershipRecords, '2026-12-25T00:00:02Z');
  assert.equal(result.authorized, false);
  assert.equal(result.reason, 'TENANT_REVALIDATION_MEMBERSHIP_NOT_UNIQUE_OR_MISSING');
});

test('nonce ledger configuration rejects accessors without invoking them', () => {
  let invoked = false;
  const options = {};
  Object.defineProperty(options, 'maxEntries', {
    enumerable: true,
    get() { invoked = true; return 5; }
  });
  assert.throws(() => createSyntheticTenantNonceLedger(options), /TENANT_NONCE_LEDGER_OPTIONS_INVALID/);
  assert.equal(invoked, false);
});

test('nonce ledger configuration rejects proxies, null and unknown options', () => {
  const proxied = new Proxy({ maxEntries: 2 }, {
    ownKeys() { throw new Error('trap must not run'); }
  });
  assert.throws(() => createSyntheticTenantNonceLedger(proxied), /TENANT_NONCE_LEDGER_OPTIONS_INVALID/);
  assert.throws(() => createSyntheticTenantNonceLedger(null), /TENANT_NONCE_LEDGER_OPTIONS_INVALID/);
  assert.throws(() => createSyntheticTenantNonceLedger({ maxEntries: 2, eviction: true }),
    /TENANT_NONCE_LEDGER_OPTIONS_INVALID/);
});


test('trusted workload identity contract remains provider-neutral and explicitly design-only', () => {
  const contract = fs.readFileSync(path.join(__dirname, 'trusted-workload-identity-tenant-authorization-contract.md'), 'utf8');
  assert.match(contract, /DESIGN \/ REVIEW ARTIFACT ONLY — NOT IMPLEMENTED, NOT DEPLOYED/);
  assert.match(contract, /No provider is selected in this contract/i);
  assert.match(contract, /caller-supplied p_worker_principal and p_tenant_id are untrusted/i);
  assert.match(contract, /A caller-set PostgreSQL GUC is not authenticated context/i);
  assert.match(contract, /Keep all six queue tables RLS-enabled with no permissive policies and no application grants/i);
  assert.match(contract, /membership revocation racing with claim/i);
  assert.match(contract, /Connection-pool reuse/i);
  assert.match(contract, /zero side effect/i);
  assert.match(contract, /does not authenticate a workload/i);
});

test('synthetic tenant identity prototype is not promoted to a live trust authority', () => {
  const contract = fs.readFileSync(path.join(__dirname, 'trusted-workload-identity-tenant-authorization-contract.md'), 'utf8');
  assert.match(contract, /Provider selection and threat-model review are explicit prerequisites/i);
  assert.match(contract, /This document does not authenticate a workload/i);
  assert.match(contract, /independent security review/i);
});


test('workload adapter boundary prototype remains synthetic and has no execution authority', () => {
  const prototype = fs.readFileSync(path.join(__dirname, 'workload-adapter-boundary-prototype.md'), 'utf8');
  const implementation = fs.readFileSync(path.join(__dirname, 'workload-adapter-boundary-prototype.cjs'), 'utf8');
  assert.match(prototype, /SYNTHETIC ORCHESTRATION TEST ONLY — NOT AUTHENTICATED, NOT DEPLOYED/);
  assert.match(prototype, /Dependency injection does not authenticate those ports/i);
  assert.match(prototype, /does not verify a real signature/i);
  assert.match(prototype, /no RLS policies, grants, migrations, secrets, Supabase changes or runtime activation/i);
  assert.match(implementation, /synthetic_injected_ports_only_not_runtime_authority/);
  assert.match(implementation, /return Object\.freeze\(\{ authorize \}\)/);
  assert.doesNotMatch(implementation, /function execute\s*\(|function dispatch\s*\(/);
});


test('synthetic caller-controlled clock cannot establish trusted assertion freshness', () => {
  const f = fixture();
  const expiredAtActualCheck = { ...f.context, now: '2026-12-25T00:06:00Z' };
  const backdatedCallerContext = { ...f.context, now: '2026-12-25T00:01:00Z' };

  assert.equal(
    verifySyntheticTenantMembership(f.envelope, expiredAtActualCheck, f.issuerRegistry, f.membershipRecords).reason,
    'TENANT_ASSERTION_EXPIRED_OR_TIME_INVALID'
  );
  const backdated = verifySyntheticTenantMembership(
    f.envelope, backdatedCallerContext, f.issuerRegistry, f.membershipRecords
  );
  assert.equal(backdated.verified, true);
  assert.equal(backdated.verification, 'synthetic_signature_and_fixture_membership_only');
});
