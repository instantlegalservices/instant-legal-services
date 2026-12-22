# ILS-AES Draft 2020-12 Validator Selection and Offline Execution Contract

Status: IMPLEMENTED IN ISOLATED CANDIDATE — CI EXECUTION AND INDEPENDENT REVIEW PENDING
Related PR: #472
Scope: four synthetic ILS-AES JSON contract schemas and fixtures
Decision authority: explicit human approval received for the isolated test-only dependency, lockfile, validator harness and dedicated CI workflow. Approval does not authorize merging, deployment, runtime activation or Production access.

## 1. Current inventory and decision

A read-only recursive branch-tree inventory found no standard dependency manifest or lockfile among the expected Node, Python, Rust, Go or PHP manifest names. The tree search also found no existing ILS-AES JSON Schema validation workflow or validator script. A similarly named public-schema privilege workflow is unrelated and is not evidence of JSON Schema validation.

Therefore:
- no repository-approved Draft 2020-12 validator has been demonstrated;
- no validator version can currently be pinned from repository evidence;
- no package installation, lockfile edit or workflow change is authorized by this contract;
- G0 remains HOLD.

This is an inventory of the inspected branch tree, not a claim that no developer machine or CI image has any validator installed.

## 2. Schema and fixture inventory

Schemas:
- schemas/task-contract.schema.json
- schemas/policy-decision.schema.json
- schemas/evidence-manifest.schema.json
- schemas/reviewer-report.schema.json

Positive fixtures:
- fixtures/task-contract.synthetic.valid.json
- fixtures/policy-decision.synthetic.valid.json
- fixtures/evidence-manifest.synthetic.valid.json
- fixtures/reviewer-report.synthetic.valid.json

Each schema declares JSON Schema Draft 2020-12. Their current schema documents do not declare a `$ref` dependency. Their `$id` values are identifiers, not permission to retrieve schemas or content over HTTP. Validator configuration must disable all remote retrieval and use a locally bundled Draft 2020-12 meta-schema.

## 3. Candidate validator families — not yet approved

The approved implementation uses the JavaScript validator family because the repository's existing CI already uses Node.js 20. The Python alternative was not introduced.

### Option A — JavaScript validator
A validator release that explicitly supports Draft 2020-12, with its exact package version and integrity hash pinned. If date-time format assertion requires an additional formats package, that package must also be pinned and its behavior tested. The test must confirm the 2020-12 dialect is active, not silently run an older draft.

### Option B — Python validator
A validator release that explicitly supports Draft 2020-12, with its exact package version and integrity hash pinned. Format checking must be explicitly enabled through the validator's supported format checker and tested with valid and invalid date-time values. Default annotation-only format handling is insufficient.

These are candidates, not statements that either package is present, approved, installed or compatible with this repository. Do not select by popularity or convenience alone. Compare existing approved runtime, maintenance/security posture, offline packaging, deterministic behavior, Draft 2020-12 conformance, format assertion support and dependency impact.

Do not hand-write a partial JSON Schema validator. Do not use JSON parsing, regular-expression checks or schema-shape inspection as a substitute.

## 4. Required validator configuration

Before G0 execution, the selected validator configuration must:

1. Enforce Draft 2020-12 for all four schemas.
2. Validate each schema against the locally bundled Draft 2020-12 meta-schema.
3. Resolve references only from a local, explicitly registered schema registry; fail closed on unknown references.
4. Disable network access, remote retrieval, redirects and dynamic remote loading.
5. Enable date-time format assertions and prove them with invalid date/time vectors.
6. Reject unknown properties where schemas specify `additionalProperties: false`.
7. Use deterministic validation settings and stable normalized error codes.
8. Record validator name, exact version, package integrity hash, runtime version, configuration hash and source SHA.
9. Avoid executing custom code, extensions or format handlers that access filesystem/network.
10. Run with no credentials and synthetic fixture data only.

The implementation must fail closed if the network namespace cannot be created or if any test is skipped, failed or unverifiable. The machine-readable evidence binds its results to the exact candidate commit SHA supplied by the pull-request event. A passing local JSON parse is not a G0 pass.

## 5. Test execution sequence

1. Verify exact branch and source commit SHA.
2. Hash all four schema and fixture files before execution.
3. Validate each schema against the locally bundled Draft 2020-12 meta-schema.
4. Validate each positive fixture against its matching schema.
5. Run all schema-level negative cases from schema-validation-test-matrix.md.
6. Run cross-document integrity cases from cross-document-integrity-test-plan.md in a separate deterministic test harness; do not mislabel these as schema-only checks.
7. Run date-time format positive and negative vectors with assertions enabled.
8. Run an offline-denial probe proving that unknown/remote references cause a local fail-closed result and no network attempt.
9. Record exit status, normalized errors, test IDs, artifact hashes and environment details.
10. Independently review exact source, configuration and raw output.

A pass requires all expected positive cases to validate and all negative cases to fail for the expected reason. A failed, skipped, unexecuted or unverifiable case means HOLD.

## 6. Negative validator self-tests

The validator harness itself must demonstrate:
- valid RFC 3339 date-time accepted under the selected format implementation;
- malformed date-time rejected with format assertions enabled;
- unknown schema reference rejected without network access;
- remote HTTP/HTTPS reference not fetched;
- Draft 7-only or Draft 2019-09-only schema rejected as wrong dialect for this suite;
- unknown object properties rejected where additionalProperties is false;
- conditional Production policy violations rejected;
- ALLOW with zero authorized operations rejected;
- reviewer approval with critical/high or open finding rejected;
- missing required evidence artifact/check rejected;
- malformed SHA-256 rejected.

The harness must capture network-attempt count or equivalent sandbox denial evidence; a claim that the test ran offline is insufficient without environment evidence.

## 7. Fixture inspection observations

The four current fixtures were fetched and JSON-parsed. This proves syntax only, not schema validity.

The policy-decision fixture originally contained a trailing slash in `constraints.allowed_paths`, inconsistent with the strict path grammar in path-canonicalization-security-contract.md. It was corrected to the canonical directory path without a trailing slash. This correction is a fixture alignment only; it does not prove runtime canonicalization.

The evidence fixture's SHA-256 value is synthetic placeholder data. A future schema validator can check its shape, but a separate evidence runtime test must compare the declared digest with actual artifact bytes. The fixture's redaction attestation is synthetic test data, not trusted production provenance.

The reviewer fixture's distinct identity-reference strings are synthetic values. They do not prove that real principals, sessions or credentials are independent.

## 8. G0 acceptance record

G0 may be marked PASSED only after all of the following are available for the same exact commit SHA:
- approved validator and exact version/integrity pin;
- locally bundled meta-schema and no-network proof;
- all four schemas validate as Draft 2020-12 schemas;
- all four positive fixtures validate;
- complete schema negative suite passes;
- format assertions are demonstrably enabled;
- cross-document test results are separately reported;
- raw logs and artifact hashes are retained;
- independent reviewer approves the evidence.

Until then:
- G0 schema validation: NOT PASSED;
- F-09 validator selection/execution: OPEN;
- F-05/F-06/F-07 runtime tests: NOT VERIFIED;
- G1/G2 implementation: NOT STARTED;
- autonomous AI execution: NOT ACTIVE.

## 9. Explicit non-actions

This document does not select or install a validator, add dependencies, edit lockfiles, create workflows, execute CI, provision a runner, access credentials, connect to network services, change Supabase, modify Production, merge PR #472 or alter existing ILS working chains.
