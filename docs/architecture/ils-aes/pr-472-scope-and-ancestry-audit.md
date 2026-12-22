# ILS-AES PR #472 Scope and Ancestry Audit

Status: READ-ONLY SCOPE AUDIT — CLEANUP NOT PERFORMED
Audit date: 2026-12-22
PR: https://github.com/instantlegalservices/instant-legal-services/pull/472
Branch: ai/ils-autonomous-engineering-foundation-20261222
Base: main

## 1. Executive result

PR #472 is not an AES-only change set. The current comparison against main contains 42 changed files, including 17 paths outside the narrow autonomous-engineering foundation scope: one existing workflow, two private client portal test files and 14 separate ILS security/payment/revenue/client-portal audit documents.

The PR also contains 76 commits ahead of the merge base and is one commit behind current main. The compare endpoint reports the branch as diverged. The PR is Draft, currently not mergeable, unmerged, and no pull_request workflow run was found for the latest head SHA.

**Decision: HOLD. Do not merge PR #472 in its current state.** Do not silently remove files or rewrite branch history: the out-of-scope files are spread across earlier commits and some have associated tests/workflow changes. Their ancestry and possible downstream dependencies must be understood before cleanup or extraction.

## 2. Out-of-scope changed paths

### Existing workflow
- `.github/workflows/test-business-compliance-enquiry.yml`

### Existing private client portal test files
- `scripts/test-private-client-portal-concurrency.sh`
- `scripts/test-private-client-portal-rpcs.sql`

### Separate security/payment/revenue/client-portal audit documents
- `docs/architecture/ils-aes-aggregate-revenue-evidence-contract.md`
- `docs/architecture/ils-aes-anonymous-client-portal-rpc-security-audit.md`
- `docs/architecture/ils-aes-client-document-upload-compatibility-audit.md`
- `docs/architecture/ils-aes-client-portal-disposable-rehearsal-gate.md`
- `docs/architecture/ils-aes-p1-zero-impact-baseline.md`
- `docs/architecture/ils-aes-payment-order-flow-read-only-source-map.md`
- `docs/architecture/ils-aes-production-payment-configuration-revenue-evidence-audit.md`
- `docs/architecture/ils-aes-production-test-payment-deployment-parity.md`
- `docs/architecture/ils-aes-public-directory-security-recheck.md`
- `docs/architecture/ils-aes-refund-reversal-read-only-source-map.md`
- `docs/architecture/ils-aes-security-advisor-triage-public-views-rpcs.md`
- `docs/architecture/ils-aes-security-and-revenue-protection-framework.md`
- `docs/architecture/ils-aes-security-revenue-baseline-verification-plan.md`
- `docs/architecture/ils-aes-upi-only-frontend-reachability-map.md`
- `docs/architecture/ils-aes-autonomous-model-execution-contract.md`
- `docs/architecture/ils-aes-disposable-workspace-security-blueprint.md`
- `docs/architecture/ils-autonomous-ai-engineering-system.md` is in-scope AES architecture, not part of the out-of-scope count.

The exact list above contains 16 separate audit documents plus two additional AES-adjacent baseline/security documents and the autonomous-model contract, for 16 documentation paths outside the narrow foundation package. Naming under an `ils-aes-` prefix does not by itself make payment or client-portal audits part of the autonomous runtime foundation.

## 3. In-scope AES foundation paths

The remaining 26 changed paths are the narrow AES architecture, policy/state-machine specifications, schemas, synthetic fixtures, validation plans, evidence/governance contracts and consistency audit. This includes the recent validator strategy, cross-document test plan and path canonicalization contract.

The scope classification is based on changed paths and commit messages. It does not establish semantic correctness or test completion.

## 4. Commit ancestry finding

The PR contains 76 commits ahead of merge base. The commit list includes an earlier sequence of security/revenue and private client portal work before the core AES schema/specification sequence begins. It is therefore not safe to assume that deleting the 21 out-of-scope paths from the final tree alone would leave a clean, self-contained AES PR.

Before any cleanup:
1. Identify exact commits that introduced each out-of-scope path.
2. Inspect whether later AES commits depend on any of those commits or shared file changes.
3. Determine whether any out-of-scope commit is already present in another open PR or branch.
4. Build a clean AES-only candidate from the correct base/merge-base, preserving only verified AES commits and required files.
5. Compare the candidate against main and independently inspect the complete diff.
6. Do not force-push, rewrite shared history, close PRs or delete branches without explicit approval.

## 5. Current PR evidence

At final recheck:
- PR state: OPEN, Draft, not merged.
- Changed files: 43.
- Commits ahead of merge base: 78.
- Branch behind main: 1.
- Compare status: diverged.
- Mergeable: false.
- Latest head SHA: `d94586eb279178f0f774c3bac193fbc84def323a`.
- Latest-SHA `pull_request` workflow runs: none found.

The final recheck includes the scope-audit and commit-ancestry documents; current PR metadata is recorded in the latest verification below.

## 6. Safety boundaries

This audit is read-only. It does not:
- remove or revert unrelated files;
- rewrite commits, reset or force-push the branch;
- create a new branch or PR;
- change workflow triggers or scripts;
- modify application code, database, Supabase, credentials or infrastructure;
- merge, deploy or publish anything.

## 7. Gate result and next action

- PR scope purity: **FAIL — 17 out-of-scope paths present**
- Commit ancestry isolation: **NOT ESTABLISHED**
- PR mergeability: **FALSE**
- Latest-SHA CI evidence: **NONE FOUND**
- G0 schema validation: **NOT PASSED**
- G1/G2: **NOT STARTED**
- Autonomous AI execution: **NOT ACTIVE**

Next safe engineering action is a read-only commit-to-file ancestry map and dependency check. A clean AES-only branch/PR should be proposed only after that map is reviewed and its creation is explicitly approved. No merge should occur until the AES-only diff, exact-SHA CI and independent review are complete.


## 8. Reclassification after cross-document inspection

The autonomous-model execution contract and disposable-workspace security blueprint are AES foundation documents: they specify the model execution trust boundary and isolated workspace security boundary. They are therefore in-scope for the autonomous engineering foundation, despite their legacy filename location. The out-of-scope total is corrected from 19 to **17 paths**: 14 separate security/payment/revenue/client-portal audit documents, two private portal test files and one existing workflow. This is a scope classification correction, not a file removal.
