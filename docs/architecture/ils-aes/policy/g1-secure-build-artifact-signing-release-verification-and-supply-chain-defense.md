# G1 Secure Build, Artifact Signing, Release Verification and Supply-Chain Defense

Status: DESIGN ONLY — NO BUILD PIPELINE, SIGNING AUTHORITY, RELEASE GATE OR RUNTIME TRUST ROOT PROVISIONED

## 1. Purpose and scope

Specify how future ILS-AES source, dependencies, build processes, artifacts and releases can be protected against malicious modification, dependency compromise, build-system compromise, unauthorized publication and deployment of unverified artifacts.

This document extends the existing supply-chain baseline, evidence-provenance chain and policy-governance designs. It is not a claim that the current ILS repository, website, workflows or production deployment have passed a comprehensive supply-chain audit. No workflow, dependency, lockfile, credential, signing key, release configuration or deployment was changed.

## 2. Security invariants

1. Only reviewed source from an authorized protected branch and approved commit may enter a trusted release build.
2. Build inputs are explicit, versioned, pinned and auditable.
3. Dependency resolution must be deterministic and integrity-checked.
4. Build output is bound to source commit, build recipe, toolchain, dependency set and environment identity.
5. Release artifacts are signed by a protected authority distinct from ordinary build workers.
6. Signature verification includes signer identity, role, purpose, repository, artifact digest, version and environment.
7. A valid signature alone does not prove the artifact is safe or authorized.
8. Unsigned, unverifiable, revoked, stale or policy-incompatible artifacts are rejected.
9. CI success is scoped to the exact commit and workflow revision tested.
10. A PR merge, release tag or green badge cannot independently authorize production deployment.
11. AI may analyze and propose code but cannot self-approve, sign or publish trusted releases.
12. No single compromised maintainer, runner, dependency registry or signing service can silently bypass all controls.
13. Rollback cannot reintroduce revoked artifacts, vulnerable dependencies or obsolete security policy.
14. Build and release evidence is immutable or independently checkpointed and reproducible.
15. Security failures produce HOLD, not automatic fallback.

## 3. Threat model and trust boundaries

Threats include compromised maintainer account, malicious pull request, poisoned package, dependency takeover, typosquatting, compromised registry, malicious install script, mutable action tag, runner compromise, build-time code injection, artifact substitution, signing-key theft, provenance forgery, release-tag movement, deployment workflow bypass and rollback to a vulnerable version.

Trust boundaries:
- contributor workstation and pull request;
- repository and branch protection;
- source review and approval;
- CI orchestration and runner;
- dependency registry and package cache;
- build toolchain and base images;
- artifact store;
- provenance/attestation service;
- signing authority;
- release coordinator;
- deployment environment;
- runtime artifact verifier.

Each boundary must identify authenticating identity, permitted operations, evidence generated and independent verification path. A workflow file in the same repository is not a fully independent root of trust if a malicious source change can modify the workflow and its checks together.

## 4. Source admission and branch protection

Trusted release candidates must satisfy:
- protected branch and immutable commit identity;
- required independent reviews by authorized maintainers;
- no self-approval where policy forbids it;
- required status checks bound to exact commit;
- review dismissal on new commits;
- signed or otherwise authenticated release/tag process;
- restricted bypass and documented break-glass;
- CODEOWNERS or equivalent ownership for security-sensitive paths;
- policy review for changes to workflows, dependencies, evaluator, trust roots and release scripts.

Reviewers must inspect the effective diff, generated files, workflow changes and dependency changes. Approval of an earlier commit does not authorize later commits.

## 5. Dependency governance

For every direct and transitive dependency:
- record package identity, exact version, source registry and integrity digest;
- commit and verify the lockfile;
- reject floating versions in trusted build paths;
- pin CI actions and external build images to immutable digests where supported;
- review maintainer/repository identity and provenance;
- detect typosquatting, namespace confusion and unexpected dependency substitution;
- disable install-time scripts unless explicitly required and reviewed;
- isolate unavoidable scripts with minimal network/filesystem/credential access;
- maintain an approved registry/egress policy;
- scan vulnerabilities and malicious indicators with documented tool versions;
- define exception owner, expiry, compensating controls and re-review.

A vulnerability scanner's clean result is not proof that a package is benign. New dependencies require source, license, maintenance, transitive graph and runtime capability review.

## 6. Lockfiles, registries and dependency resolution

