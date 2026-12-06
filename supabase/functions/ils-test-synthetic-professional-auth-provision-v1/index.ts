import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const TEST_REF="bgsbuepolooybdqrzmoa";
const PROD_REF="odqebkdzkjfxzyzbrndt";
const SYNTHETIC_CODE="TEST_PROFESSIONAL_A";
const ALLOWED_UI_ORIGINS=new Set(["https://bgsbuepolooybdqrzmoa.supabase.co"]);
const corsHeaders=(origin:string|null)=>({
  "content-type":"application/json",
  "cache-control":"no-store",
  "x-content-type-options":"nosniff",
  "access-control-allow-origin":ALLOWED_UI_ORIGINS.has(origin||"")?origin!:"null",
  "access-control-allow-methods":"POST, OPTIONS",
  "access-control-allow-headers":"authorization, apikey, content-type, x-client-info",
  "access-control-max-age":"600",
  "vary":"Origin"
});
const json=(x:any,s=200,origin:string|null=null)=>new Response(JSON.stringify(x),{status:s,headers:corsHeaders(origin)});
const deny=(e:string,s=403,origin:string|null=null)=>json({ok:false,gate:"HOLD",error:e,production_touch_detected:false},s,origin);
const projectRef=(u:string)=>{try{const m=new URL(u).hostname.match(/^([a-z0-9]+)\.supabase\.co$/);return m?.[1]??""}catch{return""}};

