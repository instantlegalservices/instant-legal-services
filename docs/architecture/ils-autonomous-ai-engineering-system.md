# ILS Autonomous AI Engineering System (ILS-AES)

Status: Architecture foundation / documentation-only
Target repository: instantlegalservices/instant-legal-services
Operating model: Maximum autonomy in isolated development and verification; hybrid deployment; controlled Production protection.

## Mission

Build a continuously operating engineering system for ILS that observes approved technical signals, detects and prioritizes failures, investigates root causes, proposes and implements changes in isolated workspaces, runs independent verification, and prepares auditable releases. It must preserve the existing ILS architecture and working customer, advocate, professional, admin, legal research, payment, CRM, and GST workflows.

This document is a design baseline, not authorization to change Production or to create a new parallel product stack.

## Existing-system constraints

1. Keep the current GitHub repository and mainline as the source of truth.
2. Preserve the existing Supabase Production and isolated TEST projects. Never infer project identity from display names alone; maintain an explicit, reviewed environment registry.
3. Do not introduce a second production backend, duplicate auth system, payment gateway, CRM, or parallel user-facing workflow.
4. Reuse existing CI, test suites, Edge Functions, logs, and release-gate evidence where they are trustworthy.
5. Treat existing PRs, migration history, runtime state, and CI evidence as authoritative inputs to reconcile; do not silently supersede or auto-merge them.
6. Production database migrations, Edge Function deployments, secrets, auth/RLS changes, payment changes, destructive operations, and customer-data actions require a human approval gate.
7. No agent may read or expose secrets, private customer/legal documents, access tokens, payment credentials, or personal data beyond the minimum approved task scope.

## Non-negotiable no-touch rule for existing working chains

ILS-AES is not authorized to alter an existing ILS working chain or function merely because a change appears cleaner, faster, easier to test, or architecturally preferable.

- Existing working chains/functions are read-only to all AI agents by default. This includes source files, caller contracts, APIs/RPCs, database objects, triggers, Edge Functions, scheduled jobs, secrets, configuration, workflow definitions, payment/UPI, CRM, professional/advocate, notification, GST, judgment and government-route flows.
- No agent may refactor, replace, instrument, wrap, migrate, restart, redeploy, reconfigure, disable, or delete an existing working component without a separately approved change request.
- No agent may create a parallel Production chain, duplicate backend, alternate payment route, replacement identity flow, or shadow workflow as a workaround.
- First perform read-only dependency mapping: callers, data contracts, role/RLS assumptions, downstream consumers, scheduled triggers, environment binding and rollback dependencies.
- If an existing chain truly needs a change, the agent may prepare a proposal and isolated patch only after explicit operator approval of the exact scope, target, tests and rollback plan. Production changes remain separately approval-gated.
- Tool permissions must enforce these boundaries: no Production credentials, no Supabase mutation/deployment tools, no GitHub Actions write/dispatch permission, no repository settings access, and no write access to unrelated branches or PRs.
- Any uncertainty about impact, ownership, target environment or blast radius is a hard stop. The agent must preserve evidence and request human review.
- A successful test or an AI confidence score does not grant permission to touch a protected chain.

## Target architecture

### Layer A — Signal collection
- GitHub: PR/commit/CI status, changed paths, workflow failures, dependency alerts, branch protection state.
- Supabase: project health, security/performance/health issues, Edge Function deployment metadata, read-only logs, migration ledger.
- Public application probes: availability, latency, critical route health, and synthetic journeys using dedicated non-production identities and synthetic data.
- Operational signals: scheduled pipeline health, failed jobs, queue backlogs, storage cleanup status, and monitoring heartbeat.

Use least-privilege read-only credentials for observation. Do not collect raw legal matter contents or payment secrets into agent prompts.

