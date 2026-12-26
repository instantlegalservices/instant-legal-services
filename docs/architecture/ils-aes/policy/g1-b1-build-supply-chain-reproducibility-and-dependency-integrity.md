# G1-B1 Build Supply Chain, Reproducibility and Dependency Integrity

Status: DESIGN ONLY — NO BUILD PIPELINE, SIGNER, SBOM SERVICE OR DEPENDENCY POLICY ENFORCEMENT ADDED

Repository observations at the time of this design:
- The isolated schema validator has a nested package manifest at `docs/architecture/ils-aes/validator/package.json`.
- Its lockfile is `docs/architecture/ils-aes/validator/package-lock.json`, lockfileVersion 3, with exact direct versions and integrity digests for listed registry tarballs.
- The current draft validation workflow pins checkout/setup-node/upload-artifact actions by commit SHA, selects Node 20.20.2, and runs `npm ci --ignore-scripts` for the validator.
- These are useful controls but do not by themselves prove a reproducible build, package publisher provenance, complete dependency inventory, artifact provenance, or runtime equivalence.
- This document does not infer that any production/runtime dependency graph is covered by the isolated validator lockfile.

Related:
- g1-b1-security-evidence-provenance-and-independent-review-chain.md
- g1-b1-independent-verification-oracle-conformance-and-differential-fuzzing.md
- g1-b1-canonical-attestation-schema-and-cryptographic-verification.md

## 1. Objective

Ensure that a security-tested artifact is built from the exact reviewed source and approved dependency graph, with controlled toolchains, traceable inputs, reproducible outputs where feasible, and independently verifiable provenance.

Prevent dependency substitution, lockfile drift, mutable action references, compromised build tooling, hidden network inputs, unreviewed transitive dependencies, artifact mismatch, and false claims that a passing test artifact is the artifact later deployed.

A reproducible build is evidence of consistency, not proof that source code or dependencies are benign. Dependency integrity and source review remain mandatory.

## 2. Scope and non-assumptions

The current validator package is a scoped development/test package. Its lockfile does not represent the entire ILS application or production dependency graph. Do not extrapolate its dependency controls to other workspaces, edge functions, frontend bundles, mobile artifacts or deployed services.

Before any broader implementation, inventory each independently built deliverable and identify its authoritative manifest, lockfile, build system, runtime and release path. Do not create a second build chain or alter existing working chains as part of this design.

## 3. Source-to-artifact chain

For every candidate artifact, bind these stages with content-addressed evidence:

1. Reviewed source commit and complete source tree digest.
2. Submodule and generated-source references, if present.
3. Build/workflow definition and action references.
4. Toolchain identities and exact versions.
5. Manifest and lockfile digests.
6. Fully resolved dependency graph, including transitive packages.
7. Downloaded package bytes and verified integrity values.
8. Build configuration, environment and declared non-secret inputs.
9. Produced artifact digest and media/type.
10. Test execution against that exact artifact digest.
11. SBOM and provenance statement.
12. Independent review and release disposition.

A branch, tag, package version string, registry URL or artifact filename is not a content identity.

## 4. Dependency inventory and lockfile integrity

For each deliverable:
- identify every package manifest and lockfile that contributes to the artifact;
- reject missing, stale or out-of-sync lockfiles;
- install from the lockfile in CI using the package manager's clean-install mode;
- verify the resolved graph and package integrity metadata;
- record direct and transitive dependency names, versions, sources, licenses and digests;
- detect duplicate packages and unexpected registry/git/file dependencies;
- prohibit floating git refs, mutable tarball URLs and unpinned dependencies in release paths;
- review new, removed, upgraded and transitive dependency changes;
- preserve the lockfile as reviewed source, not generated silently during release.

For npm, `npm ci` is preferable to an install that can rewrite the lockfile. `--ignore-scripts` reduces install-time code execution but is not a complete supply-chain boundary: packages can still affect build/test execution when imported, and native/prebuilt artifacts require separate scrutiny.

Integrity hashes establish that downloaded bytes match the lockfile's expected bytes. They do not prove who published those bytes, whether the package source is trustworthy, or whether the lockfile itself was reviewed correctly.

## 5. Package origin and publisher provenance

