'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { canonicalize } = require('./trusted-input-adapter.cjs');
const {
  createSyntheticWorkloadAdapter,
  isVerifiedSyntheticHandoff
} = require('./workload-adapter-boundary-prototype.cjs');

const NOW = '2026-12-25T00:00:00Z';
const DIGEST = 'a'.repeat(64);

function fixture(overrides = {}) {
  const calls = [];
  const ports = {
    now() { calls.push('now'); return NOW; },
    verifyCredential(credential, expected) {
      calls.push('verifyCredential');
      assert.equal(credential, 'synthetic-credential-value');
      assert.deepEqual(expected, {
        expectedAudience: 'ils-aes-worker',
        expectedEnvironment: 'isolated-test',
        now: NOW
      });
      return {
        issuerId: 'test-issuer',
        subjectId: 'test-workload',
        audience: 'ils-aes-worker',
        environment: 'isolated-test',
        keyId: 'test-key-1',
        keyStatusGeneration: 4,
        issuedAt: NOW,
        expiresAt: '2026-12-25T00:04:00Z'
      };
    },
    readKeyStatus(issuerId, keyId) {
      calls.push('readKeyStatus');
      assert.equal(issuerId, 'test-issuer');
      assert.equal(keyId, 'test-key-1');
      return { status: 'active', generation: 4 };
    },
    resolveWorkload(issuerId, subjectId, environment) {
      calls.push('resolveWorkload');
      assert.deepEqual([issuerId, subjectId, environment],
        ['test-issuer', 'test-workload', 'isolated-test']);
      return {
        principalId: 'principal-test-01',
        status: 'active',
        generation: 9,
        environment: 'isolated-test'
      };
    },
    resolveMembership(principalId, tenantId, action, resourceType, resourceId) {
      calls.push('resolveMembership');
      assert.deepEqual([principalId, tenantId, action, resourceType, resourceId],
        ['principal-test-01', 'tenant-a', 'repository.read', 'repository', 'repo-123']);
      return {
        membershipId: 'membership-test-01',
        status: 'active',
        generation: 12,
        action: 'repository.read',
        resourceType: 'repository',
        resourceId: 'repo-123'
      };
    },
    readControlState() {
      calls.push('readControlState');
      return { killSwitchActive: false, policyGeneration: 7, minimumPolicyGeneration: 6 };
    }
  };
  Object.assign(ports, overrides);
  const request = {
    credential: 'synthetic-credential-value',
    audience: 'ils-aes-worker',
    environment: 'isolated-test',
    tenantId: 'tenant-a',
    action: 'repository.read',
    resourceType: 'repository',
    resourceId: 'repo-123',
    taskDigest: DIGEST,
    policyDigest: 'b'.repeat(64),
    policyGeneration: 7,
    requestDigest: 'c'.repeat(64),
    idempotencyKey: 'test-idempotency-key-0001'
  };
  const { requestDigest, ...digestInput } = request;
  request.requestDigest = crypto.createHash('sha256')
    .update(canonicalize({ domain: 'ILS-AES-WORKLOAD-REQUEST-V1', request: digestInput }), 'utf8')
    .digest('hex');
  return { adapter: createSyntheticWorkloadAdapter(ports), ports, request, calls };
}

test('synthetic adapter returns an opaque exact-scope handoff after all authority ports agree', () => {
  const f = fixture();
  const result = f.adapter.authorize(f.request);
  assert.equal(result.status, 'AUTHORIZED_FOR_ADAPTER_HANDOFF');
  assert.equal(result.principalId, 'principal-test-01');
  assert.equal(result.tenantId, 'tenant-a');
  assert.equal(result.membershipGeneration, 12);
  assert.equal(result.resourceId, 'repo-123');
  assert.equal(result.evidence, 'synthetic_injected_ports_only_not_runtime_authority');
  assert.equal(isVerifiedSyntheticHandoff(result), true);
  assert.deepEqual(f.calls, [
    'now', 'verifyCredential', 'readKeyStatus', 'resolveWorkload',
    'resolveMembership', 'readControlState'
  ]);
});