Deno.serve(async(req)=>{
  const origin=req.headers.get("origin");
  if(req.method==="OPTIONS"){
    if(!ALLOWED_UI_ORIGINS.has(origin||"")) return new Response(null,{status:403,headers:corsHeaders(origin)});
    return new Response(null,{status:204,headers:corsHeaders(origin)});
  }
  if(!ALLOWED_UI_ORIGINS.has(origin||"")) return deny("ORIGIN_NOT_ALLOWED",403,origin);
  if(req.method!=="POST") return deny("METHOD_NOT_ALLOWED",405,origin);
  const url=Deno.env.get("SUPABASE_URL")||"";
  const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
  if(projectRef(url)!==TEST_REF) return deny("TEST_PROJECT_REQUIRED",500,origin);
  if(projectRef(url)===PROD_REF || url.includes(PROD_REF)) return deny("PRODUCTION_ACCESS_FORBIDDEN",403,origin);
  if(!service) return deny("SERVER_CONFIG_ERROR",500,origin);

  const auth=req.headers.get("authorization")||"";
  if(!auth.toLowerCase().startsWith("bearer ")) return deny("AUTH_REQUIRED",401,origin);
  const jwt=auth.slice(7).trim();
  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:ud,error:ue}=await admin.auth.getUser(jwt);
  if(ue||!ud.user) return deny("AUTH_REQUIRED",401,origin);

  const {data:op,error:oe}=await admin.rpc("ils_test_get_provision_operator",{p_operator_user_id:ud.user.id});
  if(oe) return deny("OPERATOR_LOOKUP_FAILED",503,origin);
  const operator=Array.isArray(op)?op[0]:op;
  if(!operator?.active || operator.role!=="TEST_PROVISION_OPERATOR") return deny("TEST_PROVISION_OPERATOR_REQUIRED",403,origin);

  let body:any={}; try{body=await req.json()}catch{}
  const action=String(body.action||"").toUpperCase();

  if(action==="PREPARE"){
    const existing=await admin.from("ils_test_synthetic_professional_auth_provisioning").select("id,request_id,auth_user_id,status").eq("synthetic_code",SYNTHETIC_CODE).maybeSingle();
    if(existing.data){
      if(existing.data.status==="AWAITING_EXPLICIT_APPROVAL" && !existing.data.auth_user_id){
        let pending=await admin.from("ils_test_synthetic_provision_approval_bindings").select("id,approval_nonce,request_snapshot_hash,expires_at").eq("request_id",existing.data.request_id).eq("approval_status","PENDING").gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false}).limit(1).maybeSingle();
        if(pending.error) return deny("APPROVAL_BINDING_RECOVERY_FAILED",503,origin);
        let pendingData=pending.data;
        if(!pendingData){
          const approvalNonce=crypto.randomUUID()+"-"+crypto.randomUUID();
          const {data:binding,error:be}=await admin.rpc("ils_bind_synthetic_provision_approval",{p_request_id:existing.data.request_id,p_nonce:approvalNonce,p_ttl_minutes:15});
          if(be||!binding) return deny("APPROVAL_BINDING_RENEWAL_FAILED",503,origin);
          const br=Array.isArray(binding)?binding[0]:binding;
          const snapshotInput=existing.data.request_id+"|"+approvalNonce+"|EXPLICIT_OPERATOR_APPROVAL";
          const snapshotDigest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(snapshotInput));
          const requestSnapshotHash=[...new Uint8Array(snapshotDigest)].map(b=>b.toString(16).padStart(2,"0")).join("");
          pendingData={id:br.binding_id,approval_nonce:approvalNonce,request_snapshot_hash:requestSnapshotHash,expires_at:null};
        }else{
          const snapshotInput=existing.data.request_id+"|"+pendingData.approval_nonce+"|EXPLICIT_OPERATOR_APPROVAL";
          const snapshotDigest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(snapshotInput));
          const expectedHash=[...new Uint8Array(snapshotDigest)].map(b=>b.toString(16).padStart(2,"0")).join("");
          if(expectedHash!==pendingData.request_snapshot_hash) return deny("APPROVAL_SNAPSHOT_MISMATCH",409,origin);
        }
        if(!pendingData) return deny("APPROVAL_BINDING_RECOVERY_FAILED",503,origin);
        return json({ok:true,gate:"ALREADY_PREPARED",provisioning_id:existing.data.id,request_id:existing.data.request_id,binding_id:pendingData.id,approval_nonce:pendingData.approval_nonce,request_snapshot_hash:pendingData.request_snapshot_hash,status:existing.data.status,production_touch_detected:false},200,origin);
      }
      return json({ok:true,gate:"ALREADY_PREPARED",provisioning_id:existing.data.id,request_id:existing.data.request_id,status:existing.data.status,auth_user_id:existing.data.auth_user_id??null,production_touch_detected:false},200,origin);
    }
    const {data:reqRow,error:re}=await admin.rpc("ils_prepare_synthetic_user_provision_request",{p_version:"8G-PROFESSIONAL-A"});
    if(re||!reqRow) return deny("PROVISION_REQUEST_PREPARE_FAILED",503,origin);
    const rr=Array.isArray(reqRow)?reqRow[0]:reqRow;
    const approvalNonce=crypto.randomUUID()+"-"+crypto.randomUUID();
    const {data:binding,error:be}=await admin.rpc("ils_bind_synthetic_provision_approval",{p_request_id:rr.request_id,p_nonce:approvalNonce,p_ttl_minutes:15});
    if(be||!binding) return deny("APPROVAL_BIND_FAILED",503,origin);
    const br=Array.isArray(binding)?binding[0]:binding;
    const snapshotInput=rr.request_id+"|"+approvalNonce+"|EXPLICIT_OPERATOR_APPROVAL";
    const snapshotDigest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(snapshotInput));
    const requestSnapshotHash=[...new Uint8Array(snapshotDigest)].map(b=>b.toString(16).padStart(2,"0")).join("");
    const {data:map,error:me}=await admin.from("ils_test_synthetic_professional_auth_provisioning").insert({
      synthetic_code:SYNTHETIC_CODE,request_id:rr.request_id,operator_user_id:ud.user.id,status:"AWAITING_EXPLICIT_APPROVAL"
    }).select("id,request_id,status").single();
    if(me||!map) return deny("PROFESSIONAL_PROVISION_RECORD_FAILED",503,origin);
    return json({ok:true,gate:"PREPARED",provisioning_id:map.id,request_id:rr.request_id,binding_id:br.binding_id,approval_nonce:approvalNonce,request_snapshot_hash:requestSnapshotHash,status:"AWAITING_EXPLICIT_APPROVAL",production_touch_detected:false},200,origin);
  }

  if(action==="APPROVE"){
    const {data:map,error:me}=await admin.from("ils_test_synthetic_professional_auth_provisioning").select("id,request_id,status").eq("synthetic_code",SYNTHETIC_CODE).maybeSingle();
    if(me||!map) return deny("PROFESSIONAL_PROVISION_NOT_PREPARED",404,origin);
    if(map.status!=="AWAITING_EXPLICIT_APPROVAL") return deny("APPROVAL_STATE_INVALID",409,origin);
    const bindingId=String(body.binding_id||"");
    const nonce=String(body.approval_nonce||"");
    const snapshot=String(body.request_snapshot_hash||"");
    if(!bindingId||!nonce||!snapshot) return deny("APPROVAL_MATERIAL_REQUIRED",400,origin);
    const anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"";
    if(!anonKey) return deny("AUTHENTICATED_APPROVAL_CLIENT_NOT_CONFIGURED",500,origin);
    // Preserve the operator's verified JWT so auth.uid() inside the approval RPC
    // is the real TEST_PROVISION_OPERATOR, not the service-role identity.
    const operatorClient=createClient(url,anonKey,{
      global:{headers:{Authorization:`Bearer ${jwt}`}},
      auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}
    });
    const {data:approved,error:ae}=await operatorClient.rpc("ils_record_synthetic_operator_approval_v1",{p_request_id:map.request_id,p_binding_id:bindingId,p_approval_nonce:nonce,p_request_snapshot_hash:snapshot});
    if(ae) return deny("OPERATOR_APPROVAL_FAILED",403,origin);
    await admin.from("ils_test_synthetic_professional_auth_provisioning").update({status:"APPROVED",operator_user_id:ud.user.id,updated_at:new Date().toISOString()}).eq("id",map.id);
    return json({ok:true,gate:"APPROVED",provisioning_id:map.id,request_id:map.request_id,binding_id:bindingId,status:"APPROVED",approval:approved,production_touch_detected:false},200,origin);
  }

  if(action==="PROVISION"){
    const {data:map,error:me}=await admin.from("ils_test_synthetic_professional_auth_provisioning").select("*").eq("synthetic_code",SYNTHETIC_CODE).maybeSingle();
    if(me||!map) return deny("PROFESSIONAL_PROVISION_NOT_PREPARED",404,origin);
    if(!["APPROVED","AUTH_CREATED","READY_FOR_HANDOFF","HANDOFF_ISSUED"].includes(map.status)) return deny("PROVISION_NOT_APPROVED",403,origin);
    if(map.auth_user_id) return json({ok:true,gate:"ALREADY_PROVISIONED",provisioning_id:map.id,auth_user_id:map.auth_user_id,status:map.status,production_touch_detected:false},200,origin);
    const bindingId=String(body.binding_id||"");
    if(!bindingId) return deny("BINDING_ID_REQUIRED",400,origin);
    const {data:claim,error:ce}=await admin.rpc("ils_claim_synthetic_provision_v2",{p_request_id:map.request_id,p_binding_id:bindingId,p_operator_user_id:ud.user.id});
    if(ce) return deny("CLAIM_FAILED",502,origin);
    const cr=Array.isArray(claim)?claim[0]:claim;
    if(!cr||!["CLAIMED","ALREADY_CLAIMED"].includes(cr.decision)||!cr.claim_token) return deny("CLAIM_NOT_ACQUIRED",409,origin);
    const {data:reqRow,error:re}=await admin.from("ils_test_synthetic_user_provision_requests").select("requested_email,environment,synthetic_only,identity_created,password_exposed,production_accessed").eq("id",map.request_id).maybeSingle();
    if(re||!reqRow||reqRow.environment!=="TEST"||reqRow.synthetic_only!==true||reqRow.identity_created||reqRow.password_exposed||reqRow.production_accessed) return deny("UNSAFE_PROVISION_REQUEST",403,origin);
    const email=String(reqRow.requested_email).toLowerCase();
    const resolved=await admin.rpc("ils_resolve_synthetic_auth_identity_readonly_v1",{p_request_id:map.request_id,p_requested_email:email});
    const rv=Array.isArray(resolved.data)?resolved.data[0]:resolved.data;
    if(resolved.error||!rv||rv.decision!=="NOT_FOUND") return deny("EXISTING_AUTH_IDENTITY_BLOCKED",409,origin);
    const password=crypto.randomUUID()+"!A9";
    const created=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{ils_test_synthetic:true,ils_test_actor:"PROFESSIONAL",ils_test_actor_code:SYNTHETIC_CODE,provision_request_id:map.request_id}});
    if(created.error||!created.data.user) return deny("AUTH_IDENTITY_CREATION_FAILED",502,origin);
    const authUserId=created.data.user.id;
    const committed=await admin.rpc("ils_commit_synthetic_provision_v1",{p_request_id:map.request_id,p_binding_id:bindingId,p_claim_token:cr.claim_token,p_auth_user_id:authUserId});
    if(committed.error){return json({ok:false,gate:"RECONCILIATION_REQUIRED",error:"COMMIT_FAILED_RECOVERY_PENDING",auth_user_created:true,auth_user_id:authUserId,password_returned:false,production_accessed:false},500,origin);}
    const {error:te}=await admin.from("ils_associate_trust_profiles").insert({
      user_id:authUserId,associate_id:SYNTHETIC_CODE,role_type:"PROFESSIONAL",display_name:"TEST Synthetic Professional A",profile_status:"PENDING",
      identity_verified:false,qualification_verified:false,professional_registration_verified:false,capability_verified:false,public_profile_enabled:false
    });
    if(te && !/duplicate|unique/i.test(te.message||"")) return deny("TRUST_PROFILE_CREATE_FAILED",503,origin);
    const {error:ce2}=await admin.from("ils_associate_capabilities").insert({
      user_id:authUserId,role_type:"PROFESSIONAL",capability_code:"TEST_AUTH_ONLY",capability_label:"TEST-only authentication fixture; not a verified professional capability",level:"BASIC",source:"TEST",status:"PENDING"
    });
    if(ce2 && !/duplicate|unique/i.test(ce2.message||"")) return deny("CAPABILITY_CREATE_FAILED",503,origin);
    const {error:ge}=await admin.from("ils_associate_growth_profiles").insert({user_id:authUserId,growth_level:"TRUSTED",growth_status:"ACTIVE"});
    if(ge && !/duplicate|unique/i.test(ge.message||"")) return deny("GROWTH_PROFILE_CREATE_FAILED",503,origin);
    await admin.from("ils_test_synthetic_professional_auth_provisioning").update({auth_user_id:authUserId,status:"AUTH_CREATED",trust_profile_created:true,capability_created:true,operator_user_id:ud.user.id,updated_at:new Date().toISOString()}).eq("id",map.id);
    return json({ok:true,gate:"AUTH_CREATED",provisioning_id:map.id,auth_user_id:authUserId,status:"AUTH_CREATED",provenance_class:"SYNTHETIC_TEST",password_returned:false,production_accessed:false,assignment_created:false,service_request_created:false,work_item_created:false},200,origin);
  }

  return deny("UNKNOWN_ACTION",400,origin);
});