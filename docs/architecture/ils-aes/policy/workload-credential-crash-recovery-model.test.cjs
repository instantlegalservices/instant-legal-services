'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { STAGES, decideCrashRecovery } = require('./workload-credential-crash-recovery-model.cjs');
const { decideRetry } = require('./workload-credential-transition-retry-model.cjs');
const { transition } = require('./workload-credential-witness-state-machine-model.cjs');

test('every documented crash stage has a fail-closed decision', () => {
  assert.deepEqual(STAGES, [
    'BEFORE_INTENT',
    'INTENT_PERSISTED_BEFORE_WITNESS',
    'WITNESS_OUTCOME_UNKNOWN',
    'WITNESS_REJECTED',
    'WITNESS_ADVANCED_LEDGER_PENDING',
    'LEDGER_FINALIZED_RESPONSE_LOST',
    'KEY_ACTIVATION_IN_PROGRESS',
    'RESTORE_BEFORE_ANCHOR_COMPARISON',
    'SINK_FENCING_UNPROVEN',
    'STALE_COORDINATOR_AFTER_FENCE'
  ]);
  assert.equal(decideCrashRecovery('BEFORE_INTENT', {}).decision, 'REREAD_CURRENT_STATE');
  assert.equal(decideCrashRecovery('INTENT_PERSISTED_BEFORE_WITNESS', {}).decision,
    'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('INTENT_PERSISTED_BEFORE_WITNESS', {
    sameIntentBindingVerified: false
  }).decision, 'HOLD_INTENT_BINDING_UNPROVEN');
  assert.equal(decideCrashRecovery('INTENT_PERSISTED_BEFORE_WITNESS', {
    sameIntentBindingVerified: true
  }).decision, 'RETRY_SAME_INTENT_ONLY');
  assert.equal(decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', {}).decision,
    'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', {
    sameIntentBindingVerified: false
  }).decision, 'HOLD_INTENT_BINDING_UNPROVEN');
  assert.equal(decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', {
    sameIntentBindingVerified: true
  }).decision, 'QUERY_WITNESS_BY_SAME_INTENT_ID');
  assert.equal(decideCrashRecovery('SINK_FENCING_UNPROVEN', {}).decision,
    'HOLD_SINK_FENCING_UNPROVEN');
});

test('every crash stage has a deterministic decision for its exact evidence shape', () => {
  const cases = [
    ['BEFORE_INTENT', {}, 'REREAD_CURRENT_STATE'],
    ['INTENT_PERSISTED_BEFORE_WITNESS', { sameIntentBindingVerified: true }, 'RETRY_SAME_INTENT_ONLY'],
    ['INTENT_PERSISTED_BEFORE_WITNESS', { sameIntentBindingVerified: false }, 'HOLD_INTENT_BINDING_UNPROVEN'],
    ['WITNESS_OUTCOME_UNKNOWN', { sameIntentBindingVerified: true }, 'QUERY_WITNESS_BY_SAME_INTENT_ID'],
    ['WITNESS_OUTCOME_UNKNOWN', { sameIntentBindingVerified: false }, 'HOLD_INTENT_BINDING_UNPROVEN'],
    ['WITNESS_REJECTED', { authenticatedRejection: true, requestDigestMatches: true }, 'RECORD_REJECTION_NO_ADVANCE'],
    ['WITNESS_ADVANCED_LEDGER_PENDING', {
      witnessResponseAuthenticated: true,
      witnessCheckpointMatchesIntent: true,
      requestDigestMatches: true
    }, 'FINALIZE_SAME_INTENT_ONLY'],
    ['LEDGER_FINALIZED_RESPONSE_LOST', {
      witnessResponseAuthenticated: true,
      witnessCheckpointMatchesLedger: true,
      requestDigestMatches: true
    }, 'RETURN_RECORDED_RESULT'],
    ['KEY_ACTIVATION_IN_PROGRESS', {}, 'HOLD_ROTATION_IN_PROGRESS'],
    ['RESTORE_BEFORE_ANCHOR_COMPARISON', {}, 'QUARANTINE_RESTORE_BEFORE_ANCHOR'],
    ['SINK_FENCING_UNPROVEN', {}, 'HOLD_SINK_FENCING_UNPROVEN'],
    ['STALE_COORDINATOR_AFTER_FENCE', {
      coordinatorEpochMatchesCurrent: true,
      sinkEpochMatchesCurrent: true
    }, 'REQUIRE_COMMIT_TIME_SINK_CHECK']
  ];

  for (const [stage, evidence, expected] of cases) {
    const before = structuredClone(evidence);
    const first = decideCrashRecovery(stage, evidence);
    const second = decideCrashRecovery(stage, evidence);
    assert.deepEqual(first, { decision: expected }, stage);
    assert.deepEqual(second, first, stage);
    assert.deepEqual(evidence, before, stage);
    assert.equal(Object.isFrozen(first), true, stage);
  }
});

