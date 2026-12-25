'use strict';

// Pure crash/retry decision table. No I/O, witness calls, persistence or authorization.
const { types } = require('node:util');
const STAGES = Object.freeze([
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

function decideCrashRecovery(stage, evidence) {
  if (!STAGES.includes(stage)) return Object.freeze({ decision: 'HOLD_INVALID_STAGE' });
  if (evidence === null || typeof evidence !== 'object' || types.isProxy(evidence)
      || Array.isArray(evidence) || Object.getPrototypeOf(evidence) !== Object.prototype) {
    return Object.freeze({ decision: 'HOLD_INVALID_EVIDENCE' });
  }
  const keys = Reflect.ownKeys(evidence);
  if (keys.some((key) => typeof key !== 'string')) {
    return Object.freeze({ decision: 'HOLD_INVALID_EVIDENCE' });
  }
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(evidence, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || descriptor.enumerable !== true) {
      return Object.freeze({ decision: 'HOLD_INVALID_EVIDENCE' });
    }
  }

  const expectedFields = {
    BEFORE_INTENT: [],
    INTENT_PERSISTED_BEFORE_WITNESS: ['sameIntentBindingVerified'],
    WITNESS_OUTCOME_UNKNOWN: ['sameIntentBindingVerified'],
    WITNESS_REJECTED: ['authenticatedRejection', 'requestDigestMatches'],
    WITNESS_ADVANCED_LEDGER_PENDING: [
      'witnessResponseAuthenticated', 'witnessCheckpointMatchesIntent', 'requestDigestMatches'
    ],
    LEDGER_FINALIZED_RESPONSE_LOST: [
      'witnessResponseAuthenticated', 'witnessCheckpointMatchesLedger', 'requestDigestMatches'
    ],
    KEY_ACTIVATION_IN_PROGRESS: [],
    RESTORE_BEFORE_ANCHOR_COMPARISON: [],
    SINK_FENCING_UNPROVEN: [],
    STALE_COORDINATOR_AFTER_FENCE: ['coordinatorEpochMatchesCurrent', 'sinkEpochMatchesCurrent']
  }[stage];
  if (keys.length !== expectedFields.length
      || expectedFields.some((key) => !Object.hasOwn(evidence, key))
      || expectedFields.some((key) => typeof evidence[key] !== 'boolean')) {
    return Object.freeze({ decision: 'HOLD_INVALID_EVIDENCE' });
  }

  if (stage === 'BEFORE_INTENT') return Object.freeze({ decision: 'REREAD_CURRENT_STATE' });
  if (stage === 'INTENT_PERSISTED_BEFORE_WITNESS') {
    return evidence.sameIntentBindingVerified === true
      ? Object.freeze({ decision: 'RETRY_SAME_INTENT_ONLY' })
      : Object.freeze({ decision: 'HOLD_INTENT_BINDING_UNPROVEN' });
  }
  if (stage === 'WITNESS_OUTCOME_UNKNOWN') {
    return evidence.sameIntentBindingVerified === true
      ? Object.freeze({ decision: 'QUERY_WITNESS_BY_SAME_INTENT_ID' })
      : Object.freeze({ decision: 'HOLD_INTENT_BINDING_UNPROVEN' });
  }
  if (stage === 'WITNESS_REJECTED') {
    return evidence.authenticatedRejection === true && evidence.requestDigestMatches === true
      ? Object.freeze({ decision: 'RECORD_REJECTION_NO_ADVANCE' })
      : Object.freeze({ decision: 'HOLD_UNAUTHENTICATED_REJECTION' });
  }
  if (stage === 'WITNESS_ADVANCED_LEDGER_PENDING') {
    return evidence.witnessResponseAuthenticated === true
      && evidence.witnessCheckpointMatchesIntent === true
      && evidence.requestDigestMatches === true
      ? Object.freeze({ decision: 'FINALIZE_SAME_INTENT_ONLY' })
      : Object.freeze({ decision: 'HOLD_WITNESS_LEDGER_DIVERGENCE' });
  }
  if (stage === 'LEDGER_FINALIZED_RESPONSE_LOST') {
    return evidence.witnessResponseAuthenticated === true
      && evidence.witnessCheckpointMatchesLedger === true
      && evidence.requestDigestMatches === true
      ? Object.freeze({ decision: 'RETURN_RECORDED_RESULT' })
      : Object.freeze({ decision: 'HOLD_FINALIZATION_UNPROVEN' });
  }
  if (stage === 'KEY_ACTIVATION_IN_PROGRESS') {
    return Object.freeze({ decision: 'HOLD_ROTATION_IN_PROGRESS' });
  }
  if (stage === 'RESTORE_BEFORE_ANCHOR_COMPARISON') {
    return Object.freeze({ decision: 'QUARANTINE_RESTORE_BEFORE_ANCHOR' });
  }
  if (stage === 'SINK_FENCING_UNPROVEN') {
    return Object.freeze({ decision: 'HOLD_SINK_FENCING_UNPROVEN' });
  }
  return evidence.coordinatorEpochMatchesCurrent === true
    && evidence.sinkEpochMatchesCurrent === true
    ? Object.freeze({ decision: 'REQUIRE_COMMIT_TIME_SINK_CHECK' })
    : Object.freeze({ decision: 'REJECT_STALE_COORDINATOR' });
}

module.exports = { STAGES, decideCrashRecovery };
