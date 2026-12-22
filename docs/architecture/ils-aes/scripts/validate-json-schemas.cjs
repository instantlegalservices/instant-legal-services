#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const AES_ROOT = path.resolve(__dirname, '..');
const PACKAGE_JSON = path.join(AES_ROOT, 'validator', 'package.json');
const requireFromValidator = createRequire(PACKAGE_JSON);
const Ajv2020 = requireFromValidator('ajv/dist/2020').default;
const addFormats = requireFromValidator('ajv-formats');

const DIALECT = 'https://json-schema.org/draft/2020-12/schema';
const SCHEMA_NAMES = [
  'task-contract',
  'policy-decision',
  'evidence-manifest',
  'reviewer-report'
];
const CONFIG = Object.freeze({
  dialect: DIALECT,
  strict: true,
  allErrors: true,
  validateSchema: true,
  validateFormats: true,
  formatMode: 'full',
  remoteRetrieval: 'disabled',
  customKeywords: false,
  customFormats: false
});
const evidence = {
  status: 'RUNNING',
  candidateSha: process.env.CANDIDATE_SHA || null,
  runtime: process.version,
  validator: requireFromValidator('ajv/package.json').version,
  formats: requireFromValidator('ajv-formats/package.json').version,
  config: CONFIG,
  configSha256: sha256(Buffer.from(JSON.stringify(CONFIG))),
  schemas: {},
  fixtures: {},
  tests: [],
  networkAttempts: 0
};

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}
function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
function record(id, passed, detail) {
  evidence.tests.push({ id, passed, detail });
  if (!passed) throw new Error('FAIL ' + id + ': ' + detail);
}
function makeAjv() {
  const ajv = new Ajv2020({
    strict: true,
    allErrors: true,
    validateSchema: true,
    validateFormats: true,
    messages: true,
    verbose: false,
    ownProperties: true
  });
  addFormats(ajv, { mode: 'full' });
  return ajv;
}
function schemaPath(name) {
  return path.join(AES_ROOT, 'schemas', name + '.schema.json');
}
function fixturePath(name) {
  return path.join(AES_ROOT, 'fixtures', name + '.synthetic.valid.json');
}
function compileAll() {
  const ajv = makeAjv();
  const schemas = {};
  const validators = {};
  for (const name of SCHEMA_NAMES) {
    const file = schemaPath(name);
    const bytes = fs.readFileSync(file);
    const schema = JSON.parse(bytes.toString('utf8'));
    evidence.schemas[name] = { path: path.relative(process.cwd(), file), sha256: sha256(bytes) };
    assert.equal(schema.$schema, DIALECT, name + ' must declare Draft 2020-12');
    const metaValid = ajv.validateSchema(schema);
    assert.equal(metaValid, true, name + ' must validate against bundled Draft 2020-12 meta-schema: ' + JSON.stringify(ajv.errors));
    validators[name] = ajv.compile(schema);
    schemas[name] = schema;
  }
  return { ajv, schemas, validators };
}
function assertValid(validate, data, label) {
  const ok = validate(data);
  record(label, ok, ok ? 'accepted' : JSON.stringify(validate.errors));
}
function assertInvalid(validate, data, label) {
  const ok = validate(data);
  record(label, !ok, ok ? 'unexpectedly accepted' : JSON.stringify(validate.errors));
}
function negativeCases(validators, fixtures, schemas) {
  const task = validators['task-contract'];
  let d;
  for (const field of schemas['task-contract'].required) {
    d = clone(fixtures['task-contract']); delete d[field];
    assertInvalid(task, d, 'TASK-NEG-REQUIRED-' + field.toUpperCase());
  }
  d = clone(fixtures['task-contract']); d.scope.unexpected = true;
  assertInvalid(task, d, 'TASK-NEG-UNKNOWN-NESTED-PROPERTY');
  d = clone(fixtures['task-contract']); d.source_revision = 'abc';
  assertInvalid(task, d, 'TASK-NEG-SOURCE-REVISION');
  d = clone(fixtures['task-contract']); d.operations.push('deploy_production');
  assertInvalid(task, d, 'TASK-NEG-UNKNOWN-OPERATION');
  d = clone(fixtures['task-contract']); d.scope.allowed_paths = [];
  assertInvalid(task, d, 'TASK-NEG-EMPTY-ALLOWED-PATHS');
  d = clone(fixtures['task-contract']); d.budget.max_model_calls = 0;
  assertInvalid(task, d, 'TASK-NEG-BUDGET-ZERO');
  d = clone(fixtures['task-contract']); d.budget.max_model_calls = -1;
  assertInvalid(task, d, 'TASK-NEG-BUDGET-NEGATIVE');
  d = clone(fixtures['task-contract']); delete d.rollback_plan;
  assertInvalid(task, d, 'TASK-NEG-MISSING-ROLLBACK-PLAN');
  d = clone(fixtures['task-contract']); d.unapproved = true;
  assertInvalid(task, d, 'TASK-NEG-UNKNOWN-PROPERTY');
  d = clone(fixtures['task-contract']); d.task_id = 'bad';
  assertInvalid(task, d, 'TASK-NEG-ID');
  d = clone(fixtures['task-contract']); d.operations = [];
  assertInvalid(task, d, 'TASK-NEG-EMPTY-OPERATIONS');
  d = clone(fixtures['task-contract']); d.scope.allowed_paths = ['/etc/passwd'];
  assertInvalid(task, d, 'TASK-NEG-ABSOLUTE-PATH');
  d = clone(fixtures['task-contract']); d.scope.allowed_paths = ['docs/../supabase'];
  assertInvalid(task, d, 'TASK-NEG-PARENT-TRAVERSAL');
  d = clone(fixtures['task-contract']); d.budget.max_model_calls = 501;
  assertInvalid(task, d, 'TASK-NEG-BUDGET-OVER-MAX');
  d = clone(fixtures['task-contract']); d.expires_at = '2026-02-30T25:61:00Z';
  assertInvalid(task, d, 'TASK-NEG-DATE-TIME');
  d = clone(fixtures['task-contract']); d.verification.independent_review = false;
  assertInvalid(task, d, 'TASK-NEG-INDEPENDENT-REVIEW');

  const policy = validators['policy-decision'];
  d = clone(fixtures['policy-decision']); d.authorized_operations = [];
  assertInvalid(policy, d, 'POLICY-NEG-ALLOW-ZERO-OPERATIONS');
  d = clone(fixtures['policy-decision']); d.outcome = 'DENY';
  assertInvalid(policy, d, 'POLICY-NEG-DENY-WITH-OPERATIONS');
  d = clone(fixtures['policy-decision']); d.outcome = 'HOLD'; d.authorized_operations = []; d.human_approval_required = false;
  assertInvalid(policy, d, 'POLICY-NEG-HOLD-WITHOUT-HUMAN-APPROVAL');
  d = clone(fixtures['policy-decision']); d.constraints.environment = 'production';
  assertInvalid(policy, d, 'POLICY-NEG-PRODUCTION-AUTONOMOUS-ALLOW');
  d = clone(fixtures['policy-decision']); d.evaluated_at = 'not-a-date';
  assertInvalid(policy, d, 'POLICY-NEG-DATE-TIME');
  d = clone(fixtures['policy-decision']); d.reason_codes = [];
  assertInvalid(policy, d, 'POLICY-NEG-EMPTY-REASON-CODES');
  d = clone(fixtures['policy-decision']); d.authorized_operations.push('deploy_production');
  assertInvalid(policy, d, 'POLICY-NEG-UNKNOWN-OPERATION');
  d = clone(fixtures['policy-decision']); d.task_id = 'invalid';
  assertInvalid(policy, d, 'POLICY-NEG-TASK-ID');
  d = clone(fixtures['policy-decision']); d.outcome = 'HOLD'; d.human_approval_required = true;
  assertInvalid(policy, d, 'POLICY-NEG-HOLD-WITH-AUTHORIZED-OPERATIONS');

  const manifest = validators['evidence-manifest'];
  d = clone(fixtures['evidence-manifest']); d.environment = 'production';
  assertInvalid(manifest, d, 'EVIDENCE-NEG-PRODUCTION');
  d = clone(fixtures['evidence-manifest']); delete d.artifacts[0].sha256;
  assertInvalid(manifest, d, 'EVIDENCE-NEG-MISSING-ARTIFACT-HASH');
  d = clone(fixtures['evidence-manifest']); d.artifacts[0].sha256 = 'xyz';
  assertInvalid(manifest, d, 'EVIDENCE-NEG-MALFORMED-SHA256');
  d = clone(fixtures['evidence-manifest']); delete d.redaction_attestation;
  assertInvalid(manifest, d, 'EVIDENCE-NEG-MISSING-REDACTION-ATTESTATION');
  d = clone(fixtures['evidence-manifest']); d.redaction_attestation.secrets_absent = false;
  assertInvalid(manifest, d, 'EVIDENCE-NEG-SECRETS-ATTESTATION');
  d = clone(fixtures['evidence-manifest']); d.redaction_attestation.customer_data_absent = false;
  assertInvalid(manifest, d, 'EVIDENCE-NEG-CUSTOMER-DATA-ATTESTATION');
  d = clone(fixtures['evidence-manifest']); d.artifacts[0].created_at = '2026-02-30T25:61:00Z';
  assertInvalid(manifest, d, 'EVIDENCE-NEG-DATE-TIME');
  d = clone(fixtures['evidence-manifest']); d.artifacts = [];
  assertInvalid(manifest, d, 'EVIDENCE-NEG-NO-ARTIFACTS');
  d = clone(fixtures['evidence-manifest']); d.checks = [];
  assertInvalid(manifest, d, 'EVIDENCE-NEG-NO-CHECKS');

  const reviewer = validators['reviewer-report'];
  d = clone(fixtures['reviewer-report']); d.independence_check = false;
  assertInvalid(reviewer, d, 'REVIEW-NEG-INDEPENDENCE-FALSE');
  d = clone(fixtures['reviewer-report']); d.reviewer_role = 'implementer';
  assertInvalid(reviewer, d, 'REVIEW-NEG-ROLE-ENUM');
  d = clone(fixtures['reviewer-report']);
  d.findings = [{ severity: 'high', category: 'security', description: 'Synthetic high severity finding', disposition: 'fixed' }];
  assertInvalid(reviewer, d, 'REVIEW-NEG-APPROVE-WITH-HIGH');
  d = clone(fixtures['reviewer-report']);
  d.findings = [{ severity: 'low', category: 'correctness', description: 'Synthetic open finding', disposition: 'open' }];
  assertInvalid(reviewer, d, 'REVIEW-NEG-APPROVE-WITH-OPEN');
  d = clone(fixtures['reviewer-report']); d.reviewed_revision = 'not-a-commit';
  assertInvalid(reviewer, d, 'REVIEW-NEG-REVISION-SHA');
  d = clone(fixtures['reviewer-report']); d.reviewed_at = 'not-a-date';
  assertInvalid(reviewer, d, 'REVIEW-NEG-DATE-TIME');
  d = clone(fixtures['reviewer-report']); delete d.checks_reviewed;
  assertInvalid(reviewer, d, 'REVIEW-NEG-MISSING-CHECKS-REVIEWED');
}
function crossDocumentChecks(fixtures) {
  const names = ['task-contract', 'policy-decision', 'evidence-manifest', 'reviewer-report'];
  function validateSet(set) {
    const [task, policy, manifest, reviewer] = names.map(n => set[n]);
    assert.equal(policy.task_id, task.task_id, 'policy/task ID mismatch');
    assert.equal(manifest.task_id, task.task_id, 'evidence/task ID mismatch');
    assert.equal(reviewer.task_id, task.task_id, 'review/task ID mismatch');
    assert.equal(policy.constraints.environment, task.environment, 'policy/task environment mismatch');
    const allowed = new Set(task.scope.allowed_paths);
    for (const p of policy.constraints.allowed_paths) assert.ok(allowed.has(p), 'policy path outside task scope: ' + p);
    const taskOperations = new Set(task.operations);
    for (const op of policy.authorized_operations) assert.ok(taskOperations.has(op), 'policy operation outside task contract: ' + op);
    assert.equal(manifest.source_revision, task.source_revision, 'evidence source revision mismatch');
    assert.equal(reviewer.reviewed_revision, task.source_revision, 'reviewed revision mismatch');
    assert.notEqual(reviewer.reviewer_identity_ref, reviewer.implementer_identity_ref, 'reviewer and implementer identity collision');
    const checkNames = manifest.checks.map(x => x.name);
    assert.equal(new Set(checkNames).size, checkNames.length, 'duplicate check names');
    const requiredChecks = task.verification.required_checks;
    for (const name of requiredChecks) assert.ok(checkNames.includes(name), 'required check missing from evidence manifest: ' + name);
    const reviewedChecks = new Set(reviewer.checks_reviewed);
    for (const name of requiredChecks) assert.ok(reviewedChecks.has(name), 'required check missing from reviewer report: ' + name);
    assert.ok(manifest.checks.every(x => x.status === 'passed'), 'failed, skipped or blocked required check cannot pass orchestration');
    const ids = manifest.artifacts.map(a => a.artifact_id);
    assert.equal(new Set(ids).size, ids.length, 'duplicate artifact IDs');
    for (const check of manifest.checks) {
      assert.equal(new Set(check.evidence_artifact_ids).size, check.evidence_artifact_ids.length, 'duplicate evidence refs');
      for (const id of check.evidence_artifact_ids) assert.equal(ids.filter(x => x === id).length, 1, 'evidence ref must resolve exactly once: ' + id);
    }
    return true;
  }
  validateSet(fixtures);
  record('XDOC-POSITIVE-CONSISTENT-BINDINGS', true, 'task/policy/evidence/reviewer IDs, revisions, paths, identities and artifact references align');
  const mutations = [
    ['XDOC-NEG-TASK-ID-MISMATCH', set => { set['policy-decision'].task_id = 'ils-aes-mismatch-00001'; }],
    ['XDOC-NEG-UNAUTHORIZED-POLICY-PATH', set => { set['policy-decision'].constraints.allowed_paths = ['supabase']; }],
    ['XDOC-NEG-MISSING-EVIDENCE-REFERENCE', set => { set['evidence-manifest'].checks[0].evidence_artifact_ids = ['missing-artifact']; }],
    ['XDOC-NEG-REVIEWER-IDENTITY-COLLISION', set => { set['reviewer-report'].implementer_identity_ref = set['reviewer-report'].reviewer_identity_ref; }],
    ['XDOC-NEG-REVIEWED-REVISION-MISMATCH', set => { set['reviewer-report'].reviewed_revision = '0'.repeat(40); }],
    ['XDOC-NEG-DUPLICATE-ARTIFACT-ID', set => { set['evidence-manifest'].artifacts.push(clone(set['evidence-manifest'].artifacts[0])); }],
    ['XDOC-NEG-DUPLICATE-CHECK-NAME', set => { set['evidence-manifest'].checks[1].name = set['evidence-manifest'].checks[0].name; }],
    ['XDOC-NEG-MISSING-REQUIRED-CHECK', set => { set['evidence-manifest'].checks = set['evidence-manifest'].checks.slice(0, 1); }],
    ['XDOC-NEG-FAILED-REQUIRED-CHECK', set => { set['evidence-manifest'].checks[0].status = 'failed'; }],
    ['XDOC-NEG-BLOCKED-REQUIRED-CHECK', set => { set['evidence-manifest'].checks[0].status = 'blocked'; }],
    ['XDOC-NEG-SKIPPED-REQUIRED-CHECK', set => { set['evidence-manifest'].checks[0].status = 'skipped'; }],
    ['XDOC-NEG-UNAUTHORIZED-POLICY-OPERATION', set => { set['policy-decision'].authorized_operations = ['create_file']; }]
  ];
  for (const [id, mutate] of mutations) {
    const set = Object.fromEntries(names.map(n => [n, clone(fixtures[n])]));
    mutate(set);
    let rejected = false;
    try { validateSet(set); } catch (_) { rejected = true; }
    record(id, rejected, rejected ? 'rejected by deterministic cross-document integrity checks' : 'unexpectedly accepted');
  }
}
function formatSelfTests() {
  const ajv = makeAjv();
  const dateTime = ajv.compile({ $schema: DIALECT, type: 'string', format: 'date-time' });
  assertValid(dateTime, '2026-12-22T12:00:00Z', 'FORMAT-POSITIVE-RFC3339');
  assertInvalid(dateTime, '2026-02-30T25:61:00Z', 'FORMAT-NEGATIVE-INVALID-DATE');
  const wrongDialects = [
    ['DIALECT-NEG-DRAFT7-REJECTED', 'http://json-schema.org/draft-07/schema#'],
    ['DIALECT-NEG-DRAFT2019-09-REJECTED', 'https://json-schema.org/draft/2019-09/schema']
  ];
  for (const [id, dialect] of wrongDialects) {
    let rejected = false;
    try { ajv.compile({ $schema: dialect, type: 'string' }); } catch (_) { rejected = true; }
    record(id, rejected, rejected ? 'non-2020-12 dialect rejected by Draft 2020-12 validator' : 'wrong dialect accepted');
  }
  const remoteRefs = [
    ['REMOTE-REF-NEG-HTTPS-FAIL-CLOSED', 'https://example.invalid/ils-aes/remote-schema.json'],
    ['REMOTE-REF-NEG-HTTP-FAIL-CLOSED', 'http://example.invalid/ils-aes/remote-schema.json']
  ];
  for (const [id, ref] of remoteRefs) {
    let rejected = false;
    try { ajv.compile({ $schema: DIALECT, $ref: ref }); } catch (_) { rejected = true; }
    record(id, rejected, rejected ? 'unregistered remote reference rejected synchronously; no loader configured' : 'remote reference unexpectedly resolved');
  }
}
function installNetworkTripwires() {
  const modules = ['node:http', 'node:https', 'node:net', 'node:tls', 'node:dns'];
  for (const name of modules) {
    const mod = require(name);
    for (const key of ['request', 'get', 'connect', 'createConnection', 'lookup', 'resolve', 'resolve4', 'resolve6']) {
      if (typeof mod[key] !== 'function') continue;
      const original = mod[key];
      const blocked = function blockedNetworkAttempt() {
        evidence.networkAttempts += 1;
        throw new Error('Network access prohibited in AES schema validator');
      };
      try {
        mod[key] = blocked;
      } catch (error) {
        throw new Error('Unable to install network tripwire for ' + name + '.' + key + ': ' + error.message);
      }
      if (mod[key] !== blocked || mod[key] === original) {
        throw new Error('Unable to verify network tripwire for ' + name + '.' + key);
      }
    }
  }
  if (typeof globalThis.fetch !== 'function') {
    throw new Error('Expected Node.js fetch API is unavailable; network tripwire cannot be verified');
  }
  const blockedFetch = async function blockedFetchAttempt() {
    evidence.networkAttempts += 1;
    throw new Error('Network access prohibited in AES schema validator');
  };
  try {
    globalThis.fetch = blockedFetch;
  } catch (error) {
    throw new Error('Unable to install fetch network tripwire: ' + error.message);
  }
  if (globalThis.fetch !== blockedFetch) {
    throw new Error('Unable to verify fetch network tripwire');
  }
}
function main() {
  record('CANDIDATE-SHA-BOUND', /^[0-9a-f]{40}$/.test(evidence.candidateSha || ''), 'candidate SHA=' + evidence.candidateSha);
  installNetworkTripwires();
  const { validators, schemas } = compileAll();
  const fixtures = {};
  for (const name of SCHEMA_NAMES) {
    const file = fixturePath(name);
    const bytes = fs.readFileSync(file);
    fixtures[name] = JSON.parse(bytes.toString('utf8'));
    evidence.fixtures[name] = { path: path.relative(process.cwd(), file), sha256: sha256(bytes) };
    assertValid(validators[name], fixtures[name], 'POSITIVE-' + name.toUpperCase());
  }
  negativeCases(validators, fixtures, schemas);
  formatSelfTests();
  crossDocumentChecks(fixtures);
  record('NETWORK-TRIPWIRES-NO-ATTEMPTS', evidence.networkAttempts === 0, 'intercepted network API attempt count=' + evidence.networkAttempts);
  evidence.status = 'PASS';
}
try {
  main();
} catch (error) {
  evidence.status = 'FAIL';
  evidence.error = error.stack || String(error);
} finally {
  evidence.completedAt = new Date().toISOString();
  const out = process.env.EVIDENCE_OUT;
  const serialized = JSON.stringify(evidence, null, 2) + '\n';
  if (out) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, serialized, { mode: 0o644 });
  }
  process.stdout.write(serialized);
}
if (evidence.status !== 'PASS') process.exitCode = 1;
