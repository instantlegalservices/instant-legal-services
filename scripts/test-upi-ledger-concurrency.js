"use strict";
const fs = require("node:fs");
const { Client } = require("pg");
const migration = fs.readFileSync("supabase/test-only/20261205183000_record_verified_upi_payment_ledger.sql","utf8");
const match = migration.match(/CREATE OR REPLACE FUNCTION public\\.ils_admin_verify_upi_payment_proof\\([\\s\\S]*?\\$function\\$;/i);
if (!match) throw new Error("Could not extract TEST verifier.");
const setup = [
"CREATE SCHEMA auth",
"CREATE TABLE public.ils_admin_users(user_id uuid primary key)",
"CREATE TABLE public.services(id uuid primary key,status text not null)",
"CREATE TABLE public.service_requests(id uuid primary key,user_id uuid not null,service_id uuid not null,status text not null,details jsonb)",
"CREATE TABLE public.orders(id uuid primary key,order_number text unique not null,user_id uuid not null,service_request_id uuid,total numeric,currency text,status text)",
"CREATE TABLE public.order_items(id uuid primary key default gen_random_uuid(),order_id uuid not null,service_id uuid not null,quantity integer not null,unit_price numeric not null,line_total numeric not null)",
"CREATE TABLE public.payment_proofs(id uuid primary key,order_id uuid not null,user_id uuid not null,amount numeric not null,currency text not null,upi_id text,transaction_ref text,payee_name_claimed text,screenshot_path text,screenshot_sha256 text,mime_type text,file_size_bytes integer,status text not null,verification_notes text,verified_at timestamptz,verified_by uuid)",
"CREATE TABLE public.payments(id uuid primary key default gen_random_uuid(),order_id uuid,gateway text,gateway_order_id text,gateway_payment_id text,amount numeric,currency text,status text,paid_at timestamptz)",
"CREATE TABLE public.payment_events(id uuid primary key default gen_random_uuid(),payment_id uuid,event_type text,data jsonb)",
"CREATE TABLE public.entitlements(id uuid primary key default gen_random_uuid(),user_id uuid,service_id uuid,order_id uuid,status text,starts_at timestamptz)",
"CREATE UNIQUE INDEX entitlements_user_service_order_uidx ON public.entitlements(user_id,service_id,order_id) WHERE order_id IS NOT NULL",
"CREATE UNIQUE INDEX payments_one_paid_per_order_idx ON public.payments(order_id) WHERE status='paid' AND order_id IS NOT NULL",
"CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$",
"CREATE FUNCTION public.ils_is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM public.ils_admin_users WHERE user_id=auth.uid()) $$"
].join(";\\n");
const admin="10000000-0000-4000-8000-000000000001", service="20000000-0000-4000-8000-000000000001";
const request="30000000-0000-4000-8000-000000000001", order="40000000-0000-4000-8000-000000000001";
const proof="50000000-0000-4000-8000-000000000001";
async function main(){
 const a=new Client({connectionString:process.env.DATABASE_URL}), b=new Client({connectionString:process.env.DATABASE_URL});
 await Promise.all([a.connect(),b.connect()]);
 try{
  await a.query(setup); await a.query(match[0]);
  await a.query("INSERT INTO public.ils_admin_users VALUES($1)",[admin]);
  await a.query("INSERT INTO public.services VALUES($1,'active')",[service]);
  await a.query("INSERT INTO public.service_requests(id,user_id,service_id,status,details) VALUES($1,$2,$3,'pending','{}')",[request,admin,service]);
  await a.query("INSERT INTO public.orders(id,order_number,user_id,service_request_id,total,currency,status) VALUES($1,'CONCURRENT-TEST',$2,$3,299,'INR','pending')",[order,admin,request]);
  await a.query("INSERT INTO public.order_items(order_id,service_id,quantity,unit_price,line_total) VALUES($1,$2,1,299,299)",[order,service]);
  await a.query("INSERT INTO public.payment_proofs(id,order_id,user_id,amount,currency,upi_id,transaction_ref,payee_name_claimed,screenshot_path,screenshot_sha256,mime_type,file_size_bytes,status) VALUES($1,$2,$3,299,'INR','test-only@upi','SYNTHETIC-CONCURRENT-UTR','TEST ONLY','rollback-only/test',repeat('a',64),'image/png',1,'pending')",[proof,order,admin]);
  async function verify(client,label){
   await client.query("BEGIN");
   try{
    await client.query("SELECT set_config('request.jwt.claim.sub',$1,true)",[admin]);
    const result=await client.query("SELECT public.ils_admin_verify_upi_payment_proof($1,'verified',$2) AS result",[proof,label]);
    await client.query("COMMIT"); return {ok:true,result:result.rows[0].result};
   }catch(error){await client.query("ROLLBACK");return {ok:false,code:error.message};}
  }
  const outcomes=await Promise.all([verify(a,"session A"),verify(b,"session B")]);
  const counts=await a.query("SELECT (SELECT count(*) FROM public.payments WHERE order_id=$1 AND status='paid')::int payments,(SELECT count(*) FROM public.payment_events pe JOIN public.payments p ON p.id=pe.payment_id WHERE p.order_id=$1 AND pe.event_type='upi_payment_verified')::int events,(SELECT count(*) FROM public.entitlements WHERE order_id=$1 AND status='active')::int entitlements",[order]);
  const c=counts.rows[0], ok=outcomes.filter(x=>x.ok).length, fail=outcomes.filter(x=>!x.ok);
  if(ok!==1||fail.length!==1||fail[0].code!=="PROOF_ALREADY_DECIDED"||c.payments!==1||c.events!==1||c.entitlements!==1) throw new Error("CONCURRENCY_ASSERTION_FAILED "+JSON.stringify({outcomes,counts:c}));
  console.log("PASS: two independent PostgreSQL sessions raced the exact TEST verifier; one committed and one failed PROOF_ALREADY_DECIDED.");
  console.log("PASS: exactly one payment, one event, one entitlement.");
 }finally{await Promise.allSettled([a.end(),b.end()]);}
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
