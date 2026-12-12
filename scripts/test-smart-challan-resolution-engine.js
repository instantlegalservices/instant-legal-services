"use strict";
const assert = require("node:assert/strict");
const { classifyChallan, classifyMany, CHALLAN_CHECK_FEE, ONLINE_ASSISTANCE_TOTAL } = require("./smart-challan-resolution-engine");
const now = Date.parse("2026-12-13T12:00:00.000Z");
const fresh = { authoritative: true, source_id: "approved-adapter-fixture", observed_at: "2026-12-13T11:55:00.000Z", currency: "INR" };
const result = (overrides = {}) => classifyChallan({ ...fresh, ...overrides }, now);

assert.equal(CHALLAN_CHECK_FEE, 29);
assert.equal(ONLINE_ASSISTANCE_TOTAL, 249);
const online = result({ payment_available: true, government_amount: 750, court_transfer: "NONE" });
assert.equal(online.customer_option, "ONLINE_OR_VIRTUAL_COURT_ASSISTANCE");
assert.equal(online.government_amount_paise, 75000);
assert.equal(online.challan_check_fee_paise, 2900);
assert.equal(online.professional_fee_paise, 20000);
assert.equal(online.ils_service_fee_paise, 4900);
assert.equal(online.total_ils_service_fee_paise, 24900);
assert.equal(online.prior_check_fee_credit_paise, 2900);
assert.equal(online.additional_balance_paise, 22000);
assert.equal(online.government_payment_route, "CUSTOMER_PAYS_DIRECTLY_ON_OFFICIAL_CHANNEL");
assert.equal(online.assistance_timeline_hours_min, 24);
assert.equal(online.assistance_timeline_hours_max, 48);
assert.equal(online.timeline_is_ils_service_target_not_government_sla, true);
assert.equal(online.ils_fee_checkout_authorized, false);
assert.equal(online.professional_fee_checkout_authorized, false);
assert.equal(online.government_dues_collection_authorized, false);
assert.equal(online.payment_allowed, false);

const virtualCourt = result({ payment_available: true, government_amount: 500, court_transfer: "VIRTUAL_COURT" });
assert.equal(virtualCourt.customer_option, "ONLINE_OR_VIRTUAL_COURT_ASSISTANCE");
assert.equal(virtualCourt.additional_balance_paise, 22000);

const court = result({ payment_available: false, court_transfer: "REGULAR_COURT" });
assert.equal(court.customer_option, "PROFESSIONAL_COURT_DISPOSAL_QUOTE");
assert.equal(court.challan_check_fee_paise, 2900);
assert.equal(court.professional_fee_paise, null);
assert.equal(court.professional_sets_quote, true);
assert.equal(court.requires_professional_scope_and_fee_quote, true);
assert.equal(court.requires_customer_acceptance_before_checkout, true);
assert.equal(court.professional_fee_checkout_authorized, false);
assert.equal(court.payment_allowed, false);

assert.equal(result({ payment_available: false, court_transfer: "VIRTUAL_COURT" }).decision, "MANUAL_REVIEW");
assert.equal(result({ observed_at: "2026-12-13T11:40:00.000Z", payment_available: true, government_amount: 100 }).decision, "MANUAL_REVIEW");
assert.equal(result({ observed_at: "2026-12-13T12:01:00.000Z", payment_available: true, government_amount: 100 }).decision, "MANUAL_REVIEW");
assert.equal(result({ authoritative: false, payment_available: true, government_amount: 100 }).decision, "MANUAL_REVIEW");
assert.equal(result({ payment_available: true, government_amount: null }).decision, "MANUAL_REVIEW");
assert.equal(result({ payment_available: null, court_transfer: "REGULAR_COURT" }).decision, "MANUAL_REVIEW");
assert.equal(result({ payment_available: true, government_amount: 0 }).decision, "MANUAL_REVIEW");
assert.equal(result({ payment_available: true, government_amount: 100, currency: "USD" }).decision, "MANUAL_REVIEW");

const many = classifyMany([
  { ...fresh, payment_available: true, government_amount: 100 },
  { ...fresh, payment_available: false, court_transfer: "REGULAR_COURT" },
  { ...fresh, payment_available: false, court_transfer: "VIRTUAL_COURT" }
], now);
assert.deepEqual(many.map(x => x.customer_option || null), [
  "ONLINE_OR_VIRTUAL_COURT_ASSISTANCE", "PROFESSIONAL_COURT_DISPOSAL_QUOTE", null
]);
console.log("SMART_CHALLAN_RESOLUTION_ENGINE=PASS");
console.log("NEW_PRICING_AND_CREDIT=PASS");
console.log("COURT_PROFESSIONAL_QUOTE=PASS");
console.log("AUTHORIZATION_GATES=PASS");
