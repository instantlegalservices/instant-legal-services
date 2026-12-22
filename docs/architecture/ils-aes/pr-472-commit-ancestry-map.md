# ILS-AES PR #472 Commit Ancestry Map

Status: READ-ONLY COMMIT-TO-FILE MAP — NO HISTORY REWRITE OR EXTRACTION
Audit date: 2026-12-22
PR: #472
Branch: `ai/ils-autonomous-engineering-foundation-20261222`

## 1. Method and result

Fetched the PR's 79 commits in GitHub order and inspected each commit's parent and changed-file metadata through the GitHub commit API. The commits form one linear parent chain beginning at merge-base `66cb172577846116bb7ff8601075654b903f7804`; no merge commit or side-parent was observed in this inspected sequence.

This establishes ancestry, not semantic independence. A file being introduced in one commit does not prove later work has no conceptual or documentation dependency on it.

## 2. Out-of-scope file introduction / modification map

The following commits touch the 19 paths classified as outside the narrow AES foundation in the companion scope audit. SHA values are abbreviated for readability; full SHA can be resolved from the PR commit list.

| PR commit position | SHA prefix | Changed path | Change |
|---:|---|---|---|
| 10 | `f19a4f2d07` | `docs/architecture/ils-aes-security-and-revenue-protection-framework.md` | Added |
| 11 | `5a82fc2edf` | `docs/architecture/ils-aes-security-revenue-baseline-verification-plan.md` | Added |
| 12 | `0633658b6a` | `docs/architecture/ils-aes-payment-order-flow-read-only-source-map.md` | Added |
| 13 | `d0b5aa7eaf` | `docs/architecture/ils-aes-production-test-payment-deployment-parity.md` | Added |
| 14 | `17a9d4b0b9` | `docs/architecture/ils-aes-upi-only-frontend-reachability-map.md` | Added |
| 15 | `7525a881b1` | `docs/architecture/ils-aes-refund-reversal-read-only-source-map.md` | Added |
| 16 | `161b207d66` | `docs/architecture/ils-aes-production-payment-configuration-revenue-evidence-audit.md` | Added |
| 17 | `ce7f049134` | `docs/architecture/ils-aes-aggregate-revenue-evidence-contract.md` | Added |
| 18 | `84ae6e2238` | `docs/architecture/ils-aes-security-advisor-triage-public-views-rpcs.md` | Added |
| 19 | `961582e3ad` | `docs/architecture/ils-aes-public-directory-security-recheck.md` | Added |
| 20 | `e2f17aafba` | `docs/architecture/ils-aes-anonymous-client-portal-rpc-security-audit.md` | Added |
| 21 | `7b97769898` | `docs/architecture/ils-aes-anonymous-client-portal-rpc-security-audit.md` | Modified |
| 22 | `f435eeafd8` | `docs/architecture/ils-aes-client-portal-disposable-rehearsal-gate.md` | Added |
| 23 | `2677c38ab7` | `docs/architecture/ils-aes-client-portal-disposable-rehearsal-gate.md` | Modified |
| 24 | `8c92740654` | `scripts/test-private-client-portal-rpcs.sql` | Modified |
| 25 | `91115fd66c` | `docs/architecture/ils-aes-client-portal-disposable-rehearsal-gate.md` | Modified |
| 26 | `4aabc2b214` | `docs/architecture/ils-aes-client-portal-disposable-rehearsal-gate.md` | Modified |
| 27 | `fd830a289b` | `scripts/test-private-client-portal-concurrency.sh` | Added |
| 28 | `75622856ac` | `.github/workflows/test-business-compliance-enquiry.yml` | Modified |
| 29 | `64179c00e9` | `scripts/test-private-client-portal-rpcs.sql` | Modified |
| 30 | `8b23a008f6` | `docs/architecture/ils-aes-client-document-upload-compatibility-audit.md` | Added |
| 31 | `d268dce9f5` | `docs/architecture/ils-aes-client-portal-disposable-rehearsal-gate.md` | Modified |

After reclassifying the model-execution contract and disposable-workspace blueprint as core AES, this table has 22 out-of-scope commit touches across 14 distinct documentation paths, 2 script paths and 1 workflow path. Multiple commits modify the same file; commit-touch count is therefore not a changed-file count.

## 3. Narrow AES implementation sequence

The AES foundation material begins before the schema sequence: the main architecture is commit position 1, the disposable-workspace security blueprint is position 8, and the autonomous-model execution contract is position 32. From position 33 onward, the inspected commits add the following schemas, fixtures and implementation specifications:

