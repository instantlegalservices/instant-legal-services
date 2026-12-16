import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const REF="bgsbuepolooybdqrzmoa",SYN="82de1b27-5939-4f9e-bdce-313ed59ee7b1";
const j=(b:any,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
async function sha256Hex(value: string): Promise<string> {
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}

Deno.serve(async req=>{
 if(req.method!=="GET")return j({error:"METHOD_NOT_ALLOWED"},405);
 const u=new URL(req.url),hash=u.searchParams.get("token_hash"),hid=u.searchParams.get("handoff_id"); if(!hash||!hid)return j({error:"HANDOFF_PARAMETERS_REQUIRED"},400);
 if(!/^[0-9a-f-]{36}$/i.test(hid)||!hash||hash.length<20)return j({error:"HANDOFF_PARAMETERS_INVALID"},400);
 const url=Deno.env.get("SUPABASE_URL")||"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",anon=Deno.env.get("SUPABASE_ANON_KEY")||"";
 let projectHost="";try{projectHost=new URL(url).hostname}catch{}
 if(projectHost!==REF+".supabase.co"||!service||!anon)return j({error:"TEST_PROJECT_REQUIRED"},500);
 const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
 const {data:h,error:he}=await admin.from("ils_test_synthetic_auth_handoffs").select("id,synthetic_user_id,status,correlation_id,expires_at").eq("id",hid).eq("synthetic_user_id",SYN).eq("status","ISSUED").gt("expires_at",new Date().toISOString()).eq("provider_token_hash",await sha256Hex(hash)).maybeSingle();
 if(he||!h)return j({error:"HANDOFF_INVALID_OR_EXPIRED_OR_TOKEN_MISMATCH"},410);
 const client=createClient(url,anon,{auth:{autoRefreshToken:false,persistSession:false}});
 const {data:s,error:ve}=await client.auth.verifyOtp({token_hash:hash,type:"magiclink"});
 if(ve||!s?.session||s.user?.id!==SYN||s.user?.user_metadata?.ils_test_synthetic!==true||!s.user?.email_confirmed_at)return j({error:"MAGICLINK_VERIFICATION_FAILED",detail:ve?.message||null},401);
 const {data:consumed,error:consumeError}=await admin.from("ils_test_synthetic_auth_handoffs").update({status:"CONSUMED",consumed_at:new Date().toISOString()}).eq("id",hid).eq("synthetic_user_id",SYN).eq("status","ISSUED").gt("expires_at",new Date().toISOString()).eq("provider_token_hash",await sha256Hex(hash)).select("id").maybeSingle();
 if(consumeError||!consumed){try{await client.auth.signOut()}catch{}return j({error:"HANDOFF_ALREADY_CONSUMED_OR_TOKEN_MISMATCH"},409);}
 const r=await fetch(url+"/functions/v1/ils-notification-synthetic-in-app-e2e",{method:"POST",headers:{Authorization:"Bearer "+s.session.access_token,apikey:anon,"Content-Type":"application/json"},body:JSON.stringify({action:"VERIFY_SYNTHETIC_IN_APP_NOTIFICATION_E2E",correlation_id:h.correlation_id})});
 const b=await r.json().catch(()=>({})); await client.auth.signOut();
 if(!r.ok)return j({error:"NOTIFICATION_E2E_FAILED",detail:b},r.status);
 return j(b);
});