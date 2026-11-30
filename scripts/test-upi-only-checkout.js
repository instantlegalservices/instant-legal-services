"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const tools = fs.readFileSync("assets/ils-tools.js", "utf8");
const payments = fs.readFileSync("assets/ils-payments.js", "utf8");
const checkoutPages = ["assistance.html", "tools.html", "customer-portal.html"]
  .map((path) => ({ path, source: fs.readFileSync(path, "utf8") }));

for (const page of checkoutPages) {
  assert.doesNotMatch(
    page.source,
    /razorpay|checkout\.razorpay\.com/i,
    `${page.path} must not expose a Razorpay checkout path`
  );
}

assert.match(tools, /async function startUpiPayment\(/, "tool checkout must use the UPI payment flow");
assert.match(tools, /ils_submit_upi_payment_proof/, "UPI proof must be submitted through the server RPC");
assert.match(tools, /ils_get_upi_proof_status/, "payment state must be read from the server");
assert.match(tools, /result\?\.order_status === 'paid'/, "unlock must require server-confirmed paid order state");
assert.match(tools, /access remains locked until the payment proof is verified/i, "pending proof must not unlock access");
assert.doesNotMatch(tools, /razorpay-payments|checkout\.razorpay\.com|new Razorpay|startRazorpay|QR_ONLY_PAYMENT_MODE/i, "tool checkout must not invoke Razorpay");
assert.doesNotMatch(payments, /razorpay-payments|checkout\.razorpay\.com|new Razorpay|loadRazorpayScript/i, "payment compatibility module must not invoke Razorpay");
assert.match(payments, /ils_create_service_order/, "order creation RPC must be preserved");
assert.ok(payments.includes("window.supabaseClient"), "payment shim must reuse the canonical Supabase client");
assert.doesNotMatch(payments, /odqebkdzkjfxzyzbrndt|sb_publishable_/, "payment shim must not hardcode environment-specific Supabase configuration");
assert.match(payments, /window\.ILSPayments = \{ createOrder, startPayment, ensureLogin \}/, "public payment API must remain available");

console.log("UPI-only checkout static contract: PASS");