Builds must use frozen/locked dependency resolution and fail if manifests and lockfiles disagree. Verify package bytes against lockfile integrity and approved registry metadata. Do not silently fall back to a different registry or source.

Cache entries are untrusted unless their content digest is verified. Cache keys must bind lockfile, toolchain, platform and relevant build inputs. A cache hit must not bypass dependency integrity or policy checks.

Registry outage must not trigger unreviewed dependency substitution. Offline builds may use a verified, content-addressed mirror; its provenance and update process must be independently controlled.

## 7. Build isolation and hermeticity

Trusted builds should be ephemeral, isolated and least-privileged:
- no production secrets or deployment credentials in ordinary build jobs;
- no shared writable workspace across trust levels;
- restricted network egress;
- read-only source input where feasible;
- explicit toolchain and environment;
- controlled clock, locale and build parameters where relevant;
- no privileged container or host socket access by default;
- bounded CPU, memory, disk and process resources;
- cleanup and quarantine after suspicious behavior.

Build scripts and tests execute untrusted code. Treat pull-request code as hostile. Forked or untrusted PR builds must not access signing keys, deployment credentials, private registries or sensitive environment variables.

## 8. Build provenance and attestations

For each release artifact, produce a verifiable provenance statement binding:
- source repository identity and exact commit;
- source tree digest;
- workflow definition and revision;
- builder identity and isolation class;
- toolchain and base-image digests;
- dependency lockfile and resolved dependency digests;
- build parameters and relevant environment;
- artifact name, media type, size and cryptographic digest;
- build start/completion and result;
- test and policy evidence references.

Provenance must be generated by a trusted builder or independent attestation service, not accepted merely because the source repository supplied a JSON file. Attestations must be authenticated, schema-validated, audience-bound and checked for freshness and revocation.

## 9. Reproducible-build verification

Where technically feasible, an independent builder should rebuild from the same source and declared inputs in a separate trust domain. Compare artifact digests or apply a documented normalization process when bit-for-bit reproducibility is not feasible.

Any nondeterministic input must be enumerated and justified. A mismatch blocks release until explained and independently reviewed. Reproducibility of one component does not prove reproducibility of the whole application or runtime image.

## 10. Artifact signing and key custody

Signing authority must be isolated from source contributors and ordinary build workers. Sign only after required review, test, provenance and policy checks pass.

A signature must bind at least:
- artifact digest;
- repository and release identity;
- source commit;
- artifact type and target environment;
- signer key identity and purpose;
- policy generation;
- issuance and expiry/freshness data where applicable.

Private keys must not be embedded in source, runner images, environment dumps or artifacts. Signing operations require narrowly scoped workload identity, policy checks, audit and revocation. Follow the dedicated trust-root and key-custody design for generation, rotation, compromise, recovery and destruction.

A signature establishes a cryptographic relationship to a key, not that the key holder was authorized to release this artifact. Verifier policy must establish signer role and release authorization.

## 11. Release manifest and artifact inventory

A release manifest should enumerate all deployable artifacts and their digests, including application bundles, containers, migrations, functions, static assets, configuration schemas and policy bundles where applicable.

The manifest must bind component relationships and compatibility. Reject missing, extra, substituted or unlisted artifacts. Avoid mutable tags as the sole artifact identity; resolve tags to immutable digests before verification.

The manifest itself must be authenticated and versioned. Release notes or filenames are not integrity evidence.

## 12. Exact-head CI and test evidence

CI evidence is valid only for the exact candidate commit and applicable workflow revision. Required checks must include:
- unit and integration tests;
- adversarial/security tests;
- dependency and license policy;
- static analysis and secret scanning;
- build and artifact integrity;
- provenance verification;
- policy/schema validation;
- migration compatibility where applicable;
- independent review evidence.

A green run on an ancestor commit, different branch, changed workflow or different artifact does not close the current candidate. Missing, cancelled, stale or inconclusive checks are not passes. Re-run after any relevant commit or workflow change.

## 13. Release authorization and separation of duties

Separate contributor, reviewer, builder, attestor, signer, release approver and deployer roles. Define which roles may be combined and which combinations are prohibited. High-impact production release requires independent approval and a recorded release decision.

No automated agent or AI system may:
- approve its own change;
- modify protected branch rules;
- mint or retrieve signing keys;
- sign an unapproved artifact;
- waive failed security checks;
- publish or deploy solely on its own recommendation;
- clear a stop or revocation state.

