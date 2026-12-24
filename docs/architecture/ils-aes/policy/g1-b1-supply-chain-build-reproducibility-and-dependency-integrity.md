# G1-B1 Supply-Chain Security, Build Reproducibility and Dependency Integrity

Status: DESIGN / BASELINE REVIEW ONLY — NO DEPENDENCY UPDATE OR BUILD INFRASTRUCTURE CHANGE

Related:
- g1-b1-security-evidence-provenance-and-independent-review-chain.md
- g1-b1-independent-verification-oracle-conformance-and-differential-fuzzing.md
- g1-b1-canonical-attestation-schema-and-cryptographic-verification.md

## 1. Objective

Establish confidence that the source, tools, dependencies, workflow and build artifact used for G1-B1 security verification are identified, integrity-checked, reproducible within declared limits and not silently substituted.

This document distinguishes:
- dependency resolution integrity;
- source and workflow integrity;
- build environment identity;
- artifact reproducibility;
- build provenance;
- vulnerability and malicious-package assessment.

A lockfile integrity hash is useful but does not prove a dependency is benign. A pinned action SHA does not prove the action's source or publisher is uncompromised. A repeatable build does not prove the source is secure.

## 2. Observed repository baseline (read-only)

At the reviewed PR head, the existing offline schema-validation workflow has these characteristics:

- Workflow: `.github/workflows/ils-aes-draft2020-schema-validation.yml`.
- Checkout action is pinned to a full commit SHA.
- Setup Node action is pinned to a full commit SHA.
- Node runtime is configured as `20.20.2`.
- npm install uses `npm ci` against `docs/architecture/ils-aes/validator/package-lock.json`, with `--ignore-scripts --no-audit --no-fund`.
- Workflow verifies installed Ajv `8.20.0` and ajv-formats `3.0.1`.
- Test execution is run in a network-disabled namespace after dependency acquisition.
- Workflow requests read-only contents permission and disables checkout credential persistence.
- Validator package manifest pins direct devDependencies exactly: Ajv `8.20.0`, ajv-formats `3.0.1`.
- Lockfile v3 records resolved versions and integrity digests for the dependency graph.

These are positive baseline controls for this isolated synthetic validator. They do not establish a fully reproducible or independently attested build environment. The runner image `ubuntu-24.04` is a mutable hosted image label; npm/toolchain subversions and all host-level inputs are not independently pinned in the current workflow. The workflow does not currently produce a complete SBOM, signed build provenance, reproducible-build comparison or dependency vulnerability disposition as part of the described job.

The repository root has no package manifest/lockfile at the inspected branch root; the relevant package is isolated under the validator directory. Do not infer that this small validator dependency graph represents the dependencies of the wider ILS application or production runtime.

## 3. Threat model

Threats include:
- malicious or compromised upstream package release;
- package name confusion, dependency substitution or registry compromise;
- lockfile tampering or integrity field removal;
- install lifecycle script execution;
- transitive dependency drift;
- compromised build action or mutable action tag;
- compromised builder/hosted runner;
- mutable base image or toolchain drift;
- environment-dependent generated output;
- artifact replacement between test and release;
- dependency confusion from private/public registry precedence;
- unreviewed dependency update bundled with unrelated code;
- vulnerable or abandoned dependency;
- compromised maintainer account or release signing identity.

## 4. Dependency graph integrity

For every security-relevant package:
- use exact direct dependency versions;
- commit the lockfile and require lockfile-only installation in CI;
- require integrity digests for every registry package;
- reject missing, malformed or unexpected resolved URLs;
- prevent unreviewed registry host changes;
- inventory all transitive packages and dependency paths;
- detect duplicate versions and unexpected graph expansion;
- review license and maintenance status;
- record package name, version, source URL, integrity digest and parent dependency;
- separate runtime, build and test dependencies.

The package manager must fail if manifest and lockfile disagree. Do not use floating version ranges as the authoritative resolved build. Do not regenerate the lockfile as an incidental part of an unrelated change.

Integrity digests establish byte consistency with the lockfile, not publisher identity or package safety. Package provenance and publisher trust require separate assessment.

## 5. Install-time execution and network controls

The existing validator workflow uses `npm ci --ignore-scripts` before running tests with network namespace disabled. Preserve the separation between dependency acquisition and test execution.

Future controls:
- keep lifecycle scripts disabled by default for this validator;
- if a package requires scripts, document the exact package, script, reason and sandbox;
- do not execute package install scripts with repository write credentials or production secrets;
- restrict registry access to approved hosts during acquisition;
- verify integrity and provenance before use;
- run tests without network access unless a narrowly scoped, separately reviewed test explicitly requires it;
- make no test-time fallback to downloading unpinned dependencies;
- retain package acquisition logs without leaking registry credentials.

A network-disabled test namespace does not prove the earlier package-acquisition stage was safe. Treat the two stages as distinct trust boundaries.

## 6. Build environment and toolchain identity

A future reproducibility claim must identify:
- exact source commit and source tree digest;
- exact workflow file digest;
- runner image digest or a controlled immutable runner image identity;
- operating system and architecture;
- Node, npm and other tool versions;
- environment variables that affect output, excluding secrets;
- locale, timezone and relevant filesystem settings;
- dependency lockfile and resolved package digests;
- build command and configuration;
- generated artifact digest.

Where hosted runner image digests cannot be pinned, report the limitation and use a controlled runner or record the exact image release metadata. Do not describe a mutable `ubuntu-24.04` label as an immutable environment.

Pin actions to full commit SHAs and review the referenced source, release history and permissions. Action SHA pinning reduces tag-movement risk but does not eliminate compromised upstream code or runner compromise.

## 7. Reproducible-build requirements

