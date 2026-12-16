import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const REF="bgsbuepolooybdqrzmoa", SYN="82de1b27-5939-4f9e-bdce-313ed59ee7b1";
const H={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Max-Age":"86400","Content-Type":"application/json"};
const json=(b:any,s=200)=>new Response(JSON.stringify(b),{status:s,headers:H});
async function sha256Hex(value: string): Promise<string> {
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}

Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{status:200,headers:H});
 if(req.method!=="POST")return json({error:"METHOD_NOT_ALLOWED"},405);
 const url=Deno.env.get("SUPABASE_URL")||"",key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",auth=req.headers.get("authorization")||"";
 let projectHost="";try{projectHost=new URL(url).hostname}catch{}
 if(!auth||projectHost!==REF+".supabase.co"||!key)return json({error:"CONFIG_OR_AUTH_REQUIRED"},401);
 const admin=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
 const {data:{user},error}=await admin.auth.getUser(auth.replace(/^Bearer\s+/i,""));
 if(error||!user)return json({error:"AUTH_REQUIRED"},401);
 const {data:op,error:oe}=await admin.rpc("ils_test_get_provision_operator",{p_operator_user_id:user.id}); const o=Array.isArray(op)?op[0]:op;
 if(oe||!o||o.role!=="TEST_PROVISION_OPERATOR"||o.active!==true)return json({error:"TEST_PROVISION_OPERATOR_REQUIRED"},403);
 const {data:target,error:te}=await admin.auth.admin.getUserById(SYN);
 if(te||!target?.user?.email)return json({error:"SYNTHETIC_USER_LOOKUP_FAILED",detail:te?.message||null},500);
 const email=target.user.email;
 const cutoff=new Date(Date.now()-90*1000).toISOString();
 await admin.from("ils_test_synthetic_auth_handoffs").update({status:"SUPERSEDED"}).eq("synthetic_user_id",SYN).eq("status","ISSUED").lt("issued_at",cutoff);
 const {data:active}=await admin.from("ils_test_synthetic_auth_handoffs").select("id,issued_at").eq("synthetic_user_id",SYN).eq("status","ISSUED").gt("expires_at",new Date().toISOString()).limit(1);
 if(active?.length)return json({error:"ACTIVE_HANDOFF_ALREADY_EXISTS",handoff_id:active[0].id,issued_at:active[0].issued_at},409);
 const correlation=crypto.randomUUID(),expires=new Date(Date.now()+10*60*1000).toISOString();
 const {data:h,error:he}=await admin.from("ils_test_synthetic_auth_handoffs").insert({synthetic_user_id:SYN,operator_user_id:user.id,status:"ISSUED",correlation_id:correlation,expires_at:expires}).select("id,correlation_id,expires_at").single();
 if(he)return json({error:"HANDOFF_INSERT_FAILED",detail:he.message},500);
 const {data:link,error:le}=await admin.auth.admin.generateLink({type:"magiclink",email,options:{redirectTo:"https://"+REF+".supabase.co/functions/v1/ils-test-document-e2e-auth-confirm"}});
 if(le||!link?.properties?.hashed_token){await admin.from("ils_test_synthetic_auth_handoffs").update({status:"SUPERSEDED"}).eq("id",h.id);return json({error:"MAGICLINK_GENERATION_FAILED",detail:le?.message||null},500);}
 const tokenHashDigest=await sha256Hex(link.properties.hashed_token);
 const {data:bound,error:be}=await admin.from("ils_test_synthetic_auth_handoffs").update({provider_token_hash:tokenHashDigest}).eq("id",h.id).eq("status","ISSUED").select("id").maybeSingle();
 if(be||!bound){await admin.from("ils_test_synthetic_auth_handoffs").update({status:"SUPERSEDED"}).eq("id",h.id).eq("status","ISSUED");return json({error:"HANDOFF_TOKEN_BINDING_FAILED"},503);}
 const targetUrl="https://"+REF+".supabase.co/functions/v1/ils-test-document-e2e-auth-confirm?token_hash="+encodeURIComponent(link.properties.hashed_token)+"&handoff_id="+encodeURIComponent(h.id);
 return json({ok:true,handoff_id:h.id,correlation_id:correlation,expires_at:expires,handoff_url:targetUrl,action_link_returned:false,target_user_id:SYN});
});