test('every crash stage rejects an extra evidence field without interpreting it', () => {
  for (const stage of STAGES) {
    const result = decideCrashRecovery(stage, { unexpectedEvidence: false });
    assert.equal(result.decision, 'HOLD_INVALID_EVIDENCE', stage);
  }
});

test('crash stage inventory is immutable', () => {
  assert.equal(Object.isFrozen(STAGES), true);
  assert.throws(() => STAGES.push('UNREVIEWED_STAGE'), TypeError);
});

test('witness rejection is recorded only when authenticated', () => {
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {}).decision,
    'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {
    authenticatedRejection: true, requestDigestMatches: false
  }).decision, 'HOLD_UNAUTHENTICATED_REJECTION');
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {
    authenticatedRejection: true, requestDigestMatches: true
  }).decision, 'RECORD_REJECTION_NO_ADVANCE');
});

test('witness advance with pending ledger finalizes only on exact checkpoint match', () => {
  assert.equal(decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {}).decision,
    'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {
    witnessResponseAuthenticated: true,
    witnessCheckpointMatchesIntent: true,
    requestDigestMatches: false
  }).decision, 'HOLD_WITNESS_LEDGER_DIVERGENCE');
  assert.equal(decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {
    witnessResponseAuthenticated: false,
    witnessCheckpointMatchesIntent: true,
    requestDigestMatches: true
  }).decision, 'HOLD_WITNESS_LEDGER_DIVERGENCE');
  assert.equal(decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {
    witnessResponseAuthenticated: true,
    witnessCheckpointMatchesIntent: true,
    requestDigestMatches: true
  }).decision, 'FINALIZE_SAME_INTENT_ONLY');
});

test('lost response after ledger finalization returns only a matching recorded result', () => {
  assert.equal(decideCrashRecovery('LEDGER_FINALIZED_RESPONSE_LOST', {
    witnessResponseAuthenticated: true,
    witnessCheckpointMatchesLedger: true,
    requestDigestMatches: false
  }).decision, 'HOLD_FINALIZATION_UNPROVEN');
  assert.equal(decideCrashRecovery('LEDGER_FINALIZED_RESPONSE_LOST', {
    witnessResponseAuthenticated: true,
    witnessCheckpointMatchesLedger: true,
    requestDigestMatches: true
  }).decision, 'RETURN_RECORDED_RESULT');
});

test('all witness-advance evidence combinations fail closed except the exact three-way match', () => {
  for (const authenticated of [false, true]) {
    for (const checkpointMatches of [false, true]) {
      for (const digestMatches of [false, true]) {
        const result = decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {
          witnessResponseAuthenticated: authenticated,
          witnessCheckpointMatchesIntent: checkpointMatches,
          requestDigestMatches: digestMatches
        });
        const allMatch = authenticated && checkpointMatches && digestMatches;
        assert.equal(result.decision, allMatch
          ? 'FINALIZE_SAME_INTENT_ONLY'
          : 'HOLD_WITNESS_LEDGER_DIVERGENCE');
      }
    }
  }
});

test('all finalized-response evidence combinations return only on exact three-way match', () => {
  for (const authenticated of [false, true]) {
    for (const checkpointMatches of [false, true]) {
      for (const digestMatches of [false, true]) {
        const result = decideCrashRecovery('LEDGER_FINALIZED_RESPONSE_LOST', {
          witnessResponseAuthenticated: authenticated,
          witnessCheckpointMatchesLedger: checkpointMatches,
          requestDigestMatches: digestMatches
        });
        const allMatch = authenticated && checkpointMatches && digestMatches;
        assert.equal(result.decision, allMatch
          ? 'RETURN_RECORDED_RESULT'
          : 'HOLD_FINALIZATION_UNPROVEN');
      }
    }
  }
});

test('a lost or unknown witness response is queried by the same intent, never retried as new', () => {
  assert.deepEqual(decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', {
    sameIntentBindingVerified: true
  }), { decision: 'QUERY_WITNESS_BY_SAME_INTENT_ID' });
  assert.notEqual(decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', {}).decision,
    'RETRY_AS_NEW_INTENT');
});

