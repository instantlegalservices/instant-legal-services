"use strict";
const fs=require("node:fs");
const path="supabase/migrations/20261206210000_record_verified_upi_payment_ledger_production.sql";
const sql=fs.readFileSync(path,"utf8").toLowerCase();
for(const marker of [
  "security definer",
  "public.ils_is_admin()",
  "for update",
  "v_order.user_id is distinct from v_proof.user_id",
  "abs(v_order.total-v_proof.amount)>0.01",
  "insert into public.payments",
  "insert into public.payment_events(payment_id,event_type,payload)",
  "'upi_payment_verified'",
  "insert into public.entitlements",
  "revoke all on function public.ils_admin_verify_upi_payment_proof(uuid,text,text) from public, anon",
  "grant execute on function public.ils_admin_verify_upi_payment_proof(uuid,text,text) to authenticated"
]) if(!sql.includes(marker)) throw new Error("Production UPI ledger migration missing: "+marker);
if(sql.includes("payment_events(payment_id,event_type,data)")) throw new Error("Production migration must use payload, not TEST data column.");
for (const marker of [
  "payments_one_paid_per_order_idx",
  "entitlements_one_per_order_service_idx",
  "duplicate_paid_payments_per_order",
  "duplicate_order_entitlements"
]) if (!sql.includes(marker)) throw new Error("Production ledger uniqueness guard missing: "+marker);
console.log("PRODUCTION_UPI_LEDGER_SCHEMA_CONTRACT_PASS");
const requiredGuardPatterns = [
  /if\s+v_proof\.status\s*<>\s*'pending'\s+then\s+raise\s+exception\s+'proof_already_decided'/i,
  /if\s+v_order\.status\s*<>\s*'pending'\s+then\s+raise\s+exception\s+'order_not_pending'/i,
  /if\s+v_request\.status\s*<>\s*'pending'\s+then\s+raise\s+exception\s+'service_request_not_pending'/i,
  /if\s+v_item_count\s*<>\s*1\s+or\s+v_service_id\s+is\s+null/i,
  /if\s+v_service_id\s+is\s+distinct\s+from\s+v_request\.service_id/i,
  /where\s+id\s*=\s*v_order\.id\s+and\s+status\s*=\s*'pending'/i,
  /where\s+id\s*=\s*v_request\.id\s+and\s+status\s*=\s*'pending'/i,
  /where\s+id\s*=\s*p_proof_id\s+and\s+status\s*=\s*'pending'/i,
  /select\s+\*\s+into\s+v_order/i,
  /select\s+\*\s+into\s+v_request/i,
  /select\s+\*\s+into\s+v_proof/i
];
for (const pattern of requiredGuardPatterns) {
  if (!pattern.test(sql)) throw new Error("Production UPI ledger guard missing: "+pattern);
}
const lockCount = (sql.match(/for\s+update/gi) || []).length;
if (lockCount < 3) throw new Error("Expected row locks for proof, order and service request.");
const rejectBranch = sql.split(/\belse\s+update\s+public\.payment_proofs/i)[1];
if (!rejectBranch) throw new Error("Explicit rejected-proof branch missing.");
if (/insert\s+into\s+public\.(payments|payment_events|entitlements)/i.test(rejectBranch)) {
  throw new Error("Rejected proof branch must not write ledger, event or entitlement.");
}
console.log("PRODUCTION_UPI_LEDGER_GUARD_CONTRACT_PASS");

