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
console.log("PRODUCTION_UPI_LEDGER_SCHEMA_CONTRACT_PASS");
const requiredGuards = [
  "if (v_proof.status<>'pending') then raise exception 'PROOF_ALREADY_DECIDED'",
  "if (v_order.status<>'pending') then raise exception 'ORDER_NOT_PENDING'",
  "if (v_request.status<>'pending') then raise exception 'SERVICE_REQUEST_NOT_PENDING'",
  "if v_item_count<>1 or v_service_id is null",
  "if v_service_id is distinct from v_request.service_id",
  "where id=v_order.id and status='pending'",
  "where id=v_request.id and status='pending'",
  "where id=p_proof_id and status='pending'",
  "select * into v_order",
  "select * into v_request",
  "select * into v_proof"
];
for (const marker of requiredGuards) {
  if (!sql.includes(marker.toLowerCase())) throw new Error("Production UPI ledger guard missing: "+marker);
}
const lockCount = (sql.match(/for update/g) || []).length;
if (lockCount < 3) throw new Error("Expected row locks for proof, order and service request.");
const rejectBranch = sql.split("else\n    update public.payment_proofs")[1];
if (!rejectBranch) throw new Error("Explicit rejected-proof branch missing.");
if (rejectBranch.includes("insert into public.payments") ||
    rejectBranch.includes("insert into public.payment_events") ||
    rejectBranch.includes("insert into public.entitlements")) {
  throw new Error("Rejected proof branch must not write ledger, event or entitlement.");
}
console.log("PRODUCTION_UPI_LEDGER_GUARD_CONTRACT_PASS");

