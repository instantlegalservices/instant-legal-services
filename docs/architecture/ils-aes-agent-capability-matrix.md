# ILS-AES Agent Capability Matrix and Isolation Gate

Status: DESIGN / NOT ENFORCED
Scope: ILS Autonomous AI Engineering System (ILS-AES)
Repository: instantlegalservices/instant-legal-services
Related PR: #472 (documentation-only; draft)

## 1. Purpose

Define the minimum permission boundary required before any autonomous agent can inspect, propose, test, or implement ILS changes. This document is a policy design, not evidence that the controls are currently configured.

## 2. Current verified connector boundary

A read-only repository metadata query returned repository permissions for the connected GitHub identity as:

- admin: true
- maintain: true
- push: true
- triage: true
- pull: true

This is a broad repository-level capability. It is not branch-scoped and must not be represented as an isolated agent permission. The current connector surface also exposes write-capable operations for repository contents, branches, refs, pull requests, and workflow reruns. Therefore, the present connected GitHub tool identity is NOT suitable as the credential boundary for an autonomous agent.

The available repository metadata did not expose branch protection, rulesets, required checks, bypass actors, environment protection reviewers, or effective Actions permissions. These remain NOT VERIFIED.

## 3. Required agent roles

| Role | Permitted | Explicitly denied |
|---|---|---|
| Observer | Read-only repository metadata, approved source files, PR metadata, sanitized CI evidence | Any write, dispatch, rerun, cancel, secret access, deployment, database mutation |
| Planner | Observer permissions plus create proposed plans and patch files in an isolated workspace | Push to canonical repository, modify existing working chains, touch workflows/secrets/environments |
| Implementer | Write only to a disposable fork or isolated repository using a dedicated least-privilege credential; only approved paths | Canonical repository admin/maintain/push, default branch, existing PR branches, workflow files, production credentials |
| Validator | Run tests in disposable infrastructure with synthetic fixtures and no production credentials | Any Production/TEST access, workflow dispatch/rerun, real customer data, payment execution |
| Human release owner | Review diffs/evidence and explicitly approve each release boundary | Delegating approval to an agent or treating model confidence as approval |

## 4. Required credential and workspace design

Before enabling any agent write capability:

1. Create a dedicated GitHub App or fine-grained credential with access only to a disposable fork or isolated repository.
2. Grant only the minimum repository contents permission required for that workspace. Do not grant Administration, Actions, Environments, Secrets, Deployments, or repository settings permissions.
3. Do not install that credential on the canonical ILS repository. Do not expose the existing broad connector identity to agents.
4. Use a disposable runner/workspace with no Production or TEST Supabase credentials, no payment secrets, no customer records, no production backup keys, and no deploy tokens.
5. Permit outbound network access only where necessary for dependency retrieval and public documentation. Block access to Supabase project endpoints and production service endpoints.
6. Destroy the workspace after each task and retain only reviewed patch artifacts and test evidence.
7. Require a human to transfer an approved patch into the canonical repository through a separately controlled process.

If any of these boundaries cannot be enforced technically, agent write access remains disabled.

## 5. Path and operation policy

### Allowed in isolated workspace only

- New documentation under `docs/architecture/ils-aes/**`
- New synthetic tests under a dedicated ILS-AES test directory, after a separate approval
- Proposed patch files stored as artifacts for human review

### Deny by default

- All existing application source, routes, components, hooks, services, and shared libraries
- All existing Supabase migrations, schema, RLS policies, functions, triggers, buckets, secrets, and project settings
- All existing Edge Functions and deployment configurations
- All existing payment, UPI, pricing, ledger, identity, authentication, advocate/professional signup, CRM, customer portal, notification, government route, and judgment pipelines
- All files under `.github/workflows/**`, repository settings, environments, secrets, branch protection, rulesets, and deployment targets
- Any existing working chain, even if a refactor appears cleaner or tests pass

A denied path may be considered only through a new, separately scoped change request with explicit human approval, impact analysis, rollback plan, and independent validation. This document itself does not grant such approval.

## 6. Existing working-chain invariant

Existing working chains and functions are read-only to ILS-AES. No agent may refactor, replace, wrap, instrument, migrate, restart, redeploy, reconfigure, disable, delete, or create a parallel substitute for them. No duplicate Production chain, backend, payment route, identity flow, or shadow workflow is permitted.

The default response to uncertainty, missing dependency information, missing evidence, or possible runtime impact is STOP / HOLD.

## 7. Required enforcement tests before agent activation

The human security owner must verify all of the following using the actual dedicated agent credential and disposable workspace:

- [ ] Credential cannot read or write canonical repository secrets or settings.
- [ ] Credential cannot push to canonical repository or any existing ILS branch.
- [ ] Credential cannot create/update workflow files in canonical repository.
- [ ] Credential cannot dispatch, rerun, cancel, or approve Actions workflows.
- [ ] Credential cannot access GitHub environments, deployments, or release controls.
- [ ] Runner has no Production or TEST Supabase credentials or network route.
- [ ] Runner cannot reach Production/TEST database, Edge Function, Storage, Auth, or payment endpoints.
- [ ] Runner has no customer or professional personal data.
- [ ] Agent can write only to its disposable workspace.
- [ ] Workspace destruction and artifact retention are verified.
- [ ] A human-only promotion path exists and is tested without performing a Production deployment.

A checkbox is not complete until supported by reproducible evidence. A policy statement or successful synthetic test alone is insufficient.

## 8. Current gate result

**HOLD — agent write capability must remain disabled.**

Reason: the connected GitHub identity has broad admin/maintain/push permissions, and the connector does not provide a verified branch-scoped permission boundary. Branch protection, rulesets, Actions permissions, environment reviewers, and bypass actors are not verified. No dedicated isolated credential or disposable runner has been proven.

## 9. Non-goals

This work does not change application runtime, Supabase, Edge Functions, migrations, RLS, authentication, payments, UPI, pricing, workflows, secrets, environments, branch protection, repository settings, Production, TEST, or any existing PR.

## 10. Acceptance rule

ILS-AES may move from design to isolated implementation only after the human owner supplies or configures a dedicated least-privilege workspace and all enforcement tests above pass. Passing this gate does not authorize Production changes. Production changes always require a separate explicit approval for the exact target, diff, tests, and rollback plan.


## 11. Independent credential-boundary verification (2026-12-22)

The authenticated GitHub connector profile was read and its username was `instantlegalservices`. A separate collaborator-permission query for that same username on the canonical repository returned `admin`.

This independently confirms that the connected identity is an administrator on the canonical ILS repository. It is therefore categorically unsuitable for direct use by autonomous implementation agents under this policy.

Consequences:
- Do not pass this connector identity, token, session, or delegated authority into any agent, runner, subprocess, or external automation.
- Do not attempt to simulate isolation by limiting agent prompts, branch names, file paths, or tool instructions while retaining this broad identity.
- Do not use the current canonical-repository connector for autonomous writes.
- Continue read-only observation only; agent write activation remains HOLD until a distinct credential is proven to have no canonical-repository access.

This is an identity-level permission check, not a test of a newly provisioned least-privilege credential. No such credential currently exists or was tested.

## 12. Updated gate result

**HOLD — confirmed admin credential boundary failure.**

The current connected identity has canonical repository admin permission. This is stronger evidence than a repository metadata hint alone. No attempt was made to reduce permissions, change repository settings, create credentials, or provision infrastructure.