### Layer B — Event and evidence normalization
Normalize every finding into an incident record:
- incident_id, source, environment, detected_at, severity, confidence
- affected_component, evidence_refs, sanitized_error_signature
- suspected_root_cause, blast_radius, duplicate_key
- proposed_test, owner_agent, status, approval_class
- patch_branch, pull_request, CI_evidence, resolution and rollback reference

Deduplicate by stable error signature and component. Preserve source evidence and timestamps. Redact PII and credentials before persistence or model use.

### Layer C — Orchestration and policy
A deterministic policy engine, not an LLM, enforces:
- environment allowlists and agent capabilities
- task budgets, timeouts, concurrency limits, retry ceilings
- severity and approval classification
- change-size and file-path restrictions
- CI/test requirements and merge eligibility
- maintenance windows, kill switch, and rollback readiness

LLMs may plan and write candidate patches. They cannot grant themselves permissions or override policy.

### Layer D — Agent workforce
1. Chief Engineer / Orchestrator — triage, dependency graph, task assignment, evidence synthesis.
2. System Auditor — architecture and configuration drift.
3. Bug Hunter — issue clustering and reproduction hypotheses.
4. Backend Engineer — API and Edge Function patches in isolated branches.
5. Frontend Engineer — UI and browser regressions.
6. Database Engineer — schema analysis and migration proposals; no direct Production DDL.
7. Security Engineer — threat modeling, dependency and permission review.
8. QA Engineer — test selection, execution, regression and negative tests.
9. SEO Engineer — crawl/indexability and structured-data checks.
10. Performance Engineer — latency, resource and query analysis.
11. Integration Engineer — CRM, UPI, notifications and third-party contract tests.
12. Release Manager — evidence checklist, PR preparation, release notes and approval routing.
13. Product Intelligence Agent — proposes measurable improvements; cannot independently change legal/business policy or pricing.

Each agent receives a narrowly scoped tool allowlist, a task-specific context pack, and a required output schema. Agents do not share unrestricted credentials.

### Layer E — Delivery and feedback
- Create a dedicated short-lived branch per task from the current reviewed mainline.
- Run static checks, unit tests, integration tests, security checks and relevant browser/E2E regressions.
- Require an independent reviewer agent to inspect the diff and test evidence.
- Open a PR with risk, scope, evidence, affected workflows, and rollback plan.
- Merge only when required checks pass, branch is current, review is complete, and repository policy allows it.
- Deploy to TEST first; verify real runtime behavior and environment-specific dependencies.
- Production release requires explicit human approval and a verified rollback path.
- Monitor after release and automatically roll back only where a pre-authorized, deterministic rollback mechanism is proven safe; otherwise page the human operator and freeze further changes.

## Autonomy and approval matrix

| Activity | Autonomy |
|---|---|
| Read-only monitoring, triage, deduplication | Automatic |
| Root-cause hypotheses and test plans | Automatic |
| Documentation and test-only changes | Automatic in isolated branch |
| Application code changes | Automatic in isolated branch, PR required |
| TEST deployment | Automatic only after policy and CI gates pass |
| Production code merge/deploy | Human approval |
| Production schema, RLS, auth, secrets, payment or destructive changes | Human approval; independent review required |
| Pricing, legal content/policy, client communications, assignments or financial actions | Human approval |
| Emergency stop / freeze | Automatic on critical integrity or security signal |

## Security and safety controls

- Separate credentials for observation, branch writes, TEST deployment, and Production release.
- Short-lived tokens where supported; secret manager only; no secrets in source, logs, prompts, PRs or artifacts.
- Human-approved environment registry; Production identifiers are protected configuration, not model-generated text.
- Explicit tool allowlists; no shell, arbitrary network, SQL, or deployment access unless the task policy grants it.
- PII minimization, prompt-injection isolation for logs/issues/docs, output validation, and provenance tracking.
- Signed/auditable agent actions, immutable event history, idempotency keys and replay protection.
- Concurrency locks per repository/environment/component; one active writer per protected target.
- Budget ceilings, model fallback policy, circuit breakers, rate limits and kill switch.
- Backup/restore and rollback drills before any Production write capability is enabled.

