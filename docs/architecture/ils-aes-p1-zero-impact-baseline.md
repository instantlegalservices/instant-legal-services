# P1 — Zero-impact engineering baseline

Date: 2026-12-22
Repository: instantlegalservices/instant-legal-services
Scope: Read-only inspection and documentation only
Related PR: #472

## Non-negotiable invariant

No existing working ILS chain or function may be modified, redeployed, reconfigured, migrated, restarted, or used as an experimental target by ILS-AES. A literal zero-risk guarantee cannot be mathematically proven for a live distributed system; therefore the engineering response is to avoid all runtime writes and to use isolated artifacts, read-only credentials, and explicit release gates.

## Actions performed

- Inspected repository default branch README and the existing `supabase/hardened_rls.sql` file as source context only.
- Queried the current open PR inventory. Existing open PRs include payment/UPI, professional registration, government-route authorization, GST, and other active workstreams. They are treated as protected, independent work.
- Rechecked the ILS-AES architecture PR #472 head commit status and workflow-run metadata.
- Rechecked Supabase Production and TEST health, advisor findings, migration ledgers and Edge Function inventories in read-only mode.

## Observed CI evidence for ILS-AES PR #472

The latest read-only query for the exact head commit returned one completed `pull_request` run named `Validate Advocate SEO Lifecycle` with conclusion `success`; the `push` query returned no runs and the combined commit-status endpoint returned no status records. This existing workflow's success is not evidence that ILS-AES-specific isolation, regression, or safety checks ran. CI for the ILS-AES acceptance criteria therefore remains UNVERIFIED / HOLD. Do not infer that the required checks passed, and do not merge this PR on the basis of an unrelated or insufficient workflow result.

## Protected boundaries

### GitHub
- Do not push to `main`.
- Do not edit existing workflow files, repository settings, branch protections, secrets, or environment configuration.
- Do not rebase, force-push, close, merge, or retarget existing PRs.
- ILS-AES changes remain confined to its own branch and PR.
- The AI Engineer must not edit, refactor, replace, instrument, reconfigure, redeploy, restart, or otherwise touch an existing working chain/function merely to simplify its own task or architecture.
- No new parallel production chain may be created as a workaround for understanding or repairing an existing chain. First map the existing chain read-only; if a change is genuinely required, isolate the proposal and obtain explicit operator approval before touching any existing runtime path.
- Agent permissions must be deny-by-default: no Production credentials, no Supabase mutation/deployment capability, no repository settings or workflow writes, and no write access to unrelated branches/PRs. Tool-level enforcement must be verified before agent execution; a written policy alone is insufficient.
- If the scope, dependency graph, or blast radius is uncertain, the agent must stop and request human review rather than experiment.

### Supabase
- No SQL execution, migration application, schema changes, RLS/policy/function/view changes, storage operations, Auth configuration changes, Edge Function deployment, secret changes, or scheduled-job changes.
- Existing Production and TEST Edge Functions are inventory-only. No invocation or redeployment is authorized by this baseline.
- Do not blanket-revoke SECURITY DEFINER grants or rewrite views/RPCs. First map callers, role expectations, RLS behavior, and regression coverage in a disposable environment.

### Runtime and business operations
- No customer, advocate, professional, admin, matter, judgment, payment, UPI, notification, GST, or government-route workflow is to be used for experiments.
- No real customer data, legal documents, payment credentials, access tokens, or secrets may enter agent prompts, test fixtures, logs, or artifacts.
- No background monitor or automation is considered active merely because its architecture has been documented.

## Read-only workflow inventory findings (partial)

A targeted GitHub code search surfaced existing workflow files, and five were inspected on `main`. This is a sample, not a complete authoritative inventory; code-search results were capped and the connector does not expose a complete workflow-list endpoint in this session.