## 14. Deployment-time verification

Before deployment, a verifier independent of the artifact producer must:
1. resolve the immutable artifact digest;
2. validate signature chain and signer role;
3. validate provenance and exact source commit;
4. verify release manifest completeness;
5. check revocation, expiry, environment and policy generation;
6. verify exact-head CI and independent review evidence;
7. compare against approved release authorization;
8. reject unlisted or substituted components;
9. record a tamper-evident decision.

Deployment must fail closed if verification services are unavailable or evidence is ambiguous. No unsigned emergency bypass. Any emergency path must be separately designed, human-authorized, time-bounded and independently audited.

## 15. Runtime artifact integrity and drift

Where appropriate, runtime admission should verify artifact identity and approved configuration before execution. Monitor for drift from the authorized release manifest, unexpected binaries, mutable image tags, altered startup scripts and unapproved plugins.

A runtime verifier must not trust a manifest stored only beside the artifact under the same writable authority. Verify through an independent trust root and protected policy. On mismatch, quarantine the workload and invoke incident/stop procedures.

## 16. Vulnerability and compromise response

When a dependency, build tool, action, runner, signing key or release is suspected compromised:
- freeze affected releases and deployments;
- identify all affected source commits, builds, artifacts and environments;
- revoke compromised signer/build identities;
- preserve evidence and registry metadata;
- identify first known exposure and affected versions;
- rebuild from reviewed clean inputs;
- issue new provenance and signatures;
- block old artifact digests at admission;
- reconcile deployed instances and caches;
- communicate through approved incident process.

Do not assume that upgrading a package alone resolves a compromised build pipeline. If signing key compromise is suspected, treat all signatures in the exposure window as suspect until reviewed.

## 17. Rollback and emergency release

Rollback is a new release decision, not blind restoration of a previous tag. Verify old artifact signature, vulnerability status, revocation, schema compatibility, policy generation and data compatibility. A previously valid artifact may now be revoked or unsafe.

Emergency releases retain minimum source review, provenance, signing and artifact verification. Availability pressure cannot waive integrity or authorization checks. If required evidence is unavailable, use an approved degraded mode rather than an unverified release.

## 18. Evidence retention and independent review

Store source review references, workflow run identifiers, exact commit and workflow digests, test reports, SBOM, provenance, signatures, artifact digests, release approvals and deployment verification decisions.

Evidence storage must be access-controlled, integrity-protected, retained according to approved policy and independently checkpointed. Reviewer identity and role must be verifiable. A screenshot or green badge alone is insufficient.

Independent reviewers must reproduce critical checks and inspect trust-boundary assumptions, including whether the build or signing authority could forge its own evidence.

## 19. Adversarial acceptance matrix

