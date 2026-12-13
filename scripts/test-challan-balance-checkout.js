"use strict";
const fs = require("node:fs");
const sql = fs.readFileSync("supabase/migrations/20261213120000_create_challan_balance_checkout.sql","utf8");
const doc = fs.readFileSync("docs/echallan/CHALLAN-249-BALANCE-CHECKOUT.md","utf8");
const requiredSql = [
  "traffic-challan-online-assistance-249",
  "249.00",
  "p_customer_accepted IS DISTINCT FROM true",
  "p_accepted_total IS DISTINCT FROM 249.00",
  "p_accepted_balance IS DISTINCT FROM 220.00",
  "FOR UPDATE",
  "v_source_order.status <> 'paid'",
  "p.amount=29.00 AND p.currency='INR'",
  "traffic-challan-check-29",
  "client_requirement_id",
  "column_name='is_active'",
  "WHERE slug='traffic-challan-online-assistance-249'",
  "UPDATE public.services SET is_active=true",
  "UPDATE public.services SET status='active'",
  "AND status='active'",
  "column_name='billing_type'",
  "v_service_price_id",
  "CHALLAN_ASSISTANCE_PRICE_NOT_CONFIGURED",
  "v_has_order_breakdown",
  "subtotal,discount,total,currency,status",
  "total,currency,status",
  "v_has_item_price_id",
  "service_price_id,quantity,unit_price,total",
  "service_price_id,quantity,unit_price,line_total",
  "status='redeemed',redeemed_at=now()",
  "CHALLAN_BALANCE_PAYMENT_ALREADY_IN_PROGRESS",
  "reservation_released_at timestamptz",
  "reservation_released_by uuid REFERENCES auth.users(id)",
  "reservation_release_reason text",
  "reservation_release_reason=left(BTRIM(p_reason),1000)",
  "GRANT EXECUTE ON FUNCTION public.ils_create_challan_assistance_balance_order"
];
const requiredDoc = [
  "₹249",
  "₹220",
  "same existing CRM",
  "Regular Court",
  "does not update the public eChallan page"
];
const errors=[];
for(const token of requiredSql) if(!sql.includes(token)) errors.push("Missing SQL safeguard: "+token);
for(const token of requiredDoc) if(!doc.includes(token)) errors.push("Missing documentation boundary: "+token);
if(/GRANT\s+EXECUTE.*ils_create_challan_assistance_balance_order[\s\S]*?TO\s+(PUBLIC|anon)/i.test(sql)) errors.push("Balance RPC must not be granted to public or anon.");
if(errors.length){console.error("CHALLAN_BALANCE_CHECKOUT=FAIL");console.error(errors.join("\n"));process.exit(1);}
console.log("CHALLAN_BALANCE_CHECKOUT=PASS");
