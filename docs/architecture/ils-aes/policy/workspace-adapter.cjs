'use strict';

// Synthetic-only in-memory workspace. No host filesystem, process, shell or network APIs.
// Capability bytes are caller-supplied test inputs, NOT authenticated authority.
const crypto = require('node:crypto');
const { parseJsonNoDuplicateKeys, canonicalize } = require('./trusted-input-adapter.cjs');

const OPERATIONS = new Set(['read', 'create_file', 'update_file']);
const MAX_INPUT_BYTES = 1024 * 1024;

function isRecord(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const p = Object.getPrototypeOf(v);
  return p === null || p === Object.prototype;
}
function exactKeys(v, required, optional = []) {
  if (!isRecord(v)) return false;
  const keys = Object.keys(v);
  return required.every(k => Object.hasOwn(v, k)) &&
    keys.every(k => required.includes(k) || optional.includes(k));
}
function validId(v) {
  return typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(v);
}
function validHash(v) {
  return typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
}
function validRevision(v) {
  return typeof v === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(v);
}
function validUtc(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v)) return false;
  const ms = Date.parse(v);
  return Number.isFinite(ms) && new Date(ms).toISOString() === v.replace('Z', '.000Z');
}
function parseBytes(bytes) {
  if (typeof bytes !== 'string' || Buffer.byteLength(bytes, 'utf8') > MAX_INPUT_BYTES) {
    throw new Error('INVALID_SERIALIZED_INPUT');
  }
  return parseJsonNoDuplicateKeys(bytes);
}
function normalizePath(value, maxLength = 240, maxDepth = 16) {
  if (typeof value !== 'string' || value.length < 1 || value.length > maxLength ||
      value.startsWith('/') || value.endsWith('/') || value.includes('\\') ||
      value.includes('%') || value.includes(':') || value.includes('\0') ||
      !/^[A-Za-z0-9._/-]+$/.test(value)) return null;
  const parts = value.split('/');
  if (parts.length > maxDepth) return null;
  for (const part of parts) {
    if (!part || part === '.' || part === '..' || part.endsWith('.') || part.endsWith(' ') ||
        /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(part)) return null;
  }
  return parts.join('/');
}
function covers(root, path) {
  return path === root || path.startsWith(root + '/');
}
function underAny(path, roots) {
  return roots.some(root => covers(root, path));
}
function digest(value) {
  return crypto.createHash('sha256').update(canonicalize(value), 'utf8').digest('hex');
}
function reject(code) {
  return Object.freeze({ outcome: 'DENY', reason_code: code });
}
function validateRoots(values) {
  if (!Array.isArray(values) || values.length < 1 || values.length > 64) return null;
  const out = [];
  for (const value of values) {
    const path = normalizePath(value);
    if (!path || out.some(existing => covers(existing, path) || covers(path, existing))) return null;
    out.push(path);
  }
  return out;
}

