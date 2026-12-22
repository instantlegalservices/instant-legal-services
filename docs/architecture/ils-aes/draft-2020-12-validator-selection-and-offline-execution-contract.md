# ILS-AES Draft 2020-12 Validator Selection and Offline Execution Contract

Status: IMPLEMENTED — EXACT-SHA CI PASSED; INDEPENDENT REVIEW PENDING
Related PR: #472
Scope: four synthetic ILS-AES JSON contract schemas and fixtures
Decision authority: explicit human approval received for the isolated test-only dependency, lockfile, validator harness and dedicated CI workflow. Approval does not authorize merging, deployment, runtime activation or Production access.

## 1. Current inventory and decision

A read-only recursive branch-tree inventory found no standard dependency manifest or lockfile among the expected Node, Python, Rust, Go or PHP manifest names. The tree search also found no existing ILS-AES JSON Schema validation workflow or validator script. A similarly named public-schema privilege workflow is unrelated and is not evidence of JSON Schema validation.

Implementation decision and verified CI evidence:
- Ajv 8.20.0 using `ajv/dist/2020`, with `ajv-formats` 3.0.1 in `mode: full` and `validateFormats: true`.
- Direct and transitive packages are exact-version and SHA-512 integrity-pinned in the dedicated AES-only `validator/package-lock.json`.
- Dependencies are isolated under `docs/architecture/ils-aes/validator/`; the root application dependency graph is unchanged.
- The dedicated workflow runs with read-only repository permissions, installs with `npm ci --ignore-scripts`, and runs validation inside a Linux network namespace.
- The dedicated workflow emits an evidence artifact for each tested candidate SHA; that artifact is the authoritative exact-SHA record.
- Successful exact-SHA runs have reported 79 passing positive, negative, format, dialect, remote-reference, cross-document and network-isolation checks. The current PR check must remain green for its latest head, and independent review remains pending, so G0 remains HOLD.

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

## 3. Selected isolated validator

The approved implementation uses Node.js 20.x because the existing repository CI already uses Node 20.

- `ajv` 8.20.0 (MIT), exact package version and SHA-512 integrity pinned.
- `ajv-formats` 3.0.1 (MIT), exact package version and SHA-512 integrity pinned.
- All transitive dependencies are pinned by exact version and SHA-512 integrity in `validator/package-lock.json`.
- Installation is limited to the AES validator directory and uses `npm ci --ignore-scripts`; package lifecycle scripts are not executed.
- No root package manifest, application runtime dependency or production build dependency is added.

The harness imports Ajv's Draft 2020-12 implementation, validates each schema against its bundled Draft 2020-12 meta-schema, enables full date-time format assertions, and does not configure a remote schema loader. Unknown references fail closed.

Do not hand-write a partial JSON Schema validator. JSON parsing, regular-expression checks or schema-shape inspection are not substitutes for standards-compliant schema validation.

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

The four current fixtures were JSON-parsed and successfully validated against their corresponding Draft 2020-12 schemas in the successful exact-SHA CI run. The fixture data remains synthetic.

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

Current gate status:
- G0 schema validation: CI checks PASSED on exact candidate revisions; verify the latest PR head's matching workflow run and evidence artifact. Final G0 acceptance remains HOLD pending independent reviewer approval and review of retained raw evidence.
- F-09 validator selection and execution: IMPLEMENTED and exact-SHA CI PASSED.
- F-05/F-06/F-07 runtime tests: NOT VERIFIED by this schema-only harness.
- G1/G2 implementation: NOT STARTED.
- autonomous AI execution: NOT ACTIVE.

## 9. Explicit non-actions

This validator implementation does not activate an autonomous agent, access credentials, connect to Supabase, modify Production, merge PR #472 or alter existing ILS application/runtime dependencies. The validator workflow is read-only and uses synthetic fixtures only.


## 10. Revalidation after workflow hardening

The workflow's GitHub Actions references were subsequently changed from mutable major-version tags to exact commit-SHA pins in candidate commit `cc6dff9c75d3b93318fa0c486a54da5a87a0517b`. The previously recorded successful run predates that workflow-only change and therefore does not verify the pinned workflow revision. The candidate remains HOLD until the dedicated workflow completes successfully against a head that includes the pin change and its machine-readable evidence is retained. This distinction prevents an earlier green run from being represented as verification of later CI configuration.


## 11. Exact-SHA verification after immutable action pinning

The immutable-SHA-pinned workflow completed successfully on candidate commit `7fe310d63dbbfdc4be3058c4bfa3cbc2d6f03352`.

- Workflow run: [51142370024](https://github.com/instantlegalservices/instant-legal-services/actions/runs/51142370024)
- Result: SUCCESS; all workflow steps completed.
- Machine-readable evidence artifact ID: `17580349922`
- Artifact name: `ils-aes-draft2020-schema-validation-evidence`
- Downloaded artifact ZIP SHA-256: `274b43532c7be46332cee59a64b1853b78579daf17cbeacc715730489e1a753b`
- Evidence status: `PASS`; 79 tests passed, 0 failed; network API attempts: 0.
- Runtime: Node.js `v20.20.2`; Ajv `8.20.0`; ajv-formats `3.0.1`.
- Evidence records hashes for all four schemas, all four synthetic fixtures, and the validator configuration.

This closes the previously documented CI revalidation gap for the immutable action pin change. It does not close independent review, G0 human acceptance, or any runtime security gate. The artifact and evidence JSON must be reviewed independently before G0 can be accepted.