- `.github/workflows/deploy-pages.yml`: pushes to the `github-pages` environment and requests `pages: write` and `id-token: write`. This is a deployment path and is strictly outside AI-agent permissions.
- `.github/workflows/generate-seo-pages.yml`: scheduled, manually dispatchable and main-push triggered; requests `contents: write`, uses repository secrets, commits generated SEO output and pushes. This is a repository mutation path and must not be modified or invoked by ILS-AES.
- `.github/workflows/encrypted-production-backup.yml`: manual dispatch has a `production-backup` job that reads Production database/Storage credentials and creates an encrypted backup. It is sensitive Production infrastructure and must remain unavailable to AI agents.
- `.github/workflows/validate-advocate-seo-lifecycle.yml`: read-only contents permission and synthetic local fixture tests; one observed run for an earlier ILS-AES PR commit succeeded, but that does not establish ILS-AES safety acceptance.
- `.github/workflows/test-upi-payment-ledger.yml`: tests a TEST-only UPI ledger SQL contract; no payment or Supabase environment access was established from the inspected workflow text.

**Mandatory agent boundary:** AI agents must not edit, dispatch, rerun, cancel, or alter any existing workflow, including the workflows listed above. They must not receive GitHub Actions write permission, repository secrets, environment approvals, Pages deployment permission, or Production backup credentials. Existing workflows are protected infrastructure. Any future AI-AES-specific CI must be separately reviewed and proven isolated before it is enabled; do not add it by modifying existing workflow files.

**Branch protection:** still NOT VERIFIED. Repository metadata confirms the linked GitHub connection has broad repository permissions, but this does not reveal branch-protection rules. Broad connector permissions must not be interpreted as permission for an AI agent. A human owner must verify branch protection and the exact allowed branch write boundary using GitHub's repository settings.

## P1 gate results

| Gate | Result | Reason |
|---|---|---|
| Existing architecture baseline | PASS (read-only) | README and selected security script inspected |
| Environment health baseline | PASS (read-only) | Production and TEST reported ACTIVE_HEALTHY |
| Existing PR collision awareness | PASS | Open PR inventory inspected; independent workstreams remain untouched |
| CI verification for #472 | HOLD | One existing Advocate SEO lifecycle run succeeded, but no combined status records or ILS-AES-specific checks were verified |
| Workflow inventory and branch protection verification | PARTIAL / NOT VERIFIED | Five existing workflows inspected; inventory is incomplete and branch protection remains unreadable through the available connector |
| Automated regression baseline | NOT RUN | No local checkout or safe isolated test runner established in this pass |
| Runtime mutation safety | PASS | No runtime writes, deployments, migrations, or function invocations performed |

## Required next steps before any code agent is enabled

1. Obtain the repository's authoritative workflow inventory and branch-protection settings through a read-only GitHub view.
2. Establish a disposable, isolated test runner that cannot access Production credentials or endpoints.
3. Define baseline tests for the existing critical journeys from the repository's current test suites; do not create replacement journeys.
4. Validate the agent workspace can only write to its own branch and cannot call Supabase mutation/deployment tools.
5. Enforce the no-touch rule at tool/credential level: existing runtime chains and functions are read-only to agents; no agent can create a parallel production chain, change an existing contract, or alter unrelated PRs without a separate explicit approval.
6. Require a documented dependency map and blast-radius review before any proposal that might touch an existing working chain.
7. Require independent verification and an explicit operator approval before expanding capabilities.
8. Have the repository owner verify branch protection, required checks, bypass actors, environment reviewers, and workflow permissions directly in GitHub settings.

## Stop conditions

Immediately stop the affected agent and preserve evidence if:
- a change touches a protected file/path or an unrelated PR branch;
- an agent requests Production credentials or direct database privileges;
- a test requires real customer/payment/legal data;
- a baseline critical journey regresses;
- the deployment target cannot be positively identified;
- a rollback path or exact commit/deployment identity is missing.

## P1 conclusion

P1 is partially complete. The architecture and read-only baseline are recorded, but CI and repository-policy verification remain open. No existing ILS runtime chain was intentionally changed. The next safe action is to complete the missing read-only GitHub policy/workflow inventory; only after that should isolated CI validation be considered.
