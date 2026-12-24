# G1-B1 Security Evidence Provenance and Independent Review Chain

Status: DESIGN ONLY — NO EVIDENCE SERVICE, SIGNER, STORAGE OR REVIEW AUTHORITY PROVISIONED

Related:
- g1-b1-canonical-attestation-schema-and-cryptographic-verification.md
- g1-b1-independent-verification-oracle-conformance-and-differential-fuzzing.md
- g1-b1-authenticated-ipc-channel-binding-and-replay-protection.md
- g1-b1-trust-root-key-custody-and-rotation-threat-model.md

## 1. Objective

Establish a verifiable chain from source and specification revisions through build, test execution, raw results, artifact preservation, independent reproduction and reviewer disposition. Prevent fabricated, substituted, incomplete, stale, selectively reported or post-hoc modified security evidence from being used to close G1-B1.

Evidence integrity does not prove the tested system is secure. It proves what was tested, by which identified process, against which inputs, with which outputs, and whether the recorded evidence has changed. Technical correctness and review independence remain separate gates.

## 2. Evidence trust boundaries

Separate these roles and credentials:
- Source control authority: identifies immutable source revisions and reviewed changes.
- Build executor: builds a candidate from pinned source and configuration.
- Test executor: runs the declared test plan against the identified build.
- Evidence recorder: captures raw outputs and constructs a manifest.
- Evidence signer: attests to the manifest using a restricted signing identity.
- Evidence store: preserves artifacts and version history under controlled retention.
- Independent reviewer: verifies provenance, replays selected tests and signs a disposition.
- Release authority: evaluates all conjunctive gates and authorizes or denies closure.

The same actor or credential must not silently control source, build, test, evidence signing, review and release approval. Any unavoidable overlap must be explicitly documented, risk-assessed and compensated by independent controls.

A CI green check, a commit hash, a screenshot, or a signed manifest alone is not sufficient evidence.

## 3. Evidence bundle identity

Every evidence bundle receives a unique immutable bundle ID and includes:
- repository identity and exact commit SHA;
- branch and pull-request identity as context, not as immutable source identity;
- complete source tree digest and submodule/dependency references;
- workflow definition digest and workflow run ID;
- builder identity, build environment identity and toolchain versions;
- dependency lockfile and resolved dependency digests;
- build artifact digest and artifact media/type;
- runtime/test configuration digest with secrets excluded;
- normative specification, schema and vector-corpus digests;
- test plan revision and test inventory;
- start/end timestamps plus time-source identity and uncertainty;
- executor identity and authorization context;
- raw test output digests, structured result digest and exit status;
- counts of pass, fail, skip, quarantine, timeout and retry;
- fuzz seeds, duration, resource limits and coverage output;
- distributed test topology, instance identities and event traces;
- known limitations, deviations and unresolved findings;
- evidence recorder version and manifest schema version.

Every referenced artifact must resolve to exact immutable bytes. Names, tags, branch labels and mutable URLs are descriptive only; they cannot replace content digests.

## 4. Manifest and digest construction

The manifest must have a versioned, deterministic serialization profile selected by architecture review. Its digest must cover all security-relevant metadata and the digest of every included artifact.

Requirements:
- reject duplicate manifest fields and ambiguous serialization;
- use a cryptographic digest profile approved for the evidence purpose;
- record algorithm identifiers and digest lengths explicitly;
- include artifact size, media type and digest;
- define whether directories are represented by a canonical file inventory/Merkle structure;
- bind the manifest to source, build, test plan, vector corpus and environment;
- distinguish missing, unavailable, redacted and not-applicable fields;
- never treat omitted metadata as an implicit pass;
- ensure the manifest cannot recursively include its own digest ambiguously.

The manifest signature, if used, covers the exact canonical manifest bytes and a domain-separated evidence-purpose identifier. Signature validity must be checked against an independently governed signer registry and key-purpose policy. The signer must not be able to rewrite source/test facts; it attests only to the captured manifest.

## 5. Artifact capture and custody

