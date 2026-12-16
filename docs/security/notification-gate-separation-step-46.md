# Notification gate separation — Step 46

## Decision

The notification release contract is split into two non-interchangeable paths:

- **Synthetic in-app readiness:** `ils_notification_synthetic_in_app_gate_evaluate()` returns `READY` only when a consumed, token-bound TEST handoff matches an isolated synthetic event and an undelivered `IN_APP` projection. It is diagnostic readiness only.
- **Genuine external delivery:** `ils_notification_e2e_release_gate_evaluate()` and the canonical critical-path summary require real-provenance Notification E2E evidence, explicit operator approval, an external-provider invocation, a sent-message assertion, and a non-empty provider receipt identifier.

## Non-promotion guarantees

- Synthetic in-app results are written only to a dedicated diagnostic decision table.
- The event's UUID correlation ID must exactly match the consumed handoff correlation stored as text in TEST; malformed text is rejected safely and a mismatch returns HOLD.
- The synthetic evaluator never inserts canonical E2E evidence, changes the critical-path evidence registry, or returns `GO`.
- `SYNTHETIC_READY` and `delivered_at IS NULL` are explicitly not delivery receipts.
- Synthetic preflight flags must remain false for customer data, real recipients, message send, external delivery, and provider invocation.
- Genuine delivery remains `HOLD` until path-bound evidence satisfies the active provenance contract, external provider invocation/message/receipt are independently recorded, explicit operator preflight approval exists, and the latest completed notification harness has at least seven passes with zero failures or destructive attempts.
- The genuine evaluator retains the TEST schema's existing evidence-registry, active-contract, quarantine, and latest-harness-run checks; the new external-provider proof is additive and must not replace those controls.

## Scope and safety

- TEST stores handoff `correlation_id` as text while the isolated event stores it as UUID; the evaluator validates UUID text before casting, and CI mirrors the actual text type.
- The isolated TEST project lacked the strict `ils_e2e_detail_uuid(text,text)` parser required by the canonical summary; the migration now installs a restricted, immutable parser and tests valid, malformed, and unsupported-key inputs.
- All SQL is under `supabase/test-only/`; use only the disposable PostgreSQL 16 CI fixture before considering isolated TEST application.
- No TEST migration, Edge Function deployment/invocation, handoff creation, notification send, provider call, customer data access, or Production operation is part of this PR.