'use strict';

// Pure deterministic lifecycle model. No I/O, clocks, crypto, persistence or authority.
const { types } = require('node:util');
const STATES = Object.freeze([
  'UNINITIALIZED', 'BOOTSTRAP_PENDING', 'BOOTSTRAPPED', 'ACTIVATING',
  'ACTIVE', 'TRANSITION_PENDING', 'ROTATING', 'QUARANTINED',
  'HOLD', 'RECOVERY_PENDING', 'RETIRED'
]);

const COMMON_HOLD_SOURCES = Object.freeze([
  'BOOTSTRAP_PENDING', 'BOOTSTRAPPED', 'ACTIVATING', 'ACTIVE', 'TRANSITION_PENDING',
  'ROTATING', 'QUARANTINED', 'RECOVERY_PENDING'
]);

const RULES = {
  'UNINITIALIZED>BOOTSTRAP_PENDING': ['ownerApprovedCeremony'],
  'BOOTSTRAP_PENDING>BOOTSTRAPPED': ['rootFingerprintVerified', 'witnessIdentityVerified', 'twoPersonApproval', 'signedCeremonyManifest', 'newLineageVerified'],
  'BOOTSTRAPPED>ACTIVATING': ['initialAnchorVerified', 'initialCheckpointVerified'],
  'ACTIVATING>ACTIVE': ['witnessAuthenticated', 'anchorContinuityVerified', 'keyStatusCurrent', 'noUnresolvedIntent', 'sinkFencingVerified'],
  'ACTIVE>TRANSITION_PENDING': ['authenticatedTransition', 'immutableIntentPersisted', 'expectedPredecessorVerified'],
  'TRANSITION_PENDING>ACTIVE': ['sameIntentReconciled', 'witnessLedgerAgree', 'transitionFinalized', 'noUnresolvedIntent'],
  'ACTIVE>ROTATING': ['rotationApproved', 'rotationIntentPersisted', 'predecessorAnchored'],
  'ROTATING>ACTIVE': ['successorProofVerified', 'anchorRotationCommitted', 'activationBoundaryVerified', 'oldKeyRejected', 'rotationFinalized'],
  'ACTIVE>QUARANTINED': ['restoreOrFailoverDetected'],
  'QUARANTINED>ACTIVE': ['archiveCompleteAuthenticated', 'anchorContinuityVerified', 'checkpointReconciled', 'freshSinkEpoch', 'sinkFencingVerified', 'independentRecoveryApproval'],
  'HOLD>RECOVERY_PENDING': ['independentRecoveryPlanApproved', 'recoveryEvidenceManifest'],
  'RECOVERY_PENDING>ACTIVE': ['exactTupleReconciled', 'anchorContinuityVerified', 'trustVerified', 'freshSinkEpoch', 'sinkFencingVerified', 'independentRecoveryApproval'],
  'ACTIVE>RETIRED': ['retirementAuthorized', 'revocationAnchored', 'finalAuditRecorded']
};

for (const source of COMMON_HOLD_SOURCES) {
  RULES[source + '>HOLD'] = ['integrityOrContinuityFailure'];
}
for (const guards of Object.values(RULES)) Object.freeze(guards);
Object.freeze(RULES);

const GUARDS = new Set(Object.values(RULES).flat());

function invalid(reason) {
  return Object.freeze({ accepted: false, state: null, reason });
}

function transition(currentState, targetState, suppliedGuards) {
  if (!STATES.includes(currentState) || !STATES.includes(targetState)) return invalid('STATE_INVALID');
  if (types.isProxy(suppliedGuards) || !Array.isArray(suppliedGuards)
      || Object.getPrototypeOf(suppliedGuards) !== Array.prototype
      || suppliedGuards.length > GUARDS.size) return invalid('GUARDS_INVALID');
  const keys = Reflect.ownKeys(suppliedGuards);
  if (keys.length !== suppliedGuards.length + 1 || !keys.includes('length')) return invalid('GUARDS_INVALID');
  const guardValues = [];
  for (let index = 0; index < suppliedGuards.length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(suppliedGuards, String(index));
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || descriptor.enumerable !== true
        || typeof descriptor.value !== 'string' || !GUARDS.has(descriptor.value)) {
      return invalid('GUARDS_INVALID');
    }
    guardValues.push(descriptor.value);
  }
  if (new Set(guardValues).size !== guardValues.length) return invalid('GUARDS_DUPLICATE');

  if (currentState === 'RETIRED') return invalid('RETIRED_TERMINAL');
  const key = currentState + '>' + targetState;
  const required = RULES[key];
  if (!required) return invalid(currentState === 'HOLD' ? 'HOLD_REQUIRES_RECOVERY_CEREMONY' : 'TRANSITION_NOT_ALLOWED');

  const provided = new Set(guardValues);
  const unexpected = guardValues.filter((guard) => !required.includes(guard));
  if (unexpected.length) return invalid('GUARDS_UNEXPECTED');
  const missing = required.filter((guard) => !provided.has(guard));
  if (missing.length) return Object.freeze({
    accepted: false,
    state: currentState,
    reason: 'GUARD_MISSING',
    missing: Object.freeze(missing)
  });

  return Object.freeze({ accepted: true, state: targetState, reason: 'TRANSITION_ACCEPTED' });
}

module.exports = { STATES, RULES, transition };