test('forged handoff-shaped object is not accepted as adapter provenance', () => {
  assert.equal(isVerifiedSyntheticHandoff({
    status: 'AUTHORIZED_FOR_ADAPTER_HANDOFF',
    principalId: 'principal-test-01',
    tenantId: 'tenant-a'
  }), false);
});

test('request cannot supply trusted principal, membership, verified or allow fields', () => {
  for (const field of ['principalId', 'membershipId', 'verified', 'allow']) {
    const f = fixture();
    f.request[field] = field === 'verified' || field === 'allow' ? true : 'forged';
    const result = f.adapter.authorize(f.request);
    assert.deepEqual(result, { authorized: false, reason: 'WORKLOAD_ADAPTER_REQUEST_INVALID' });
    assert.deepEqual(f.calls, []);
  }
});

test('unknown request fields and malformed digests fail before any authority lookup', () => {
  const f = fixture();
  f.request.unregisteredTool = 'arbitrary';
  assert.equal(f.adapter.authorize(f.request).reason, 'WORKLOAD_ADAPTER_REQUEST_INVALID');
  assert.deepEqual(f.calls, []);
  const g = fixture();
  g.request.requestDigest = 'not-a-digest';
  assert.equal(g.adapter.authorize(g.request).reason, 'WORKLOAD_ADAPTER_REQUEST_INVALID');
  assert.deepEqual(g.calls, []);
});

test('caller cannot substitute a well-formed request digest for different operation fields', () => {
  const f = fixture();
  f.request.requestDigest = 'c'.repeat(64);
  const result = f.adapter.authorize(f.request);
  assert.deepEqual(result, { authorized: false, reason: 'WORKLOAD_ADAPTER_REQUEST_DIGEST_MISMATCH' });
  assert.deepEqual(f.calls, []);
});

test('stale key-status generation is denied before principal resolution', () => {
  const f = fixture({
    readKeyStatus() { f.calls.push('readKeyStatus'); return { status: 'active', generation: 3 }; }
  });
  assert.equal(f.adapter.authorize(f.request).reason, 'WORKLOAD_ADAPTER_KEY_STALE_OR_REVOKED');
  assert.deepEqual(f.calls, ['now', 'verifyCredential', 'readKeyStatus']);
});

test('revoked key and malformed credential claims fail closed', () => {
  const a = fixture({
    readKeyStatus() { return { status: 'revoked', generation: 4 }; }
  });
  assert.equal(a.adapter.authorize(a.request).reason, 'WORKLOAD_ADAPTER_KEY_STALE_OR_REVOKED');
  const b = fixture({
    verifyCredential() { return { issuerId: 'test-issuer', subjectId: 'test-workload' }; }
  });
  assert.equal(b.adapter.authorize(b.request).reason, 'WORKLOAD_ADAPTER_CREDENTIAL_INVALID');
});

test('wrong workload environment and inactive workload are denied', () => {
  const a = fixture({
    resolveWorkload() {
      return { principalId: 'principal-test-01', status: 'active', generation: 9, environment: 'production' };
    }
  });
  assert.equal(a.adapter.authorize(a.request).reason, 'WORKLOAD_ADAPTER_WORKLOAD_UNTRUSTED');
  const b = fixture({
    resolveWorkload() {
      return { principalId: 'principal-test-01', status: 'disabled', generation: 9, environment: 'isolated-test' };
    }
  });
  assert.equal(b.adapter.authorize(b.request).reason, 'WORKLOAD_ADAPTER_WORKLOAD_UNTRUSTED');
});

