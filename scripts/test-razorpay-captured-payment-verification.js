"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");

const endpoint = fs.readFileSync("supabase/functions/razorpay-payments/index.ts", "utf8");
const webhook = fs.readFileSync("supabase/functions/razorpay-webhook/index.ts", "utf8");
const prodMigration = fs.readFileSync("supabase/migrations/20261215150000_atomic_razorpay_payment_finalization.sql", "utf8");
const testMigration = fs.readFileSync("supabase/test-only/20261215150000_atomic_razorpay_payment_finalization_test_only.sql", "utf8");
const paymentClient = fs.readFileSync("assets/ils-payments.js", "utf8");
const regression = fs.readFileSync("supabase/test-only/tests/razorpay-atomic-finalization.test.sql", "utf8");

for (const source of [endpoint, webhook]) {
  assert.match(source, /api\.razorpay\.com\/v1\/payments/);
  assert.match(source, /AbortSignal\.timeout\(15000\)/);
  assert.match(source, /status !== "captured"/);
  assert.match(source, /gateway_order_id/);
  assert.match(source, /Math\.round\(Number\(order\.total\) \* 100\)/);
  assert.match(source, /captured\?\.currency !== order\.currency/);
  assert.match(source, /Number\(payment\.amount\) !== Number\(order\.total\)/);
  assert.match(source, /payment\.currency !== order\.currency/);
  assert.match(source, /ils_finalize_razorpay_payment/);
  assert.doesNotMatch(source, /\.from\("(payments|orders|service_requests|entitlements)"\)\s*\.update\(/);
}

assert.match(endpoint, /submittedGatewayOrderId/);
assert.match(endpoint, /eq\("gateway_order_id", submittedGatewayOrderId\)/);
assert.match(paymentClient, /razorpay_order_id:\s*payment\.razorpay_order_id/);
assert.match(endpoint, /safeEqual\(expectedSignature, signature\)/);
assert.match(endpoint, /SIGNATURE_VERIFICATION_FAILED/);
assert.match(endpoint, /RAZORPAY_CAPTURE_MISMATCH/);
assert.match(endpoint, /PAYMENT_FINALIZATION_FAILED/);
assert.match(endpoint, /RAZORPAY_PAYMENT_LOOKUP_FAILED/);
assert.match(endpoint, /gatewayOrder\.amount\) !== amountMinor/);
assert.match(endpoint, /gatewayOrder\.currency !== order\.currency/);

assert.match(webhook, /safeEqual\(expectedSignature, signature\)/);
assert.match(webhook, /payment\.captured/);
assert.match(webhook, /order\.paid/);
assert.match(webhook, /Do not let a delayed payment\.failed webhook downgrade a paid order/);
assert.doesNotMatch(webhook, /event\?\.event === "payment\.failed"/);

for (const migration of [prodMigration, testMigration]) {
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.ils_finalize_razorpay_payment/);
  assert.match(migration, /auth\.jwt\(\) ->> 'role'/);
  assert.match(migration, /SERVICE_ROLE_REQUIRED/);
  assert.match(migration, /FOR UPDATE/);
  assert.match(migration, /ORDER_SERVICE_MAPPING_INVALID/);
  assert.match(migration, /ON CONFLICT \(user_id, service_id, order_id\)/);
  assert.match(migration, /REVOKE ALL ON FUNCTION/);
  assert.ok(migration.includes("GRANT EXECUTE") && migration.includes("TO service_role"));
}

assert.ok(prodMigration.includes("information_schema.columns"));
assert.ok(prodMigration.includes("payment_events(payment_id, event_type, payload)"));
assert.ok(prodMigration.includes("payment_events(payment_id, event_type, data)"));
assert.ok(testMigration.includes("payment_events(payment_id, event_type, data)"));
assert.ok(!testMigration.includes("payment_events(payment_id, event_type, payload)"));
assert.match(regression, /BEGIN;/);
assert.match(regression, /ROLLBACK;/);
assert.match(regression, /IDEMPOTENT_RETRY_FAILED/);
assert.match(regression, /STATE_TRANSITION_MISMATCH/);
assert.match(regression, /ENTITLEMENT_NOT_CREATED_EXACTLY_ONCE/);
assert.match(regression, /PAYMENT_EVENT_NOT_CREATED_EXACTLY_ONCE/);
console.log("PASS: Razorpay gateway evidence, atomic finalizer usage, role ACL, lock ordering, idempotency and TEST/Production schema parity contracts.");
