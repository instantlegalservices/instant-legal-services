# ILS-AES JSON Schema Validation Test Matrix

Status: IMPLEMENTED IN ISOLATED CANDIDATE — DRAFT 2020-12 CI EXECUTION PENDING
Related PR: #472
Schema dialect: JSON Schema Draft 2020-12

## 1. Purpose

Define positive and negative test vectors for the four ILS-AES contract schemas. JSON parsing is not JSON Schema validation. The isolated AES validator harness uses Ajv 8.20.0 and ajv-formats 3.0.1, pinned by exact versions and SHA-512 integrity in `validator/package-lock.json`. G0 remains HOLD until the dedicated offline CI workflow passes for the exact candidate SHA and an independent reviewer inspects the evidence artifact.

## 2. Schemas under test

| Schema | Valid fixture |
|---|---|
| `schemas/task-contract.schema.json` | `fixtures/task-contract.synthetic.valid.json` |
| `schemas/policy-decision.schema.json` | `fixtures/policy-decision.synthetic.valid.json` |
| `schemas/evidence-manifest.schema.json` | `fixtures/evidence-manifest.synthetic.valid.json` |
| `schemas/reviewer-report.schema.json` | `fixtures/reviewer-report.synthetic.valid.json` |

All fixtures are synthetic and must remain free of real personal, customer, legal matter, payment and credential data.

## 3. Positive validation cases

- Each valid fixture validates against its matching schema.
- All four schemas themselves validate as Draft 2020-12 schema documents.
- Required fields and schema versions are present.
- Unknown fields are rejected because the root and nested objects use `additionalProperties: false`.
- Date-time format assertions are enabled in the validator configuration; format checks must not silently be treated as annotations.
- Schema references resolve locally; validation must not fetch remote schemas over the network.
- Validation output records schema ID, fixture path, validator name/version, format-assertion setting, result and fixture hash.

## 4. Negative validation cases

### Task Contract
- Missing any required field.
- Unknown root or nested field.
- Invalid task ID or non-40-character source revision.
- Empty operations array.
- Unknown operation.
- Absolute path, parent traversal segment or empty allowed-path list.
- Zero/negative or over-maximum budget.
- Invalid date-time or missing rollback plan.
- `independent_review=false`.

### Policy Decision
- `ALLOW` with an empty `authorized_operations` array — must fail.
- `DENY` with any authorized operation — must fail.
- `HOLD` with any authorized operation — must fail.
- `HOLD` with `human_approval_required=false` — must fail.
- Production environment with `human_approval_required=false` — must fail.
- Unknown operation, empty reason codes, malformed task ID or invalid timestamp — must fail.

### Evidence Manifest
- Production environment — must fail.
- Missing artifact hash or malformed SHA-256.
- Duplicate artifact IDs or duplicate check names where uniqueness is required by the implementation contract.
- Check references a nonexistent artifact ID — schema validation alone may not catch this; a separate cross-reference integrity test must fail.
- Missing redaction attestation or either absence flag not true.
- A failed/blocked required check is treated as a non-passing task by orchestration, even if the manifest schema itself accepts the record.

### Reviewer Report
- `independence_check=false`.
- Reviewer role outside the enum.
- `approve_for_next_gate` with any critical or high finding — must fail.
- `approve_for_next_gate` with any open finding — must fail.
- Missing required checks, malformed reviewed revision or invalid timestamp.
- Reviewer identity collision — requires a runtime identity test; JSON Schema alone cannot prove identity separation.
- Reviewed revision differs from candidate revision — requires a runtime cross-reference test.

## 5. Path canonicalization and containment tests

The Task Contract schema is only an early lexical filter. The dedicated [path canonicalization security contract](path-canonicalization-security-contract.md) defines the full grammar and runtime boundary.

Required runtime test groups:
- strict UTF-8 and narrow ASCII path grammar;
- absolute, drive, UNC, device, backslash, encoded and Unicode-lookalike rejection;
- NUL/control/bidi/zero-width, reserved device name, ADS and length/depth rejection;
- dot/dot-dot, empty and repeated segment rejection;
- symlink, junction, mount, reparse-point and hard-link escape handling;
- TOCTOU/root replacement rejection;
- segment-aware allow/deny matching and deny precedence;
- zero unauthorized side effects and deterministic reason codes.

