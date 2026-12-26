'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { planTransition, REASONS } = require('./task-state-machine.cjs');

const taskHash = 'a'.repeat(64);
const sourceRevision = 'b'.repeat(64);
const expiry = '2027-01-01T00:00:00Z';

function state(overrides = {}) {
  return {
    schema_version: '1.0.0', task_id: 'task-001', task_hash: taskHash,
    source_revision: sourceRevision, current_state: 'RECEIVED', state_version: 0,
    expires_at: expiry, retry_count: 0, max_retries: 2, max_changed_files: 3,
    idempotency_records: [], ...overrides
  };
}
function request(overrides = {}) {
  return {
    task_id: 'task-001', expected_state_version: 0, target_state: 'NORMALIZED',
    idempotency_key: 'idem-001', actor_id: 'control-plane-test',
    reason_code: 'INPUT_NORMALIZED', evidence_refs: ['synthetic://evidence/input'],
    ...overrides
  };
}
function facts(overrides = {}) {
  return {
    now: '2026-12-25T12:00:00Z', source_revision: sourceRevision,
    policy_outcome: 'NOT_APPLICABLE', policy_task_hash: taskHash,
    authorization_expires_at: expiry,
    guards: { envelope_parsed: true, untrusted_content_labeled: true, sensitive_data_screened: true },
    ...overrides
  };
}
function plan(s = state(), r = request(), f = facts()) {
  return planTransition(JSON.stringify(s), JSON.stringify(r), JSON.stringify(f));
}

test('valid guarded transition increments exactly one state version', () => {
  const result = plan();
  assert.equal(result.outcome, 'PLANNED');
  assert.equal(result.next_state.current_state, 'NORMALIZED');
  assert.equal(result.next_state.state_version, 1);
  assert.equal(result.event.previous_version, 0);
  assert.equal(result.event.next_version, 1);
});
test('same idempotency key and same command replays without another version increment', () => {
  const first = plan();
  const replayState = first.next_state;
  const replay = plan(replayState, request(), facts());
  assert.equal(replay.outcome, 'REPLAY');
  assert.equal(replay.next_state.state_version, 1);
  assert.equal(replay.event.event_id, first.event.event_id);
});
test('same idempotency key with changed command is rejected', () => {
  const first = plan();
  const replay = plan(first.next_state, request({ target_state: 'TRIAGED' }), facts());
  assert.equal(replay.outcome, 'REJECT');
  assert.equal(replay.reason_code, REASONS.IDEMPOTENCY_CONFLICT);
});
test('stale state version is rejected', () => {
  const result = plan(state({ state_version: 2 }), request(), facts());
  assert.equal(result.reason_code, REASONS.VERSION_CONFLICT);
});
test('terminal states cannot transition', () => {
  const result = plan(state({ current_state: 'DELIVERABLE' }), request({ expected_state_version: 0 }), facts());
  assert.equal(result.reason_code, REASONS.TERMINAL_IMMUTABLE);
});
test('unlisted state transition is rejected', () => {
  const result = plan(state(), request({ target_state: 'DELIVERABLE' }), facts());
  assert.equal(result.reason_code, REASONS.TRANSITION_NOT_ALLOWED);
});
test('normalization requires all input-safety guards', () => {
  const result = plan(state(), request(), facts({ guards: { envelope_parsed: true, untrusted_content_labeled: true } }));
  assert.equal(result.reason_code, REASONS.GUARD_FAILED);
});
test('authorization requires policy ALLOW bound to exact task hash and expiry', () => {
  const s = state({ current_state: 'PLANNED', state_version: 3 });
  const r = request({ expected_state_version: 3, target_state: 'AUTHORIZED' });
  assert.equal(plan(s, r, facts({ policy_outcome: 'DENY' })).reason_code, REASONS.GUARD_FAILED);
  assert.equal(plan(s, r, facts({ policy_outcome: 'ALLOW', policy_task_hash: 'c'.repeat(64) })).reason_code, REASONS.TASK_BINDING_MISMATCH);
  assert.equal(plan(s, r, facts({ policy_outcome: 'ALLOW', authorization_expires_at: '2026-12-26T00:00:00Z', now: '2026-12-26T00:00:00Z' })).reason_code, REASONS.GUARD_FAILED);
});
test('trusted cancellation requires worker lease revocation', () => {
  const result = plan(state(), request({ target_state: 'CANCELLED' }),
    facts({ guards: { trusted_cancellation: true, worker_lease_revoked: false } }));
  assert.equal(result.reason_code, REASONS.GUARD_FAILED);
});
test('expiry requires trusted time at or after task expiry', () => {
  const s = state();
  assert.equal(plan(s, request({ target_state: 'EXPIRED' }), facts()).reason_code, REASONS.GUARD_FAILED);
  const result = plan(s, request({ target_state: 'EXPIRED' }), facts({ now: expiry }));
  assert.equal(result.outcome, 'PLANNED');
  assert.equal(result.next_state.current_state, 'EXPIRED');
});
test('source revision drift blocks transition', () => {
  const result = plan(state(), request(), facts({ source_revision: 'd'.repeat(64) }));
  assert.equal(result.reason_code, REASONS.SOURCE_REVISION_MISMATCH);
});
test('duplicate JSON keys are rejected before transition planning', () => {
  const result = planTransition('{"schema_version":"1.0.0","schema_version":"1.0.0"}', '{}', '{}');
  assert.equal(result.reason_code, REASONS.INVALID_INPUT);
});
test('unknown fields are rejected', () => {
  const result = plan(state(), request({ model_says_approved: true }), facts());
  assert.equal(result.reason_code, REASONS.INVALID_INPUT);
});
test('malformed serialized input fails closed without throwing', () => {
  const result = planTransition('{bad', '{}', '{}');
  assert.equal(result.outcome, 'REJECT');
  assert.equal(result.reason_code, REASONS.INVALID_INPUT);
});

