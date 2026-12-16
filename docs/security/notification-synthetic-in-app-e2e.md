# Notification synthetic in-app E2E

This path verifies only the isolated in-app notification projection for the fixed TEST synthetic actor. It is deliberately separate from the genuine NOTIFICATION_E2E release contract.

## Controls

- Exact TEST Supabase hostname and valid JWT are required.
- Actor must be the dedicated TEST synthetic user with confirmed email and synthetic metadata.
- A token-bound, consumed one-time handoff with the same correlation ID is required.
- Notification preflight must remain synthetic-only, with real external delivery, real recipient data, real message send, customer data and external provider invocation all disabled.
- Only the fixed \`STATUS_REMINDER\` synthetic event is ingested through the existing service-role-only synthetic ingress.
- The consumer may create only the fixed synthetic event-log row and the synthetic user's IN_APP projection. The result is re-read and verified.
- The event is idempotent by handoff correlation. No external provider, dispatch queue, email, SMS or real customer record is used.

## Evidence boundary

A ready in-app projection is not a delivered notification receipt. The endpoint returns \`in_app_delivery_verified=false\`, \`external_delivery_verified=false\`, \`canonical_evidence_created=false\`, and \`gate=HOLD\`.

The existing \`ils-notification-e2e-real\` endpoint remains fail-closed. The genuine NOTIFICATION_E2E contract still requires independently verified delivery evidence and is not relaxed by this synthetic test path.

No endpoint invocation, handoff issuance, identity creation, release-gate evaluation, or Production change is part of this code change.