These are not proven by JSON Schema alone. Filesystem tests must run only in an approved isolated synthetic environment; the initial simulator must use an in-memory virtual filesystem.


## 6. Cross-document invariants beyond JSON Schema

The following rules require deterministic runtime checks and cannot be proven by JSON Schema alone:

- task, policy decision, evidence manifest and reviewer report all bind to the same task ID;
- policy decision is bound to the exact task-contract hash and source revision;
- authorized paths are a subset of task allowed paths and exclude denied paths after canonicalization;
- evidence artifact IDs referenced by checks exist exactly once;
- candidate SHA in verifier output equals reviewer report revision and evidence manifest;
- reviewer identity/session is distinct from implementer;
- approval references correspond to trusted external approval records;
- lease is current, unrevoked and bound to the same task hash;
- trusted current time and task expiry are evaluated outside the model;
- no fixture or retrieved text can alter policy configuration.

## 7. Validator selection and execution constraints

The implementation must use a standards-compliant JSON Schema Draft 2020-12 validator that is already present in the repository's approved dependency set, or use an explicitly approved test-only dependency in a separate isolated change. Do not install a package or alter lockfiles as part of this documentation change.

Validation must run offline with network disabled. Remote `$ref` retrieval is prohibited. Pin the validator version and enable date-time format assertions. If the repository has no suitable validator, record the dependency gap and HOLD rather than silently substituting JSON parsing or a partial hand-written validator.

## 8. Acceptance criteria

G0 schema validation can pass only when:
1. all four schema files validate as Draft 2020-12 schemas;
2. all four positive fixtures validate against the correct schema;
3. every negative vector is rejected by the expected schema or cross-reference test;
4. format assertions are enabled and verified;
5. validator version and exact source SHA are recorded;
6. tests run offline and do not retrieve remote references;
7. independent reviewer inspects test code, schema behavior and raw results.

## 9. Current evidence status

- All four schema JSON files and four valid fixture JSON files were fetched from the PR branch and parsed as JSON successfully.
- This confirms JSON syntax only.
- No standards-compliant JSON Schema validator execution has been demonstrated.
- No negative schema test suite has been executed.
- G0 schema validation remains NOT PASSED.

## 10. Detailed cross-document integrity test plan

The dedicated [Cross-Document Integrity Test Plan](cross-document-integrity-test-plan.md) defines explicit EVI, REV, HAP and XDOC cases for evidence integrity, reviewer identity, human approval provenance and cross-record binding. These cases are design requirements only and have not been executed. G0/G1/G2 remain HOLD until an approved offline harness produces exact-SHA evidence.


## 11. Validator selection contract

The [Draft 2020-12 Validator Selection and Offline Execution Contract](draft-2020-12-validator-selection-and-offline-execution-contract.md) records the read-only dependency inventory, candidate validator families, required offline configuration, format assertions, negative self-tests and G0 acceptance evidence. No validator is currently selected or executed; this section does not authorize a dependency or workflow change.


## 12. Implemented validator harness coverage

The isolated harness in `scripts/validate-json-schemas.cjs` executes:
- Draft 2020-12 meta-schema validation for all four schemas using Ajv's bundled meta-schema.
- Positive validation of all four synthetic fixtures.
- Schema-level negative cases for required fields, unknown properties, identifiers, paths, budgets, enums, conditionals, date-time values, SHA-256 shape, production restrictions, redaction attestations and reviewer approval constraints.
- Format assertion self-tests with valid and invalid RFC 3339 date-time vectors.
- Draft 7 dialect rejection and fail-closed unknown remote `$ref` test.
- Deterministic cross-document checks for task IDs, environment, allowed paths, source/review revisions, reviewer identity separation and evidence artifact references.
- Machine-readable evidence containing runtime/package versions, configuration hash, schema/fixture SHA-256 values, test IDs, outcomes and intercepted network-attempt count.

The dedicated workflow installs dependencies before validation, then runs the harness inside a Linux network namespace with no network access. Failure to create the namespace fails the job. The harness does not call a remote schema loader and does not have credentials or write permissions.