test('membership scope substitution, revocation and ambiguity are denied', () => {
  for (const membership of [
    { membershipId: 'm1', status: 'active', generation: 1, action: 'repository.write', resourceType: 'repository', resourceId: 'repo-123' },
    { membershipId: 'm1', status: 'active', generation: 1, action: 'repository.read', resourceType: 'repository', resourceId: 'repo-other' },
    { membershipId: 'm1', status: 'revoked', generation: 1, action: 'repository.read', resourceType: 'repository', resourceId: 'repo-123' }
  ]) {
    const f = fixture({ resolveMembership() { return membership; } });
    assert.equal(f.adapter.authorize(f.request).reason, 'WORKLOAD_ADAPTER_MEMBERSHIP_DENIED');
  }
});

test('kill switch and policy generation drift return HOLD', () => {
  const a = fixture({
    readControlState() { return { killSwitchActive: true, policyGeneration: 7, minimumPolicyGeneration: 6 }; }
  });
  assert.equal(a.adapter.authorize(a.request).reason, 'WORKLOAD_ADAPTER_CONTROL_STATE_HOLD');
  const b = fixture({
    readControlState() { return { killSwitchActive: false, policyGeneration: 8, minimumPolicyGeneration: 8 }; }
  });
  assert.equal(b.adapter.authorize(b.request).reason, 'WORKLOAD_ADAPTER_CONTROL_STATE_HOLD');
});

test('expired credential, invalid trusted clock and authority exceptions fail closed', () => {
  const a = fixture({
    verifyCredential() {
      return { issuerId: 'test-issuer', subjectId: 'test-workload', audience: 'ils-aes-worker',
        environment: 'isolated-test', keyId: 'test-key-1', keyStatusGeneration: 4,
        issuedAt: NOW, expiresAt: NOW };
    }
  });
  assert.equal(a.adapter.authorize(a.request).reason, 'WORKLOAD_ADAPTER_CREDENTIAL_INVALID');
  const b = fixture({ now() { return 'not-a-clock'; } });
  assert.equal(b.adapter.authorize(b.request).reason, 'WORKLOAD_ADAPTER_CLOCK_UNTRUSTED');
  const c = fixture({ readKeyStatus() { throw new Error('authority offline'); } });
  assert.equal(c.adapter.authorize(c.request).reason, 'WORKLOAD_ADAPTER_VERIFICATION_HOLD');
});

test('missing, accessor and proxy-backed ports are rejected at construction', () => {
  const f = fixture();
  const incomplete = { ...f.ports };
  delete incomplete.readControlState;
  assert.throws(() => createSyntheticWorkloadAdapter(incomplete), /WORKLOAD_ADAPTER_PORTS_INCOMPLETE/);
  const accessor = {};
  for (const name of Object.keys(f.ports)) {
    Object.defineProperty(accessor, name, {
      enumerable: true,
      get() { throw new Error('getter must not execute'); }
    });
  }
  assert.throws(() => createSyntheticWorkloadAdapter(accessor), /WORKLOAD_ADAPTER_PORTS_INCOMPLETE/);
  const proxied = new Proxy(f.ports, { ownKeys() { throw new Error('trap must not execute'); } });
  assert.throws(() => createSyntheticWorkloadAdapter(proxied), /WORKLOAD_ADAPTER_PORTS_INVALID/);
});

test('async authority ports are not awaited and produce fail-closed HOLD', () => {
  const f = fixture({ readControlState() { return Promise.resolve({
    killSwitchActive: false, policyGeneration: 7, minimumPolicyGeneration: 6
  }); } });
  assert.equal(f.adapter.authorize(f.request).reason, 'WORKLOAD_ADAPTER_VERIFICATION_HOLD');
});

test('adapter exposes no tool execution method and never dispatches a tool', () => {
  const f = fixture();
  assert.deepEqual(Object.keys(f.adapter), ['authorize']);
  assert.equal(f.adapter.execute, undefined);
  assert.equal(f.adapter.dispatch, undefined);
});
