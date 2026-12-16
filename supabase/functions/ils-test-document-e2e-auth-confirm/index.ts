import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const REF="bgsbuepolooybdqrzmoa", SYN="82de1b27-5939-4f9e-bdce-313ed59ee7b1";
const json=(b:any,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{"content-type":"application/json","cache-control":"no-store"}});
async function sha256Hex(value: string): Promise<string> {
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}

Deno.serve(async req=>{
 if(req.method!=="GET")return json({error:"METHOD_NOT_ALLOWED"},405);
 const u=new URL(req.url),hash=u.searchParams.get("token_hash"),hid=u.searchParams.get("handoff_id");
 if(!hash||!hid)return json({error:"HANDOFF_PARAMETERS_REQUIRED"},400);
 const url=Deno.env.get("SUPABASE_URL")||"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",anon=Deno.env.get("SUPABASE_ANON_KEY")||"";
 let projectHost="";try{projectHost=new URL(url).hostname}catch{}
 if(projectHost!==REF+".supabase.co"||!service||!anon)return json({error:"SERVER_CONFIG_ERROR"},500);
 const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
 if(!/^[0-9a-f-]{36}$/i.test(hid)||!hash||hash.length<20)return json({error:"HANDOFF_PARAMETERS_INVALID"},400);
 const {data:h,error:he}=await admin.from("ils_test_synthetic_auth_handoffs").select("id,synthetic_user_id,status,correlation_id,expires_at").eq("id",hid).eq("synthetic_user_id",SYN).eq("status","ISSUED").gt("expires_at",new Date().toISOString()).eq("provider_token_hash",await sha256Hex(hash)).maybeSingle();
 if(he||!h)return json({error:"HANDOFF_INVALID_OR_EXPIRED_OR_TOKEN_MISMATCH"},410);
 const client=createClient(url,anon,{auth:{autoRefreshToken:false,persistSession:false}});
 const {data:otp,error:oe}=await client.auth.verifyOtp({token_hash:hash,type:"magiclink"});
 if(oe||!otp?.session||!otp.user||otp.user.id!==SYN||otp.user.user_metadata?.ils_test_synthetic!==true||!otp.user.email_confirmed_at)return json({error:"MAGICLINK_VERIFICATION_FAILED",detail:oe?.message||null},401);
 const {data:consumed,error:consumeError}=await admin.from("ils_test_synthetic_auth_handoffs").update({status:"CONSUMED",consumed_at:new Date().toISOString()}).eq("id",hid).eq("synthetic_user_id",SYN).eq("status","ISSUED").gt("expires_at",new Date().toISOString()).eq("provider_token_hash",await sha256Hex(hash)).select("id").maybeSingle();
 if(consumeError||!consumed){try{await client.auth.signOut()}catch{}return json({error:"HANDOFF_ALREADY_CONSUMED_OR_TOKEN_MISMATCH"},409);}
 const correlation=h.correlation_id;
 const response=await fetch(url+"/functions/v1/ils-document-e2e-real",{method:"POST",headers:{"Authorization":"Bearer "+otp.session.access_token,"Content-Type":"application/json","apikey":anon},body:JSON.stringify({action:"CAPTURE_REAL_DOCUMENT_E2E_EVIDENCE",correlation_id:correlation})});
 const body=await response.json().catch(()=>({}));
 await client.auth.signOut();
 if(!response.ok)return json({error:"DOCUMENT_E2E_INVOCATION_FAILED",status:response.status,detail:body},502);
 return json({ok:true,status:"CONSUMED",gate:body.gate,evidence_id:body.evidence_id,evidence_class:body.evidence_class,provenance_class:body.provenance_class,correlation_id:correlation,function_slug:body.function_slug,function_version:body.function_version,function_sha256:body.function_sha256,production_touch_detected:false,external_action:false,customer_data:false,document_persisted:false});
});