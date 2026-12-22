# Proposed AES-Only Retained-File Manifest

Status: PROPOSAL ONLY — NOT APPLIED
PR: #472
Branch reviewed: `ai/ils-autonomous-engineering-foundation-20261222`
Purpose: define a reviewable file-level scope for a future clean ILS-AES foundation candidate.

## 1. Proposed retained files (29)

These files form the proposed autonomous engineering foundation, including core architecture, agent boundaries, synthetic runtime contracts, schemas, fixtures, test plans and audit trail. The two PR scope/ancestry audit documents are retained as PR hygiene evidence and can be removed from the final product documentation after the clean candidate is independently verified.

- `.github/workflows/ils-aes-draft2020-schema-validation.yml`
- `docs/architecture/ils-aes-agent-capability-matrix.md`
- `docs/architecture/ils-aes-autonomous-model-execution-contract.md`
- `docs/architecture/ils-aes-disposable-workspace-security-blueprint.md`
- `docs/architecture/ils-aes/autonomous-ai-completion-and-verification-gates.md`
- `docs/architecture/ils-aes/autonomous-runtime-component-integration-contract.md`
- `docs/architecture/ils-aes/cross-document-integrity-test-plan.md`
- `docs/architecture/ils-aes/deterministic-policy-evaluator-and-task-state-machine.md`
- `docs/architecture/ils-aes/deterministic-policy-evaluator-spec.md`
- `docs/architecture/ils-aes/draft-2020-12-validator-selection-and-offline-execution-contract.md`
- `docs/architecture/ils-aes/fixtures/evidence-manifest.synthetic.valid.json`
- `docs/architecture/ils-aes/fixtures/policy-decision.synthetic.valid.json`
- `docs/architecture/ils-aes/fixtures/reviewer-report.synthetic.valid.json`
- `docs/architecture/ils-aes/fixtures/task-contract.synthetic.valid.json`
- `docs/architecture/ils-aes/human-approval-and-evidence-integrity-contract.md`
- `docs/architecture/ils-aes/model-routing-memory-and-reviewer-governance-spec.md`
- `docs/architecture/ils-aes/path-canonicalization-security-contract.md`
- `docs/architecture/ils-aes/pr-472-commit-ancestry-map.md`
- `docs/architecture/ils-aes/pr-472-scope-and-ancestry-audit.md`
- `docs/architecture/ils-aes/proposed-aes-only-retained-file-manifest.md`
- `docs/architecture/ils-aes/schema-validation-test-matrix.md`
- `docs/architecture/ils-aes/schemas/evidence-manifest.schema.json`
- `docs/architecture/ils-aes/schemas/policy-decision.schema.json`
- `docs/architecture/ils-aes/schemas/reviewer-report.schema.json`
- `docs/architecture/ils-aes/schemas/task-contract.schema.json`
- `docs/architecture/ils-aes/specification-consistency-audit.md`
- `docs/architecture/ils-aes/synthetic-orchestration-simulator-spec.md`
- `docs/architecture/ils-aes/task-state-machine-spec.md`
- `docs/architecture/ils-autonomous-ai-engineering-system.md`

## 2. Proposed excluded files (17)

These files belong to separate payment/revenue/client-portal audit or test work and should not be included in the narrow AES foundation candidate. Exclusion here means exclude from the candidate, not delete or revert from the current branch or any other PR.

- `.github/workflows/test-business-compliance-enquiry.yml`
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
- `scripts/test-private-client-portal-concurrency.sh`
- `scripts/test-private-client-portal-rpcs.sql`

## 3. Completeness and classification

- Retained list: 29 paths.
- Excluded list: 17 paths.
- Total paths accounted for: 46.
- Inventory rechecked against GitHub PR #472 changed filenames on 2026-12-22.
- The AES Draft 2020-12 validator workflow is retained as an AES-only CI path.
- This manifest includes its own path because it is part of the current PR changed-file inventory.
- The model-execution contract and disposable-workspace blueprint are retained because they define core AES model and workspace safety boundaries.
- The P1 zero-impact baseline and payment/security/revenue/client-portal audits are excluded from this narrow foundation candidate, even when their filenames contain `ils-aes`.
- The existing workflow and two private portal test files are explicitly excluded as a coherent separate test sequence; do not modify them as part of AES extraction.

## 4. Cross-PR overlap check

- PR #477 also changes `.github/workflows/test-business-compliance-enquiry.yml`.
- This is the only exact path overlap between the current PR #472 and PR #477 changed-file inventories.
- Preserve the workflow in the excluded set and do not resolve the overlap by editing either PR as part of AES extraction.
- The overlap confirms that this workflow must be handled through its separate package/business-compliance change chain.

## 5. Dependency findings from retained-file inspection

Read-only inspection of all 29 proposed retained paths found two unresolved extraction dependencies:

1. **Validator workflow has three files missing from the PR #472 branch tip.** The retained workflow references:
   - `docs/architecture/ils-aes/scripts/validate-json-schemas.cjs`
   - `docs/architecture/ils-aes/validator/package-lock.json`
   - `docs/architecture/ils-aes/validator/package.json`

   Each path was checked against the PR #472 branch and returned NOT_FOUND. PR #481 adds these three files and updates shared schema/fixture files. PR #481 head is `720ee191dc1a4f25424a42dd40313ce173b30517`; its exact-SHA workflow run `51080777077` passed 79 checks. At the latest API recheck PR #481 is OPEN/Draft, mergeable state `clean`, with no requested reviewers or review comments. The green run is evidence for PR #481's exact head only, not for PR #472's current head. The PR #472 branch does contain the earlier workflow file, but not its validator script or isolated package files. Any clean candidate must explicitly incorporate and re-run the complete validator dependency set on its own exact SHA; do not claim PR #472 is independently validator-green.

