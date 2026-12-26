'use strict';

const crypto = require('node:crypto');

// Synthetic orchestration prototype only. Injected ports are test doubles,
// NOT authenticated authorities. This module has no IdP, key custody, DB,
// trusted clock, durable replay store, tool invocation, or runtime wiring.
const { types: utilTypes } = require('node:util');
const { canonicalize } = require('./trusted-input-adapter.cjs');

const verifiedHandoffs = new WeakSet();
const REQUEST_FIELDS = [
  'credential', 'audience', 'environment', 'tenantId', 'action',
  'resourceType', 'resourceId', 'taskDigest', 'policyDigest',
  'policyGeneration', 'requestDigest', 'idempotencyKey'
];

function snapshot(value, code) {
  try { return JSON.parse(canonicalize(value)); }
  catch { throw new Error(code); }
}

function strictUtc(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().replace('.000Z', 'Z') === value;
}

function exactFields(value, fields) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
}

function createSyntheticWorkloadAdapter(ports) {
  const requiredPorts = [
    'now', 'verifyCredential', 'readKeyStatus', 'resolveWorkload',
    'resolveMembership', 'readControlState'
  ];
  if (!ports || typeof ports !== 'object' || Array.isArray(ports) || utilTypes.isProxy(ports)) {
    throw new Error('WORKLOAD_ADAPTER_PORTS_INVALID');
  }
  let keys;
  try { keys = Reflect.ownKeys(ports); }
  catch { throw new Error('WORKLOAD_ADAPTER_PORTS_INVALID'); }
  if (keys.length !== requiredPorts.length ||
      keys.some(key => typeof key !== 'string' || !requiredPorts.includes(key))) {
    throw new Error('WORKLOAD_ADAPTER_PORTS_INCOMPLETE');
  }
  const entries = [];
  for (const name of requiredPorts) {
    const descriptor = Object.getOwnPropertyDescriptor(ports, name);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || typeof descriptor.value !== 'function') {
      throw new Error('WORKLOAD_ADAPTER_PORTS_INCOMPLETE');
    }
    entries.push([name, descriptor.value]);
  }
  // Keep references private. The adapter never accepts per-request authority
  // callbacks, so a request cannot replace a verifier or membership resolver.
  const dependencies = Object.freeze(Object.fromEntries(entries));

  function hold(reason) { return Object.freeze({ authorized: false, reason }); }

  function callPort(name, ...args) {
    const result = dependencies[name](...args);
    // Async/thenable ports cannot be safely composed in this synchronous
    // prototype: no await or yield may occur between checks and handoff.
    if (result && utilTypes.isPromise(result)) {
      throw new Error('WORKLOAD_ADAPTER_ASYNC_PORT_UNSUPPORTED');
    }
    return snapshot(result, 'WORKLOAD_ADAPTER_PORT_RESULT_INVALID');
  }

  function authorize(request) {
    try {
      if (!request || typeof request !== 'object' || Array.isArray(request) || utilTypes.isProxy(request)) {
        return hold('WORKLOAD_ADAPTER_REQUEST_INVALID');
      }
      const input = snapshot(request, 'WORKLOAD_ADAPTER_REQUEST_INVALID');
      if (!exactFields(input, REQUEST_FIELDS) ||
          typeof input.credential !== 'string' || input.credential.length < 16 || input.credential.length > 8192 ||
          typeof input.audience !== 'string' || !input.audience ||
          typeof input.environment !== 'string' || !input.environment ||
          typeof input.tenantId !== 'string' || !input.tenantId ||
          typeof input.action !== 'string' || !/^[a-z][a-z0-9_.:-]{0,95}$/.test(input.action) ||
          typeof input.resourceType !== 'string' || !/^[a-z][a-z0-9_.:-]{0,63}$/.test(input.resourceType) ||
          typeof input.resourceId !== 'string' || !input.resourceId || input.resourceId.length > 256 ||
          !/^[a-f0-9]{64}$/.test(input.taskDigest) ||
          !/^[a-f0-9]{64}$/.test(input.policyDigest) ||
          !Number.isSafeInteger(input.policyGeneration) || input.policyGeneration < 1 ||
          !/^[a-f0-9]{64}$/.test(input.requestDigest) ||
          typeof input.idempotencyKey !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(input.idempotencyKey) ||
          Object.hasOwn(input, 'principalId') || Object.hasOwn(input, 'membershipId') ||
          Object.hasOwn(input, 'verified') || Object.hasOwn(input, 'allow')) {
        return hold('WORKLOAD_ADAPTER_REQUEST_INVALID');
      }

      // Recompute the operation digest locally; a well-formed caller-supplied
      // hex string is not evidence that it binds these request fields.
      const { requestDigest, ...digestInput } = input;
      const computedRequestDigest = crypto.createHash('sha256')
        .update(canonicalize({ domain: 'ILS-AES-WORKLOAD-REQUEST-V1', request: digestInput }), 'utf8')
        .digest('hex');
      if (requestDigest !== computedRequestDigest) return hold('WORKLOAD_ADAPTER_REQUEST_DIGEST_MISMATCH');

      const now = callPort('now');
      if (typeof now !== 'string' || !strictUtc(now)) return hold('WORKLOAD_ADAPTER_CLOCK_UNTRUSTED');

      const claims = callPort('verifyCredential', input.credential, Object.freeze({
        expectedAudience: input.audience, expectedEnvironment: input.environment, now
      }));
      const claimFields = ['issuerId', 'subjectId', 'audience', 'environment', 'keyId',
        'keyStatusGeneration', 'issuedAt', 'expiresAt'];
      if (!exactFields(claims, claimFields) ||
          claimFields.slice(0, 5).some(k => typeof claims[k] !== 'string' || !claims[k]) ||
          !Number.isSafeInteger(claims.keyStatusGeneration) || claims.keyStatusGeneration < 1 ||
          !strictUtc(claims.issuedAt) || !strictUtc(claims.expiresAt) ||
          claims.audience !== input.audience || claims.environment !== input.environment ||
          Date.parse(claims.issuedAt) > Date.parse(now) || Date.parse(claims.expiresAt) <= Date.parse(now) ||
          Date.parse(claims.expiresAt) - Date.parse(claims.issuedAt) > 300000) {
        return hold('WORKLOAD_ADAPTER_CREDENTIAL_INVALID');
      }

      const key = callPort('readKeyStatus', claims.issuerId, claims.keyId);
      if (!exactFields(key, ['status', 'generation']) || key.status !== 'active' ||
          key.generation !== claims.keyStatusGeneration) {
        return hold('WORKLOAD_ADAPTER_KEY_STALE_OR_REVOKED');
      }

      const workload = callPort('resolveWorkload', claims.issuerId, claims.subjectId, input.environment);
      if (!exactFields(workload, ['principalId', 'status', 'generation', 'environment']) ||
          typeof workload.principalId !== 'string' || !workload.principalId ||
          workload.status !== 'active' || !Number.isSafeInteger(workload.generation) ||
          workload.generation < 1 || workload.environment !== input.environment) {
        return hold('WORKLOAD_ADAPTER_WORKLOAD_UNTRUSTED');
      }

      const membership = callPort('resolveMembership', workload.principalId, input.tenantId,
        input.action, input.resourceType, input.resourceId);
      if (!exactFields(membership, ['membershipId', 'status', 'generation', 'action',
          'resourceType', 'resourceId']) ||
          typeof membership.membershipId !== 'string' || !membership.membershipId ||
          membership.status !== 'active' || !Number.isSafeInteger(membership.generation) ||
          membership.generation < 1 || membership.action !== input.action ||
          membership.resourceType !== input.resourceType || membership.resourceId !== input.resourceId) {
        return hold('WORKLOAD_ADAPTER_MEMBERSHIP_DENIED');
      }

      const control = callPort('readControlState');
      if (!exactFields(control, ['killSwitchActive', 'policyGeneration', 'minimumPolicyGeneration']) ||
          control.killSwitchActive !== false ||
          !Number.isSafeInteger(control.policyGeneration) || control.policyGeneration < 1 ||
          !Number.isSafeInteger(control.minimumPolicyGeneration) || control.minimumPolicyGeneration < 1 ||
          control.policyGeneration !== input.policyGeneration ||
          control.policyGeneration < control.minimumPolicyGeneration) {
        return hold('WORKLOAD_ADAPTER_CONTROL_STATE_HOLD');
      }

      const handoff = Object.freeze({
        status: 'AUTHORIZED_FOR_ADAPTER_HANDOFF',
        principalId: workload.principalId,
        workloadGeneration: workload.generation,
        tenantId: input.tenantId,
        membershipId: membership.membershipId,
        membershipGeneration: membership.generation,
        issuerId: claims.issuerId,
        keyId: claims.keyId,
        keyStatusGeneration: key.generation,
        audience: input.audience,
        environment: input.environment,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        taskDigest: input.taskDigest,
        policyDigest: input.policyDigest,
        policyGeneration: control.policyGeneration,
        requestDigest: input.requestDigest,
        idempotencyKey: input.idempotencyKey,
        expiresAt: claims.expiresAt,
        evidence: 'synthetic_injected_ports_only_not_runtime_authority'
      });
      verifiedHandoffs.add(handoff);
      return handoff;
    } catch {
      return hold('WORKLOAD_ADAPTER_VERIFICATION_HOLD');
    }
  }

  return Object.freeze({ authorize });
}

function isVerifiedSyntheticHandoff(value) {
  return Boolean(value && verifiedHandoffs.has(value));
}

module.exports = { createSyntheticWorkloadAdapter, isVerifiedSyntheticHandoff };