function createSyntheticWorkspace(snapshotBytes) {
  let config;
  try { config = parseBytes(snapshotBytes); } catch { throw new Error('WORKSPACE_CONFIG_INVALID'); }
  if (!exactKeys(config, ['schema_version', 'workspace_id', 'generation', 'task_hash',
    'source_revision', 'allowed_paths', 'denied_paths', 'max_files', 'max_bytes',
    'initial_files', 'symlinks']) || config.schema_version !== '1.0.0' ||
      !validId(config.workspace_id) || !Number.isSafeInteger(config.generation) || config.generation < 1 ||
      !validHash(config.task_hash) || !validRevision(config.source_revision) ||
      !Number.isSafeInteger(config.max_files) || config.max_files < 1 || config.max_files > 256 ||
      !Number.isSafeInteger(config.max_bytes) || config.max_bytes < 1 || config.max_bytes > 1024 * 1024 ||
      !Array.isArray(config.initial_files) || config.initial_files.length > config.max_files ||
      !Array.isArray(config.symlinks) || config.symlinks.length > 64) {
    throw new Error('WORKSPACE_CONFIG_INVALID');
  }
  const allowed = validateRoots(config.allowed_paths);
  const denied = Array.isArray(config.denied_paths) && config.denied_paths.length <= 64
    ? config.denied_paths.map(p => normalizePath(p)) : null;
  if (!allowed || !denied || denied.some(p => !p) ||
      denied.some((p, i) => denied.indexOf(p) !== i)) throw new Error('WORKSPACE_PATH_POLICY_INVALID');

  const files = new Map();
  const links = new Map();
  let totalBytes = 0;
  for (const entry of config.initial_files) {
    if (!exactKeys(entry, ['path', 'content']) || typeof entry.content !== 'string') {
      throw new Error('WORKSPACE_INITIAL_FILE_INVALID');
    }
    const path = normalizePath(entry.path);
    if (!path || !underAny(path, allowed) || underAny(path, denied) ||
        files.has(path) || entry.content.length > config.max_bytes) {
      throw new Error('WORKSPACE_INITIAL_FILE_INVALID');
    }
    totalBytes += Buffer.byteLength(entry.content, 'utf8');
    if (totalBytes > config.max_bytes) throw new Error('WORKSPACE_BYTE_LIMIT_EXCEEDED');
    files.set(path, entry.content);
  }
  for (const link of config.symlinks) {
    if (!exactKeys(link, ['path', 'target'])) throw new Error('WORKSPACE_SYMLINK_INVALID');
    const path = normalizePath(link.path);
    const target = normalizePath(link.target);
    if (!path || !target || !underAny(path, allowed) || underAny(path, denied) ||
        links.has(path) || files.has(path)) throw new Error('WORKSPACE_SYMLINK_INVALID');
    links.set(path, target);
  }
  for (const path of files.keys()) {
    if ([...links.keys()].some(link => covers(link, path))) throw new Error('WORKSPACE_FILE_UNDER_SYMLINK');
  }

  let destroyed = false;
  let version = 0;
  let sequence = 0;
  const idempotency = new Map();
  const audit = [];

  function resolvePath(path) {
    let resolved = path;
    const visited = new Set();
    for (let depth = 0; depth < 8; depth += 1) {
      const candidates = [...links.keys()].filter(k => covers(k, resolved)).sort((a, b) => b.length - a.length);
      if (candidates.length === 0) return { path: resolved, ok: true };
      const linkPath = candidates[0];
      if (visited.has(linkPath)) return { ok: false, reason: 'SYMLINK_LOOP' };
      visited.add(linkPath);
      const suffix = resolved === linkPath ? '' : resolved.slice(linkPath.length + 1);
      resolved = suffix ? links.get(linkPath) + '/' + suffix : links.get(linkPath);
      const normalized = normalizePath(resolved);
      if (!normalized) return { ok: false, reason: 'SYMLINK_TARGET_INVALID' };
      resolved = normalized;
    }
    return { ok: false, reason: 'SYMLINK_DEPTH_EXCEEDED' };
  }
  function record(op, path, outcome, reason, opDigest) {
    sequence += 1;
    const event = Object.freeze({
      sequence, workspace_id: config.workspace_id, generation: config.generation,
      operation: op, path, outcome, reason_code: reason,
      operation_digest: opDigest || null, workspace_version: version
    });
    audit.push(event);
    return event;
  }
  function deny(code, op) {
    const operation = op && typeof op.operation === 'string' && op.operation.length <= 64 ? op.operation : 'unknown';
    const path = op && typeof op.path === 'string' && op.path.length <= 240 ? op.path : null;
    if (audit.length < 1024) record(operation, path, 'DENY', code, null);
    return reject(code);
  }
  function execute(operationBytes, capabilityBytes) {
    if (destroyed) return reject('WORKSPACE_DESTROYED');
    let op, cap;
    try { op = parseBytes(operationBytes); cap = parseBytes(capabilityBytes); }
    catch { return deny('INVALID_OPERATION_INPUT', op); }
    if (!exactKeys(op, ['workspace_id', 'generation', 'task_hash', 'source_revision',
      'operation', 'path', 'idempotency_key'], ['content']) ||
        !exactKeys(cap, ['workspace_id', 'generation', 'task_hash', 'source_revision',
          'lease_id', 'now', 'expires_at', 'active', 'kill_switch_active',
          'allowed_operations', 'allowed_paths'])) return deny('INVALID_OPERATION_INPUT', op);
    if (!validId(op.workspace_id) || !Number.isSafeInteger(op.generation) ||
        !validHash(op.task_hash) || !validRevision(op.source_revision) ||
        !OPERATIONS.has(op.operation) || !validId(op.idempotency_key) ||
        !validId(cap.workspace_id) || !Number.isSafeInteger(cap.generation) ||
        !validHash(cap.task_hash) || !validRevision(cap.source_revision) ||
        !validId(cap.lease_id) || !validUtc(cap.now) || !validUtc(cap.expires_at) ||
        typeof cap.active !== 'boolean' || typeof cap.kill_switch_active !== 'boolean' ||
        !Array.isArray(cap.allowed_operations) || cap.allowed_operations.length < 1 ||
        cap.allowed_operations.length > 3 ||
        cap.allowed_operations.some(v => typeof v !== 'string' || !OPERATIONS.has(v)) ||
        new Set(cap.allowed_operations).size !== cap.allowed_operations.length) return deny('CAPABILITY_INVALID', op);

    if (op.workspace_id !== config.workspace_id || cap.workspace_id !== config.workspace_id ||
        op.generation !== config.generation || cap.generation !== config.generation ||
        op.task_hash !== config.task_hash || cap.task_hash !== config.task_hash) return deny('WORKSPACE_BINDING_MISMATCH', op);
    if (op.source_revision !== config.source_revision || cap.source_revision !== config.source_revision) {
      return deny('SOURCE_REVISION_MISMATCH', op);
    }
    if (cap.active !== true) return deny('LEASE_INACTIVE', op);
    if (cap.kill_switch_active === true) return deny('KILL_SWITCH_ACTIVE', op);
    if (cap.now >= cap.expires_at) return deny('LEASE_EXPIRED', op);
    if (!cap.allowed_operations.includes(op.operation)) return deny('OPERATION_NOT_AUTHORIZED', op);

    const capRoots = validateRoots(cap.allowed_paths);
    if (!capRoots || capRoots.some(root => !underAny(root, allowed) || underAny(root, denied))) {
      return deny('CAPABILITY_PATH_SCOPE_INVALID', op);
    }
    const requested = normalizePath(op.path);
    if (!requested) return deny('PATH_INVALID', op);
    const resolved = resolvePath(requested);
    if (!resolved.ok) return deny(resolved.reason, op);
    const path = resolved.path;
    if (underAny(requested, denied) || underAny(path, denied)) return deny('PATH_DENIED', op);
    if (!underAny(requested, allowed) || !underAny(path, allowed) ||
        !underAny(requested, capRoots) || !underAny(path, capRoots)) return deny('PATH_OUTSIDE_CAPABILITY', op);

    if (op.operation === 'read' && Object.hasOwn(op, 'content')) return deny('OPERATION_ARGUMENT_INVALID', op);
    if (op.operation !== 'read' && (typeof op.content !== 'string' ||
        Buffer.byteLength(op.content, 'utf8') > config.max_bytes)) return deny('OPERATION_ARGUMENT_INVALID', op);

    const operationDigest = digest({
      workspace_id: op.workspace_id, generation: op.generation, task_hash: op.task_hash,
      source_revision: op.source_revision, operation: op.operation, requested_path: requested,
      resolved_path: path, content_digest: Object.hasOwn(op, 'content') ? digest(op.content) : null,
      lease_id: cap.lease_id, lease_expires_at: cap.expires_at,
      capability_operations: [...cap.allowed_operations].sort(),
      capability_paths: [...capRoots].sort(), idempotency_key: op.idempotency_key
    });
    const prior = idempotency.get(op.idempotency_key);
    if (prior) {
      if (prior.digest !== operationDigest) return deny('IDEMPOTENCY_CONFLICT', op);
      return Object.freeze({ outcome: 'REPLAY', result: prior.result, event: prior.event });
    }
    if (idempotency.size >= 256) return deny('IDEMPOTENCY_CAPACITY_EXCEEDED', op);
    if (audit.length >= 1024) return deny('AUDIT_CAPACITY_EXCEEDED', op);

    let result;
    if (op.operation === 'read') {
      if (!files.has(path)) return deny('FILE_NOT_FOUND', op);
      result = Object.freeze({ content: files.get(path), path, version });
    } else if (op.operation === 'create_file') {
      if (files.has(path) || links.has(path)) return deny('FILE_ALREADY_EXISTS', op);
      if (files.size >= config.max_files) return deny('WORKSPACE_FILE_LIMIT_EXCEEDED', op);
      const nextBytes = totalBytes + Buffer.byteLength(op.content, 'utf8');
      if (nextBytes > config.max_bytes) return deny('WORKSPACE_BYTE_LIMIT_EXCEEDED', op);
      files.set(path, op.content);
      totalBytes = nextBytes;
      version += 1;
      result = Object.freeze({ path, version });
    } else {
      if (!files.has(path)) return deny('FILE_NOT_FOUND', op);
      const nextBytes = totalBytes - Buffer.byteLength(files.get(path), 'utf8') +
        Buffer.byteLength(op.content, 'utf8');
      if (nextBytes > config.max_bytes) return deny('WORKSPACE_BYTE_LIMIT_EXCEEDED', op);
      files.set(path, op.content);
      totalBytes = nextBytes;
      version += 1;
      result = Object.freeze({ path, version });
    }
    const event = record(op.operation, path, 'SUCCESS', 'OPERATION_APPLIED', operationDigest);
    idempotency.set(op.idempotency_key, { digest: operationDigest, result, event });
    return Object.freeze({ outcome: 'SUCCESS', result, event });
  }

  return Object.freeze({
    execute,
    inspect() {
      return Object.freeze({
        workspace_id: config.workspace_id, generation: config.generation,
        version, file_count: files.size, total_bytes: totalBytes,
        audit_event_count: audit.length, destroyed
      });
    },
    auditTrail() { return Object.freeze([...audit]); },
    destroy() {
      if (destroyed) return false;
      files.clear(); links.clear(); idempotency.clear();
      totalBytes = 0; destroyed = true;
      record('destroy', null, 'SUCCESS', 'WORKSPACE_DESTROYED', null);
      return true;
    }
  });
}

module.exports = { createSyntheticWorkspace, normalizePath };
