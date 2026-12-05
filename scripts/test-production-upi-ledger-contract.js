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
