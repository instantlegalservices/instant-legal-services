"use strict";
const fs = require("node:fs");
const migration = fs.readFileSync("supabase/migrations/20261213000100_add_traffic_challan_check_29_service.sql", "utf8");
const docs = fs.readFileSync("docs/echallan/TRAFFIC-CHALLAN-CHECK-29-CATALOGUE.md", "utf8");
const required = [
  "traffic-challan-check-29",
  "29.00",
  "'INR'",
  "'one_time'",
  "TRAFFIC_CHALLAN_CHECK_ACTIVE_PRICE_CONFLICT",
  "SERVICE_PRICE_COLUMN_NOT_FOUND",
  "v_has_active",
  "v_has_status",
  "v_has_description",
  "v_has_category",
  "v_has_billing_type",
  "UPDATE public.services SET status='active'",
  "INSERT INTO public.service_prices(service_id,%I,currency,is_active)"
];
const errors = [];
for (const token of required) if (!migration.includes(token)) errors.push("Missing migration contract: " + token);
for (const token of ["ils-enquiry-fee-199", "₹299", "No public page or checkout is changed"]) {
  if (!docs.includes(token)) errors.push("Missing preservation boundary: " + token);
}
if (/UPDATE\s+public\.service_prices/i.test(migration)) errors.push("Migration must not mutate existing service prices.");
if (errors.length) {
  console.error("TRAFFIC_CHALLAN_CHECK_CATALOGUE=FAIL");
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("TRAFFIC_CHALLAN_CHECK_CATALOGUE=PASS");
