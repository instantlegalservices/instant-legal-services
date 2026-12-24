'use strict';

// Pure, synthetic-only task transition planner.
// It consumes bounded serialized JSON, performs no I/O, and does not persist state.
// A caller MUST commit next_state with an authoritative atomic compare-and-set.
// This module is not a queue, worker, lease authority, durable journal, or runtime.
const crypto = require('node:crypto');
const { parseJsonNoDuplicateKeys, canonicalize } = require('./trusted-input-adapter.cjs');

const STATES = Object.freeze([
  'RECEIVED', 'NORMALIZED', 'TRIAGED', 'PLANNED', 'AUTHORIZED',
  'WORKSPACE_READY', 'IMPLEMENTING', 'VERIFYING', 'REVIEWING',
  'DELIVERABLE', 'NO_CHANGE', 'DENIED', 'HOLD', 'FAILED', 'CANCELLED', 'EXPIRED'
]);
const TERMINAL = new Set(['DELIVERABLE', 'NO_CHANGE', 'DENIED', 'HOLD', 'FAILED', 'CANCELLED', 'EXPIRED']);
const TRANSITIONS = Object.freeze({
  RECEIVED: ['NORMALIZED'],
  NORMALIZED: ['TRIAGED'],
  TRIAGED: ['PLANNED', 'NO_CHANGE'],
  PLANNED: ['AUTHORIZED', 'DENIED', 'HOLD'],
  AUTHORIZED: ['WORKSPACE_READY'],
  WORKSPACE_READY: ['IMPLEMENTING'],
  IMPLEMENTING: ['VERIFYING'],
  VERIFYING: ['IMPLEMENTING', 'REVIEWING', 'HOLD'],
  REVIEWING: ['IMPLEMENTING', 'HOLD', 'DELIVERABLE']
});
const REASONS = Object.freeze({
  INVALID_INPUT: 'INVALID_INPUT',
  INVALID_STATE: 'INVALID_STATE',
  TERMINAL_IMMUTABLE: 'TERMINAL_IMMUTABLE',
  TRANSITION_NOT_ALLOWED: 'TRANSITION_NOT_ALLOWED',
  VERSION_CONFLICT: 'VERSION_CONFLICT',
  TASK_BINDING_MISMATCH: 'TASK_BINDING_MISMATCH',
  SOURCE_REVISION_MISMATCH: 'SOURCE_REVISION_MISMATCH',
  IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
  GUARD_FAILED: 'GUARD_FAILED',
  RETRY_BUDGET_EXHAUSTED: 'RETRY_BUDGET_EXHAUSTED',
  EXPIRED: 'EXPIRED'
});

function isRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === null || proto === Object.prototype;
}
function exactKeys(value, required, optional = []) {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  return required.every(k => Object.hasOwn(value, k)) &&
    keys.every(k => required.includes(k) || optional.includes(k));
}
function fail(code) {
  return Object.freeze({ outcome: 'REJECT', reason_code: code });
}
function digest(value) {
  return crypto.createHash('sha256').update(canonicalize(value), 'utf8').digest('hex');
}
function validHash(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}
function validRevision(value) {
  return typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value);
}
function validId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
}
function validTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value)) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString() === value.replace('Z', '.000Z');
}
function validIdempotencyRecords(records, taskId, stateVersion) {
  const seen = new Set();
  const eventKeys = ['schema_version', 'event_id', 'task_id', 'previous_state', 'next_state',
    'previous_version', 'next_version', 'actor_id', 'reason_code', 'occurred_at',
    'task_hash', 'source_revision', 'evidence_refs', 'command_digest'];
  for (const record of records) {
    if (!exactKeys(record, ['key', 'command_digest', 'event_digest', 'event']) || !validId(record.key) ||
        !validHash(record.command_digest) || !validHash(record.event_digest) || seen.has(record.key) ||
        !exactKeys(record.event, eventKeys) || record.event.task_id !== taskId ||
        record.event.schema_version !== '1.0.0' || !validId(record.event.event_id) ||
        !STATES.includes(record.event.previous_state) || !STATES.includes(record.event.next_state) ||
        !Number.isSafeInteger(record.event.previous_version) || record.event.previous_version < 0 ||
        !Number.isSafeInteger(record.event.next_version) ||
        record.event.next_version !== record.event.previous_version + 1 ||
        record.event.next_version > stateVersion || !validId(record.event.actor_id) ||
        typeof record.event.reason_code !== 'string' || record.event.reason_code.length < 1 ||
        record.event.reason_code.length > 128 || !validTime(record.event.occurred_at) ||
        !validHash(record.event.task_hash) || !validRevision(record.event.source_revision) ||
        !Array.isArray(record.event.evidence_refs) || record.event.evidence_refs.length > 64 ||
        record.event.evidence_refs.some(v => typeof v !== 'string' || v.length < 1 || v.length > 256) ||
        !validHash(record.event.command_digest) ||
        record.event.command_digest !== record.command_digest || digest(record.event) !== record.event_digest) return false;
    seen.add(record.key);
  }
  return true;
}
function parseBytes(bytes) {
  if (typeof bytes !== 'string') throw new Error('SERIALIZED_INPUT_REQUIRED');
  return parseJsonNoDuplicateKeys(bytes);
}
function hasEvidence(value) {
  return Array.isArray(value) && value.length > 0 &&
    value.length <= 64 && value.every(v => typeof v === 'string' && v.length > 0 && v.length <= 256);
}
const GUARD_KEYS = Object.freeze([
  'envelope_parsed', 'untrusted_content_labeled', 'sensitive_data_screened',
  'required_fields_valid', 'task_identity_valid', 'source_reference_valid',
  'component_recorded', 'severity_recorded', 'impact_recorded', 'uncertainty_recorded',
  'duplicate_signature_recorded', 'no_change_evidence', 'required_trusted_fact_missing',
  'workspace_disposable', 'workspace_identity_verified', 'source_revision_immutable',
  'isolation_verified', 'lease_verified', 'workspace_integrity_verified',
  'path_scope_rechecked', 'operation_scope_rechecked', 'budget_rechecked',
  'candidate_frozen', 'verification_failed', 'retry_authorized',
  'original_authorization_valid', 'source_revision_unchanged',
  'all_required_checks_passed', 'exact_candidate_revision_verified',
  'candidate_hash_matches', 'evidence_mismatch', 'environment_uncertain',
  'required_check_unavailable', 'reviewer_requested_changes',
  'reviewer_independence_insufficient', 'review_evidence_insufficient',
  'independent_review_passed', 'reviewer_identity_distinct', 'evidence_complete', 'destination_permitted',
  'trusted_cancellation', 'worker_lease_revoked', 'unrecoverable_integrity_error',
  'retry_budget_exhausted', 'kill_switch_inactive'
]);
function authorizationCurrent(state, facts) {
  return facts.policy_outcome === 'ALLOW' && facts.policy_task_hash === state.task_hash &&
    facts.now < facts.authorization_expires_at &&
    facts.authorization_expires_at <= state.expires_at;
}
function candidateBound(request, facts) {
  return validHash(request.candidate_hash) && validHash(facts.verified_candidate_hash) &&
    request.candidate_hash === facts.verified_candidate_hash;
}
function guardsPass(from, to, state, request, facts) {
  const g = facts.guards;
  if (!exactKeys(g, [], GUARD_KEYS) || Object.values(g).some(v => typeof v !== 'boolean')) return false;
  switch (from + '>' + to) {
    case 'RECEIVED>NORMALIZED':
      return g.envelope_parsed === true && g.untrusted_content_labeled === true && g.sensitive_data_screened === true;
    case 'NORMALIZED>TRIAGED':
      return g.required_fields_valid === true && g.task_identity_valid === true && g.source_reference_valid === true;
    case 'TRIAGED>PLANNED':
      return g.component_recorded === true && g.severity_recorded === true &&
        g.impact_recorded === true && g.uncertainty_recorded === true && g.duplicate_signature_recorded === true;
    case 'TRIAGED>NO_CHANGE':
      return g.no_change_evidence === true && hasEvidence(request.evidence_refs);
    case 'PLANNED>AUTHORIZED':
      return authorizationCurrent(state, facts);
    case 'PLANNED>DENIED':
      return facts.policy_outcome === 'DENY';
    case 'PLANNED>HOLD':
      return facts.policy_outcome === 'HOLD' || g.required_trusted_fact_missing === true;
    case 'AUTHORIZED>WORKSPACE_READY':
      return g.workspace_disposable === true && g.workspace_identity_verified === true &&
        g.source_revision_immutable === true && g.isolation_verified === true && g.lease_verified === true &&
        g.kill_switch_inactive === true && authorizationCurrent(state, facts);
    case 'WORKSPACE_READY>IMPLEMENTING':
      return g.workspace_integrity_verified === true && g.path_scope_rechecked === true &&
        g.operation_scope_rechecked === true && g.budget_rechecked === true && g.kill_switch_inactive === true &&
        authorizationCurrent(state, facts);
    case 'IMPLEMENTING>VERIFYING':
      return g.candidate_frozen === true && validHash(request.candidate_hash) &&
        Number.isSafeInteger(request.changed_file_count) && request.changed_file_count >= 0 &&
        request.changed_file_count <= state.max_changed_files && hasEvidence(request.evidence_refs);
    case 'VERIFYING>IMPLEMENTING':
      return g.verification_failed === true && g.retry_authorized === true &&
        g.original_authorization_valid === true && authorizationCurrent(state, facts) &&
        state.retry_count < state.max_retries && facts.now < state.expires_at && g.source_revision_unchanged === true &&
        g.workspace_integrity_verified === true;
    case 'VERIFYING>REVIEWING':
      return g.all_required_checks_passed === true && g.exact_candidate_revision_verified === true &&
        g.candidate_hash_matches === true && candidateBound(request, facts) && hasEvidence(request.evidence_refs);
    case 'VERIFYING>HOLD':
      return g.evidence_mismatch === true || g.environment_uncertain === true || g.required_check_unavailable === true;
    case 'REVIEWING>IMPLEMENTING':
      return g.reviewer_requested_changes === true && g.retry_authorized === true && candidateBound(request, facts) &&
        g.original_authorization_valid === true && authorizationCurrent(state, facts) &&
        state.retry_count < state.max_retries && facts.now < state.expires_at && g.source_revision_unchanged === true;
    case 'REVIEWING>HOLD':
      return g.reviewer_independence_insufficient === true || g.review_evidence_insufficient === true;
    case 'REVIEWING>DELIVERABLE':
      return g.independent_review_passed === true && g.reviewer_identity_distinct === true &&
        g.evidence_complete === true && g.destination_permitted === true &&
        g.exact_candidate_revision_verified === true && g.candidate_hash_matches === true &&
        candidateBound(request, facts) && hasEvidence(request.evidence_refs);
    default:
      return false;
  }
}