test('canonical 40-character Git source revision is accepted', () => {
  const rev40 = '9ccd4b0a855d6411c6d3f3a4efebe8167fcb6c23';
  const result = plan(state({ source_revision: rev40 }), request(),
    facts({ source_revision: rev40 }));
  assert.equal(result.outcome, 'PLANNED');
});
test('tampered persisted idempotency event is rejected as invalid state', () => {
  const first = plan();
  const corrupted = JSON.parse(JSON.stringify(first.next_state));
  corrupted.idempotency_records[0].event.next_state = 'DELIVERABLE';
  const result = plan(corrupted, request(), facts());
  assert.equal(result.outcome, 'REJECT');
  assert.equal(result.reason_code, REASONS.INVALID_STATE);
});
test('model cannot promote a task by asserting an unknown guard', () => {
  const result = plan(state({ current_state: 'PLANNED' }),
    request({ target_state: 'AUTHORIZED' }),
    facts({ policy_outcome: 'ALLOW', guards: { approval_from_model: true } }));
  assert.equal(result.outcome, 'REJECT');
  assert.equal(result.reason_code, REASONS.INVALID_INPUT);
});
test('expired authorization cannot enter AUTHORIZED', () => {
  const s = state({ current_state: 'PLANNED', state_version: 2 });
  const r = request({ expected_state_version: 2, target_state: 'AUTHORIZED' });
  const result = plan(s, r, facts({
    policy_outcome: 'ALLOW', authorization_expires_at: expiry,
    now: expiry
  }));
  assert.equal(result.reason_code, REASONS.EXPIRED);
});

