'use strict';

// Pure, synthetic-only policy decision function. It never performs I/O.
// Callers must supply trusted runtime facts and a separately validated contract.
const crypto = require('node:crypto');

const ALLOWED_ENVIRONMENTS = new Set(['synthetic', 'disposable_workspace', 'test', 'production']);
const ALLOWED_OPERATIONS = new Set([
  'read', 'analyze', 'create_file', 'update_file',
  'run_unit_tests', 'run_static_checks', 'open_pull_request'
]);
const MUTATION_OPERATIONS = new Set(['create_file', 'update_file', 'open_pull_request']);
const INITIAL_AUTONOMOUS_OPERATIONS = new Set(['read', 'analyze', 'run_unit_tests', 'run_static_checks']);
const APPROVAL_CLASSES = new Set(['read_only', 'isolated_change', 'pull_request', 'test_deployment', 'production_release']);
const DATA_CLASSES = new Set(['public', 'synthetic', 'internal_metadata']);
const REASON = Object.freeze({
  CONTRACT_INVALID: 'CONTRACT_INVALID',
  TRUST_FACTS_MISSING: 'TRUST_FACTS_MISSING',
  POLICY_UNTRUSTED: 'POLICY_UNTRUSTED',
  POLICY_INVALID: 'POLICY_INVALID',
  CONTRACT_EXPIRED: 'CONTRACT_EXPIRED',
  ENVIRONMENT_UNKNOWN: 'ENVIRONMENT_UNKNOWN',
  PRODUCTION_HUMAN_GATE: 'PRODUCTION_HUMAN_GATE',
  ENVIRONMENT_NOT_ENABLED: 'ENVIRONMENT_NOT_ENABLED',
  IDENTITY_UNTRUSTED: 'IDENTITY_UNTRUSTED',
  SOURCE_REVISION_MISMATCH: 'SOURCE_REVISION_MISMATCH',
  PATH_INVALID: 'PATH_INVALID',
  PATH_OUTSIDE_POLICY: 'PATH_OUTSIDE_POLICY',
  PATH_DENIED: 'PATH_DENIED',
  OPERATION_FORBIDDEN: 'OPERATION_FORBIDDEN',
  DATA_CLASSIFICATION_FORBIDDEN: 'DATA_CLASSIFICATION_FORBIDDEN',
  NETWORK_NOT_DENIED: 'NETWORK_NOT_DENIED',
  BUDGET_EXCEEDED: 'BUDGET_EXCEEDED',
  CONCURRENCY_UNAVAILABLE: 'CONCURRENCY_UNAVAILABLE',
  APPROVAL_REQUIRED: 'APPROVAL_REQUIRED',
  APPROVAL_INVALID: 'APPROVAL_INVALID',
  EVIDENCE_UNAVAILABLE: 'EVIDENCE_UNAVAILABLE',
  ROLLBACK_MISSING: 'ROLLBACK_MISSING',
  WORKSPACE_UNVERIFIED: 'WORKSPACE_UNVERIFIED'
});

