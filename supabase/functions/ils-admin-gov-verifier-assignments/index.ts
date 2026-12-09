import { createClient } from "npm:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST,OPTIONS",
  "access-control-allow-headers": "authorization,apikey,x-client-info,content-type",
  "cache-control": "no-store"
};
const json = (data: unknown, status=200) => new Response(JSON.stringify(data), {status,headers:{...HEADERS,"content-type":"application/json"}});
const allowed = new Set(["PENDING","ACTIVE","SUSPENDED","RETIRED"]);
const emailOf = (u: any) => String(u?.email || "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null,{status:204,headers:HEADERS});
  if (req.method !== "POST") return json({ok:false,code:"METHOD_NOT_ALLOWED"},405);
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\\s+/i,"").trim();
  if(!token) return json({ok:false,code:"AUTH_REQUIRED"},401);
  if(!URL||!SERVICE_KEY) return json({ok:false,code:"SERVER_CONFIG_MISSING"},503);
  const db=createClient(URL,SERVICE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:auth,error:authError}=await db.auth.getUser(token);
  if(authError||!auth.user) return json({ok:false,code:"INVALID_SESSION"},401);
  const actor=auth.user.id;
  const {data:admin,error:adminError}=await db.from("ils_admin_users").select("user_id").eq("user_id",actor).maybeSingle();
  if(adminError||!admin) return json({ok:false,code:"ADMIN_REQUIRED"},403);
  let body:any={}; try{body=await req.json();}catch{return json({ok:false,code:"INVALID_JSON"},400);}
  if(body.action==="search_users"){
    const q=String(body.query||"").trim().toLowerCase();
    if(q.length<4||!q.includes("@")) return json({ok:false,code:"VALID_EMAIL_QUERY_REQUIRED"},400);
    const matches:any[]=[];
    for(let page=1;page<=10;page++){
      const {data,error}=await db.auth.admin.listUsers({page,perPage:1000});
      if(error) return json({ok:false,code:"USER_LOOKUP_FAILED"},503);
      const users=data?.users||[];
      for(const u of users) if(emailOf(u).toLowerCase().includes(q)) matches.push({id:u.id,email:emailOf(u),created_at:u.created_at});
      if(users.length<1000) break;
      if(matches.length>=20) break;
    }
    return json({ok:true,users:matches.slice(0,20)});
  }
  if(body.action==="list"){
    const {data,error}=await db.from("gov_verifiers").select("id,user_id,status,created_at,updated_at,created_by").order("updated_at",{ascending:false});
    if(error) return json({ok:false,code:"VERIFIER_LIST_FAILED"},503);
    return json({ok:true,verifiers:data||[]});
  }
  if(body.action==="set_status"){
    const userId=String(body.user_id||"").trim();
    const status=String(body.status||"").toUpperCase();
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)||!allowed.has(status))
      return json({ok:false,code:"INVALID_ASSIGNMENT"},400);
    const {data:userResult,error:userError}=await db.auth.admin.getUserById(userId);
    if(userError||!userResult?.user) return json({ok:false,code:"AUTH_USER_NOT_FOUND"},404);
    const {data:existing,error:readError}=await db.from("gov_verifiers").select("id,status").eq("user_id",userId).maybeSingle();
    if(readError) return json({ok:false,code:"ASSIGNMENT_LOOKUP_FAILED"},503);
    let verifierId=existing?.id||null;
    if(existing){
      const {error}=await db.from("gov_verifiers").update({status,updated_at:new Date().toISOString()}).eq("id",existing.id);
      if(error) return json({ok:false,code:"ASSIGNMENT_UPDATE_FAILED"},503);
    }else{
      const {data:created,error}=await db.from("gov_verifiers").insert({user_id:userId,status,created_by:actor}).select("id").single();
      if(error) return json({ok:false,code:"ASSIGNMENT_CREATE_FAILED"},503);
      verifierId=created.id;
    }
    const {error:auditError}=await db.from("gov_verifier_assignment_audit").insert({
      verifier_id:verifierId,target_user_id:userId,actor_user_id:actor,
      action:existing?"STATUS_CHANGED":"ASSIGNED",previous_status:existing?.status||null,new_status:status
    });
    if(auditError) return json({ok:false,code:"AUDIT_WRITE_FAILED",message:"Status was updated but audit write failed; reconcile before further changes."},503);
    return json({ok:true,user_id:userId,status});
  }
  return json({ok:false,code:"UNKNOWN_ACTION"},400);
});
