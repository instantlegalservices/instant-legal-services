'use strict';

// Synthetic-only tenant identity and membership verifier.
// No IdP, database, session store, clock, replay service, or runtime authority.
const crypto = require('node:crypto');
const { types: utilTypes } = require('node:util');
const { canonicalize } = require('./trusted-input-adapter.cjs');

const verifiedTenantAttestations = new WeakSet();
const PURPOSE = 'ils-aes-tenant-identity';

function snapshot(value, code) {
  try { return JSON.parse(canonicalize(value)); }
  catch { throw new Error(code); }
}

function strictUtc(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().replace('.000Z', 'Z') === value;
}

function createSyntheticTenantAssertion(payload, keyId, privateKeyPem) {
  if (typeof keyId !== 'string' || !keyId || typeof privateKeyPem !== 'string' || !privateKeyPem) {
    throw new Error('TENANT_ASSERTION_SIGNING_INPUT_INVALID');
  }
  const safe = snapshot(payload, 'TENANT_ASSERTION_PAYLOAD_INVALID');
  const signed = canonicalize({ domain: 'ILS-AES-TENANT-ASSERTION-V1', key_id: keyId, payload: safe });
  return Object.freeze({
    algorithm: 'Ed25519',
    key_id: keyId,
    payload: Object.freeze(safe),
    signature: crypto.sign(null, Buffer.from(signed, 'utf8'), privateKeyPem).toString('base64url')
  });
}