For each dependency source, define acceptable origin and evidence:
- registry packages: registry identity, immutable tarball digest, package metadata and publisher/provenance evidence when available;
- git dependencies: immutable commit SHA, repository identity and reviewed source snapshot;
- vendored dependencies: source origin, local patch set, license and digest;
- generated or downloaded binaries: origin, version, digest, build provenance and approval.

Do not trust package name/version alone. Reject unexpected registry changes, redirects to unapproved origins, package takeover indicators, name-confusion/typosquatting and unreviewed maintainer/publisher changes.

Publisher provenance is supplemental evidence. It does not replace independent source review, vulnerability analysis or reproducible artifact checks.

## 6. Build environment and toolchain controls

Pin or record:
- operating system/runner image identity and image digest where supported;
- compiler/interpreter/runtime exact version;
- package manager exact version;
- build tools, plugins and action revisions;
- locale, timezone, architecture and relevant environment settings;
- build flags and configuration;
- generated input data and schemas;
- dependency cache provenance.

GitHub-hosted labels such as `ubuntu-24.04` identify a moving image family, not an immutable image digest. Where the platform does not expose a stable image digest, record the available image/toolchain inventory and explicitly mark the reproducibility limitation.

Actions should be pinned to full commit SHAs and reviewed for owner, repository, permissions, release history and transitive action usage. A pinned action SHA fixes the referenced action revision; it does not prove the action is safe or that its runtime dependencies are immutable.

Avoid privileged build steps, unnecessary write permissions, persisted checkout credentials and secret exposure. Build jobs should receive only read access required for source and dependency acquisition.

## 7. Network and hermeticity

Classify each build stage:
- dependency acquisition stage: network allowed only to explicitly approved sources;
- build/test stage: network disabled where feasible;
- artifact publication stage: separate, narrowly scoped authority.

The current validator workflow already disables network for its test/schema execution stage after dependency acquisition. This is a useful isolation property for that stage only; it does not make dependency acquisition hermetic or prove the runner is uncompromised.

For future reproducibility, capture exact downloaded dependency bytes and verify lockfile integrity before offline build/test. Do not allow tests to fetch schemas, code, models, scripts or fixtures dynamically. Any unavoidable network input must be declared, pinned, digested and included in provenance.

## 8. Reproducible build acceptance

A future reproducible build process should:
1. check out the exact immutable source revision;
2. use the same declared toolchain and dependency graph;
3. build in two independently provisioned clean environments;
4. compare artifact digests or a documented normalized output where nondeterministic metadata is unavoidable;
5. explain every source of nondeterminism;
6. prove both builds used identical declared inputs;
7. preserve both build logs and provenance records.

Do not normalize away security-relevant differences. Timestamps, file ordering, generated IDs, archive metadata and embedded paths must be considered explicitly.

If byte-for-byte reproducibility is not feasible, use a documented equivalence strategy with independent reviewer approval. Do not label a merely repeatable build as bit-reproducible.

## 9. SBOM and vulnerability evidence

Generate a machine-readable SBOM for each deliverable from the resolved build graph, not just the top-level manifest. Select an approved format and version through architecture review.

The SBOM should identify:
- component name and version;
- package URL or equivalent stable identifier;
- supplier/origin where known;
- dependency relationships;
- license information;
- cryptographic digest;
- source reference and build scope.

Vulnerability analysis must record database/source, scan timestamp, tool/version, policy threshold, findings and disposition. A clean scan is time-bounded and does not prove absence of vulnerabilities.

Define policy for:
- critical/high vulnerabilities;
- known exploited vulnerabilities;
- malicious package advisories;
- abandoned/unmaintained dependencies;
- license incompatibility;
- unavailable vulnerability intelligence;
- false-positive exceptions and expiry.

Exceptions must be scoped, justified, time-limited, independently approved and linked to the exact artifact/dependency digest. No silent waiver.

## 10. Build provenance and artifact binding

The build provenance statement must bind:
- source tree and commit;
- builder identity and workflow definition;
- toolchain and dependency graph digests;
- build parameters and declared environment;
- output artifact digest;
- SBOM digest;
- build start/end and run identity;
- network/input policy;
- test evidence that later references this exact output.

The test system must verify the candidate artifact digest before execution and record it in results. A passing test on source code or a different build is not evidence that the proposed release artifact passed.

Any rebuild, repackage, minification, signing, bundling or post-processing that changes artifact bytes creates a new artifact identity and requires provenance/test binding for that output.

## 11. Cache, artifact and release isolation

