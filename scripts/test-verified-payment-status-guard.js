"use strict";
const fs = require("node:fs");
const migration = fs.readFileSync("supabase/migrations/20261218120000_guard_verified_payment_status.sql", "utf8").toLowerCase();
const admin = fs.readFileSync("admin.html", "utf8");
const razorpay = fs.readFileSync("supabase/migrations/20261215150000_atomic_razorpay_payment_finalization.sql", "utf8").toLowerCase();
const required = [
  "ils_guard_verified_payment_status",
  "before insert or update on public.orders",
  "before insert or update on public.payments",
  "before insert or update on public.service_requests",
  "current_setting('ils.verified_payment_write', true) is distinct from 'on'",
  "raise exception 'verified_payment_required'",
  "v_status not in ('pending', 'assigned', 'in_progress', 'completed', 'cancelled', 'refunded')",
  "perform set_config('ils.verified_payment_write', 'on', true)",
  "update public.orders set status='paid'",
  "update public.service_requests set status='paid'",
  "insert into public.payments("
];
for (const marker of required) {
  if (!migration.includes(marker)) throw new Error("Missing database payment-status guard: " + marker);
}
if (!admin.includes('const options=["pending","assigned","in_progress","completed","cancelled","refunded"]')) {
  throw new Error("Admin operational status selector still offers paid as a manual option.");
}
if (!admin.includes('current==="paid"?\'<option value="paid" selected disabled>Paid — verified</option>\':""')) {
  throw new Error("Existing paid state is not preserved as a display-only disabled option.");
}
if (!razorpay.includes("perform set_config('ils.verified_payment_write', 'on', true)")) {
  throw new Error("Razorpay captured-payment finalizer does not carry the verified-write capability.");
}
if (migration.includes("delete from public.orders") || migration.includes("delete from public.payments") ||
    migration.includes("delete from public.payment_proofs")) {
  throw new Error("Migration must preserve payment history.");
}
console.log("VERIFIED_PAYMENT_STATUS_GUARD_CONTRACT_PASS");
console.log("Manual paid selection blocked in UI and database; trusted UPI/Razorpay paths retain capability.");
