# ILS Safe Upgrade & Maximum-Completion Rulebook

**Status:** Active engineering operating rule  
**Adopted:** 2026-12-15  
**Applies to:** All ILS website, application, API, Supabase, Edge Function, payment, document, SEO, CRM, advocate, GST, judgment, infrastructure and release work.

## 1. Core mandate

Every work step must finish the maximum amount of logically related, safely verifiable work possible in that step. Do not stop at a plan, audit, list of recommendations, or partial diagnosis when implementation and verification can safely be completed with available access.

The objective is to improve the existing ILS system incrementally while preserving every existing working chain and function.

## 2. Non-regression is mandatory

- Treat existing production behavior, database contracts, routes, pricing, payment flow, customer records, identity, storage, and integrations as protected.
- Prefer the smallest targeted change that fixes the verified cause.
- Do not rewrite, replace, rename, remove, or refactor unrelated working code.
- Preserve existing API/RPC shapes, URLs, identifiers, service slugs, pricing semantics, role boundaries, and backward compatibility unless a separately reviewed migration is essential.
- Add compatibility adapters or feature-gated paths where safer than changing existing consumers.
- Never silently downgrade security, validation, accessibility, language support, or data quality.
- Do not claim a chain is preserved merely because a unit test passes; run relevant integration and browser regression checks.

## 3. Required execution loop for every step

For each task, execute this loop as far as access and safety allow:

1. **Recover context:** inspect current main, open PRs, recent commits, active workflows, related files, migrations, environment boundaries, and prior decisions. Do not duplicate existing work.
2. **Map dependencies:** identify callers, consumers, RPC contracts, schema dependencies, feature flags, pricing sources, auth/RLS rules, storage paths, and downstream workflows.
3. **Establish baseline:** identify current behavior and tests before changing code. Record what is known, unknown, and blocked.
4. **Prioritize:** fix the highest-impact verified defect first; group tightly related fixes to avoid repeated cycles, but keep unrelated or risky changes separate.
5. **Implement:** make the smallest complete change on an isolated branch. Include tests, documentation, observability, and rollback/compatibility handling where appropriate.
6. **Verify:** run syntax/lint/type checks, unit tests, integration tests, browser/E2E tests, security/RLS checks, and relevant existing regression suites. Test success, failure, pending, retry, duplicate, stale-data, and unauthorized cases where applicable.
7. **Review:** inspect the complete diff for accidental changes, secrets, PII, unsafe logging, dependency drift, migration hazards, and regressions.
8. **PR:** create or update a focused PR with scope, evidence, limitations, risk, deployment plan, and rollback instructions.
9. **Merge when earned:** if the user has authorized merge, merge only when current-head required checks pass, review findings are resolved, dependencies are satisfied, and no safety/release blocker remains. Use the expected head SHA to prevent merging a changed head accidentally.
10. **Post-merge verify:** verify the merge commit, resulting main state, required checks, and any safe read-only runtime evidence. Production deployment or data mutation remains separately controlled by the relevant authorization and release gates.
11. **Close the loop:** report completed work, exact evidence, PR/commit links, remaining blockers, and the next highest-value action. Then continue with that action when possible.

## 4. Maximum-work-per-step rule

- Each user “Next” means continue execution, not repeat the roadmap.
- Complete all logically related safe work available in the current step: inspect, fix, test, review, document, PR, and merge when all gates pass.
- Do not ask the user to repeat context or approve routine source-only fixes already covered by the user's standing authorization.
- Do not create unnecessary PRs for trivial documentation/test changes when they can safely accompany the related implementation.
- Do not leave a task at “identified” if the root cause can be fixed and verified.
- If blocked, complete independent safe sub-work and clearly isolate the exact blocker. Never fabricate evidence or mark incomplete work done.
- Do not start broad unrelated initiatives while a critical broken customer journey or release blocker remains unresolved.

## 5. Environment and change boundaries

- **Source-only:** may be changed on an isolated branch and validated in CI.
- **TEST:** use only after confirming the exact TEST project, schema/migration baseline, and test-data isolation. Avoid real customer or financial data.
- **Production:** default to read-only inspection. No production database writes, migrations, Edge Function deployments, secrets/configuration changes, pricing changes, UPI changes, payment actions, customer notifications, or releases without the applicable explicit release authorization and completed gates.
- Never infer that TEST schema is equivalent to Production.
- Never reconstruct missing historical migrations by guessing. Recover canonical provenance or produce an independently reviewed, evidence-backed schema reconstruction plan.
- Never run real payments, payouts, refunds, customer messages, or irreversible operations as synthetic tests.

## 6. Payment, order and document safeguards

For every paid journey, preserve and verify the complete chain:

**Current authoritative price → customer confirmation → server-created order → exact amount/currency/payee → payment proof → server-side verification → entitlement/unlock → correct document generation → download/access → CRM/admin audit trail.**

- Server-side pricing and payment status are authoritative; never trust browser-supplied amounts or success callbacks.
- Pending, rejected, mismatched, expired, duplicate, replayed, or unverified proof must never unlock paid content.
- Ensure idempotency and order/customer/service binding.
- Test every pricing tier and each materially different document path, or explicitly justify representative coverage with shared-path proof and tier-specific assertions.
- Verify PDF contents, selected service, original inputs/results, language/Unicode rendering, order reference and amount—not only the PDF signature or download event.
- Preserve the existing ILS UPI-only payment arrangement unless the user explicitly changes it.
- Never change live pricing or payment destination as part of an unrelated code fix.

## 7. Security, privacy and legal accuracy

- Preserve least privilege, RLS, server-side authorization, empty search_path for privileged SQL functions, secret isolation, and separation of duties.
- Fail closed on auth, verification, schema, pricing, or evidence errors.
- Minimize personal and legal-document data; do not log sensitive contents or expose private records in public pages.
- Keep AI legal output evidence-grounded, cite authoritative sources, state uncertainty, and do not guarantee outcomes or replace professional judgment.
- Respect applicable Indian law, professional-conduct requirements, privacy obligations, and platform policies.
- Do not publish thin, doorway, duplicated, or misleading SEO pages.

## 8. CI and release evidence

- A workflow queued, pending, cancelled, skipped, or missing is not a pass.
- Check the latest PR head SHA, not an earlier commit.
- Required checks must be completed successfully; investigate failures rather than rerunning blindly.
- Synthetic mocks prove only the mocked contract. They do not prove real customer payment, live Production delivery, or external provider success.
- Separate source/CI evidence, TEST evidence, and Production evidence in every report.
- Keep PRs unmerged when required provenance, security, end-to-end, or deployment gates remain unresolved.

## 9. Priority order

Unless a verified incident requires a different order, prioritize:

1. Protect existing live customer journeys and security.
2. Complete payment/order/document delivery and CRM linkage.
3. Resolve critical release gates and data integrity.
4. Improve existing GST, legal tools, advocate/client portals, and judgment pipelines.
5. Improve SEO acquisition and visitor-to-paying-customer conversion.
6. Add retention, subscriptions, automation, analytics, and new capabilities.

## 10. Definition of done

A step is complete only when:
- the intended behavior is implemented;
- existing relevant behavior is regression-tested;
- failure and unauthorized paths are tested;
- the diff is reviewed;
- current-head CI is green;
- environment-specific evidence is accurately labeled;
- the PR is merged only if all applicable gates pass; and
- remaining blockers and next action are explicitly recorded.

**Permanent operating principle:** Maximum safe completion in every step; zero avoidable regression; no false claims of completion.