- Task, policy-decision, evidence-manifest and reviewer-report schemas.
- Synthetic fixtures for each schema.
- Deterministic policy evaluator and task state machine specifications.
- Synthetic orchestration simulator specification.
- Model routing, memory and reviewer governance.
- Runtime integration and completion/verification gates.
- Schema validation matrix and specification consistency audit.
- Human approval/evidence integrity and path canonicalization contracts.
- Cross-document integrity test plan.
- Validator selection/offline execution contract.
- Policy fixture canonical path alignment.
- Scope and ancestry audit documents.

No application runtime code, Supabase migration or live service change was introduced by the inspected commits from position 33 onward. This is a file-diff observation, not a claim that the design is implementation-complete.

## 4. Dependency / extraction finding

The first schema commit at position 33 has parent commit position 32, which adds the autonomous-model execution contract. Cross-document inspection found the model contract and disposable-workspace blueprint define the core model and workspace safety boundaries and should remain in the AES foundation.

All later commits are descendants of the earlier out-of-scope work because the branch is linear. Therefore:
- cherry-picking only a contiguous suffix beginning at position 33 would exclude the required model-execution contract and the earlier disposable-workspace blueprint;
- preserving all AES documents while excluding unrelated payment/client-portal audits requires a curated file-level extraction or a new clean branch, not a simple revert of a contiguous commit range;
- removing out-of-scope paths from the current branch tip would leave their commits in ancestry and would not produce a clean, auditable AES-only history;
- the workflow and portal test changes form a related mini-sequence at positions 24–29 and must be kept together or separately preserved if they are moved.

No dependency graph proving that these documents can be separated without loss has yet been produced. No branch, commit or PR has been changed as part of this audit.

## 5. Candidate clean-boundary assessment

Potential technical boundary for a future clean AES-only candidate is the merge-base plus a curated selection of AES architecture commits and required documents. The first schema commit (position 33) is not by itself a clean boundary; required AES architecture and safety documents were introduced earlier in the linear history.

Before proposing an extraction:
1. Compare all internal links and named contracts in the AES docs against the candidate retained set.
2. Identify every reference to the model-execution contract and disposable-workspace security blueprint.
3. Decide whether either document is actually core AES scope and reclassify explicitly if so.
4. Preserve the separate portal test/workflow sequence in its own change or leave it untouched.
5. Generate a candidate file manifest and compare its complete diff to main.
6. Independently review the candidate history and file set.

## 6. Safety and gate status

This audit is read-only. No commits were cherry-picked, reset, rebased, reverted or force-pushed. No branch or PR was created or closed. No workflows, scripts, app code, databases, credentials, infrastructure or live environments were modified.

- Commit ancestry map: **COMPLETED for all 79 listed commits**
- Out-of-scope commit touches: **IDENTIFIED**
- Semantic/document dependency graph: **NOT YET PROVEN**
- Clean AES-only extraction: **NOT STARTED**
- PR #472 scope purity: **FAIL / HOLD**
- G0 schema validation: **NOT PASSED**
- Latest-SHA CI: **NO PULL_REQUEST RUN FOUND**
- Merge: **NOT AUTHORIZED / NOT PERFORMED**

Next safe step: inspect cross-document references and decide the scope classification of the autonomous-model execution contract and disposable-workspace blueprint. Only after that should a clean candidate manifest be proposed.


## 7. Cross-document reference inspection

Inspected the main AES architecture, autonomous-model execution contract, disposable-workspace blueprint, runtime integration contract, completion gates, deterministic policy specification and simulator specification.

Findings:
- The main architecture explicitly preserves existing payment, CRM, GST, judgment and other working chains and defines human approval boundaries for Production/payment changes.
- The autonomous-model execution contract defines model-provider data restrictions and explicitly prohibits provisioning credentials, endpoints, TEST/Production access and live actions.
- The disposable-workspace blueprint defines the isolation and no-touch boundary for existing application code, payment routes and live environments.
- The runtime integration contract independently requires a local/offline synthetic-only simulator with no credentials or network.
- The policy and simulator specifications repeat the deny-by-default boundaries.
- No direct link to the exact filenames of the model-execution contract or disposable-workspace blueprint was found in the inspected runtime integration and policy specs; their requirements are conceptually consistent and should be retained as foundational documents.

This is not a complete formal dependency graph. It is a bounded textual inspection of the listed core documents.
