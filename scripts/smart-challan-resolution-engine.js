"use strict";

// Pure, fail-closed decision logic. This module does not fetch government data,
// initiate payment, store personal data, or infer status from route labels.
const MAX_EVIDENCE_AGE_MS = 10 * 60 * 1000;
const ILS_HANDLING_FEE = 299;

function manualReview(reason) {
  return {
    decision: "MANUAL_REVIEW",
    customer_option: null,
    reason,
    classification_eligible: false,
    ils_fee_checkout_authorized: false,
    government_dues_collection_authorized: false,
    payment_allowed: false
  };
}

function classifyChallan(evidence, now = Date.now()) {
  if (!evidence || typeof evidence !== "object") return manualReview("missing_evidence");

  const {
    authoritative,
    source_id,
    observed_at,
    payment_available,
    government_amount,
    currency,
    court_transfer
  } = evidence;

  if (authoritative !== true || typeof source_id !== "string" || !source_id.trim()) {
    return manualReview("not_authoritatively_verified");
  }

  const observed = Date.parse(observed_at || "");
  if (!Number.isFinite(observed) || observed > now || now - observed > MAX_EVIDENCE_AGE_MS) {
    return manualReview("evidence_missing_or_stale");
  }

  if (currency !== "INR") return manualReview("unsupported_currency");
  if (typeof payment_available !== "boolean") return manualReview("payment_availability_unknown");

  // Payment availability wins over referral labels: a Virtual Court-forwarded
  // challan can still have an official payment route. Do not expose that route
  // classification to the customer.
  if (payment_available === true) {
    if (typeof government_amount !== "number" || !Number.isFinite(government_amount) || government_amount <= 0) {
      return manualReview("payable_amount_unverified");
    }
    const governmentPaise = Math.round(government_amount * 100);
    const feePaise = ILS_HANDLING_FEE * 100;
    return {
      decision: "ELIGIBLE",
      classification_eligible: true,
      customer_option: "A",
      customer_message_code: "ILS_PAYMENT_ASSISTANCE",
      government_amount_paise: governmentPaise,
      ils_handling_fee_paise: feePaise,
      total_customer_authorization_paise: governmentPaise + feePaise,
      currency: "INR",
      // Classification is not checkout or collection authorization.
      ils_fee_checkout_authorized: false,
      government_dues_collection_authorized: false,
      payment_allowed: false,
      requires_compliance_approval_before_checkout: true,
      requires_fresh_revalidation_before_checkout: true,
      requires_customer_authorization: true,
      requires_customer_side_official_authentication: true,
      government_payment_and_final_disposal_are_separate: true
    };
  }

  if (court_transfer === "REGULAR_COURT") {
    return {
      decision: "ELIGIBLE",
      classification_eligible: true,
      customer_option: "B",
      customer_message_code: "ILS_REGULAR_COURT_ASSISTANCE",
      initial_ils_advance_paise: ILS_HANDLING_FEE * 100,
      currency: "INR",
      // The ₹299 advance is a classified service price, not permission to charge.
      ils_fee_checkout_authorized: false,
      government_dues_collection_authorized: false,
      payment_allowed: false,
      requires_compliance_approval_before_checkout: true,
      further_professional_fee_requires_separate_quote: true,
      court_fine_is_separate: true,
      court_timeline_is_not_guaranteed: true
    };
  }

  // A Virtual Court referral with no currently verified payment route is not
  // enough to assert regular-court transfer or to charge the customer.
  return manualReview("no_verified_payment_route_or_regular_court_transfer");
}

function classifyMany(evidenceList, now = Date.now()) {
  if (!Array.isArray(evidenceList)) return [];
  return evidenceList.map((item, index) => ({
    challan_index: index,
    ...classifyChallan(item, now)
  }));
}

module.exports = {
  MAX_EVIDENCE_AGE_MS,
  ILS_HANDLING_FEE,
  classifyChallan,
  classifyMany
};
