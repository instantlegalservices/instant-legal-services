# ILS-AES Security and Revenue Protection Framework

Status: DESIGN / NOT ENFORCED
Related PR: #472
Decision posture: security-first, revenue-aware, fail-closed
Scope: ILS-AES agents, engineering proposals, testing, release recommendations and business analytics

## 1. Mission and non-negotiable priorities

ILS-AES must improve the reliability, security, customer experience and sustainable revenue of Instant Legal Services without exposing existing working systems to avoidable risk.

Priority order:
1. Protect customers, professionals, credentials, money and Production data.
2. Preserve existing working chains and service availability.
3. Protect payment integrity, pricing consistency and revenue records.
4. Improve conversion, retention, operational efficiency and contribution margin.
5. Optimize engineering speed and cost.

No revenue opportunity overrides security, legal compliance, customer consent, payment correctness, or the existing-chain no-touch rule.

## 2. Security control plane

### 2.1 Identity and access
- Separate observer, planner, isolated implementer, validator and human release-owner identities.
- Autonomous agents must never use the current canonical GitHub admin identity.
- No Production/TEST Supabase credentials, service-role keys, JWT signing secrets, payment secrets, backup keys or admin sessions in agent contexts.
- Short-lived, task-scoped credentials only in a separately provisioned disposable environment.
- Human approval for credential issuance, scope changes, revocation and any Production access.

### 2.2 Data protection
- Synthetic data only in agent workspaces.
- No customer, advocate, CA, CS, GST practitioner, HR professional, case, matter, document, payment or identity data copied into test workspaces.
- Encrypt approved artifacts in transit and at rest.
- Secret and personal-data scanning before artifact export.
- Retention minimization and verified workspace destruction.
- Never use legal case documents or personal information as general model-training data.

### 2.3 Runtime and supply-chain safety
- Default-deny network egress for isolated runners.
- Pin and verify runner images and dependencies.
- No privileged containers, host sockets, mounted user profiles or cloud metadata access.
- Static analysis, dependency scanning, secret scanning, SAST and software composition analysis before patch acceptance.
- Reproducible test evidence tied to exact commit and artifact hashes.
- Independent review for auth, RLS, payments, data access, migrations and security-sensitive changes.

### 2.4 Existing-chain protection
Existing working functions and chains remain read-only by default. No refactor, replacement, instrumentation, wrapper, migration, restart, redeployment, reconfiguration, disablement, deletion or parallel substitute without a separate explicit approval. A possible runtime impact is an automatic STOP condition.

## 3. Payment and revenue integrity

### 3.1 Payment invariants
- Preserve the existing UPI-only payment approach unless the owner separately approves a change.
- Never create a second payment route, shadow ledger, alternate order pipeline or duplicate webhook chain.
- Never change prices, fee calculations, refunds, credits, settlement logic, payment status transitions or invoice records autonomously.
- Payment state must be derived from verified provider/server evidence, not client-side success screens or model inference.
- Prevent duplicate processing through idempotency, unique transaction references and replay-safe event handling, subject to existing implementation review.
- Reconciliation must compare order, payment reference, amount, status, refund and ledger evidence without writing to live records.
- Flag mismatches for human review; never auto-correct live financial records.

### 3.2 Revenue protection
- Preserve existing approved prices and fee rules; no automatic discounts or repricing.
- Monitor funnel stages: service page view, enquiry start, form completion, payment initiation, verified payment, lead creation, service fulfilment and refund.
- Monitor failed/abandoned payments, duplicate payments, unmatched transactions, delayed fulfilment and refund ageing.
- Attribute revenue only to verified completed transactions, not clicks, form submissions or payment initiation.
- Report gross collections, refunds, net collections, fulfilment cost, professional payout, payment cost and contribution margin separately.
- Identify leakage and operational bottlenecks; proposals only until approved.

### 3.3 Business growth analytics
Initial analysis priorities may include:
- GST and recurring business compliance demand and retention.
- Bookkeeping, recovery, legal notices and cheque-bounce service funnel.
- Advocate and professional network availability and fulfilment.
- Repeat usage, service completion time, lead-to-paid conversion and customer satisfaction.
- Unit economics by service, district, channel and cohort where data is lawfully available and appropriately aggregated.

Revenue experiments must use approved scope, transparent pricing, customer consent, truthful claims and a rollback plan. No dark patterns, hidden charges, misleading legal guarantees, fabricated testimonials or pressure tactics.

