"use strict";

const assert = require("node:assert/strict");
const { classifyChallan, classifyMany } = require("./smart-challan-resolution-engine");

const now = Date.parse("2026-12-13T12:00:00.000Z");
const fresh = {
  authoritative: true,
  source_id: "approved-adapter-fixture",
  observed_at: "2026-12-13T11:55:00.000Z",
  currency: "INR"
};

function result(overrides = {}) {
  return classifyChallan({ ...fresh, ...overrides }, now);
}

// Verified online payment: Option A, with government amount plus ₹299.
const optionA = result({ payment_available: true, government_amount: 750, court_transfer: "VIRTUAL_COURT" });
assert.equal(optionA.customer_option, "A");
assert.equal(optionA.classification_eligible, true);
assert.equal(optionA.ils_fee_checkout_authorized, false);
assert.equal(optionA.government_dues_collection_authorized, false);
assert.equal(optionA.payment_allowed, false);
assert.equal(optionA.requires_compliance_approval_before_checkout, true);
assert.equal(optionA.government_amount_paise, 75000);
assert.equal(optionA.ils_handling_fee_paise, 29900);
assert.equal(optionA.proposed_customer_total_paise, 104900);
assert.equal(optionA.requires_fresh_revalidation_before_checkout, true);
assert.equal(optionA.government_payment_and_final_disposal_are_separate, true);

// Regular Court and no official payment route: Option B.
const optionB = result({ payment_available: false, court_transfer: "REGULAR_COURT" });
assert.equal(optionB.customer_option, "B");
assert.equal(optionB.classification_eligible, true);
assert.equal(optionB.ils_fee_checkout_authorized, false);
assert.equal(optionB.government_dues_collection_authorized, false);
assert.equal(optionB.payment_allowed, false);
assert.equal(optionB.requires_compliance_approval_before_checkout, true);
assert.equal(optionB.initial_ils_advance_paise, 29900);
assert.equal(optionB.further_professional_fee_requires_separate_quote, true);

// Virtual Court referral alone must never force Option B.
assert.equal(result({ payment_available: false, court_transfer: "VIRTUAL_COURT" }).decision, "MANUAL_REVIEW");

// Fail closed for stale, future, missing, unapproved, or incomplete evidence.
assert.equal(result({ observed_at: "2026-12-13T11:40:00.000Z", payment_available: true, government_amount: 100 }).decision, "MANUAL_REVIEW");
assert.equal(result({ observed_at: "2026-12-13T12:01:00.000Z", payment_available: true, government_amount: 100 }).decision, "MANUAL_REVIEW");
assert.equal(result({ authoritative: false, payment_available: true, government_amount: 100 }).decision, "MANUAL_REVIEW");
assert.equal(result({ payment_available: true, government_amount: null }).decision, "MANUAL_REVIEW");
assert.equal(result({ payment_available: null, court_transfer: "REGULAR_COURT" }).decision, "MANUAL_REVIEW");
assert.equal(result({ payment_available: true, government_amount: 0 }).decision, "MANUAL_REVIEW");
assert.equal(result({ payment_available: true, government_amount: 100, currency: "USD" }).decision, "MANUAL_REVIEW");

// Multiple challans are classified independently.
const many = classifyMany([
  { ...fresh, payment_available: true, government_amount: 100 },
  { ...fresh, payment_available: false, court_transfer: "REGULAR_COURT" },
  { ...fresh, payment_available: false, court_transfer: "VIRTUAL_COURT" }
], now);
assert.deepEqual(many.map(x => x.customer_option || null), ["A", "B", null]);

console.log("SMART_CHALLAN_RESOLUTION_ENGINE=PASS");
console.log("AUTHORIZATION_GATES=PASS");
