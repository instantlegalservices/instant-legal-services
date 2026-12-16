import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const T="bgsbuepolooybdqrzmoa", P="odqebkdzkjfxzyzbrndt", U="82de1b27-5939-4f9e-bdce-313ed59ee7b1";
const CALLBACK="https://bgsbuepolooybdqrzmoa.supabase.co/functions/v1/ils-test-auth-callback-v2";
const CONFIRM="https://bgsbuepolooybdqrzmoa.supabase.co/functions/v1/ils-test-synthetic-auth-confirm";
const CORS={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS"};
const json=(x:any,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff",...CORS}});
const ref=(u:string)=>{try{const h=new URL(u).hostname.toLowerCase(),m=h.match(/^([a-z0-9]+)\.supabase\.co$/);return m?m[1]:""}catch{return""}};
const hold=(e:string,s=403,x:any={})=>json({ok:false,gate:"HOLD",error:e,production_touch_detected:false,...x},s);
async function sha256Hex(value: string): Promise<string> {
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}


Deno.serve(async(req)=>{
  if(req.method==="OPTIONS") return json({ok:true});
  if(req.method!=="POST") return hold("METHOD_NOT_ALLOWED",405);
  const url=Deno.env.get("SUPABASE_URL")||"", sk=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"", r=ref(url);
  if(!url||r!==T) return hold("TEST_PROJECT_REQUIRED",500,{production_touch_detected:url.includes(P)});
  if(url.includes(P)) return hold("PRODUCTION_ACCESS_FORBIDDEN",403,{production_touch_detected:true});
  if(!sk) return hold("SERVER_CONFIG_ERROR",500);
  const h=req.headers.get("authorization")||"";
  if(!h.toLowerCase().startsWith("bearer ")) return hold("AUTH_REQUIRED",401);
  const jwt=h.slice(7).trim();
  const admin=createClient(url,sk,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:od,error:oe}=await admin.auth.getUser(jwt), op=od?.user;
  if(oe||!op) return hold("AUTH_REQUIRED",401);

  const {data:or,error:ore}=await admin.rpc("ils_test_get_provision_operator",{p_operator_user_id:op.id});
  if(ore) return hold("OPERATOR_LOOKUP_RPC_FAILED",503,{details:ore.message||"rpc_error"});
  const operator=Array.isArray(or)?or[0]:or;
  if(!operator||operator.role!=="TEST_PROVISION_OPERATOR"||operator.active!==true)
    return hold("TEST_PROVISION_OPERATOR_REQUIRED",403);

  const {data:cr,error:ce}=await admin.from("ils_test_synthetic_provision_claims").select("auth_user_id,outcome").eq("auth_user_id",U).eq("outcome","COMPLETED").maybeSingle();
  if(ce) return hold("SYNTHETIC_CLAIM_LOOKUP_FAILED",503);
  if(!cr) return hold("SYNTHETIC_CLAIM_NOT_COMPLETED",403);

  const {data:sd,error:se}=await admin.auth.admin.getUserById(U), su=sd?.user;
  if(se||!su) return hold("SYNTHETIC_AUTH_USER_NOT_FOUND",404);
  if(!su.email||!su.email_confirmed_at||su.user_metadata?.ils_test_synthetic!==true)
    return hold("SYNTHETIC_IDENTITY_NOT_READY",403);

  const {data:ar,error:ae}=await admin.from("ils_test_synthetic_auth_handoffs").select("id,status,expires_at").eq("synthetic_user_id",U).eq("status","ISSUED").gt("expires_at",new Date().toISOString()).order("issued_at",{ascending:false}).limit(1);
  if(ae) return hold("HANDOFF_AUDIT_LOOKUP_FAILED",503);
  if((ar||[]).length) return hold("ACTIVE_HANDOFF_ALREADY_EXISTS",409,{handoff_id:ar![0].id,expires_at:ar![0].expires_at});

  const issued=new Date(), expires=new Date(issued.getTime()+10*60000), cid=crypto.randomUUID();
  const {data:row,error:ie}=await admin.from("ils_test_synthetic_auth_handoffs").insert({synthetic_user_id:U,operator_user_id:op.id,status:"ISSUED",correlation_id:cid,issued_at:issued.toISOString(),expires_at:expires.toISOString()}).select("id,status,issued_at,expires_at,correlation_id").single();
  if(ie||!row) return hold("HANDOFF_AUDIT_INSERT_FAILED",503,{details:ie?.message||"insert_error"});

  const {data:ld,error:le}=await admin.auth.admin.generateLink({type:"magiclink",email:su.email,options:{redirectTo:CALLBACK}});
  const hash=ld?.properties?.hashed_token||"";
  if(le||!hash){
    await admin.from("ils_test_synthetic_auth_handoffs").update({status:"SUPERSEDED"}).eq("id",row.id);
    return hold("MAGICLINK_GENERATION_FAILED",502,{handoff_id:row.id,correlation_id:cid});
  }
  const tokenHashDigest=await sha256Hex(hash);
  const {data:bound,error:be}=await admin.from("ils_test_synthetic_auth_handoffs").update({provider_token_hash:tokenHashDigest}).eq("id",row.id).eq("status","ISSUED").select("id").maybeSingle();
  if(be||!bound){await admin.from("ils_test_synthetic_auth_handoffs").update({status:"SUPERSEDED"}).eq("id",row.id).eq("status","ISSUED");return hold("HANDOFF_TOKEN_BINDING_FAILED",503,{handoff_id:row.id});}
  const u=new URL(CONFIRM); u.searchParams.set("token_hash",hash); u.searchParams.set("handoff_id",row.id);
  return json({ok:true,gate:"ISSUED",handoff_id:row.id,correlation_id:cid,synthetic_user_id:U,status:"ISSUED",issued_at:issued.toISOString(),expires_at:expires.toISOString(),verification_type:"magiclink",handoff_url:u.toString(),action_link:u.toString(),production_touch_detected:false});
});