Capture raw evidence at execution time, not reconstructed later from mutable dashboards. Preserve:
- complete logs or a privacy-safe, reproducible equivalent;
- machine-readable test result files;
- exact test inventory including skipped/disabled tests;
- artifact and dependency digests;
- test environment and configuration;
- distributed event traces and durable state snapshots where relevant;
- reviewer reproduction output and final disposition.

Evidence storage must provide authenticated access, append-only or equivalent tamper-evident history, retention enforcement, deletion controls, backup integrity and independent recovery verification.

A storage label such as "immutable" is not proof. Demonstrate that ordinary build/test identities cannot overwrite or delete accepted evidence, that administrative override is separately controlled and audited, and that recovery cannot silently roll back the evidence sequence.

No customer legal documents, production secrets, signing private keys, personal data or unnecessary infrastructure details should enter the evidence bundle. Redaction must be deterministic and documented; it must not destroy the ability to reproduce the security assertion.

## 6. Provenance and execution authenticity

A future evidence pipeline must establish:
- source revision actually used by the builder;
- workflow and build definition actually executed;
- builder identity and authorization;
- artifact produced by that execution;
- test executor identity and exact artifact tested;
- test plan and corpus actually loaded;
- output files captured from that run;
- no unreported test filtering, environment substitution or post-run edits.

A workflow run ID or CI status alone does not prove these bindings. The evidence chain must bind each stage using authenticated, content-addressed references and independently verifiable attestations.

Build provenance and test provenance are separate statements. A valid build attestation does not prove the test ran; a valid test attestation does not prove the tested artifact is the artifact proposed for release.

## 7. Reviewer independence and conflict controls

Independent reviewers must not be the sole author, implementer, builder, test operator or evidence signer for the same gate they approve.

Before review, record:
- reviewer identity and role;
- authorization basis and review scope;
- conflict-of-interest/participation declaration;
- exact bundle and specification digests reviewed;
- independent reproduction steps and environment;
- findings, limitations and unresolved questions;
- explicit approve, reject or HOLD disposition;
- timestamp and authenticated reviewer signature/approval record.

Reviewers must be able to reject a bundle for incomplete provenance even if test output is green. A reviewer must not edit the original evidence; corrections create a new linked bundle with a supersession reason and preserve prior history.

At least one independent reviewer should reproduce critical positive and negative cases from raw pinned inputs using a separately provisioned environment. High-risk cryptographic, replay and rollback claims require independent technical review beyond a simple document approval.

## 8. Chain-of-custody state machine

Use explicit monotonic states:

`CREATED -> CAPTURED -> SEALED -> REVIEW_PENDING -> REVIEWED_APPROVED`

Alternative terminal/intermediate states:
- `REJECTED`: integrity or correctness defect.
- `HOLD`: missing, stale, ambiguous or unavailable evidence.
- `SUPERSEDED`: a newer bundle replaces this one, with a linked reason.
- `REVOKED`: signer/build/test authority later found compromised or invalid.

Rules:
- state transitions are authenticated and append-only;
- no state can silently move backward;
- `REVIEWED_APPROVED` is valid only for the exact bundle digest and exact gate scope;
- source, build, test plan, schema or corpus changes require a new bundle;
- a revoked signer or compromised builder invalidates affected evidence pending independent reassessment;
- restore from backup must preserve the highest authenticated sequence and revocation state;
- unknown transition outcome means HOLD until reconciled.

Approval of one evidence bundle does not automatically approve a later commit or different artifact.

## 9. Threat and failure matrix