test('crash evidence rejects missing, mistyped and unexpected stage fields', () => {
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {}).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', { authenticatedRejection: 'true' }).decision,
    'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {
    authenticatedRejection: true, extra: false
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {
    witnessCheckpointMatchesIntent: true, requestDigestMatches: true
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('LEDGER_FINALIZED_RESPONSE_LOST', {
    witnessCheckpointMatchesLedger: true, requestDigestMatches: true, staleEpoch: false
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('BEFORE_INTENT', { unexpected: true }).decision,
    'HOLD_INVALID_EVIDENCE');
});

test('crash evidence rejects missing, extra and non-boolean fields', () => {
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {
    authenticatedRejection: true
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {
    authenticatedRejection: true,
    requestDigestMatches: true,
    ignored: false
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', {
    authenticatedRejection: 'true',
    requestDigestMatches: true
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('WITNESS_ADVANCED_LEDGER_PENDING', {
    witnessResponseAuthenticated: true,
    witnessCheckpointMatchesIntent: true,
    requestDigestMatches: 1
  }).decision, 'HOLD_INVALID_EVIDENCE');
});

test('crash during key activation remains ROTATING/HOLD and never activates service', () => {
  assert.deepEqual(decideCrashRecovery('KEY_ACTIVATION_IN_PROGRESS', {}),
    { decision: 'HOLD_ROTATION_IN_PROGRESS' });
  assert.notEqual(decideCrashRecovery('KEY_ACTIVATION_IN_PROGRESS', {}).decision, 'ACTIVE');
});

test('restore remains quarantined until independent anchor comparison is complete', () => {
  assert.deepEqual(decideCrashRecovery('RESTORE_BEFORE_ANCHOR_COMPARISON', {}),
    { decision: 'QUARANTINE_RESTORE_BEFORE_ANCHOR' });
  assert.notEqual(decideCrashRecovery('RESTORE_BEFORE_ANCHOR_COMPARISON', {}).decision, 'ALLOW');
});

test('stale coordinator is rejected after a newer fencing epoch', () => {
  assert.equal(decideCrashRecovery('STALE_COORDINATOR_AFTER_FENCE', {
    coordinatorEpochMatchesCurrent: false,
    sinkEpochMatchesCurrent: true
  }).decision, 'REJECT_STALE_COORDINATOR');
  assert.equal(decideCrashRecovery('STALE_COORDINATOR_AFTER_FENCE', {
    coordinatorEpochMatchesCurrent: true,
    sinkEpochMatchesCurrent: false
  }).decision, 'REJECT_STALE_COORDINATOR');
  assert.equal(decideCrashRecovery('STALE_COORDINATOR_AFTER_FENCE', {
    coordinatorEpochMatchesCurrent: false,
    sinkEpochMatchesCurrent: false
  }).decision, 'REJECT_STALE_COORDINATOR');
  assert.equal(decideCrashRecovery('STALE_COORDINATOR_AFTER_FENCE', {
    coordinatorEpochMatchesCurrent: true,
    sinkEpochMatchesCurrent: true
  }).decision, 'REQUIRE_COMMIT_TIME_SINK_CHECK');
});

test('stale-coordinator evidence requires exactly two booleans and never authorizes a write', () => {
  assert.equal(decideCrashRecovery('STALE_COORDINATOR_AFTER_FENCE', {}).decision,
    'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('STALE_COORDINATOR_AFTER_FENCE', {
    coordinatorEpochMatchesCurrent: true
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('STALE_COORDINATOR_AFTER_FENCE', {
    coordinatorEpochMatchesCurrent: true,
    sinkEpochMatchesCurrent: true,
    authorizationGranted: true
  }).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(decideCrashRecovery('STALE_COORDINATOR_AFTER_FENCE', {
    coordinatorEpochMatchesCurrent: 'true',
    sinkEpochMatchesCurrent: true
  }).decision, 'HOLD_INVALID_EVIDENCE');

  const matchingFlags = decideCrashRecovery('STALE_COORDINATOR_AFTER_FENCE', {
    coordinatorEpochMatchesCurrent: true,
    sinkEpochMatchesCurrent: true
  });
  assert.deepEqual(matchingFlags, { decision: 'REQUIRE_COMMIT_TIME_SINK_CHECK' });
  assert.notEqual(matchingFlags.decision, 'ALLOW');
});

test('unknown witness outcome is queried only after the original intent binding reconciles', () => {
  const storedIntent = { transitionId: 'transition-17', requestDigest: 'digest-17' };
  const exactRetry = { transitionId: 'transition-17', requestDigest: 'digest-17' };
  const conflictingRetry = { transitionId: 'transition-18', requestDigest: 'digest-18' };

  assert.equal(decideRetry(storedIntent, exactRetry).decision, 'RECONCILE_SAME_INTENT');
  assert.equal(decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', {
    sameIntentBindingVerified: true
  }).decision, 'QUERY_WITNESS_BY_SAME_INTENT_ID');

  assert.equal(decideRetry(storedIntent, conflictingRetry).decision, 'BLOCK_UNRESOLVED_INTENT');
  // A caller that cannot reconcile the original binding must not proceed to a witness query.
  assert.notEqual(decideRetry(storedIntent, conflictingRetry).decision, 'RECONCILE_SAME_INTENT');
});

test('retry binding result controls whether unknown-outcome witness query is eligible', () => {
  const stored = { transitionId: 't-9', requestDigest: 'digest-9' };
  const exact = { transitionId: 't-9', requestDigest: 'digest-9' };
  const changedDigest = { transitionId: 't-9', requestDigest: 'digest-10' };
  const differentId = { transitionId: 't-10', requestDigest: 'digest-10' };

  for (const request of [exact, changedDigest, differentId]) {
    const binding = decideRetry(stored, request);
    const result = decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', {
      sameIntentBindingVerified: binding.decision === 'RECONCILE_SAME_INTENT'
    });
    assert.equal(result.decision, request === exact
      ? 'QUERY_WITNESS_BY_SAME_INTENT_ID'
      : 'HOLD_INTENT_BINDING_UNPROVEN');
  }
});