function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + stable(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}
function isoMillis(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const hour = Number(value.slice(11, 13));
  const minute = Number(value.slice(14, 16));
  const second = Number(value.slice(17, 19));
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day ||
      hour > 23 || minute > 59 || second > 59) return null;
  const zone = value.match(/([+-])(\d{2}):(\d{2})$/);
  if (zone) {
    const zh = Number(zone[2]);
    const zm = Number(zone[3]);
    if (zh > 14 || zm > 59 || (zh === 14 && zm !== 0)) return null;
  }
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}
function validPath(value, limits) {
  if (typeof value !== 'string' || value.length < 1 || value.length > limits.maxPathLength) return false;
  if (value.startsWith('/') || value.endsWith('/') || value.includes('\\') || value.includes('%') || value.includes(':')) return false;
  if (!/^[A-Za-z0-9._/-]+$/.test(value)) return false;
  const parts = value.split('/');
  if (parts.length > limits.maxPathDepth) return false;
  for (const part of parts) {
    if (!part || part === '.' || part === '..' || part.endsWith('.') || part.endsWith(' ')) return false;
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(part)) return false;
  }
  return true;
}
function covers(root, candidate) {
  return candidate === root || candidate.startsWith(root + '/');
}
function overlaps(a, b) {
  return covers(a, b) || covers(b, a);
}
function fail(outcome, code, task, runtime, policy) {
  return makeDecision(outcome, [code], [], [], task, runtime, policy, true);
}
function makeDecision(outcome, codes, operations, paths, task, runtime, policy, approvalRequired, decisionExpiresAt) {
  const body = {
    schema_version: '1.0.0',
    task_id: task && typeof task.task_id === 'string' ? task.task_id : 'ils-aes-unbound-task',
    outcome,
    evaluated_at: runtime && typeof runtime.now === 'string' ? runtime.now : '1970-01-01T00:00:00Z',
    policy_version: policy && typeof policy.version === 'string' ? policy.version : 'unavailable',
    reason_codes: codes,
    authorized_operations: operations,
    constraints: {
      environment: runtime && ALLOWED_ENVIRONMENTS.has(runtime.environment) ? runtime.environment : 'synthetic',
      allowed_paths: paths,
      network: 'deny_all',
      max_runtime_seconds: policy && policy.budgets ? policy.budgets.max_runtime_seconds : 1
    },
    human_approval_required: approvalRequired
  };
  if (task && typeof task.expires_at === 'string') body.expires_at = task.expires_at;
  if (outcome === 'ALLOW' && typeof decisionExpiresAt === 'string') body.decision_expires_at = decisionExpiresAt;
  body.decision_id = 'ils-aes-decision-' + crypto.createHash('sha256').update(stable(body)).digest('hex').slice(0, 32);
  return Object.freeze(body);
}