test('workspace admission requires current authorization and inactive kill switch', () => {
  const s = state({ current_state: 'AUTHORIZED', state_version: 4 });
  const r = request({ expected_state_version: 4, target_state: 'WORKSPACE_READY' });
  const guards = { workspace_disposable: true, workspace_identity_verified: true,
    source_revision_immutable: true, isolation_verified: true, lease_verified: true,
    kill_switch_inactive: true };
  const ok = plan(s, r, facts({ policy_outcome: 'ALLOW', guards }));
  assert.equal(ok.outcome, 'PLANNED');
  const stopped = plan(s, r, facts({ policy_outcome: 'ALLOW',
    guards: { ...guards, kill_switch_inactive: false } }));
  assert.equal(stopped.reason_code, REASONS.GUARD_FAILED);
});
test('implementing admission requires rechecked budget, paths, operations and kill switch', () => {
  const s = state({ current_state: 'WORKSPACE_READY', state_version: 5 });
  const r = request({ expected_state_version: 5, target_state: 'IMPLEMENTING' });
  const guards = { workspace_integrity_verified: true, path_scope_rechecked: true,
    operation_scope_rechecked: true, budget_rechecked: true, kill_switch_inactive: true };
  const ok = plan(s, r, facts({ policy_outcome: 'ALLOW', guards }));
  assert.equal(ok.outcome, 'PLANNED');
  const stopped = plan(s, r, facts({ policy_outcome: 'ALLOW',
    guards: { ...guards, kill_switch_inactive: false } }));
  assert.equal(stopped.reason_code, REASONS.GUARD_FAILED);
});
test('unknown guard fields are rejected before evaluating transitions', () => {
  const result = plan(state(), request(), facts({ guards: {
    envelope_parsed: true, untrusted_content_labeled: true,
    sensitive_data_screened: true, trust_me: true
  } }));
  assert.equal(result.reason_code, REASONS.INVALID_INPUT);
});
test('non-canonical and impossible UTC timestamps are rejected', () => {
  for (const now of ['2026-12-25T12:00:00+00:00', '2026-02-31T12:00:00Z']) {
    const result = plan(state(), request(), facts({ now }));
    assert.equal(result.reason_code, REASONS.INVALID_INPUT);
  }
});

test('verification can advance only the exact frozen candidate hash', () => {
  const candidate = 'e'.repeat(64);
  const s = state({ current_state: 'VERIFYING', state_version: 7 });
  const r = request({ expected_state_version: 7, target_state: 'REVIEWING',
    candidate_hash: candidate, evidence_refs: ['synthetic://checks/pass'] });
  const guards = { all_required_checks_passed: true, exact_candidate_revision_verified: true,
    candidate_hash_matches: true };
  const ok = plan(s, r, facts({ guards, verified_candidate_hash: candidate }));
  assert.equal(ok.outcome, 'PLANNED');
  const mismatch = plan(s, r, facts({ guards, verified_candidate_hash: 'f'.repeat(64) }));
  assert.equal(mismatch.reason_code, REASONS.GUARD_FAILED);
});
test('DELIVERABLE requires a distinct reviewer and exact candidate evidence', () => {
  const candidate = 'e'.repeat(64);
  const s = state({ current_state: 'REVIEWING', state_version: 8 });
  const r = request({ expected_state_version: 8, target_state: 'DELIVERABLE',
    candidate_hash: candidate, evidence_refs: ['synthetic://review/pass'] });
  const guards = { independent_review_passed: true, reviewer_identity_distinct: true,
    evidence_complete: true, destination_permitted: true,
    exact_candidate_revision_verified: true, candidate_hash_matches: true };
  const ok = plan(s, r, facts({ guards, verified_candidate_hash: candidate }));
  assert.equal(ok.outcome, 'PLANNED');
  const sameReviewer = plan(s, r, facts({ guards: { ...guards, reviewer_identity_distinct: false },
    verified_candidate_hash: candidate }));
  assert.equal(sameReviewer.reason_code, REASONS.GUARD_FAILED);
});