## 4. Legal-service and professional integrity
- No fabricated legal advice, judgments, citations, case outcomes, professional credentials or service guarantees.
- Distinguish legal information from advice requiring advocate review.
- Respect professional independence and applicable rules on advocate advertising and solicitation.
- Do not publish or alter professional profiles, fees, claims, or client-facing legal content without authorized review.
- Preserve confidentiality and access boundaries for legal matters and documents.

## 5. Security and revenue monitoring indicators

All indicators are read-only until separately authorized.

### Security indicators
- Unauthorized access attempts and privilege changes
- Secret/PII detections in code, logs and artifacts
- Vulnerability severity and remediation age
- Dependency and runner image integrity
- Unexpected outbound network attempts
- Backup and restore evidence
- Authentication, authorization and RLS regression signals
- Production/TEST availability and error rates

### Revenue and service indicators
- Verified paid orders and net collections
- Enquiry-to-paid conversion by service
- Payment initiation-to-verification completion
- Duplicate, unmatched, failed and refunded payments
- Lead-to-fulfilment completion
- Fulfilment time and professional assignment delays
- Repeat customer rate and retention
- Contribution margin after direct fulfilment and payment costs
- Customer complaints and service quality

Every dashboard must label source, time window, completeness and whether a value is verified, estimated or unavailable. No invented numbers or extrapolated revenue presented as actuals.

## 6. Approval matrix

| Action | Agent authority |
|---|---|
| Read approved metadata and sanitized logs | Allowed |
| Detect and report security/revenue anomalies | Allowed |
| Draft code/docs in disposable workspace | Only after isolation gate passes |
| Run synthetic tests | Allowed after runner verification |
| Prepare a proposed pricing or revenue experiment | Draft only |
| Change prices, discounts, fee rules or payout rules | Human approval required |
| Write or reconcile live payment/ledger data | Human approval required; separate scoped procedure |
| Change auth, RLS, secrets, migrations or Edge Functions | Human approval required; independent security review |
| Access customer/legal matter data | Not permitted by default |
| Deploy to Production | Human approval required |
| Modify an existing working chain | Separate explicit approval required |

## 7. Stop and incident conditions

Stop the task, revoke the task credential and preserve sanitized evidence if:
- Any secret, personal data or legal matter content enters the workspace.
- Agent reaches a canonical repository, Production/TEST or payment endpoint.
- Payment totals, statuses, prices, ledger rows or payout values appear inconsistent.
- A patch changes a protected path or existing working chain.
- Security scan or test evidence is missing or ambiguous.
- A proposed growth change relies on misleading claims, non-consensual data use, hidden fees or unlawful solicitation.
- A release causes unexpected errors, payment mismatch, data exposure or material service degradation.

No automatic retry with broader access. Human incident owner decides containment and recovery.

## 8. Revenue evaluation standard

A revenue proposal must include:
- Customer problem and evidence source
- Target service/customer segment
- Existing baseline and measurement window
- Expected gross revenue and contribution impact, clearly labeled as estimates
- Direct costs, professional fulfilment costs, payment costs, refunds and support burden
- Legal, privacy, security and brand risks
- Experiment duration, success criteria and stop-loss/rollback conditions
- Required human approvals

Do not claim revenue lift until measured against a valid baseline. Do not optimize revenue at the expense of trust, fulfilment quality or legal accuracy.

## 9. Current implementation status

| Capability | Status |
|---|---|
| Security and revenue policy | Documented |
| Isolated agent credentials | Not provisioned |
| Hardened disposable runner | Not provisioned |
| Network egress enforcement | Not verified |
| Secret/PII scanning pipeline | Not configured |
| Payment read-only reconciliation baseline | Not established in this work |
| Revenue KPI baseline | Not established in this work |
| Agent write activation | HOLD |
| Production release | Human approval only |

This document is policy design, not proof of deployed controls or verified business performance.

## 10. Explicit non-actions

No prices, UPI settings, payment gateway, ledgers, payouts, customer records, CRM, database schema, RLS, Edge Functions, workflows, secrets, Production, TEST, website runtime or existing working chains were changed. No revenue experiment or live financial reconciliation was run.

## 11. Acceptance gate

Before enabling revenue-aware autonomous engineering:
1. Pass the disposable workspace security gate.
2. Establish a read-only, source-verified revenue baseline.
3. Prove payment and ledger access is read-only for agents.
4. Define service-level and financial anomaly thresholds with the owner.
5. Require independent security review for any code touching money, identity, customer data or legal matter confidentiality.
6. Require human approval for all live financial, pricing, data, and Production changes.