test('cross-model fail-closed outcomes map only to safe lifecycle states', () => {
  const stored = { transitionId: 't-31', requestDigest: 'digest-31' };
  const conflicting = { transitionId: 't-31', requestDigest: 'changed-digest' };
  const binding = decideRetry(stored, conflicting);
  assert.equal(binding.decision, 'HOLD_IDEMPOTENCY_CONFLICT');

  const unknownOutcome = decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', {
    sameIntentBindingVerified: binding.decision === 'RECONCILE_SAME_INTENT'
  });
  assert.equal(unknownOutcome.decision, 'HOLD_INTENT_BINDING_UNPROVEN');
  const pendingToHold = transition('TRANSITION_PENDING', 'HOLD',
    ['integrityOrContinuityFailure']);
  assert.equal(pendingToHold.accepted, true);
  assert.equal(pendingToHold.state, 'HOLD');

  const rotationCrash = decideCrashRecovery('KEY_ACTIVATION_IN_PROGRESS', {});
  assert.equal(rotationCrash.decision, 'HOLD_ROTATION_IN_PROGRESS');
  assert.equal(transition('ROTATING', 'HOLD',
    ['integrityOrContinuityFailure']).state, 'HOLD');

  const restoreCrash = decideCrashRecovery('RESTORE_BEFORE_ANCHOR_COMPARISON', {});
  assert.equal(restoreCrash.decision, 'QUARANTINE_RESTORE_BEFORE_ANCHOR');
  assert.equal(transition('ACTIVE', 'QUARANTINED',
    ['restoreOrFailoverDetected']).state, 'QUARANTINED');

  const sinkUnproven = decideCrashRecovery('SINK_FENCING_UNPROVEN', {});
  assert.equal(sinkUnproven.decision, 'HOLD_SINK_FENCING_UNPROVEN');
  assert.equal(transition('ACTIVE', 'HOLD',
    ['integrityOrContinuityFailure']).state, 'HOLD');

  const staleButFlagsMatch = decideCrashRecovery('STALE_COORDINATOR_AFTER_FENCE', {
    coordinatorEpochMatchesCurrent: true,
    sinkEpochMatchesCurrent: true
  });
  assert.equal(staleButFlagsMatch.decision, 'REQUIRE_COMMIT_TIME_SINK_CHECK');
  assert.notEqual(staleButFlagsMatch.decision, 'ALLOW');
  assert.equal(transition('ROTATING', 'ACTIVE', []).accepted, false);
});

