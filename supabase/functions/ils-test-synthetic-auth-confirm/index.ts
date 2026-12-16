import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const T="bgsbuepolooybdqrzmoa", P="odqebkdzkjfxzyzbrndt", U="82de1b27-5939-4f9e-bdce-313ed59ee7b1";
const B="https://bgsbuepolooybdqrzmoa.supabase.co/functions/v1/ils-test-customer-action-e2e-real-invoke-ui-bridge";
// The hostname guard is intentionally string-based to keep TEST/Production separation type-safe.
const A="CAPTURE_REAL_CUSTOMER_ACTION_EVIDENCE";
const json=(x:any,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff"}});
const ref=(u:string)=>{try{const h=new URL(u).hostname.toLowerCase(),m=h.match(/^([a-z0-9]+)\.supabase\.co$/);return m?m[1]:""}catch{return""}};
const hold=(e:string,s=403,x:any={})=>json({ok:false,gate:"HOLD",error:e,production_touch_detected:false,...x},s);
async function sha256Hex(value: string): Promise<string> {
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}

Deno.serve(async(req)=>{
 if(req.method!=="GET")return hold("METHOD_NOT_ALLOWED",405);
 const url=Deno.env.get("SUPABASE_URL")||"", sk=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"", ak=Deno.env.get("SUPABASE_ANON_KEY")||"", r=ref(url);
 if(!url||r!==T)return hold("TEST_PROJECT_REQUIRED",500,{production_touch_detected:url.includes(P)});
 if(url.includes(P))return hold("PRODUCTION_ACCESS_FORBIDDEN",403,{production_touch_detected:true});
 if(!sk||!ak)return hold("SERVER_CONFIG_ERROR",500);
 const q=new URL(req.url), th=(q.searchParams.get("token_hash")||"").trim(), hid=(q.searchParams.get("handoff_id")||"").trim();
 if(!/^[A-Za-z0-9_-]{20,}$/.test(th))return hold("TOKEN_HASH_REQUIRED",400);
 if(!/^[0-9a-f-]{36}$/i.test(hid))return hold("HANDOFF_ID_REQUIRED",400);
 const admin=createClient(url,sk,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
 const {data:h,error:he}=await admin.from("ils_test_synthetic_auth_handoffs").select("id,synthetic_user_id,status,expires_at").eq("id",hid).eq("synthetic_user_id",U).eq("status","ISSUED").gt("expires_at",new Date().toISOString()).maybeSingle();
 if(he||!h)return hold("HANDOFF_NOT_ACTIVE",410);
 const c=createClient(url,ak,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
 const {data:d,error:e}=await c.auth.verifyOtp({token_hash:th,type:"magiclink"});
 const s=d?.session,u=d?.user;
 if(e||!s||!u)return hold("MAGICLINK_VERIFICATION_FAILED",410);
 const tokenHashDigest=await sha256Hex(th);
 const {data:consumed,error:consumeError}=await admin.from("ils_test_synthetic_auth_handoffs").update({status:"CONSUMED",consumed_at:new Date().toISOString()}).eq("id",hid).eq("synthetic_user_id",U).eq("status","ISSUED").gt("expires_at",new Date().toISOString()).eq("provider_token_hash",tokenHashDigest).select("id").maybeSingle();
 if(consumeError||!consumed){try{await c.auth.signOut()}catch{}return hold("HANDOFF_ALREADY_CONSUMED_OR_TOKEN_MISMATCH",409);}
 if(u.id!==U||u.user_metadata?.ils_test_synthetic!==true||!u.email_confirmed_at){try{await c.auth.signOut()}catch{} await admin.from("ils_test_synthetic_auth_handoffs").update({status:"SUPERSEDED"}).eq("id",hid);return hold("SYNTHETIC_IDENTITY_VERIFICATION_FAILED",403);}
 const br=await fetch(B,{method:"POST",headers:{"Authorization":"Bearer "+s.access_token,"apikey":ak,"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({action:A})});
 let bj:any={};try{bj=await br.json()}catch{bj={ok:false,error:"BRIDGE_NON_JSON_RESPONSE"}}
 try{await c.auth.signOut()}catch{}
 if(!br.ok||bj.ok!==true)return hold("CUSTOMER_ACTION_CAPTURE_FAILED",502,{handoff_id:hid,bridge_http_status:br.status,bridge_result:bj});
 return json({ok:true,gate:"HOLD",handoff_id:hid,status:"CONSUMED",synthetic_user_id:U,evidence_id:bj.evidence_id??null,provenance_class:bj.provenance_class??null,evidence_class:bj.evidence_class??null,correlation_id:bj.correlation_id??null,promoted:false,production_touch_detected:false,bridge_result:bj});
});