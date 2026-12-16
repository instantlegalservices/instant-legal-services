import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const REF="bgsbuepolooybdqrzmoa",SYN="82de1b27-5939-4f9e-bdce-313ed59ee7b1";
const H={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,content-type","Content-Type":"application/json"};
const j=(b:any,s=200)=>new Response(JSON.stringify(b),{status:s,headers:H});
async function sha256Hex(value: string): Promise<string> {
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}

Deno.serve(async req=>{
 if(req.method!=="POST")return j({error:"METHOD_NOT_ALLOWED"},405);
 const url=Deno.env.get("SUPABASE_URL")||"",key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",auth=req.headers.get("authorization")||"";
 let projectHost="";try{projectHost=new URL(url).hostname}catch{}
 if(projectHost!==REF+".supabase.co"||!key)return j({error:"TEST_PROJECT_REQUIRED"},500);
 const admin=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
 const {data:{user},error}=await admin.auth.getUser(auth.replace(/^Bearer\s+/i,""));
 if(error||!user)return j({error:"AUTH_REQUIRED"},401);
 const {data:op,error:oe}=await admin.rpc("ils_test_get_provision_operator",{p_operator_user_id:user.id}); const o=Array.isArray(op)?op[0]:op;
 if(oe||!o||o.role!=="TEST_PROVISION_OPERATOR"||o.active!==true)return j({error:"TEST_PROVISION_OPERATOR_REQUIRED"},403);
 const {data:u,error:ue}=await admin.auth.admin.getUserById(SYN); if(ue||!u?.user?.email)return j({error:"SYNTHETIC_USER_LOOKUP_FAILED"},500);
 await admin.from("ils_test_synthetic_auth_handoffs").update({status:"SUPERSEDED"}).eq("synthetic_user_id",SYN).eq("status","ISSUED").lt("issued_at",new Date(Date.now()-90000).toISOString());
 const {data:a}=await admin.from("ils_test_synthetic_auth_handoffs").select("id").eq("synthetic_user_id",SYN).eq("status","ISSUED").gt("expires_at",new Date().toISOString()).limit(1);
 if(a?.length)return j({error:"ACTIVE_HANDOFF_ALREADY_EXISTS",handoff_id:a[0].id},409);
 const correlation=crypto.randomUUID(),expires=new Date(Date.now()+10*60*1000).toISOString();
 const {data:h,error:he}=await admin.from("ils_test_synthetic_auth_handoffs").insert({synthetic_user_id:SYN,operator_user_id:user.id,status:"ISSUED",correlation_id:correlation,expires_at:expires}).select("id").single();
 if(he)return j({error:"HANDOFF_INSERT_FAILED"},500);
 const {data:l,error:le}=await admin.auth.admin.generateLink({type:"magiclink",email:u.user.email,options:{redirectTo:"https://"+REF+".supabase.co/functions/v1/ils-test-notification-e2e-auth-confirm"}});
 if(le||!l?.properties?.hashed_token){await admin.from("ils_test_synthetic_auth_handoffs").update({status:"SUPERSEDED"}).eq("id",h.id);return j({error:"MAGICLINK_GENERATION_FAILED",detail:le?.message||null},500);}
 const tokenHashDigest=await sha256Hex(l.properties.hashed_token);
 const {data:bound,error:be}=await admin.from("ils_test_synthetic_auth_handoffs").update({provider_token_hash:tokenHashDigest}).eq("id",h.id).eq("status","ISSUED").select("id").maybeSingle();
 if(be||!bound){await admin.from("ils_test_synthetic_auth_handoffs").update({status:"SUPERSEDED"}).eq("id",h.id).eq("status","ISSUED");return j({error:"HANDOFF_TOKEN_BINDING_FAILED"},503);}
 return j({ok:true,handoff_id:h.id,correlation_id:correlation,expires_at:expires,handoff_url:"https://"+REF+".supabase.co/functions/v1/ils-test-notification-e2e-auth-confirm?token_hash="+encodeURIComponent(l.properties.hashed_token)+"&handoff_id="+encodeURIComponent(h.id)});
});