function verifySyntheticTenantMembership(envelope, context, issuerRegistry, membershipRecords) {
  const hold = reason => Object.freeze({ verified: false, reason });
  try {
    if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope) || utilTypes.isProxy(envelope) ||
        !context || typeof context !== 'object' || Array.isArray(context) || utilTypes.isProxy(context) ||
        !issuerRegistry || typeof issuerRegistry !== 'object' || Array.isArray(issuerRegistry) || utilTypes.isProxy(issuerRegistry) ||
        !Array.isArray(membershipRecords) || utilTypes.isProxy(membershipRecords)) return hold('TENANT_INPUT_INVALID');

    envelope = snapshot(envelope, 'TENANT_ENVELOPE_INVALID');
    context = snapshot(context, 'TENANT_CONTEXT_INVALID');
    if (envelope.algorithm !== 'Ed25519' || typeof envelope.key_id !== 'string' ||
        !/^[A-Za-z0-9_-]+$/.test(envelope.signature || '')) return hold('TENANT_ENVELOPE_INVALID');

    const p = envelope.payload;
    const required = ['issuer_id','subject_id','audience','tenant_id','membership_id','role','session_id',
      'issued_at','expires_at','nonce','membership_generation'];
    if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).length !== required.length ||
        required.some(k => !Object.hasOwn(p, k)) ||
        required.slice(0, 10).some(k => typeof p[k] !== 'string' || !p[k]) ||
        !Number.isSafeInteger(p.membership_generation) || p.membership_generation < 1 ||
        !strictUtc(p.issued_at) || !strictUtc(p.expires_at) ||
        Date.parse(p.expires_at) <= Date.parse(p.issued_at)) return hold('TENANT_ASSERTION_INVALID');

    if (!strictUtc(context.now) || !Number.isSafeInteger(context.maxAssertionTtlMs) ||
        context.maxAssertionTtlMs < 1 || typeof context.expectedAudience !== 'string' ||
        typeof context.requestedTenantId !== 'string' || !context.requestedTenantId) {
      return hold('TENANT_CONTEXT_INVALID');
    }
    const now = Date.parse(context.now);
    const issued = Date.parse(p.issued_at);
    const expires = Date.parse(p.expires_at);
    if (issued > now || expires <= now || expires - issued > context.maxAssertionTtlMs) {
      return hold('TENANT_ASSERTION_EXPIRED_OR_TIME_INVALID');
    }
    if (p.audience !== context.expectedAudience || p.tenant_id !== context.requestedTenantId) {
      return hold('TENANT_ASSERTION_SCOPE_MISMATCH');
    }

    const issuerDescriptor = Object.getOwnPropertyDescriptor(issuerRegistry, p.issuer_id);
    if (!issuerDescriptor || !Object.hasOwn(issuerDescriptor, 'value')) return hold('TENANT_ISSUER_UNTRUSTED');
    const issuer = issuerDescriptor.value;
    if (!issuer || typeof issuer !== 'object' || Array.isArray(issuer) || utilTypes.isProxy(issuer)) {
      return hold('TENANT_ISSUER_UNTRUSTED');
    }
    const issuerSafe = snapshot(issuer, 'TENANT_ISSUER_UNTRUSTED');
    if (issuerSafe.status !== 'active' || issuerSafe.issuer_id !== p.issuer_id ||
        issuerSafe.audience !== context.expectedAudience || !issuerSafe.keys ||
        typeof issuerSafe.keys !== 'object' || Array.isArray(issuerSafe.keys)) {
      return hold('TENANT_ISSUER_UNTRUSTED');
    }
    const keyDescriptor = Object.getOwnPropertyDescriptor(issuerSafe.keys, envelope.key_id);
    if (!keyDescriptor || !Object.hasOwn(keyDescriptor, 'value')) return hold('TENANT_SIGNING_KEY_UNTRUSTED');
    const key = keyDescriptor.value;
    if (!key || key.algorithm !== 'Ed25519' || key.purpose !== PURPOSE || key.status !== 'active' ||
        typeof key.publicKeyPem !== 'string' || !strictUtc(key.not_before) || !strictUtc(key.expires_at) ||
        now < Date.parse(key.not_before) || now >= Date.parse(key.expires_at)) {
      return hold('TENANT_SIGNING_KEY_UNTRUSTED');
    }
    const signature = Buffer.from(envelope.signature, 'base64url');
    const signed = canonicalize({ domain: 'ILS-AES-TENANT-ASSERTION-V1', key_id: envelope.key_id, payload: p });
    if (signature.length !== 64 || signature.toString('base64url') !== envelope.signature ||
        !crypto.verify(null, Buffer.from(signed, 'utf8'), key.publicKeyPem, signature)) {
      return hold('TENANT_ASSERTION_SIGNATURE_INVALID');
    }

    // Snapshot the entire authoritative fixture before enumeration or field access;
    // no getter or caller-controlled array metadata may influence membership matching.
    membershipRecords = snapshot(membershipRecords, 'TENANT_MEMBERSHIP_INVALID');
    // Membership is a server-side fixture, never a claim supplied by the assertion.
    // Runtime integration must replace it with a fresh authenticated lookup.
    const matches = membershipRecords.filter(m => m && m.subject_id === p.subject_id &&
      m.tenant_id === p.tenant_id && m.membership_id === p.membership_id);
    if (matches.length !== 1) return hold('TENANT_MEMBERSHIP_NOT_UNIQUE_OR_MISSING');
    const membership = snapshot(matches[0], 'TENANT_MEMBERSHIP_INVALID');
    if (membership.status !== 'active' || membership.role !== p.role ||
        membership.generation !== p.membership_generation ||
        membership.audience !== context.expectedAudience ||
        (membership.expires_at && (!strictUtc(membership.expires_at) || now >= Date.parse(membership.expires_at)))) {
      return hold('TENANT_MEMBERSHIP_INACTIVE_OR_STALE');
    }

    const attestation = Object.freeze({
      verified: true,
      principalId: p.subject_id,
      tenantId: p.tenant_id,
      membershipId: p.membership_id,
      role: p.role,
      sessionId: p.session_id,
      membershipGeneration: membership.generation,
      verification: 'synthetic_signature_and_fixture_membership_only'
    });
    verifiedTenantAttestations.add(attestation);
    return attestation;
  } catch {
    return hold('TENANT_VERIFICATION_ERROR');
  }
}

function isVerifiedSyntheticTenantAttestation(value) {
  return Boolean(value && verifiedTenantAttestations.has(value));
}

module.exports = {
  createSyntheticTenantAssertion,
  verifySyntheticTenantMembership,
  isVerifiedSyntheticTenantAttestation
};
