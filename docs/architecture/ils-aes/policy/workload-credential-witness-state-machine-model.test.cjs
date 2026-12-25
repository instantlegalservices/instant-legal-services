'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { STATES, RULES, transition } = require('./workload-credential-witness-state-machine-model.cjs');

test('transition inventory matches the reviewed protocol edge inventory', () => {
  const expected = [
    'UNINITIALIZED>BOOTSTRAP_PENDING',
    'BOOTSTRAP_PENDING>BOOTSTRAPPED',
    'BOOTSTRAPPED>ACTIVATING',
    'ACTIVATING>ACTIVE',
    'ACTIVE>TRANSITION_PENDING',
    'TRANSITION_PENDING>ACTIVE',
    'ACTIVE>ROTATING',
    'ROTATING>ACTIVE',
    'ACTIVE>QUARANTINED',
    'QUARANTINED>ACTIVE',
    'HOLD>RECOVERY_PENDING',
    'RECOVERY_PENDING>ACTIVE',
    'ACTIVE>RETIRED',
    'BOOTSTRAP_PENDING>HOLD',
    'BOOTSTRAPPED>HOLD',
    'ACTIVATING>HOLD',
    'ACTIVE>HOLD',
    'TRANSITION_PENDING>HOLD',
    'ROTATING>HOLD',
    'QUARANTINED>HOLD',
    'RECOVERY_PENDING>HOLD'
  ].sort();
  assert.deepEqual(Object.keys(RULES).sort(), expected);
});

test('every declared transition rejects missing guards and accepts its complete guard set', () => {
  for (const [edge, guards] of Object.entries(RULES)) {
    const [from, to] = edge.split('>');
    const missing = transition(from, to, []);
    assert.equal(missing.accepted, false, edge);
    assert.equal(missing.state, from, edge);
    assert.equal(missing.reason, 'GUARD_MISSING', edge);
    assert.deepEqual(missing.missing, guards, edge);

    const accepted = transition(from, to, [...guards]);
    assert.deepEqual(accepted, {
      accepted: true,
      state: to,
      reason: 'TRANSITION_ACCEPTED'
    }, edge);
  }
});

test('declared transitions reject known but unrelated extra guards', () => {
  for (const [edge, guards] of Object.entries(RULES)) {
    const [from, to] = edge.split('>');
    const unrelated = Object.values(RULES).flat().find((guard) => !guards.includes(guard));
    assert.ok(unrelated, 'test fixture must contain an unrelated known guard');
    const result = transition(from, to, [...guards, unrelated]);
    assert.equal(result.accepted, false, edge);
    assert.equal(result.state, null, edge);
    assert.equal(result.reason, 'GUARDS_UNEXPECTED', edge);
  }
});

test('every unlisted state pair is rejected, including direct activation and HOLD bypass', () => {
  for (const from of STATES) {
    for (const to of STATES) {
      const edge = from + '>' + to;
      if (Object.hasOwn(RULES, edge)) continue;
      const result = transition(from, to, []);
      assert.equal(result.accepted, false, edge);
      assert.equal(result.state, null, edge);
      assert.equal(result.reason, from === 'RETIRED'
        ? 'RETIRED_TERMINAL'
        : from === 'HOLD'
          ? 'HOLD_REQUIRES_RECOVERY_CEREMONY'
          : 'TRANSITION_NOT_ALLOWED', edge);
    }
  }
});

test('HOLD cannot return directly to ACTIVE or be cleared with generic guards', () => {
  assert.equal(transition('HOLD', 'ACTIVE', ['integrityOrContinuityFailure']).reason,
    'HOLD_REQUIRES_RECOVERY_CEREMONY');
  assert.equal(transition('HOLD', 'RECOVERY_PENDING', ['independentRecoveryPlanApproved']).reason,
    'GUARD_MISSING');
});

test('RETIRED is terminal even if caller supplies every known guard', () => {
  const allGuards = [...new Set(Object.values(RULES).flat())];
  assert.equal(transition('RETIRED', 'ACTIVE', allGuards).reason, 'RETIRED_TERMINAL');
  assert.equal(transition('RETIRED', 'RETIRED', allGuards).reason, 'RETIRED_TERMINAL');
});