2. **Historical path mentions are not Markdown links.** The retained commit-ancestry map and scope/ancestry audit contain code-formatted path references to the 17 excluded paths as historical PR evidence. A targeted Markdown-link scan across all 19 retained Markdown documents found four relative links, and all three unique targets resolve to retained documents. These historical path mentions are not broken Markdown links. If the audit documents remain in a clean candidate, keep their historical references clearly labelled as PR-history evidence; do not imply that excluded paths are part of the candidate tree.

The agent-capability matrix's `.github/workflows/**` entry is a policy-deny pattern, not a dependency on every matching file. The schema-validation matrix's four schema/fixture pairs (eight paths) all exist in the PR #472 branch. The actual unresolved workflow dependency remains the three missing validator implementation/package files listed above. This link check does not prove that every prose reference or glob pattern is an executable dependency.

The validator PR and foundation PR are not the same candidate: PR #481 is a separate 10-file Draft PR targeting the AES foundation branch, with base SHA `162fcda5d2525a4741c614446c6c42d14a84b6cf` and head SHA `720ee191dc1a4f25424a42dd40313ce173b30517`. A fresh comparison against PR #472's current head `14987e2feab3f2711d9158135d4f0eb55b11ceda` reports diverged histories (39 commits ahead on the validator branch and 11 behind relative to the foundation head); the PR metadata currently reports mergeable, but this is not an acceptance or review signal. The workflow file's blob SHA is identical on both branch tips (`647d0c07e4645c584774f718287cf1ebd0234f72`); the three additional validator script/package files are missing from #472. The other six overlapping paths include validator contract, fixtures, matrix and schemas with non-identical content and must be reconciled, not blindly copied. PR #481's exact head run `51080777077` is successful. PR #472's current head has only the Business Compliance Enquiry E2E and Advocate SEO Lifecycle runs; no AES validator run is attached to that exact head. Therefore, do not assume that the current #472 head inherits PR #481's exact-SHA CI evidence.

### Semantic reconciliation findings (read-only source review)

- **Workflow:** identical blob on both branches; retain the existing foundation-branch workflow rather than adding a duplicate.
- **Policy-decision schema:** PR #481 adds explicit `type: object` to conditional `if` clauses and explicit `type: array` to conditional `then` constraints, plus an explanatory `$comment`. The root schema is already `type: object`, and the affected properties are already arrays; these additions make type applicability explicit without changing accepted valid root-object instances. Preserve the existing Production/HOLD restrictions.
- **Reviewer-report schema:** PR #481 adds explicit object/array types inside the approval conditional. The root and `findings` property are already constrained to object/array respectively; this is validator-interoperability clarification, not a change to the approval rule. Preserve the no-high/critical/open-finding approval restrictions.
- **Evidence fixture:** PR #481 renames `schema-json-parse` to `schema-validation` and adds `synthetic-policy-tests`. Both names match the task fixture's `verification.required_checks`; the existing one-check fixture does not satisfy that cross-document contract. Adopt the updated fixture together with its matching reviewer fixture and matrix.
- **Reviewer fixture:** updates `checks_reviewed` to the same two required check names. This is required for the harness's cross-document check, but its identity strings remain synthetic and do not establish real reviewer independence.
- **Validation matrix and validator contract:** update their status/coverage descriptions together with the harness; retain explicit statements that runtime path containment, trusted approvals, lease/provenance and other broader controls remain unproven.
- **Implementation files:** add the validator script, isolated `package.json`, and lockfile as a unit. Do not add any root application dependency.

A separate supply-chain hardening item remains: the workflow references `actions/checkout@v4`, `actions/setup-node@v4` and `actions/upload-artifact@v4` by major tag rather than immutable commit SHA. This does not invalidate the observed successful run, but pinning third-party Actions to reviewed full commit SHAs should be considered before a final release candidate and re-tested on that candidate.

## 6. Extraction constraints

1. Do not apply this manifest by deleting files from PR #472.
2. Do not reset, rebase, force-push or rewrite the existing branch.
3. Do not cherry-pick a contiguous suffix: the linear history contains both in-scope and out-of-scope commits interleaved with foundational documents.
4. If a clean candidate is approved, create it from the verified merge-base using a curated file-level snapshot or carefully selected commits on a separate branch.
5. Preserve all existing ILS working chains and the unrelated portal test/workflow work.
6. Verify every relative link, schema/fixture pairing and referenced contract in the retained set.
7. Compare the complete candidate diff against `main`; independently review it and run required exact-SHA CI before any merge decision.

## 7. Open questions before extraction

- Whether the PR hygiene audit documents should remain in the eventual product docs or be moved to PR-only evidence.
- Whether the current main architecture doc needs a small cross-reference update to the model and workspace contracts.
- Whether any external PR/branch already carries the excluded portal test/workflow commits; this requires a separate read-only open-PR comparison before extraction.
- Whether the candidate should be a clean replacement PR or a new PR that supersedes #472. Do not close #472 until a verified replacement exists.

## 8. Gate

**Manifest prepared only.** No files have been removed, moved, copied to a new branch or otherwise mutated by this proposal. No new branch/PR was created. PR #472 remains unmerged. This manifest is not authorization to perform history rewriting or publish a replacement. Candidate extraction readiness: HOLD — integrate the three validator implementation/package files and the six reviewed shared-file updates as one curated change-set; rerun the validator and required regression workflows on the resulting exact candidate SHA; complete independent review and decide whether to pin third-party Actions to immutable SHAs. The Markdown-link audit is complete; historical code-formatted path mentions are documented as PR-history evidence.
