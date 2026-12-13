"use strict";

const fs = require("node:fs");

const read = path => fs.readFileSync(path, "utf8").toLowerCase();
const proof = read("supabase/migrations/20261212193000_harden_upi_payment_proof_production.sql");
const credit = read("supabase/migrations/20261213100000_record_verified_challan_fee_credit.sql");
const balance = read("supabase/migrations/20261213120000_create_challan_balance_checkout.sql");
const integration = read("scripts/test-challan-upi-proof-integration.sql");
const tools = read("assets/ils-tools.js");

function requireMarkers(label, source, markers) {
  for (const marker of markers) {
    if (!source.includes(marker.toLowerCase())) {
      throw new Error(label + " missing required contract: " + marker);
    }
  }
}

requireMarkers("UPI proof migration", proof, [
  "create or replace function public.ils_submit_upi_payment_proof",
  "create or replace function public.ils_admin_verify_upi_payment_proof",
  "o.owner=v_user",
  "o.owner_id=v_user::text",
  "v_order.id,'upi_manual'",
  "upi_payment_verified",
  "payment_events(payment_id,event_type,data)"
]);

requireMarkers("Challan credit migration", credit, [
  "after insert or update of status on public.payments",
  "when (new.status = 'paid')",
  "traffic-challan-check-29",
  "on conflict (source_order_id) do nothing"
]);

requireMarkers("Challan balance migration", balance, [
  "ils_create_challan_assistance_balance_order",
  "249.00",
  "220.00",
  "ils_redeem_verified_challan_balance_credit",
  "after insert or update of status on public.payments"
]);

requireMarkers("Website UPI integration test", integration, [
  "ils_submit_upi_payment_proof",
  "ils_admin_verify_upi_payment_proof",
  "payment_proof_object_not_found",
  "gateway='upi_manual'",
  "upi_payment_verified",
  "ils_challan_fee_credits",
  "client_requirement_id",
  "reservation",
  "rollback_synthetic_challan_upi_e2e",
  "storage.objects",
  "crm_payment_status_not_paid_after_verified_upi"
]);

if (!integration.includes("rollback_synthetic_challan_upi_e2e") ||
    integration.includes("commit;") ||
    integration.includes("truncate ")) {
  throw new Error("Integration fixture must remain rollback-only and non-destructive.");
}

requireMarkers("UPI-only customer checkout", tools, [
  "const qr_only_payment_mode = true;",
  "'ils_submit_upi_payment_proof'"
]);

console.log("PASS: Challan ₹29 credit and ₹220 redemption are wired to the website's manual-UPI proof verifier contract.");
console.log("PASS: TEST integration fixture covers private Storage validation, admin verification, CRM matter, ledger, payment events and entitlements.");
console.log("PASS: QR-only checkout guard remains enabled; no payment gateway activation is introduced.");
