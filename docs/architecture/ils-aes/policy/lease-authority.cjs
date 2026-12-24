'use strict';

// Synthetic-only in-memory lease/fencing authority.
// All identity, policy-decision and clock inputs are fixtures, NOT authenticated authorities.
const crypto = require('node:crypto');
const { parseJsonNoDuplicateKeys } = require('./trusted-input-adapter.cjs');

const OPERATIONS = new Set(['read', 'analyze', 'create_file', 'update_file', 'run_unit_tests', 'run_static_checks']);
const MAX_BYTES = 64 * 1024;

function record(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v) &&
    (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null));
}
function exact(v, required, optional = []) {
  if (!record(v)) return false;
  const keys = Object.keys(v);
  return required.every(k => Object.hasOwn(v, k)) && keys.every(k => required.includes(k) || optional.includes(k));
}
function id(v) { return typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(v); }
function hash(v) { return typeof v === 'string' && /^[a-f0-9]{64}$/.test(v); }
function utc(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v)) return false;
  const ms = Date.parse(v);
  return Number.isFinite(ms) && new Date(ms).toISOString() === v.replace('Z', '.000Z');
}
function path(v) {
  if (typeof v !== 'string' || v.length < 1 || v.length > 240 || v.startsWith('/') ||
      v.endsWith('/') || v.includes('\\') || v.includes('%') || v.includes(':') ||
      !/^[A-Za-z0-9._/-]+$/.test(v)) return false;
  const parts = v.split('/');
  return parts.length <= 16 && parts.every(p => p && p !== '.' && p !== '..' &&
    !p.endsWith('.') && !p.endsWith(' ') && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(p));
}
function covers(root, candidate) { return candidate === root || candidate.startsWith(root + '/'); }
function parse(bytes) {
  if (typeof bytes !== 'string' || Buffer.byteLength(bytes, 'utf8') > MAX_BYTES) throw new Error('LEASE_INPUT_INVALID');
  return parseJsonNoDuplicateKeys(bytes);
}
function reject(code) { return Object.freeze({ outcome: 'HOLD', reason_code: code }); }