| ID | Threat / failure | Required outcome |
|---|---|---|
| EVD-01 | Source SHA differs from built source | Reject bundle |
| EVD-02 | Mutable branch/tag used as sole identity | HOLD |
| EVD-03 | Build artifact replaced after tests | Reject provenance chain |
| EVD-04 | Test run ID does not bind artifact digest | HOLD |
| EVD-05 | Test plan or corpus changed after execution | Reject or supersede with new bundle |
| EVD-06 | Failed/skipped tests omitted from report | Reject bundle |
| EVD-07 | Logs edited after run | Integrity failure |
| EVD-08 | Manifest field ambiguity/duplicate keys | Reject manifest |
| EVD-09 | Digest algorithm confusion | Reject |
| EVD-10 | Evidence signer key unknown/revoked/wrong purpose | Reject/HOLD |
| EVD-11 | Signer can alter underlying test facts | Reject trust design |
| EVD-12 | Build executor can overwrite sealed evidence | Reject trust design |
| EVD-13 | Reviewer is conflicted or not independent | HOLD |
| EVD-14 | Reviewer approves a different bundle digest | Approval invalid |
| EVD-15 | Evidence store outage | HOLD |
| EVD-16 | Backup restore lowers evidence sequence | HOLD; reconcile |
| EVD-17 | Administrative deletion/override unlogged | Reject trust design |
| EVD-18 | Redaction removes reproducibility | HOLD |
| EVD-19 | Secret or customer data leaked into bundle | Quarantine and incident process |
| EVD-20 | Builder compromised after evidence capture | Revoke affected provenance pending reassessment |
| EVD-21 | CI status green but artifact provenance absent | Not a pass |
| EVD-22 | Reviewer only reads summary, not raw evidence | Insufficient review |
| EVD-23 | Evidence timestamp lacks trusted basis | HOLD for freshness claims |
| EVD-24 | Bundle superseded without preserved lineage | Reject chain |
| EVD-25 | Test environment differs from declared environment | Reject or explicitly re-run |
| EVD-26 | Partial upload appears complete | HOLD until inventory/digests reconcile |

## 10. Independent verification procedure

A reviewer should:
1. Obtain the bundle through an authenticated read path.
2. Verify manifest canonicalization, digest and signer authorization.
3. Verify every referenced artifact digest and size.
4. Resolve the exact source, workflow, dependency, build, test plan and corpus revisions.
5. Confirm the tested artifact digest equals the claimed candidate artifact.
6. Inspect full test inventory, including skips, retries, quarantines and failures.
7. Re-run critical vectors and selected adversarial schedules independently.
8. Compare reproduced outputs and state transitions against recorded results.
9. Inspect provenance gaps, conflicts and all unresolved findings.
10. Sign a scoped disposition bound to the exact bundle digest.

Any unexplained mismatch, missing artifact, ambiguous identity, stale trust status or unavailable authoritative source results in HOLD.

## 11. Evidence retention, revocation and incident handling

Define retention by evidence class, legal obligations and privacy requirements. Preserve prior versions and supersession links. Access and export must be audited.

If a builder, signer, reviewer identity, test harness or dependency is later compromised:
- identify all affected bundle IDs and time/generation range;
- revoke the relevant authority;
- mark impacted bundles REVOKED or HOLD;
- prevent dependent gate closure from relying on them;
- rebuild and rerun from a known-good source and toolchain;
- issue a new evidence bundle and independently review it.

A previously signed manifest cannot make compromised upstream facts trustworthy.

## 12. G1-B1 closure requirements

G1-B1 evidence provenance cannot close until:
1. Roles and separation-of-duties model are approved.
2. Manifest and digest profile are normative and tested for canonicalization.
3. Build and test provenance bind exact source and artifact digests.
4. Artifact custody and anti-rollback/recovery properties are demonstrated.
5. Evidence signer authority is independently governed and purpose restricted.
6. Full test inventory and raw outputs are captured without selective omission.
7. Independent reviewer can verify and reproduce critical results.
8. Reviewer disposition is authenticated and bound to exact evidence digest.
9. Revocation and incident response are exercised.
10. No unresolved provenance gap or high-risk independence conflict remains.

A signed document, green CI badge or reviewer checkbox alone cannot satisfy these requirements.

## 13. Explicit non-actions and disposition

No evidence service, signing authority, storage bucket, immutable-storage feature, CI workflow, credential, key, reviewer identity or runtime integration is provisioned. No TEST/Production resource or existing ILS working chain is changed.

G1-B1 remains **OPEN / HOLD**. This is an evidence-governance design, not proof that evidence provenance or independent review has been implemented.