Define the target reproducibility level:
- byte-for-byte reproducibility for deterministic artifacts where practical;
- otherwise, documented semantic equivalence with a canonical comparison procedure.

For a reproducibility test:
1. Build the same source revision in two independently provisioned clean environments.
2. Use the same pinned dependency graph and declared toolchain.
3. Prevent network access during build after controlled dependency acquisition.
4. Compare artifact digests or a defined canonical output.
5. Investigate timestamps, random IDs, filesystem ordering, locale, paths and toolchain variation.
6. Preserve both build logs, environment identities and artifact digests.
7. Require independent review of any non-reproducible output.

A single build succeeding twice in the same mutable runner pool is not strong independent reproducibility evidence. Do not claim byte-for-byte reproducibility until independently reproduced.

## 8. SBOM and vulnerability management

Generate a machine-readable SBOM for the exact tested artifact and dependency graph using a reviewed format/toolchain. Bind the SBOM digest to the build evidence manifest.

The SBOM should identify:
- direct and transitive components;
- package versions and package URLs where available;
- dependency relationships;
- licenses;
- source and integrity references;
- component scope (test, build or runtime);
- known vulnerability identifiers and assessment status.

Vulnerability scanning is a triage input, not an automatic proof of safety. For each relevant finding record affected component, version, reachability/scope, severity source, exploitability context, remediation or accepted bounded exception, owner and review date. Do not suppress findings without documented rationale. A clean scanner result is not proof that a package has no malicious behavior or undisclosed vulnerability.

## 9. Supply-chain provenance and artifact binding

The future pipeline must bind:
- source tree and commit;
- workflow and action identities;
- builder identity and environment;
- dependency graph and SBOM;
- build command/configuration;
- output artifact digest;
- test execution and exact artifact tested;
- evidence bundle digest.

Build provenance and test provenance must be separate, authenticated statements. The test attestation must identify the exact artifact digest produced by the build attestation. A PR head SHA alone does not prove which artifact was tested.

Signing and verification authorities must be purpose-restricted, independently governed and revocable. No generic signing oracle. Provenance statements must not be accepted solely because they are present in the artifact being verified.

## 10. Dependency and toolchain change control

Any change to direct/transitive dependencies, lockfile, Node/npm version, runner image, workflow action, schema validator or build tool requires:
- a focused change with rationale;
- review of the dependency diff and graph impact;
- integrity/provenance verification;
- vulnerability and license assessment;
- regression and security test rerun;
- SBOM regeneration;
- new build/test evidence bound to exact revisions;
- independent approval for changes affecting trust or verification semantics.

Emergency security updates may use an expedited path only with explicit scope, documented risk and retrospective independent review. Never silently widen the dependency graph to resolve a build failure.

## 11. Failure matrix

| ID | Threat / failure | Required outcome |
|---|---|---|
| SCA-01 | Manifest and lockfile disagree | Fail build |
| SCA-02 | Missing or invalid package integrity | Fail acquisition |
| SCA-03 | Unexpected registry/source host | HOLD; review |
| SCA-04 | Lockfile changed without dependency review | Block merge |
| SCA-05 | Install lifecycle script executes unexpectedly | Fail and investigate |
| SCA-06 | Unpinned direct dependency | Fail policy |
| SCA-07 | Transitive dependency drift | Fail reproducibility gate |
| SCA-08 | Action referenced by mutable tag | Fail workflow policy |
| SCA-09 | Action SHA changed without review | HOLD |
| SCA-10 | Mutable runner image presented as immutable | Reject reproducibility claim |
| SCA-11 | Build uses network after dependency acquisition | Fail isolated-build gate |
| SCA-12 | Build artifact differs across clean builders | HOLD and investigate |
| SCA-13 | Tested artifact digest differs from candidate | Reject evidence |
| SCA-14 | SBOM absent or not bound to artifact | HOLD |
| SCA-15 | High-risk dependency finding has no disposition | HOLD |
| SCA-16 | License/provenance unknown | HOLD for review |
| SCA-17 | Package publisher/source compromise suspected | Quarantine affected component/evidence |
| SCA-18 | Dependency confusion or namespace collision | Reject source resolution |
| SCA-19 | Toolchain version differs from declaration | Fail build |
| SCA-20 | Build output embeds uncontrolled time/randomness | HOLD reproducibility claim |
| SCA-21 | Provenance signer invalid/revoked | Reject provenance |
| SCA-22 | Build provenance does not bind source tree | Reject provenance |
| SCA-23 | Test provenance does not bind artifact digest | Reject test evidence |
| SCA-24 | Vulnerability scanner clean but provenance absent | Not a pass |

## 12. Closure evidence

G1-B1 supply-chain controls require:
1. Complete dependency inventory for the actual G1-B1 implementation scope.
2. Exact manifests/lockfiles and verified integrity for all dependencies.
3. Reviewed action pins and workflow permissions.
4. Identified builder/toolchain/image inputs with limitations recorded.
5. Clean isolated build and test execution.
6. SBOM bound to exact artifact digest.
7. Vulnerability/license/provenance disposition for relevant components.
8. Independent reproducibility test or explicitly bounded reproducibility claim.
9. Authenticated build and test provenance with exact artifact binding.
10. Independent review of dependency and toolchain changes.

The current validator baseline is useful but does not close these gates. It must not be generalized to the wider ILS platform.

## 13. Explicit non-actions and disposition

No dependency was upgraded or added. No lockfile, workflow, runner, action pin, package registry, SBOM generator, signing service, credential, build infrastructure or runtime was changed. No TEST/Production resource or existing ILS working chain is touched.

G1-B1 remains **OPEN / HOLD**. This document records a read-only baseline and future acceptance design, not a completed supply-chain audit or reproducible-build proof.
