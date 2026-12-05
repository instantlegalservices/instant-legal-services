# GST / ILS professional tool execution lifecycle audit

**Status:** audit and implementation contract only. No browser code, UI, pricing, checkout, UPI, Supabase schema, or deployment changes are made by this document.

## Audited source snapshot

- `assets/ils-tools.js` on `main`: blob `e1a50d315663b60c5b6f7a1d53a8a751e4f7d192`
- `assets/ils-tools-catalog.js` on `main`: blob `49bb2e6b8c5dfbdf7f2a615eb849435876b55c06`
- Current reservation/settlement SQL contract: PR #264, migration `20261201190000_gst_professional_tool_usage_reserve_settle.sql`

## Findings verified in source

1. The tool catalogue contains **208 entries and 207 unique slugs** in the audited snapshot.
2. `open(slug)` calls `consumeProfessionalToolUse(slug)` before it resolves and renders the tool handler. The RPC `ils_consume_professional_tool_use` increments `free_used` immediately. Therefore opening a tool consumes a use even if the user never runs it, closes it, or validation prevents an output.
3. The current open gate is global to tool opening; it does not wrap each user-triggered calculation, generation, reconciliation, AI request, or document operation.
4. `logRun()` writes history to `tool_runs`; it is not a success receipt and does not settle a reservation. It is best-effort and catches errors.
5. The audited file has 52 `logRun()` call sites (excluding the helper declaration), 42 distinct hard-coded slugs, and 26 hard-coded slugs that exactly match catalogue slugs. There are also dynamic-slug call sites, so this count is not a complete execution-coverage count.
6. The handler map contains 137 explicit slugs; the code also falls back to `genericGuided(tool)` for catalogue items without an explicit handler.
7. Some catalogue items intentionally share a renderer. For example, `gst-hsn-sac-finder` and `gst-rate-finder` both use `gstClassificationFinder`. Billing and audit identity must therefore remain the exact catalogue slug, not the renderer name or a generic operation label.
8. The existing quota gate fails open on RPC/network errors (`ok:true, eligible:false, degraded:true`). This preserves access but can bypass the professional free-use limit during a quota-service outage. A production-safe policy must be explicitly decided and tested; do not silently change this behavior in the audit phase.

## Required target lifecycle

For each catalogue slug that is eligible for the professional allowance:

1. **Open tool:** read quota status only. Never reserve or consume a use on open.
2. **User action:** immediately before the actual computation/generation/reconciliation starts, request an authenticated reservation using the exact catalogue slug, a fresh idempotency key, and a canonical SHA-256 request fingerprint.
3. **Reservation decision:** execute only when the server returns `can_execute=true`. A replay with `can_execute=false` must never run the action a second time.
4. **Success:** settle `succeeded` only after the handler has validated and rendered a usable output (or completed the defined file operation). The server alone increments the counter.
5. **Handled failure:** settle `failed`; it must not consume a use. Validation failures that occur before reservation should not reserve anything.
6. **Uncertain client/network outcome:** do not blindly create a second reservation or repeat the action. Reconcile the original idempotency key/reservation status; rely on server expiry only as a recovery backstop.
7. **Refresh/retry/double-click:** disable duplicate in-flight actions and reuse the same operation identity for retries of the same user intent. A genuinely new action receives a new key.
8. **Privacy:** never place raw GST returns, invoices, PAN/GSTIN, names, phone numbers, bank data, document text, or other taxpayer/client data in idempotency keys, fingerprints, or usage events. Fingerprint only a canonical, minimal operation descriptor; keep business payload in the existing secure processing path.
9. **Public/non-member users:** retain the existing public paid/free policy. The 50-use allowance is exclusively for approved, verified, onboarded ILS professionals linked to the authenticated user.
10. **Payment:** preserve the existing UPI payment, proof submission, verification, and unlock flow. Do not introduce a replacement payment provider or alter checkout as part of quota work.

## Coverage matrix required before enabling the new client flow

Build a generated, reviewed registry keyed by exact catalogue slug with:
- handler kind (calculator, reconciliation, document/PDF, AI, checklist/guided workflow, etc.);
- the actual user-triggered action callback(s);
- validation boundary and definition of a successful output;
- whether the operation is local-only or invokes a server/AI/file service;
- exact slug used for reservation, settlement, and usage event;
- explicit treatment of tools that are not executable actions (view-only/help pages).

Do not infer action coverage from `logRun()`, the handler map, or shared renderer names alone. Every one of the 207 unique slugs must be classified; unsupported/unwired items must not silently consume a professional use.

## Mandatory acceptance tests

- Opening every tool does not reserve or consume a use.
- One successful user action consumes exactly one use.
- Invalid input before execution consumes zero.
- A handled execution failure consumes zero.
- Repeated click/retry with the same idempotency key executes once and consumes at most one use.
- A failed reservation can be retried with a new operation key after the original is settled.
- Same renderer with different catalogue slugs records the exact clicked slug.
- Active reservations count against available allowance; expired reservations release it.
- The 50th successful operation is allowed; the 51st is blocked for the professional member.
- Non-member/public behaviour and existing UPI checkout/proof/verification/unlock remain unchanged.
- Browser refresh, tab closure, offline transition, timeout, and settlement retry are exercised.
- No raw client/taxpayer data appears in quota events, fingerprints, or idempotency keys.

## Release gates and safety boundaries

- PR #264 SQL contract CI PASS is disposable PostgreSQL evidence only; it is not hosted Supabase TEST E2E.
- TEST currently has no genuine approved/verified professional identity available for a real-account E2E. Do not claim that test has passed until a controlled approved identity is provisioned and the full flow is exercised.
- Do not wire the new client flow until the migration chain is reviewed, applied to TEST under controlled approval, and real TEST E2E covers the acceptance tests above.
- Do not merge or deploy Production as part of this audit.
- No UI redesign or changes to existing working tool renderers are authorized by this document.
