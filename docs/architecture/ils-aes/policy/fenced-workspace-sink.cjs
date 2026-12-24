'use strict';

// Synthetic-only commit gate joining the in-memory lease authority to the
// in-memory workspace mutation in one synchronous call. This is NOT a trusted
// process boundary, durable sink, or production authorization mechanism.
const { createSyntheticWorkspace } = require('./workspace-adapter.cjs');
const { parseJsonNoDuplicateKeys } = require('./trusted-input-adapter.cjs');

function plainRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function deny(code) {
  return Object.freeze({ outcome: 'DENY', reason_code: code });
}

function createSyntheticFencedWorkspace(snapshotBytes, leaseAuthority) {
  if (!leaseAuthority || typeof leaseAuthority.verify !== 'function') {
    throw new Error('FENCED_WORKSPACE_AUTHORITY_REQUIRED');
  }
  let snapshot;
  try { snapshot = parseJsonNoDuplicateKeys(snapshotBytes); }
  catch { throw new Error('WORKSPACE_CONFIG_INVALID'); }
  if (!plainRecord(snapshot) || typeof snapshot.workspace_id !== 'string' ||
      !Number.isSafeInteger(snapshot.generation) || typeof snapshot.task_hash !== 'string' ||
      typeof snapshot.source_revision !== 'string') throw new Error('WORKSPACE_CONFIG_INVALID');

  const workspace = createSyntheticWorkspace(snapshotBytes);

  // All operations are synchronous and there is deliberately no await,
  // callback, event-loop yield or external call between current-authority
  // verification and the workspace's in-memory mutation. The underlying
  // workspace is not exposed, so callers cannot bypass this gate via this API.
  function execute(operationBytes, leaseBytes, contextBytes) {
    let operation, lease, context;
    try {
      operation = parseJsonNoDuplicateKeys(operationBytes);
      lease = parseJsonNoDuplicateKeys(leaseBytes);
      context = parseJsonNoDuplicateKeys(contextBytes);
    } catch {
      return deny('SINK_INPUT_INVALID');
    }
    if (!plainRecord(operation) || !plainRecord(lease) || !plainRecord(context) ||
        typeof operation.operation !== 'string' || typeof operation.path !== 'string' ||
        typeof context.now !== 'string') return deny('SINK_INPUT_INVALID');

    if (!Number.isSafeInteger(lease.workspace_generation) ||
        lease.workspace_generation !== snapshot.generation) {
      const deniedCapability = {
        workspace_id: snapshot.workspace_id,
        generation: snapshot.generation,
        task_hash: snapshot.task_hash,
        source_revision: snapshot.source_revision,
        lease_id: 'synthetic-generation-denied',
        now: context.now,
        expires_at: typeof lease.expires_at === 'string' ? lease.expires_at : '1970-01-01T00:00:00Z',
        active: false,
        kill_switch_active: false,
        allowed_operations: ['read'],
        allowed_paths: snapshot.allowed_paths
      };
      workspace.execute(operationBytes, JSON.stringify(deniedCapability));
      return deny('WORKSPACE_GENERATION_MISMATCH');
    }

    const verificationLease = {
      ...lease,
      operation: operation.operation,
      path: operation.path
    };
    let verified;
    try {
      verified = leaseAuthority.verify(JSON.stringify(verificationLease), contextBytes);
    } catch {
      return deny('SINK_AUTHORITY_ERROR');
    }
    if (!plainRecord(verified) || verified.outcome !== 'ALLOW') {
      // Route the rejection through the private workspace to retain its
      // sanitized denial audit event. A disabled synthetic capability cannot
      // mutate, even if the operation is otherwise valid.
      const deniedCapability = {
        workspace_id: snapshot.workspace_id,
        generation: snapshot.generation,
        task_hash: snapshot.task_hash,
        source_revision: snapshot.source_revision,
        lease_id: 'synthetic-denied-lease',
        now: context.now,
        expires_at: typeof lease.expires_at === 'string' ? lease.expires_at : '1970-01-01T00:00:00Z',
        active: false,
        kill_switch_active: false,
        allowed_operations: ['read'],
        allowed_paths: snapshot.allowed_paths
      };
      workspace.execute(operationBytes, JSON.stringify(deniedCapability));
      return deny(typeof verified.reason_code === 'string' ? verified.reason_code : 'SINK_AUTHORITY_DENIED');
    }

    const capability = {
      workspace_id: lease.workspace_id,
      generation: lease.workspace_generation,
      task_hash: lease.task_hash,
      source_revision: lease.source_revision,
      lease_id: lease.lease_id,
      now: context.now,
      expires_at: lease.expires_at,
      active: true,
      kill_switch_active: false,
      allowed_operations: lease.operations,
      allowed_paths: lease.allowed_paths
    };
    const result = workspace.execute(operationBytes, JSON.stringify(capability));
    if (result.outcome !== 'SUCCESS' && result.outcome !== 'REPLAY') {
      return deny(result.reason_code || 'SINK_WORKSPACE_REJECTED');
    }
    return result;
  }

  return Object.freeze({
    execute,
    inspect: () => workspace.inspect(),
    auditTrail: () => workspace.auditTrail(),
    destroy: () => workspace.destroy()
  });
}

module.exports = { createSyntheticFencedWorkspace };