Caches are performance aids, not trust anchors. Cache keys must include relevant lockfile, toolchain and build inputs. Untrusted pull-request jobs must not be able to poison caches consumed by privileged release jobs.

Never accept an artifact solely because it came from a named workflow or expected artifact name. Verify its digest and provenance against the exact source/run. Separate untrusted PR builds from privileged publication credentials.

A release job should consume only an approved, digest-pinned artifact and should not rebuild it silently with a different environment.

## 12. Threat and failure matrix

| ID | Threat / failure | Required outcome |
|---|---|---|
| SCM-01 | Lockfile absent or stale | HOLD |
| SCM-02 | Manifest and lockfile disagree | Reject build |
| SCM-03 | Dependency version is floating | Reject release input |
| SCM-04 | Transitive package absent from inventory | HOLD |
| SCM-05 | Tarball bytes fail integrity check | Reject |
| SCM-06 | Dependency redirects to unapproved origin | Reject |
| SCM-07 | Git dependency uses mutable branch/tag | Reject |
| SCM-08 | Package name/version substituted | Reject pending review |
| SCM-09 | Unexpected publisher/origin change | HOLD and investigate |
| SCM-10 | Install script executes unexpectedly | Fail build and investigate |
| SCM-11 | Build job has unnecessary write token | Reject workflow design |
| SCM-12 | Action uses mutable tag reference | Reject release workflow |
| SCM-13 | Pinned action revision has unreviewed unsafe behavior | HOLD |
| SCM-14 | Runner/toolchain differs from declared inputs | Reject provenance |
| SCM-15 | Network access during supposedly offline build | Fail build |
| SCM-16 | Cache poisoned by untrusted job | Reject cache; clean rebuild |
| SCM-17 | Two clean builds produce unexplained different bytes | HOLD |
| SCM-18 | SBOM omits transitive dependency | Reject evidence |
| SCM-19 | Vulnerability intelligence unavailable | HOLD or explicit policy-defined bounded decision |
| SCM-20 | Critical vulnerability has no approved disposition | Block release |
| SCM-21 | Test artifact digest differs from release artifact | Reject evidence |
| SCM-22 | Post-test repackaging changes artifact | New provenance and test required |
| SCM-23 | Artifact name matches but digest differs | Reject |
| SCM-24 | Build provenance signer is revoked | Revoke affected evidence |
| SCM-25 | Dependency cache bypasses lockfile verification | Reject build |
| SCM-26 | SBOM and artifact refer to different builds | Reject evidence |

## 13. Required verification evidence

For each deliverable, a future implementation must produce:
1. Complete manifest/lockfile inventory and exact digests.
2. Resolved direct/transitive dependency graph and package integrity verification.
3. Origin and publisher evidence for dependencies where supported.
4. Pinned action and toolchain inventory.
5. Build environment and network policy record.
6. Two independent clean-build results and reproducibility comparison.
7. Artifact digest and signed/authenticated build provenance.
8. SBOM bound to exact artifact.
9. Vulnerability/license scan reports and reviewed dispositions.
10. Test result binding to the exact final artifact digest.
11. Cache isolation and artifact substitution tests.
12. Independent reviewer reproduction.

No single scan, SBOM, lockfile or build signature closes the supply-chain gate.

## 14. G1-B1 closure criteria

Supply-chain assurance cannot close until:
- all deliverables and their build chains are inventoried;
- every dependency graph is locked, reviewed and content-addressed;
- package origins and integrity are verified;
- toolchain/action inputs are pinned or limitations explicitly bounded;
- clean builds are independently reproduced or an approved equivalence strategy is demonstrated;
- SBOM and vulnerability evidence bind to the exact candidate artifact;
- build provenance is independently verified;
- tests run against the exact artifact proposed for release;
- cache, network and artifact substitution attacks are tested;
- no unresolved critical supply-chain finding remains.

The current nested validator lockfile alone is not sufficient to satisfy application-wide or runtime supply-chain assurance.

## 15. Explicit non-actions and disposition

No dependency was upgraded or removed. No lockfile, package manifest, build workflow, runner, registry, cache, SBOM generator, scanner, signer, credential, artifact store or deployment was changed. No TEST/Production resource or existing ILS working chain was changed.

G1-B1 remains **OPEN / HOLD**. This document is a supply-chain design and repository observation, not proof of reproducible or trusted builds.