## Initial implementation sequence

### Stage 0 — Read-only baseline (first)
- Confirm repository mainline, active PRs, CI workflows and branch protections.
- Confirm Production and TEST project mapping and capture baseline health, migration and Edge Function inventory.
- Inventory existing tests and release gates; distinguish genuine runtime evidence from synthetic/fixture-only evidence.
- Produce a gap register and do not modify application behavior.

### Stage 1 — Foundation
- Add versioned architecture and policy documents.
- Define environment registry and capability matrix without embedding credentials.
- Define incident/event contracts and sanitized evidence format.
- Add CI checks for policy/config schema and documentation integrity.

### Stage 2 — Read-only monitor
- Implement scheduled collectors for GitHub and Supabase health/log metadata.
- Store deduplicated findings with retention and redaction.
- Add heartbeat, alerting and operator dashboard.
- Verify collector failures cannot block ILS runtime.

### Stage 3 — Agent workspace
- Provision isolated branch/worktree execution with task-specific context and tool permissions.
- Add planning, patch generation, independent review, and PR creation.
- Require deterministic test plans and change manifests.

### Stage 4 — TEST autonomy
- Enable approved TEST deployments only.
- Run targeted and full regression suites; capture deployment hash and runtime evidence.
- Exercise rollback and kill switch.

### Stage 5 — Controlled Production delivery
- Enable release preparation only after Stage 4 acceptance.
- Human approval remains mandatory for Production changes.
- Require backup, migration provenance, rollback, monitoring and post-release acceptance evidence.

### Stage 6 — Continuous improvement
- Tune detection quality, reduce false positives, improve test selection and optimize costs.
- Add product/SEO/performance proposals with measurable acceptance criteria.
- Reassess permissions quarterly and after every incident.

## Initial acceptance criteria

- No Production writes or deployments during Stages 0–4.
- Every detected issue has source evidence, environment, severity, and deduplication identity.
- A collector outage does not affect customer-facing ILS services.
- No secret or raw customer/legal data appears in agent context, logs, PRs or artifacts.
- Agent-generated changes are isolated, reproducible, reviewed and linked to CI evidence.
- TEST release evidence is tied to the exact commit and deployment hash.
- Production approval is enforced outside the LLM and cannot be bypassed by prompt or tool output.
- Kill switch freezes all write-capable agents.
- Existing critical ILS workflows pass regression tests before and after any approved release.

## Known baseline risks to resolve before implementation

The initial read-only platform inspection surfaced Production security findings including two SECURITY DEFINER views, several SECURITY DEFINER RPC exposure warnings, and disabled leaked-password protection. These are audit findings only; they must be reviewed against intended ILS access contracts before any remediation. Do not blanket-revoke or rewrite existing RPCs because some may intentionally support controlled client/advocate portal workflows.

The isolated TEST environment has a large migration history and many test harness functions. Treat its migration ledger and synthetic evidence carefully; do not interpret synthetic fixtures as proof of genuine customer, payment, notification, or government-route end-to-end behavior.

The current repository has numerous open PRs, including changes with explicit provenance or deployment holds. The autonomous system must first learn and respect these release gates rather than merge or replace them.

## Operational non-goals

- No self-modifying production agent.
- No autonomous production database migration.
- No autonomous payment, refund, payout, legal filing, client messaging, or case assignment.
- No autonomous changes to legal advice, statutory interpretation, service prices, or business policy.
- No claim of 100% correctness or zero human oversight.

## Definition of done

ILS-AES is considered operational only when it can continuously monitor approved signals, generate evidence-backed incidents, independently reproduce selected failures, create and verify isolated patches, open reviewable PRs, deploy safely to TEST, and enforce human approval for Production release — with audit trails and a tested emergency stop.