function createSyntheticLeaseAuthority(configBytes) {
  const config = parse(configBytes);
  if (!exact(config, ['schema_version', 'max_ttl_seconds', 'max_active_leases']) ||
      config.schema_version !== '1.0.0' || !Number.isSafeInteger(config.max_ttl_seconds) ||
      config.max_ttl_seconds < 1 || config.max_ttl_seconds > 900 ||
      !Number.isSafeInteger(config.max_active_leases) || config.max_active_leases < 1 ||
      config.max_active_leases > 10000) throw new Error('LEASE_AUTHORITY_CONFIG_INVALID');

  const leases = new Map();
  const taskEpochs = new Map();
  let stopped = false;
  let stopGeneration = 0;

  function issue(requestBytes) {
    let request;
    try { request = parse(requestBytes); } catch { return reject('LEASE_REQUEST_INVALID'); }
    if (!exact(request, ['schema_version', 'decision', 'task_id', 'task_hash', 'source_revision',
      'workspace_id', 'workspace_generation', 'worker_id', 'operations', 'allowed_paths', 'now', 'expires_at'])) {
      return reject('LEASE_REQUEST_SCHEMA_INVALID');
    }
    if (stopped) return reject('KILL_SWITCH_ACTIVE');
    if (request.schema_version !== '1.0.0' || !id(request.task_id) || !hash(request.task_hash) ||
        !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(request.source_revision) ||
        !id(request.workspace_id) || !Number.isSafeInteger(request.workspace_generation) || request.workspace_generation < 1 || !id(request.worker_id) ||
        !utc(request.now) || !utc(request.expires_at) ||
        !Array.isArray(request.operations) || request.operations.length < 1 || request.operations.length > 16 ||
        request.operations.some(op => !OPERATIONS.has(op)) ||
        new Set(request.operations).size !== request.operations.length ||
        !Array.isArray(request.allowed_paths) || request.allowed_paths.length < 1 ||
        request.allowed_paths.length > 32 || request.allowed_paths.some(p => !path(p)) ||
        new Set(request.allowed_paths).size !== request.allowed_paths.length ||
        request.decision?.outcome !== 'ALLOW' || !id(request.decision.decision_id)) {
      return reject('LEASE_REQUEST_FIELD_INVALID');
    }
    const now = Date.parse(request.now), expires = Date.parse(request.expires_at);
    if (!(now < expires) || expires - now > config.max_ttl_seconds * 1000) return reject('LEASE_TIME_INVALID');
    if (leases.size >= config.max_active_leases) return reject('LEASE_CAPACITY_EXCEEDED');

    const epoch = taskEpochs.get(request.task_id) || 1;
    const leaseId = crypto.randomUUID();
    const token = crypto.randomBytes(32).toString('base64url');
    const tokenDigest = crypto.createHash('sha256').update(token).digest('hex');
    const state = {
      lease_id: leaseId, token_digest: tokenDigest, task_id: request.task_id,
      task_hash: request.task_hash, source_revision: request.source_revision,
      workspace_id: request.workspace_id, workspace_generation: request.workspace_generation, worker_id: request.worker_id,
      decision_id: request.decision.decision_id, operations: [...request.operations].sort(),
      allowed_paths: [...request.allowed_paths], epoch, stop_generation: stopGeneration,
      issued_at: request.now, expires_at: request.expires_at, revoked: false
    };
    leases.set(leaseId, state);
    return Object.freeze({
      outcome: 'ISSUED',
      lease: Object.freeze({
        schema_version: '1.0.0', lease_id: leaseId, token,
        task_id: state.task_id, task_hash: state.task_hash,
        source_revision: state.source_revision, workspace_id: state.workspace_id,
        workspace_generation: state.workspace_generation,
        worker_id: state.worker_id, decision_id: state.decision_id,
        operations: Object.freeze([...state.operations]),
        allowed_paths: Object.freeze([...state.allowed_paths]),
        epoch, stop_generation: stopGeneration, issued_at: state.issued_at, expires_at: state.expires_at
      })
    });
  }

  function verify(leaseBytes, contextBytes) {
    let supplied, context;
    try { supplied = parse(leaseBytes); context = parse(contextBytes); }
    catch { return reject('LEASE_VERIFICATION_INPUT_INVALID'); }
    if (!exact(supplied, ['schema_version', 'lease_id', 'token', 'task_id', 'task_hash',
      'source_revision', 'workspace_id', 'workspace_generation', 'worker_id', 'decision_id', 'operations', 'allowed_paths', 'epoch', 'stop_generation',
      'issued_at', 'expires_at', 'operation', 'path']) || !exact(context, ['schema_version', 'kill_switch_generation', 'now'])) {
      return reject('LEASE_VERIFICATION_SCHEMA_INVALID');
    }
    if (stopped) return reject('KILL_SWITCH_ACTIVE');
    if (supplied.schema_version !== '1.0.0' || context.schema_version !== '1.0.0' ||
        !id(supplied.lease_id) || typeof supplied.token !== 'string' ||
        !/^[A-Za-z0-9_-]{43}$/.test(supplied.token) || !id(supplied.task_id) ||
        !hash(supplied.task_hash) || !id(supplied.workspace_id) ||
        !Number.isSafeInteger(supplied.workspace_generation) || supplied.workspace_generation < 1 || !id(supplied.worker_id) ||
        !id(supplied.decision_id) || !Array.isArray(supplied.operations) ||
        !Array.isArray(supplied.allowed_paths) || !Number.isSafeInteger(supplied.epoch) ||
        !Number.isSafeInteger(supplied.stop_generation) || !utc(supplied.issued_at) ||
        !utc(supplied.expires_at) || !OPERATIONS.has(supplied.operation) ||
        !path(supplied.path) || !utc(context.now) ||
        !Number.isSafeInteger(context.kill_switch_generation) || context.kill_switch_generation < 0) {
      return reject('LEASE_VERIFICATION_FIELD_INVALID');
    }
    const state = leases.get(supplied.lease_id);
    if (!state || state.revoked) return reject('LEASE_UNKNOWN_OR_REVOKED');
    const digest = crypto.createHash('sha256').update(supplied.token).digest('hex');
    if (digest !== state.token_digest) return reject('LEASE_TOKEN_INVALID');
    if (state.epoch !== (taskEpochs.get(state.task_id) || 1)) return reject('LEASE_FENCED');
    if (supplied.epoch !== state.epoch || supplied.stop_generation !== state.stop_generation ||
        supplied.issued_at !== state.issued_at || supplied.expires_at !== state.expires_at ||
        supplied.workspace_generation !== state.workspace_generation ||
        JSON.stringify(supplied.operations) !== JSON.stringify(state.operations) ||
        JSON.stringify(supplied.allowed_paths) !== JSON.stringify(state.allowed_paths)) return reject('LEASE_METADATA_MISMATCH');
    if (state.stop_generation !== stopGeneration || context.kill_switch_generation !== stopGeneration) return reject('LEASE_STOP_GENERATION_MISMATCH');
    if (Date.parse(context.now) >= Date.parse(state.expires_at)) return reject('LEASE_EXPIRED');
    if (supplied.task_id !== state.task_id || supplied.task_hash !== state.task_hash ||
        supplied.source_revision !== state.source_revision || supplied.workspace_id !== state.workspace_id ||
        supplied.workspace_generation !== state.workspace_generation ||
        supplied.worker_id !== state.worker_id || supplied.decision_id !== state.decision_id) return reject('LEASE_BINDING_MISMATCH');
    if (!state.operations.includes(supplied.operation)) return reject('LEASE_OPERATION_OUT_OF_SCOPE');
    if (!state.allowed_paths.some(root => covers(root, supplied.path))) return reject('LEASE_PATH_OUT_OF_SCOPE');
    return Object.freeze({ outcome: 'ALLOW', lease_id: state.lease_id, task_id: state.task_id,
      workspace_generation: state.workspace_generation, epoch: state.epoch, operation: supplied.operation, path: supplied.path,
      expires_at: state.expires_at, trust_level: 'synthetic_in_memory_only' });
  }

  function revokeTask(taskId) {
    if (!id(taskId)) return reject('TASK_ID_INVALID');
    const next = (taskEpochs.get(taskId) || 1) + 1;
    if (!Number.isSafeInteger(next)) return reject('FENCE_EPOCH_EXHAUSTED');
    taskEpochs.set(taskId, next);
    for (const lease of leases.values()) if (lease.task_id === taskId) lease.revoked = true;
    return Object.freeze({ outcome: 'REVOKED', task_id: taskId, epoch: next });
  }

  function activateKillSwitch() {
    stopped = true;
    stopGeneration += 1;
    for (const lease of leases.values()) lease.revoked = true;
    return Object.freeze({ outcome: 'STOPPED', generation: stopGeneration });
  }

  function inspectSyntheticState() {
    return Object.freeze({ active_leases: [...leases.values()].filter(v => !v.revoked).length,
      stopped, stop_generation: stopGeneration, task_epoch_count: taskEpochs.size });
  }

  return Object.freeze({ issue, verify, revokeTask, activateKillSwitch, inspectSyntheticState });
}

module.exports = { createSyntheticLeaseAuthority };