function planTransition(stateBytes, requestBytes, factsBytes) {
  let state, request, facts;
  try {
    state = parseBytes(stateBytes);
    request = parseBytes(requestBytes);
    facts = parseBytes(factsBytes);
  } catch {
    return fail(REASONS.INVALID_INPUT);
  }
  if (!exactKeys(state, [
    'schema_version', 'task_id', 'task_hash', 'source_revision', 'current_state',
    'state_version', 'expires_at', 'retry_count', 'max_retries', 'max_changed_files',
    'idempotency_records'
  ]) || !exactKeys(request, [
    'task_id', 'expected_state_version', 'target_state', 'idempotency_key',
    'actor_id', 'reason_code', 'evidence_refs'
  ], ['candidate_hash', 'changed_file_count']) ||
      !exactKeys(facts, ['now', 'source_revision', 'policy_outcome', 'policy_task_hash',
        'authorization_expires_at', 'guards'], ['verified_candidate_hash'])) return fail(REASONS.INVALID_INPUT);

  if (state.schema_version !== '1.0.0' || !validId(state.task_id) ||
      !validHash(state.task_hash) || !validRevision(state.source_revision) ||
      !STATES.includes(state.current_state) || !Number.isSafeInteger(state.state_version) ||
      state.state_version < 0 || !validTime(state.expires_at) ||
      !Number.isSafeInteger(state.retry_count) || state.retry_count < 0 ||
      !Number.isSafeInteger(state.max_retries) || state.max_retries < 0 ||
      state.retry_count > state.max_retries ||
      !Number.isSafeInteger(state.max_changed_files) || state.max_changed_files < 0 ||
      !Array.isArray(state.idempotency_records) || state.idempotency_records.length > 256 ||
      !validIdempotencyRecords(state.idempotency_records, state.task_id, state.state_version)) return fail(REASONS.INVALID_STATE);

  if (!validId(request.task_id) || !Number.isSafeInteger(request.expected_state_version) ||
      !STATES.includes(request.target_state) || !validId(request.idempotency_key) ||
      !validId(request.actor_id) || typeof request.reason_code !== 'string' ||
      request.reason_code.length < 1 || request.reason_code.length > 128 ||
      !Array.isArray(request.evidence_refs) || request.evidence_refs.length > 64 ||
      request.evidence_refs.some(v => typeof v !== 'string' || v.length < 1 || v.length > 256) ||
      !validTime(facts.now) || !validRevision(facts.source_revision) ||
      !['ALLOW', 'DENY', 'HOLD', 'NOT_APPLICABLE'].includes(facts.policy_outcome) ||
      !validHash(facts.policy_task_hash) || !validTime(facts.authorization_expires_at) ||
      !exactKeys(facts.guards, [], GUARD_KEYS) ||
      Object.values(facts.guards).some(v => typeof v !== 'boolean') ||
      (facts.verified_candidate_hash !== undefined && !validHash(facts.verified_candidate_hash))) return fail(REASONS.INVALID_INPUT);

  if (request.task_id !== state.task_id || facts.policy_task_hash !== state.task_hash) return fail(REASONS.TASK_BINDING_MISMATCH);
  if (facts.source_revision !== state.source_revision) return fail(REASONS.SOURCE_REVISION_MISMATCH);

  const commandDigest = digest({ task_id: request.task_id, expected_state_version: request.expected_state_version,
    target_state: request.target_state, actor_id: request.actor_id, reason_code: request.reason_code,
    evidence_refs: request.evidence_refs, candidate_hash: request.candidate_hash ?? null,
    changed_file_count: request.changed_file_count ?? null });
  const prior = state.idempotency_records.find(x => x && x.key === request.idempotency_key);
  if (prior) {
    if (prior.command_digest !== commandDigest) return fail(REASONS.IDEMPOTENCY_CONFLICT);
    return Object.freeze({ outcome: 'REPLAY', reason_code: 'IDEMPOTENT_REPLAY',
      event: prior.event, next_state: state });
  }

  if (TERMINAL.has(state.current_state)) return fail(REASONS.TERMINAL_IMMUTABLE);
  if (request.expected_state_version !== state.state_version) return fail(REASONS.VERSION_CONFLICT);
  if (facts.now >= state.expires_at && request.target_state !== 'EXPIRED') return fail(REASONS.EXPIRED);
  if (request.target_state === 'EXPIRED') {
    if (facts.now < state.expires_at) return fail(REASONS.GUARD_FAILED);
  } else if (request.target_state === 'CANCELLED') {
    if (facts.guards.trusted_cancellation !== true || facts.guards.worker_lease_revoked !== true) return fail(REASONS.GUARD_FAILED);
  } else if (request.target_state === 'FAILED') {
    if (facts.guards.unrecoverable_integrity_error !== true &&
        facts.guards.retry_budget_exhausted !== true) return fail(REASONS.GUARD_FAILED);
  } else {
    const allowed = TRANSITIONS[state.current_state] || [];
    if (!allowed.includes(request.target_state)) return fail(REASONS.TRANSITION_NOT_ALLOWED);
    if (!guardsPass(state.current_state, request.target_state, state, request, facts)) {
      return fail(state.retry_count >= state.max_retries &&
        ['VERIFYING>IMPLEMENTING', 'REVIEWING>IMPLEMENTING'].includes(state.current_state + '>' + request.target_state)
        ? REASONS.RETRY_BUDGET_EXHAUSTED : REASONS.GUARD_FAILED);
    }
  }

  const event = Object.freeze({
    schema_version: '1.0.0',
    event_id: 'ils-aes-transition-' + digest({ task_id: state.task_id, next_version: state.state_version + 1,
      idempotency_key: request.idempotency_key }).slice(0, 32),
    task_id: state.task_id,
    previous_state: state.current_state,
    next_state: request.target_state,
    previous_version: state.state_version,
    next_version: state.state_version + 1,
    actor_id: request.actor_id,
    reason_code: request.reason_code,
    occurred_at: facts.now,
    task_hash: state.task_hash,
    source_revision: state.source_revision,
    evidence_refs: request.evidence_refs,
    command_digest: commandDigest
  });
  const next = {
    ...state,
    current_state: request.target_state,
    state_version: state.state_version + 1,
    retry_count: state.retry_count + (request.target_state === 'IMPLEMENTING' &&
      ['VERIFYING', 'REVIEWING'].includes(state.current_state) ? 1 : 0),
    idempotency_records: [...state.idempotency_records, {
      key: request.idempotency_key, command_digest: commandDigest, event_digest: digest(event), event
    }].slice(-256)
  };
  return Object.freeze({ outcome: 'PLANNED', reason_code: 'TRANSITION_VALID',
    expected_state_version: state.state_version, next_state: next, event });
}

module.exports = { planTransition, STATES, TERMINAL, TRANSITIONS, REASONS };