test('retry conflict matrix never reaches witness-query or ACTIVE recovery path', () => {
  const stored = { transitionId: 't-41', requestDigest: 'digest-41' };
  const cases = [
    {
      name: 'exact retry',
      request: { transitionId: 't-41', requestDigest: 'digest-41' },
      expectedBinding: 'RECONCILE_SAME_INTENT',
      expectedCrash: 'QUERY_WITNESS_BY_SAME_INTENT_ID'
    },
    {
      name: 'changed digest',
      request: { transitionId: 't-41', requestDigest: 'digest-42' },
      expectedBinding: 'HOLD_IDEMPOTENCY_CONFLICT',
      expectedCrash: 'HOLD_INTENT_BINDING_UNPROVEN'
    },
    {
      name: 'different transition ID',
      request: { transitionId: 't-42', requestDigest: 'digest-42' },
      expectedBinding: 'BLOCK_UNRESOLVED_INTENT',
      expectedCrash: 'HOLD_INTENT_BINDING_UNPROVEN'
    },
    {
      name: 'malformed request',
      request: { transitionId: ' ', requestDigest: 'digest-41' },
      expectedBinding: 'REJECT_INVALID_REQUEST',
      expectedCrash: 'HOLD_INTENT_BINDING_UNPROVEN'
    }
  ];

  for (const item of cases) {
    const binding = decideRetry(stored, item.request);
    assert.equal(binding.decision, item.expectedBinding, item.name);
    const crash = decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', {
      sameIntentBindingVerified: binding.decision === 'RECONCILE_SAME_INTENT'
    });
    assert.equal(crash.decision, item.expectedCrash, item.name);
    if (item.expectedBinding !== 'RECONCILE_SAME_INTENT') {
      assert.notEqual(crash.decision, 'QUERY_WITNESS_BY_SAME_INTENT_ID', item.name);
      assert.notEqual(crash.decision, 'RETRY_SAME_INTENT_ONLY', item.name);
    }
  }

  const directActivation = transition('HOLD', 'ACTIVE', [
    'independentRecoveryPlanApproved', 'recoveryEvidenceManifest',
    'exactTupleReconciled', 'anchorContinuityVerified', 'trustVerified',
    'freshSinkEpoch', 'sinkFencingVerified', 'independentRecoveryApproval'
  ]);
  assert.equal(directActivation.accepted, false);
  assert.equal(directActivation.reason, 'HOLD_REQUIRES_RECOVERY_CEREMONY');
});

test('crash evidence rejects alternate prototypes, arrays, symbols and hidden fields', () => {
  assert.equal(decideCrashRecovery('BEFORE_INTENT', []).decision, 'HOLD_INVALID_EVIDENCE');

  const nullPrototype = Object.assign(Object.create(null), {});
  assert.equal(decideCrashRecovery('BEFORE_INTENT', nullPrototype).decision,
    'HOLD_INVALID_EVIDENCE');

  const symbolEvidence = {};
  symbolEvidence[Symbol('extra')] = false;
  assert.equal(decideCrashRecovery('BEFORE_INTENT', symbolEvidence).decision,
    'HOLD_INVALID_EVIDENCE');

  const hiddenEvidence = {};
  Object.defineProperty(hiddenEvidence, 'hidden', { value: false, enumerable: false });
  assert.equal(decideCrashRecovery('BEFORE_INTENT', hiddenEvidence).decision,
    'HOLD_INVALID_EVIDENCE');

  const inheritedEvidence = Object.create({ inherited: false });
  assert.equal(decideCrashRecovery('BEFORE_INTENT', inheritedEvidence).decision,
    'HOLD_INVALID_EVIDENCE');
});

test('unknown stage and malformed/accessor evidence fail closed without getter execution', () => {
  assert.equal(decideCrashRecovery('UNKNOWN', {}).decision, 'HOLD_INVALID_STAGE');
  assert.equal(decideCrashRecovery('WITNESS_OUTCOME_UNKNOWN', null).decision, 'HOLD_INVALID_EVIDENCE');
  let called = false;
  const accessor = {};
  Object.defineProperty(accessor, 'authenticatedRejection', {
    enumerable: true,
    get() { called = true; return true; }
  });
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', accessor).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(called, false);

  let trapCalled = false;
  const proxy = new Proxy({}, {
    getPrototypeOf() { trapCalled = true; throw new Error('unexpected prototype trap'); },
    ownKeys() { trapCalled = true; throw new Error('unexpected keys trap'); }
  });
  assert.equal(decideCrashRecovery('WITNESS_REJECTED', proxy).decision, 'HOLD_INVALID_EVIDENCE');
  assert.equal(trapCalled, false);
});