test('unknown states, malformed guard lists, unknown and duplicate guards are rejected', () => {
  assert.equal(transition('UNKNOWN', 'ACTIVE', []).reason, 'STATE_INVALID');
  assert.equal(transition('ACTIVE', 'UNKNOWN', []).reason, 'STATE_INVALID');
  assert.equal(transition('ACTIVE', 'QUARANTINED', null).reason, 'GUARDS_INVALID');
  assert.equal(transition('ACTIVE', 'QUARANTINED', ['restoreOrFailoverDetected', 'not-a-guard']).reason,
    'GUARDS_INVALID');
  assert.equal(transition('ACTIVE', 'QUARANTINED',
    ['restoreOrFailoverDetected', 'restoreOrFailoverDetected']).reason, 'GUARDS_DUPLICATE');
});

test('proxy, accessor, sparse, subclass and extended guard arrays are rejected safely', () => {
  let trapCalled = false;
  const proxy = new Proxy(['restoreOrFailoverDetected'], {
    get() { trapCalled = true; throw new Error('proxy trap'); },
    ownKeys() { trapCalled = true; throw new Error('proxy trap'); }
  });
  assert.equal(transition('ACTIVE', 'QUARANTINED', proxy).reason, 'GUARDS_INVALID');
  assert.equal(trapCalled, false);

  let getterCalled = false;
  const accessor = ['restoreOrFailoverDetected'];
  Object.defineProperty(accessor, '0', {
    enumerable: true,
    configurable: true,
    get() { getterCalled = true; return 'restoreOrFailoverDetected'; }
  });
  assert.equal(transition('ACTIVE', 'QUARANTINED', accessor).reason, 'GUARDS_INVALID');
  assert.equal(getterCalled, false);

  const sparse = new Array(1);
  assert.equal(transition('ACTIVE', 'QUARANTINED', sparse).reason, 'GUARDS_INVALID');

  class GuardList extends Array {}
  assert.equal(transition('ACTIVE', 'QUARANTINED',
    new GuardList('restoreOrFailoverDetected')).reason, 'GUARDS_INVALID');

  const extended = ['restoreOrFailoverDetected'];
  extended.extra = true;
  assert.equal(transition('ACTIVE', 'QUARANTINED', extended).reason, 'GUARDS_INVALID');
});

test('guard failures and invalid requests do not mutate caller-owned inputs', () => {
  const guards = ['restoreOrFailoverDetected'];
  const before = [...guards];
  const result = transition('ACTIVE', 'QUARANTINED', guards);
  assert.equal(result.accepted, true);
  assert.deepEqual(guards, before);
  assert.equal(Object.isFrozen(result), true);
});

test('unresolved transition enters HOLD when exact reconciliation is impossible', () => {
  const pending = transition('ACTIVE', 'TRANSITION_PENDING', [
    'authenticatedTransition', 'immutableIntentPersisted', 'expectedPredecessorVerified'
  ]);
  assert.equal(pending.accepted, true);
  assert.equal(pending.state, 'TRANSITION_PENDING');

  const held = transition('TRANSITION_PENDING', 'HOLD', ['integrityOrContinuityFailure']);
  assert.equal(held.accepted, true);
  assert.equal(held.state, 'HOLD');

  assert.equal(transition('TRANSITION_PENDING', 'ACTIVE', [
    'sameIntentReconciled', 'witnessLedgerAgree', 'transitionFinalized', 'noUnresolvedIntent'
  ]).accepted, true);
});

test('interrupted rotation cannot activate without the complete successor ceremony', () => {
  const started = transition('ACTIVE', 'ROTATING',
    ['rotationApproved', 'rotationIntentPersisted', 'predecessorAnchored']);
  assert.equal(started.accepted, true);
  assert.equal(started.state, 'ROTATING');

  const incomplete = transition('ROTATING', 'ACTIVE',
    ['successorProofVerified', 'anchorRotationCommitted']);
  assert.equal(incomplete.accepted, false);
  assert.equal(incomplete.state, 'ROTATING');
  assert.equal(incomplete.reason, 'GUARD_MISSING');
  assert.deepEqual(incomplete.missing,
    ['activationBoundaryVerified', 'oldKeyRejected', 'rotationFinalized']);

  assert.equal(transition('ROTATING', 'ACTIVE', [
    'successorProofVerified', 'anchorRotationCommitted', 'activationBoundaryVerified',
    'oldKeyRejected', 'rotationFinalized'
  ]).accepted, true);
});

