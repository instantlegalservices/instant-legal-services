"use strict";

// Pure, fail-closed decision logic; no network, database, or payment side effects.
const MAX_EVIDENCE_AGE_MS = 10 * 60 * 1000;
const CHALLAN_CHECK_FEE = 29;
const ONLINE_ASSISTANCE_PROFESSIONAL_FEE = 200;
const ONLINE_ASSISTANCE_ILS_FEE = 49;
const ONLINE_ASSISTANCE_TOTAL = 249;

function manualReview(reason) {
  return {
    decision: "MANUAL_REVIEW", customer_option: null, reason,
    classification_eligible: false, ils_fee_checkout_authorized: false,
    professional_fee_checkout_authorized: false,
    government_dues_collection_authorized: false, payment_allowed: false
  };
}

function classifyChallan(evidence, now = Date.now()) {
  if (!evidence || typeof evidence !== "object") return manualReview("missing_evidence");
  const { authoritative, source_id, observed_at, payment_available, government_amount, currency, court_transfer } = evidence;
  if (authoritative !== true || typeof source_id !== "string" || !source_id.trim()) return manualReview("not_authoritatively_verified");
  const observed = Date.parse(observed_at || "");
  if (!Number.isFinite(observed) || observed > now || now - observed > MAX_EVIDENCE_AGE_MS) return manualReview("evidence_missing_or_stale");
  if (currency !== "INR") return manualReview("unsupported_currency");
  if (typeof payment_available !== "boolean") return manualReview("payment_availability_unknown");

  if (payment_available === true) {
    if (typeof government_amount !== "number" || !Number.isFinite(government_amount) || government_amount <= 0) return manualReview("payable_amount_unverified");
    return {
      decision: "ELIGIBLE", classification_eligible: true,
      customer_option: "ONLINE_OR_VIRTUAL_COURT_ASSISTANCE",
      customer_message_code: "ILS_PAYMENT_ASSISTANCE",
      government_amount_paise: Math.round(government_amount * 100),
      challan_check_fee_paise: CHALLAN_CHECK_FEE * 100,
      professional_fee_paise: ONLINE_ASSISTANCE_PROFESSIONAL_FEE * 100,
      ils_service_fee_paise: ONLINE_ASSISTANCE_ILS_FEE * 100,
      total_ils_service_fee_paise: ONLINE_ASSISTANCE_TOTAL * 100,
      prior_check_fee_credit_paise: CHALLAN_CHECK_FEE * 100,
      additional_balance_paise: (ONLINE_ASSISTANCE_TOTAL - CHALLAN_CHECK_FEE) * 100,
      currency: "INR",
      government_payment_route: "CUSTOMER_PAYS_DIRECTLY_ON_OFFICIAL_CHANNEL",
      ils_fee_checkout_authorized: false, professional_fee_checkout_authorized: false,
      government_dues_collection_authorized: false, payment_allowed: false,
      requires_compliance_approval_before_checkout: true,
      requires_fresh_revalidation_before_checkout: true,
      requires_customer_authorization: true,
      government_payment_and_final_disposal_are_separate: true,
      assistance_timeline_hours_min: 24, assistance_timeline_hours_max: 48,
      timeline_is_ils_service_target_not_government_sla: true
    };
  }

  if (court_transfer === "REGULAR_COURT") {
    return {
      decision: "ELIGIBLE", classification_eligible: true,
      customer_option: "PROFESSIONAL_COURT_DISPOSAL_QUOTE",
      customer_message_code: "ILS_REGULAR_COURT_PROFESSIONAL_REVIEW",
      challan_check_fee_paise: CHALLAN_CHECK_FEE * 100,
      professional_fee_paise: null, professional_sets_quote: true,
      requires_professional_scope_and_fee_quote: true,
      requires_customer_acceptance_before_checkout: true,
      further_court_or_government_amounts_are_separate: true,
      ils_fee_checkout_authorized: false, professional_fee_checkout_authorized: false,
      government_dues_collection_authorized: false, payment_allowed: false,
      court_timeline_is_not_guaranteed: true
    };
  }
  return manualReview("no_verified_payment_route_or_regular_court_transfer");
}

function classifyMany(evidenceList, now = Date.now()) {
  if (!Array.isArray(evidenceList)) return [];
  return evidenceList.map((item, index) => ({ challan_index: index, ...classifyChallan(item, now) }));
}

module.exports = {
  MAX_EVIDENCE_AGE_MS, CHALLAN_CHECK_FEE,
  ONLINE_ASSISTANCE_PROFESSIONAL_FEE, ONLINE_ASSISTANCE_ILS_FEE,
  ONLINE_ASSISTANCE_TOTAL, classifyChallan, classifyMany
};