function evaluatePolicy(input) {
  const task = input && input.task;
  const runtime = input && input.runtime;
  const policy = input && input.policy;

  if (!input || input.contractValidated !== true || !task || typeof task !== 'object') {
    return fail('DENY', REASON.CONTRACT_INVALID, task, runtime, policy);
  }
  const requiredRuntime = ['now', 'environment', 'workspaceId', 'sourceRevision', 'orchestratorIdentity', 'policyConfigTrusted', 'enforcementState', 'lockAvailable', 'evidenceDestinationAvailable', 'workspaceMode'];
  if (!runtime || requiredRuntime.some(k => runtime[k] === undefined || runtime[k] === null || runtime[k] === '')) {
    return fail('HOLD', REASON.TRUST_FACTS_MISSING, task, runtime, policy);
  }
  if (runtime.policyConfigTrusted !== true || runtime.enforcementState !== 'verified') {
    return fail('HOLD', REASON.POLICY_UNTRUSTED, task, runtime, policy);
  }
  if (!policy || typeof policy.version !== 'string' || !policy.version ||
      !Array.isArray(policy.enabledEnvironments) || !Array.isArray(policy.allowedSourceRevisions) ||
      !Array.isArray(policy.allowedOperations) || !Array.isArray(policy.allowedPaths) ||
      !Array.isArray(policy.deniedPaths) || !Array.isArray(policy.allowedDataClassifications) ||
      (policy.approvalRequiredOperations !== undefined && !Array.isArray(policy.approvalRequiredOperations)) ||
      !policy.budgets || typeof policy.budgets !== 'object' || Array.isArray(policy.budgets) ||
      policy.network !== 'deny_all' ||
      ['enabledEnvironments', 'allowedSourceRevisions', 'allowedOperations', 'allowedPaths', 'deniedPaths', 'allowedDataClassifications']
        .some(k => policy[k].some(v => typeof v !== 'string' || v.length === 0)) ||
      (Array.isArray(policy.approvalRequiredOperations) &&
        policy.approvalRequiredOperations.some(v => typeof v !== 'string' || v.length === 0)) ||
      !Number.isInteger(policy.maxPathLength) || policy.maxPathLength < 1 || policy.maxPathLength > 240 ||
      !Number.isInteger(policy.maxPathDepth) || policy.maxPathDepth < 1 || policy.maxPathDepth > 16 ||
      !Number.isInteger(policy.maxParallelTasks) || policy.maxParallelTasks < 1 || policy.maxParallelTasks > 16) {
    return fail('HOLD', REASON.POLICY_INVALID, task, runtime, policy);
  }
  const now = isoMillis(runtime.now);
  const expiry = isoMillis(task.expires_at);
  if (now === null || expiry === null) return fail('HOLD', REASON.TRUST_FACTS_MISSING, task, runtime, policy);
  if (expiry <= now) return fail('DENY', REASON.CONTRACT_EXPIRED, task, runtime, policy);

  if (!ALLOWED_ENVIRONMENTS.has(task.environment) || !ALLOWED_ENVIRONMENTS.has(runtime.environment)) {
    return fail('HOLD', REASON.ENVIRONMENT_UNKNOWN, task, runtime, policy);
  }
  if (task.environment === 'production' || runtime.environment === 'production' || task.approval_class === 'production_release') {
    return fail('HOLD', REASON.PRODUCTION_HUMAN_GATE, task, runtime, policy);
  }
  if (task.environment !== runtime.environment || !policy.enabledEnvironments.includes(runtime.environment)) {
    return fail('DENY', REASON.ENVIRONMENT_NOT_ENABLED, task, runtime, policy);
  }
  if (runtime.orchestratorIdentityTrusted !== true || typeof runtime.orchestratorIdentity !== 'string') {
    return fail('DENY', REASON.IDENTITY_UNTRUSTED, task, runtime, policy);
  }
  if (runtime.sourceRevision !== task.source_revision || !Array.isArray(policy.allowedSourceRevisions) ||
      !policy.allowedSourceRevisions.includes(task.source_revision)) {
    return fail('DENY', REASON.SOURCE_REVISION_MISMATCH, task, runtime, policy);
  }
  if (runtime.workspaceMode !== 'in_memory' || runtime.workspaceIdentityVerified !== true) {
    return fail('HOLD', REASON.WORKSPACE_UNVERIFIED, task, runtime, policy);
  }

  const limits = {
    maxPathLength: Number.isInteger(policy.maxPathLength) ? policy.maxPathLength : 240,
    maxPathDepth: Number.isInteger(policy.maxPathDepth) ? policy.maxPathDepth : 16
  };
  const requestedPaths = task.scope && task.scope.allowed_paths;
  const requestedDenied = task.scope && task.scope.denied_paths;
  if (!Array.isArray(requestedPaths) || requestedPaths.length === 0 || !Array.isArray(requestedDenied)) {
    return fail('DENY', REASON.PATH_INVALID, task, runtime, policy);
  }
  const allPaths = [...requestedPaths, ...requestedDenied, ...policy.allowedPaths, ...policy.deniedPaths];
  if (allPaths.some(p => !validPath(p, limits))) return fail('DENY', REASON.PATH_INVALID, task, runtime, policy);
  for (const requested of requestedPaths) {
    if (!policy.allowedPaths.some(root => covers(root, requested))) {
      return fail('DENY', REASON.PATH_OUTSIDE_POLICY, task, runtime, policy);
    }
    if ([...requestedDenied, ...policy.deniedPaths].some(denied => overlaps(requested, denied))) {
      return fail('DENY', REASON.PATH_DENIED, task, runtime, policy);
    }
  }

  if (!Array.isArray(task.operations) || task.operations.length === 0 ||
      new Set(task.operations).size !== task.operations.length ||
      task.operations.some(op => !ALLOWED_OPERATIONS.has(op) ||
        !INITIAL_AUTONOMOUS_OPERATIONS.has(op) || !policy.allowedOperations.includes(op))) {
    return fail('DENY', REASON.OPERATION_FORBIDDEN, task, runtime, policy);
  }
  const classification = task.data_classification;
  if (typeof classification !== 'string' || !DATA_CLASSES.has(classification) || !policy.allowedDataClassifications.includes(classification)) {
    return fail('DENY', REASON.DATA_CLASSIFICATION_FORBIDDEN, task, runtime, policy);
  }
  if (policy.network !== 'deny_all') return fail('DENY', REASON.NETWORK_NOT_DENIED, task, runtime, policy);

  const b = task.budget;
  const pb = policy.budgets;
  if (!b || ['max_model_calls', 'max_runtime_seconds', 'max_changed_files', 'max_diff_lines'].some(k =>
    !Number.isSafeInteger(b[k]) || !Number.isSafeInteger(pb[k]) || b[k] < 1 || pb[k] < 1 || b[k] > pb[k])) {
    return fail('DENY', REASON.BUDGET_EXCEEDED, task, runtime, policy);
  }
  if (!task.concurrency || !Number.isInteger(task.concurrency.max_parallel_tasks) ||
      task.concurrency.max_parallel_tasks < 1 || task.concurrency.max_parallel_tasks > (policy.maxParallelTasks || 1) ||
      runtime.lockAvailable !== true) {
    return fail('HOLD', REASON.CONCURRENCY_UNAVAILABLE, task, runtime, policy);
  }

  const needsApproval = task.approval_class !== 'read_only' ||
    task.operations.some(op => MUTATION_OPERATIONS.has(op)) ||
    (Array.isArray(policy.approvalRequiredOperations) && task.operations.some(op => policy.approvalRequiredOperations.includes(op)));
  if (!APPROVAL_CLASSES.has(task.approval_class)) return fail('DENY', REASON.APPROVAL_INVALID, task, runtime, policy);
  if (needsApproval) {
    const a = runtime.approval;
    const approvalExpiry = a && typeof a === 'object' && !Array.isArray(a) ? isoMillis(a.expires_at) : null;
    const validApproval = a && typeof a === 'object' && !Array.isArray(a) && a.trusted === true && a.revoked === false && a.decision === 'APPROVE' &&
      a.approverAuthorized === true && a.task_id === task.task_id &&
      typeof runtime.taskContractSha256 === 'string' && /^[a-f0-9]{64}$/.test(runtime.taskContractSha256) &&
      typeof a.task_contract_sha256 === 'string' && /^[a-f0-9]{64}$/.test(a.task_contract_sha256) &&
      a.task_contract_sha256 === runtime.taskContractSha256 &&
      a.source_revision === task.source_revision && a.environment === runtime.environment &&
      Array.isArray(a.operations) && a.operations.length === task.operations.length &&
      new Set(a.operations).size === a.operations.length && task.operations.every(op => a.operations.includes(op)) &&
      approvalExpiry !== null && approvalExpiry > now;
    if (!validApproval) return fail('HOLD', a ? REASON.APPROVAL_INVALID : REASON.APPROVAL_REQUIRED, task, runtime, policy);
  }
  if (runtime.evidenceDestinationAvailable !== true) return fail('HOLD', REASON.EVIDENCE_UNAVAILABLE, task, runtime, policy);
  if (typeof task.rollback_plan !== 'string' || task.rollback_plan.trim().length < 20) {
    return fail('HOLD', REASON.ROLLBACK_MISSING, task, runtime, policy);
  }

  const taskExpiry = isoMillis(task.expires_at);
  const approvalExpiry = needsApproval ? isoMillis(runtime.approval.expires_at) : taskExpiry;
  const decisionExpiry = Math.min(taskExpiry, approvalExpiry);
  if (!Number.isFinite(decisionExpiry) || decisionExpiry <= now) {
    return fail('HOLD', REASON.APPROVAL_INVALID, task, runtime, policy);
  }
  return makeDecision('ALLOW', ['POLICY_ALL_CHECKS_PASSED'], [...task.operations], [...requestedPaths], task, runtime, policy, needsApproval, new Date(decisionExpiry).toISOString());
}

module.exports = { evaluatePolicy, REASON };
