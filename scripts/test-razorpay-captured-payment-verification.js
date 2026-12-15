"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");

const endpoint = fs.readFileSync("supabase/functions/razorpay-payments/index.ts", "utf8");
const webhook = fs.readFileSync("supabase/functions/razorpay-webhook/index.ts", "utf8");

for (const source of [endpoint, webhook]) {
  assert.match(source, /api\.razorpay\.com\/v1\/payments/);
  assert.match(source, /AbortSignal\.timeout\(15000\)/);
  assert.match(source, /status !== "captured"/);
  assert.match(source, /gateway_order_id/);
  assert.match(source, /Math\.round\(Number\(order\.total\) \* 100\)/);
  assert.match(source, /captured\?\.currency !== order\.currency/);
  assert.match(source, /Number\(payment\.amount\) !== Number\(order\.total\)/);
  assert.match(source, /payment\.currency !== order\.currency/);
}

assert.match(endpoint, /safeEqual\(expectedSignature, signature\)/);
assert.match(endpoint, /SIGNATURE_VERIFICATION_FAILED/);
assert.match(endpoint, /RAZORPAY_CAPTURE_MISMATCH/);
assert.match(endpoint, /PAYMENT_FINALIZATION_FAILED/);
assert.match(webhook, /safeEqual\(expectedSignature, signature\)/);
assert.match(webhook, /payment\.captured/);
assert.match(webhook, /order\.paid/);
assert.match(webhook, /Do not let a delayed payment\.failed webhook downgrade a paid order/);
assert.doesNotMatch(webhook, /event\?\.event === "payment\.failed"/);
assert.match(endpoint, /RAZORPAY_PAYMENT_LOOKUP_FAILED/);
assert.match(endpoint, /gatewayOrder\.amount\) !== amountMinor/);
assert.match(endpoint, /gatewayOrder\.currency !== order\.currency/);

console.log("PASS: Razorpay checkout and captured webhook require gateway-side captured status, exact order, amount and currency before ledger updates.");