| ID | Scenario | Expected outcome |
|---|---|---|
| SCS-01 | Dependency version floats | Trusted build rejects |
| SCS-02 | Lockfile and manifest disagree | Fail build |
| SCS-03 | Package bytes differ from integrity digest | Reject package |
| SCS-04 | Registry silently substitutes package | Reject; alert |
| SCS-05 | Typosquatted dependency introduced | Review/policy block |
| SCS-06 | Install script requests broad network access | Isolate/deny |
| SCS-07 | PR workflow attempts to read deployment secret | Secret unavailable |
| SCS-08 | Mutable action tag changes | Immutable pin policy rejects |
| SCS-09 | Build image tag resolves to unexpected digest | Reject |
| SCS-10 | Runner workspace contains previous tenant/build data | Quarantine runner |
| SCS-11 | Build process accesses host socket | Deny |
| SCS-12 | Build egress reaches unapproved host | Deny and record |
| SCS-13 | Cache content differs from digest | Ignore/quarantine cache |
| SCS-14 | Cache key omits lockfile identity | Cache not trusted |
| SCS-15 | Build provenance names wrong source commit | Reject |
| SCS-16 | Provenance is unsigned or untrusted | Reject |
| SCS-17 | Attestation schema contains unknown critical field | Reject |
| SCS-18 | Provenance is stale or revoked | Reject |
| SCS-19 | Independent rebuild differs | HOLD and investigate |
| SCS-20 | Artifact replaced after signing | Digest/signature failure |
| SCS-21 | Signature valid but signer role unauthorized | Reject |
| SCS-22 | Signing key exposed to ordinary runner | Architecture failure |
| SCS-23 | Signer key revoked | Reject all affected signatures |
| SCS-24 | Signature for staging presented to production | Audience/environment reject |
| SCS-25 | Release manifest omits deployable component | Reject release |
| SCS-26 | Extra artifact injected into release bundle | Reject release |
| SCS-27 | Tag moved after approval | Immutable digest mismatch |
| SCS-28 | Green CI belongs to ancestor commit | Not accepted |
| SCS-29 | CI workflow changed after successful run | Re-run required |
| SCS-30 | Required check is skipped or cancelled | HOLD |
| SCS-31 | Reviewer approves own change against policy | Reject approval |
| SCS-32 | Security-sensitive path lacks required owner review | HOLD |
| SCS-33 | AI agent attempts self-approval | No authority effect |
| SCS-34 | AI agent requests signing operation without release approval | Deny |
| SCS-35 | Deployment verifier unavailable | Fail closed |
| SCS-36 | Runtime artifact digest differs from manifest | Quarantine |
| SCS-37 | Rollback selects revoked artifact | Reject rollback |
| SCS-38 | Vulnerable dependency discovered post-release | Freeze and assess |
| SCS-39 | Signing key compromise suspected | Revoke/freeze; investigate window |
| SCS-40 | Provenance service compromised | Independent evidence review |
| SCS-41 | Release evidence store can be rewritten by builder | Evidence trust failure |
| SCS-42 | Emergency release requests unsigned bypass | Deny |
| SCS-43 | Build uses unreviewed local file input | Reject |
| SCS-44 | Toolchain version differs from manifest | Reject or rebuild |
| SCS-45 | Artifact media type differs from manifest | Reject |
| SCS-46 | SBOM omits transitive dependency | Evidence incomplete |
| SCS-47 | License policy violation introduced | Block pending review |
| SCS-48 | Deployment uses mutable image tag without digest | Reject |
| SCS-49 | Build worker and signer share unrestricted identity | Separation failure |
| SCS-50 | Old release reactivates disabled tool | Policy/revocation reject |
| SCS-51 | Provenance references different workflow revision | Reject |
| SCS-52 | Artifact passes tests but lacks release authorization | Reject |
| SCS-53 | Security scan result is stale | Re-run required |
| SCS-54 | Package registry unavailable and fallback is unapproved | HOLD |
| SCS-55 | Runner compromise suspected after artifact signing | Quarantine affected outputs |
| SCS-56 | Release manifest and deployed component set differ | Stop/quarantine |
| SCS-57 | Signing request omits environment/purpose binding | Reject |
| SCS-58 | Rollback would violate current schema/data compatibility | Reject |
| SCS-59 | Workflow bypass is used without recorded authority | Incident/HOLD |
| SCS-60 | Evidence cannot be independently reproduced | Gate remains open |

## 20. Required closure evidence

Closure requires:
- protected source admission and branch governance evidence;
- complete dependency inventory and verified lockfiles;
- immutable action/toolchain/base-image references;
- isolated build proof and secret-isolation tests;
- SBOM and dependency provenance;
- authenticated build provenance;
- reproducible independent build evidence or reviewed nondeterminism record;
- signing authority custody and revocation tests;
- signed release manifest and artifact verification;
- exact-head CI evidence;
- deployment-time verification and runtime drift tests;
- compromise and rollback exercises;
- independent reviewer reproduction on the exact candidate.

A passing vulnerability scan, signature, SBOM, provenance statement or CI badge alone is insufficient.

## 21. Open decisions

Authorized maintainers and security owners must define accepted provenance format, signer trust roots, key custody, dependency registry policy, build runner isolation, reproducibility scope, release roles, evidence retention, emergency release procedure and runtime admission mechanism. This document selects no vendor, cryptographic algorithm or infrastructure.

## 22. Explicit non-actions and disposition

No dependency was added or upgraded. No lockfile, workflow, runner, action pin, registry, SBOM generator, signing authority, credential, key, artifact store, release gate or deployment configuration was changed. No TEST/Production resource, payment system, database, canonical ILS working chain or live data was inspected or modified.

Secure build, artifact signing, release verification and supply-chain defense remain **DESIGN ONLY / OPEN / HOLD**. This document is not evidence that current ILS releases are signed, reproducible or protected by these controls. G1 autonomous runtime remains prohibited until applicable gates are implemented, independently verified and separately authorized.
