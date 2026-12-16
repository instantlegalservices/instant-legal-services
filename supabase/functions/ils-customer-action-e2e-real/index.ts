import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const VERSION=4;
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}});
Deno.serve(async req=>{
 if(req.method!=="POST")return json({error:"METHOD_NOT_ALLOWED",gate:"HOLD"},405);
 const auth=req.headers.get("authorization");if(!auth)return json({error:"AUTH_REQUIRED",gate:"HOLD"},401);
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!key)return json({error:"SERVER_CONFIG_ERROR",gate:"HOLD"},500);
 const admin=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
 const token=auth.replace(/^Bearer\s+/i,"");const {data:{user},error}=await admin.auth.getUser(token);if(error||!user)return json({error:"UNAUTHORIZED",gate:"HOLD"},401);
 let body:any={};try{body=await req.json()}catch{return json({error:"INVALID_JSON",gate:"HOLD"},400)}
 if(body.action!=="CAPTURE_REAL_CUSTOMER_ACTION_EVIDENCE")return json({error:"ACTION_NOT_ALLOWED",gate:"HOLD"},403);
 if(typeof body.correlation_id!=="string"||!body.correlation_id.trim())return json({error:"CORRELATION_REQUIRED",gate:"HOLD"},400);
 const correlation=body.correlation_id.trim();
 const {data:reg,error:regError}=await admin.from("ils_e2e_function_deployment_registry").select("deployment_sha256,active").eq("function_slug","ils-customer-action-e2e-real").eq("function_version",VERSION).eq("critical_path_code","CUSTOMER_ACTION_E2E").eq("active",true).maybeSingle();
 if(regError||!reg)return json({error:"DEPLOYMENT_REGISTRY_MISSING",gate:"HOLD"},503);
 const deploymentSha=reg.deployment_sha256;
 const {data:pre,error:preError}=await admin.rpc("ils_customer_action_e2e_real_provenance_precheck",{p_function_slug:"ils-customer-action-e2e-real",p_function_version:VERSION,p_function_sha256:deploymentSha,p_authenticated:true,p_user_verified:true,p_jwt_present:true,p_correlation_id:correlation});
 if(preError||!pre?.[0]?.allowed)return json({error:"PROVENANCE_PRECHECK_FAILED",gate:"HOLD",reason_code:pre?.[0]?.reason_code??"PRECHECK_FAILED"},403);
 const evidenceCode=`REAL_CUSTOMER_ACTION_E2E_${correlation}`;
 const details=JSON.stringify({action:"CAPTURE_REAL_CUSTOMER_ACTION_EVIDENCE",destructive:false,external_action:false,production_access:false});
 const {data:ev,error:evError}=await admin.from("ils_e2e_evidence").insert({evidence_code:evidenceCode,evidence_class:"UNVERIFIED",provenance_class:"REAL_AUTHENTICATED",authenticated_user_id:user.id,invocation_correlation_id:correlation,function_slug:"ils-customer-action-e2e-real",function_version:VERSION,function_sha256:deploymentSha,critical_path_code:"CUSTOMER_ACTION_E2E",source_type:"REAL_AUTHENTICATED_EDGE_FUNCTION",details}).select("id,evidence_code,evidence_class,provenance_class,authenticated_user_id,invocation_correlation_id,function_slug,function_version,function_sha256,critical_path_code,source_type").single();
 if(evError)return json({error:"EVIDENCE_CAPTURE_FAILED",gate:"HOLD",detail:evError.message},500);
 return json({authenticated:true,user_id:user.id,invocation_correlation_id:correlation,function_slug:"ils-customer-action-e2e-real",function_version:VERSION,function_sha256:deploymentSha,evidence_id:ev.id,evidence_code:evidenceCode,evidence_class:"UNVERIFIED",provenance_class:"REAL_AUTHENTICATED",destructive:false,external_action:false,production_access:false,gate:"HOLD"});
});