test('quarantine recovery requires all independent recovery and fresh fencing guards', () => {
  assert.equal(transition('ACTIVE', 'QUARANTINED',
    ['restoreOrFailoverDetected']).state, 'QUARANTINED');

  const incomplete = transition('QUARANTINED', 'ACTIVE', [
    'archiveCompleteAuthenticated', 'anchorContinuityVerified',
    'checkpointReconciled', 'freshSinkEpoch', 'sinkFencingVerified'
  ]);
  assert.equal(incomplete.accepted, false);
  assert.equal(incomplete.state, 'QUARANTINED');
  assert.deepEqual(incomplete.missing, ['independentRecoveryApproval']);

  const recovered = transition('QUARANTINED', 'ACTIVE', [
    'archiveCompleteAuthenticated', 'anchorContinuityVerified',
    'checkpointReconciled', 'freshSinkEpoch', 'sinkFencingVerified',
    'independentRecoveryApproval'
  ]);
  assert.equal(recovered.accepted, true);
  assert.equal(recovered.state, 'ACTIVE');
});

test('HOLD recovery cannot skip its separately approved recovery-pending stage', () => {
  assert.equal(transition('ACTIVE', 'HOLD', ['integrityOrContinuityFailure']).state, 'HOLD');
  assert.equal(transition('HOLD', 'ACTIVE', [
    'exactTupleReconciled', 'anchorContinuityVerified', 'trustVerified',
    'freshSinkEpoch', 'sinkFencingVerified', 'independentRecoveryApproval',
    'independentRecoveryPlanApproved', 'recoveryEvidenceManifest'
  ]).reason, 'HOLD_REQUIRES_RECOVERY_CEREMONY');

  const pending = transition('HOLD', 'RECOVERY_PENDING', [
    'independentRecoveryPlanApproved', 'recoveryEvidenceManifest'
  ]);
  assert.equal(pending.accepted, true);
  const incomplete = transition('RECOVERY_PENDING', 'ACTIVE', [
    'exactTupleReconciled', 'anchorContinuityVerified', 'trustVerified',
    'freshSinkEpoch', 'sinkFencingVerified'
  ]);
  assert.equal(incomplete.accepted, false);
  assert.deepEqual(incomplete.missing, ['independentRecoveryApproval']);
});

test('retirement cannot be reversed and repeated pure evaluation does not advance state', () => {
  const retirementGuards = ['retirementAuthorized', 'revocationAnchored', 'finalAuditRecorded'];
  const retired = transition('ACTIVE', 'RETIRED', retirementGuards);
  assert.equal(retired.accepted, true);
  assert.equal(retired.state, 'RETIRED');
  assert.equal(transition('RETIRED', 'ACTIVE', retirementGuards).reason, 'RETIRED_TERMINAL');

  const inputGuards = ['restoreOrFailoverDetected'];
  const first = transition('ACTIVE', 'QUARANTINED', inputGuards);
  const second = transition('ACTIVE', 'QUARANTINED', inputGuards);
  assert.deepEqual(first, second);
  assert.deepEqual(inputGuards, ['restoreOrFailoverDetected']);
  assert.equal(Object.isFrozen(first), true);
});

test('transition rules and state catalog are immutable exports', () => {
  assert.equal(Object.isFrozen(RULES), true);
  assert.equal(Object.isFrozen(STATES), true);
  for (const guards of Object.values(RULES)) assert.equal(Object.isFrozen(guards), true);
  assert.throws(() => { RULES['HOLD>ACTIVE'] = []; }, TypeError);
  assert.throws(() => { RULES['ACTIVE>QUARANTINED'].push('bypass'); }, TypeError);
});