test('remaining triage and planning transitions require their complete evidence guards', () => {
  const triage = plan(state({ current_state: 'NORMALIZED', state_version: 1 }),
    request({ expected_state_version: 1, target_state: 'TRIAGED' }),
    facts({ guards: { required_fields_valid: true, task_identity_valid: true, source_reference_valid: true } }));
  assert.equal(triage.outcome, 'PLANNED');
  const planned = plan(state({ current_state: 'TRIAGED', state_version: 2 }),
    request({ expected_state_version: 2, target_state: 'PLANNED' }),
    facts({ guards: { component_recorded: true, severity_recorded: true, impact_recorded: true,
      uncertainty_recorded: true, duplicate_signature_recorded: true } }));
  assert.equal(planned.outcome, 'PLANNED');
});
test('NO_CHANGE requires evidence; DENIED and HOLD require matching policy outcomes', () => {
  const noChange = plan(state({ current_state: 'TRIAGED' }),
    request({ target_state: 'NO_CHANGE' }),
    facts({ guards: { no_change_evidence: true } }));
  assert.equal(noChange.outcome, 'PLANNED');
  const denied = plan(state({ current_state: 'PLANNED' }),
    request({ target_state: 'DENIED' }), facts({ policy_outcome: 'DENY' }));
  assert.equal(denied.outcome, 'PLANNED');
  const held = plan(state({ current_state: 'PLANNED' }),
    request({ target_state: 'HOLD' }), facts({ policy_outcome: 'HOLD' }));
  assert.equal(held.outcome, 'PLANNED');
});
test('candidate freeze requires a hash, changed-file bound and evidence', () => {
  const s = state({ current_state: 'IMPLEMENTING', state_version: 9 });
  const r = request({ expected_state_version: 9, target_state: 'VERIFYING',
    candidate_hash: 'e'.repeat(64), changed_file_count: 2,
    evidence_refs: ['synthetic://candidate/frozen'] });
  const ok = plan(s, r, facts({ guards: { candidate_frozen: true } }));
  assert.equal(ok.outcome, 'PLANNED');
  const tooMany = plan(s, request({ expected_state_version: 9, target_state: 'VERIFYING',
    candidate_hash: 'e'.repeat(64), changed_file_count: 4,
    evidence_refs: ['synthetic://candidate/frozen'] }),
    facts({ guards: { candidate_frozen: true } }));
  assert.equal(tooMany.reason_code, REASONS.GUARD_FAILED);
});
test('verification repair requires the original current authorization and unchanged workspace', () => {
  const s = state({ current_state: 'VERIFYING', state_version: 10 });
  const r = request({ expected_state_version: 10, target_state: 'IMPLEMENTING' });
  const guards = { verification_failed: true, retry_authorized: true,
    original_authorization_valid: true, source_revision_unchanged: true,
    workspace_integrity_verified: true };
  const ok = plan(s, r, facts({ policy_outcome: 'ALLOW', guards }));
  assert.equal(ok.outcome, 'PLANNED');
  const drift = plan(s, r, facts({ policy_outcome: 'ALLOW',
    guards: { ...guards, source_revision_unchanged: false } }));
  assert.equal(drift.reason_code, REASONS.GUARD_FAILED);
});
test('verification uncertainty and reviewer uncertainty move to HOLD only', () => {
  const verifying = plan(state({ current_state: 'VERIFYING' }),
    request({ target_state: 'HOLD' }), facts({ guards: { required_check_unavailable: true } }));
  assert.equal(verifying.next_state.current_state, 'HOLD');
  const reviewing = plan(state({ current_state: 'REVIEWING' }),
    request({ target_state: 'HOLD' }), facts({ guards: { reviewer_independence_insufficient: true } }));
  assert.equal(reviewing.next_state.current_state, 'HOLD');
});
test('review correction consumes retry budget and requires the exact reviewed candidate', () => {
  const candidate = 'e'.repeat(64);
  const s = state({ current_state: 'REVIEWING', state_version: 11 });
  const r = request({ expected_state_version: 11, target_state: 'IMPLEMENTING', candidate_hash: candidate });
  const guards = { reviewer_requested_changes: true, retry_authorized: true,
    original_authorization_valid: true, source_revision_unchanged: true };
  const ok = plan(s, r, facts({ policy_outcome: 'ALLOW', guards, verified_candidate_hash: candidate }));
  assert.equal(ok.outcome, 'PLANNED');
  assert.equal(ok.next_state.retry_count, 1);
  const noRetry = plan(state({ current_state: 'REVIEWING', state_version: 11, retry_count: 2 }),
    r, facts({ policy_outcome: 'ALLOW', guards, verified_candidate_hash: candidate }));
  assert.equal(noRetry.reason_code, REASONS.RETRY_BUDGET_EXHAUSTED);
});
test('FAILED requires an unrecoverable condition or exhausted retry budget', () => {
  const r = request({ target_state: 'FAILED' });
  assert.equal(plan(state(), r, facts()).reason_code, REASONS.GUARD_FAILED);
  const failed = plan(state(), r, facts({ guards: { unrecoverable_integrity_error: true } }));
  assert.equal(failed.outcome, 'PLANNED');
  assert.equal(failed.next_state.current_state, 'FAILED');
});
