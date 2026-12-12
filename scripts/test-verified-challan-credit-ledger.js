"use strict";
const fs = require("node:fs");
const sql = fs.readFileSync("supabase/migrations/20261213100000_record_verified_challan_fee_credit.sql", "utf8");
const doc = fs.readFileSync("docs/echallan/VERIFIED-29-CREDIT-LEDGER.md", "utf8");
const requiredSql = [
  "CREATE TABLE IF NOT EXISTS public.ils_challan_fee_credits",
  "source_service_request_id uuid NOT NULL UNIQUE",
  "source_order_id uuid NOT NULL UNIQUE",
  "credit_amount = 29.00",
  "status IN ('available','reserved','redeemed','refunded','void')",
  "ALTER TABLE public.ils_challan_fee_credits ENABLE ROW LEVEL SECURITY",
  "REVOKE ALL PRIVILEGES ON TABLE public.ils_challan_fee_credits FROM PUBLIC, anon, authenticated",
  "AFTER INSERT OR UPDATE OF status ON public.payments",
  "WHEN (NEW.status = 'paid')",
  "v_order.total <> 29.00",
  "v_order.currency <> 'INR'",
  "traffic-challan-check-29",
  "ON CONFLICT (source_order_id) DO NOTHING"
];
const requiredDoc = [
  "No ₹220 balance order is created",
  "No client can read or mutate the ledger",
  "same-matter linkage",
  "Regular Court"
];
const errors = [];
for (const token of requiredSql) if (!sql.includes(token)) errors.push("Missing SQL safeguard: " + token);
for (const token of requiredDoc) if (!doc.includes(token)) errors.push("Missing documentation boundary: " + token);
if (/GRANT\s+.*\s+TO\s+(PUBLIC|anon|authenticated).*ils_challan_fee_credits/i.test(sql)) errors.push("Ledger must not be granted to client roles.");
if (errors.length) {
  console.error("VERIFIED_CHALLAN_CREDIT_LEDGER=FAIL");
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("VERIFIED_CHALLAN_CREDIT_LEDGER=PASS");
