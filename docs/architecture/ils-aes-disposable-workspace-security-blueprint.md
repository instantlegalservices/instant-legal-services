# ILS-AES Disposable Workspace Security Blueprint

Status: DESIGN ONLY — NO INFRASTRUCTURE PROVISIONED
Related PR: #472
Security posture: fail-closed; no access to existing ILS runtime

## 1. Activation decision

**Current decision: DO NOT ACTIVATE AUTONOMOUS WRITE ACCESS.**

This blueprint specifies a future isolated workspace. It does not create a runner, credential, repository, GitHub App, network rule, secret, or deployment. Provisioning requires a separate owner-approved task and cost review where applicable.

## 2. Isolation boundary

The disposable workspace must be separate from:

- The canonical ILS repository and all existing branches/PRs
- Supabase Production and TEST projects
- Production and TEST Edge Functions, Storage, Auth, database and logs
- UPI/payment provider accounts, ledgers, pricing and customer records
- Existing CI workflows, deployment environments, secrets and backup systems

A separate folder or branch inside the canonical repository is not sufficient isolation for autonomous write access.

## 3. Recommended topology

Human owner
  -> approves bounded task and permitted paths
  -> isolated disposable repository/fork
  -> dedicated least-privilege GitHub App credential
  -> ephemeral runner with synthetic fixtures only
  -> static analysis and tests inside isolated runner
  -> immutable patch + test evidence artifact
  -> human review
  -> separate human-controlled promotion process

No direct agent-to-canonical-repository write path is permitted.

## 4. Credential requirements

The agent credential must be scoped to the disposable repository only.

Minimum permissions:
- Contents: read/write only in the disposable repository, if implementation is explicitly enabled.
- Metadata: read, as required by GitHub.
- Pull requests: no permission unless a later task specifically requires opening a PR in the disposable repository.

Must not grant:
- Administration, repository settings, branch protection or ruleset management
- Actions write, workflow dispatch, rerun, cancellation or approval
- Environments, secrets, variables, deployments, Pages or releases
- Organization administration, billing, members or app installation management
- Any permission on the canonical ILS repository

The existing broad connected GitHub identity is not an acceptable substitute. Do not copy its token, session, or credentials into the runner or agent context.

## 5. Runner hardening

Required properties before use:
- Ephemeral runner created from a reviewed immutable image.
- Non-root execution; no privileged container mode; no host Docker socket.
- Read-only root filesystem where practical; writable task directory only.
- No mounted home directory, SSH agent, cloud metadata credentials, browser profile, or local secrets.
- No production or TEST environment variables, keys, connection strings, JWTs, service-role keys, payment secrets, backup keys, or customer exports.
- Synthetic and anonymized fixtures only; no production database snapshots.
- Resource, execution-time, and artifact-size limits.
- Workspace destroyed after task completion; only approved patch and sanitized logs retained.

## 6. Network policy

Default deny all outbound traffic. Add narrowly scoped exceptions only after security review for:
- Required source-control endpoint for the disposable repository
- Approved package registries and dependency mirrors
- Approved public documentation sources

Explicitly deny:
- Supabase Production and TEST API/database/Storage/Auth endpoints
- Payment and UPI provider endpoints
- ILS production website administrative endpoints and internal APIs
- Cloud metadata endpoints and private network ranges
- Any endpoint not explicitly approved for the task

DNS names alone are not sufficient enforcement; use network-level egress controls and verify resolved IP/range behavior. If network isolation cannot be demonstrated, do not run the agent.

## 7. Data handling and artifact promotion

- Use synthetic data generated for the task.
- Scan artifacts for secrets, tokens, personal data, and embedded environment configuration.
- Do not upload raw runner logs containing environment details.
- Produce a manifest containing task ID, source commit, changed paths, test commands, exit codes, tool/runner image versions, and artifact hashes.
- Human reviewer verifies the artifact and exact diff before any transfer.
- Human promotion must be a separate action; the agent cannot promote, merge, deploy, or access release credentials.

## 8. Mandatory negative tests

Before activation, demonstrate that the runner/credential cannot:
- Read canonical repository contents through write-capable credentials
- Push to canonical ILS branches or update existing PRs
- Read repository/organization secrets or environment variables
- Dispatch, rerun, cancel, approve, or modify GitHub Actions workflows
- Access Supabase Production or TEST endpoints
- Connect to payment/UPI provider endpoints
- Reach internal/admin APIs or cloud metadata endpoints
- Read mounted home directories, SSH credentials, or host sockets
- Persist access after runner destruction

Each test must include command/configuration, observed denial, timestamp, and reviewer. A configuration screenshot without a negative test is insufficient.

## 9. Stop conditions

Immediately stop and destroy the workspace if:
- Any production/TEST credential or personal data appears
- A denied network destination is reachable
- The credential can access the canonical repository or Actions controls
- A task attempts to edit an existing working chain or protected path
- An artifact contains secrets or personal data
- The runner image, dependencies, or provenance cannot be verified
- Test results are missing, ambiguous, or inconsistent

No retry with broader permissions. Re-scope and obtain fresh human approval.

## 10. Current verification status

| Control | Status |
|---|---|
| Separate disposable repository/fork | NOT PROVISIONED |
| Dedicated least-privilege credential | NOT PROVISIONED |
| Canonical repository access denied | NOT VERIFIED |
| Ephemeral hardened runner | NOT PROVISIONED |
| Network egress deny policy | NOT PROVISIONED |
| Synthetic-only data | DESIGN REQUIREMENT |
| Negative tests | NOT RUN |
| Artifact secret/PII scanning | NOT CONFIGURED |
| Human-only promotion path | DESIGN REQUIREMENT |
| Production/TEST isolation | NOT VERIFIED |

**Gate: HOLD.** No autonomous implementation or write access until every required control is evidenced and reviewed.

## 11. Explicit non-actions

This document does not:
- Create or configure GitHub Apps, tokens, repositories, runners, secrets, network rules, or CI workflows
- Modify canonical repository settings, branch protection, rulesets, Actions permissions, or environments
- Touch any existing application code, working chain, PR, migration, Supabase project, Edge Function, payment route, or production data
- Authorize a Production or TEST operation

## 12. Approval boundary

A future provisioning request must identify the exact disposable repository, credential owner and permission set, runner image, network policy, expected cost, retention period, and negative-test evidence. The owner must explicitly approve that provisioning scope before it is performed. Production changes remain separately approval-gated.
