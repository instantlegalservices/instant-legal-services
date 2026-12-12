import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"GET, POST, OPTIONS"
};

const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{
  status,
  headers:{...corsHeaders,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}
});

const clean=(v:unknown)=>String(v??"").trim();

function escapeLikePattern(value:string){
  return value.replace(/[\\%_]/g,match=>"\\"+match);
}

async function resolveIdentityBoundProfile(
  admin:any,
  table:"advocate_registrations"|"professional_join_requests",
  columns:string,
  userId:string,
  email:string
){
  if(!userId) return null;
  const {data:linked,error:linkedError}=await admin
    .from(table)
    .select(columns)
    .eq("auth_user_id",userId)
    .maybeSingle();
  if(linkedError) throw linkedError;
  if(linked) return linked;
  if(!email) return null;
  const {data:legacy,error:legacyError}=await admin
    .from(table)
    .select(columns)
    .is("auth_user_id",null)
    .ilike("email",escapeLikePattern(email))
    .maybeSingle();
  if(legacyError) throw legacyError;
  return legacy||null;
}

async function loadAdvocateAssignments(admin:any,advocateId:number,status:unknown,verificationStatus:unknown){
  const approved=String(status||"").trim().toLowerCase()==="approved"
    && String(verificationStatus||"").trim().toLowerCase()==="approved";
  if(!approved) return [];

  const {data:links,error:linksError}=await admin
    .from("advocate_assignments")
    .select("id,lead_id,status,assigned_at,client_can_see_contact")
    .eq("advocate_id",advocateId)
    .in("status",["Assigned","Active"])
    .order("assigned_at",{ascending:false});
  if(linksError) throw linksError;

  const assignments=Array.isArray(links)?links:[];
  const leadIds=[...new Set(assignments
    .map((item:any)=>Number(item.lead_id))
    .filter((id:number)=>Number.isSafeInteger(id)&&id>0))];
  if(!leadIds.length) return [];

  const {data:leads,error:leadsError}=await admin
    .from("client_requirements")
    .select("id,client_name,legal_matter,brief_requirement,state,district_city,status,priority,assigned_advocate_id,assigned_advocate,created_at")
    .in("id",leadIds);
  if(leadsError) throw leadsError;

  const leadById=new Map((Array.isArray(leads)?leads:[])
    .map((lead:any)=>[String(lead.id),lead]));
  return assignments.flatMap((assignment:any)=>{
    const leadId=Number(assignment.lead_id);
    if(!Number.isSafeInteger(leadId)||leadId<=0) return [];
    const lead=leadById.get(String(leadId));
    if(!lead) return [];
    return [{
      assignment_id:assignment.id,
      lead_id:leadId,
      assigned_at:assignment.assigned_at,
      status:assignment.status,
      client_can_see_contact:assignment.client_can_see_contact===true,
      client:lead
    }];
  });
}

Deno.serve(async(req)=>{
  if(req.method==="OPTIONS") return new Response("ok",{status:200,headers:corsHeaders});
  if(req.method!=="GET" && req.method!=="POST") return json({ok:false,message:"Method not allowed."},405);

  try{
    const auth=req.headers.get("Authorization")||"";
    if(!auth.startsWith("Bearer ")) return json({ok:false,message:"Professional login required.",code:"AUTH_REQUIRED"},401);
    const token=auth.slice(7).trim();
    if(!token) return json({ok:false,message:"Professional login required.",code:"AUTH_REQUIRED"},401);

    const url=Deno.env.get("SUPABASE_URL");
    const serviceRole=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if(!url||!serviceRole) return json({ok:false,message:"Professional portal is temporarily unavailable.",code:"SERVICE_CONFIG_ERROR"},503);

    const admin=createClient(url,serviceRole,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:userData,error:userError}=await admin.auth.getUser(token);
    if(userError||!userData.user) return json({ok:false,message:"Your login session is invalid or expired.",code:"INVALID_SESSION"},401);

    const user=userData.user;
    const uid=user.id;
    const email=clean(user.email).toLowerCase();

    const adv=await resolveIdentityBoundProfile(
      admin,
      "advocate_registrations",
      "id,advocate_name,email,mobile,enrollment_number,state_bar_council,practice_state,district_court,primary_practice_area,years_of_practice,status,verification_status,public_profile,approved_at,undertaking_accepted",
      uid,
      email
    );

    if(adv){
      const a=adv;

      const matters=await loadAdvocateAssignments(
        admin,a.id,a.status,a.verification_status
      );

      return json({
        ok:true,
        role:"advocate",
        profile:{
          id:a.id,
          name:a.advocate_name,
          email:a.email,
          mobile:a.mobile,
          enrollment_number:a.enrollment_number,
          state_bar_council:a.state_bar_council,
          state:a.practice_state,
          jurisdiction:a.district_court,
          specialization:a.primary_practice_area,
          experience:a.years_of_practice
        },
        status:String(a.status||"Pending"),
        verification_status:String(a.verification_status||"Pending"),
        public_profile:a.public_profile===true,
        approved_at:a.approved_at,
        undertaking_accepted:a.undertaking_accepted===true,
        capabilities:{
          professional_tools:true,
          research_ai:String(a.status||"").toLowerCase()==="approved" && String(a.verification_status||"").toLowerCase()==="approved"
        },
        assignments:matters
      });
    }

    const prof=await resolveIdentityBoundProfile(
      admin,
      "professional_join_requests",
      "id,professional_type,full_name,email,mobile,state,city,specialization,years_of_experience,firm_or_organization,status,verification_status,public_profile,created_at,undertaking_accepted",
      uid,
      email
    );

    if(prof){
      const p=prof;
      return json({
        ok:true,
        role:p.professional_type,
        profile:{
          id:p.id,
          name:p.full_name,
          email:p.email,
          mobile:p.mobile,
          state:p.state,
          city:p.city,
          specialization:p.specialization,
          experience:p.years_of_experience,
          firm_or_organization:p.firm_or_organization
        },
        status:String(p.status||"Pending"),
        verification_status:String(p.verification_status||"Pending"),
        public_profile:p.public_profile===true,
        approved_at:null,
        undertaking_accepted:p.undertaking_accepted===true,
        capabilities:{
          professional_tools:true,
          research_ai:false
        }
      });
    }

    // Associate accounts are resolved only through the authenticated user's own trust profile.
    // This maps the verified ASSISTANT trust profile to the portal's existing associate role key,
    // allowing the existing associate notification-center RPCs to be used without a new backend.
    const {data:associate,error:associateError}=await admin
      .from("ils_associate_trust_profiles")
      .select("id,role_type,display_name,city,state,public_role_label,profile_status,identity_verified,qualification_verified,professional_registration_verified,capability_verified,public_profile_enabled")
      .eq("user_id",uid)
      .eq("role_type","ASSISTANT")
      .order("created_at",{ascending:false})
      .limit(1);

    // Older Production deployments do not yet have the Associate trust table.
    // Treat only a missing relation as "no Associate profile"; do not mask other DB failures.
    if(associateError && !["PGRST205","42P01"].includes(String(associateError.code||""))){
      return json({ok:false,message:"Unable to verify your associate profile.",code:"ASSOCIATE_PROFILE_LOOKUP_FAILED"},503);
    }

    if(associate?.[0]){
      const a=associate[0];
      const verified=a.identity_verified===true
        && a.qualification_verified===true
        && a.professional_registration_verified===true
        && a.capability_verified===true;
      const active=String(a.profile_status||"").toUpperCase()==="VERIFIED";
      return json({
        ok:true,
        role:"assistant_associate",
        profile:{
          id:a.id,
          name:a.display_name,
          email:user.email,
          mobile:null,
          state:a.state,
          city:a.city,
          specialization:a.public_role_label||"Assistant / Associate",
          experience:0
        },
        status:active?"Approved":String(a.profile_status||"Pending"),
        verification_status:verified?"Approved":"Pending",
        public_profile:a.public_profile_enabled===true,
        approved_at:null,
        undertaking_accepted:false,
        capabilities:{
          professional_tools:active&&verified,
          research_ai:false
        }
      });
    }

    // TEST synthetic Professional identities are represented by the Trust Profile.
    // Keep this role separate from Advocate, CA/CS/GST and Assistant registrations.
    const {data:trustProfessional,error:trustProfessionalError}=await admin
      .from("ils_associate_trust_profiles")
      .select("id,role_type,display_name,city,state,public_role_label,profile_status,identity_verified,qualification_verified,professional_registration_verified,capability_verified,public_profile_enabled")
      .eq("user_id",uid)
      .eq("role_type","PROFESSIONAL")
      .order("created_at",{ascending:false})
      .limit(1);

    if(trustProfessionalError) return json({ok:false,message:"Unable to verify your professional profile.",code:"PROFESSIONAL_PROFILE_LOOKUP_FAILED"},503);

    if(trustProfessional?.[0]){
      const p=trustProfessional[0];
      const verified=p.identity_verified===true
        && p.qualification_verified===true
        && p.professional_registration_verified===true
        && p.capability_verified===true;
      const active=String(p.profile_status||"").toUpperCase()==="VERIFIED";
      return json({
        ok:true,
        role:"professional",
        profile:{
          id:p.id,
          name:p.display_name,
          email:user.email,
          mobile:null,
          state:p.state,
          city:p.city,
          specialization:p.public_role_label||"TEST Synthetic Professional",
          experience:null,
          firm_or_organization:null
        },
        status:active?"Approved":String(p.profile_status||"Pending"),
        verification_status:verified?"Approved":"Pending",
        public_profile:p.public_profile_enabled===true,
        approved_at:null,
        undertaking_accepted:false,
        capabilities:{professional_tools:active&&verified,research_ai:false}
      });
    }

    return json({ok:false,message:"This login is not linked to an ILS professional registration.",code:"PROFILE_NOT_FOUND"},403);
  }catch(error){
    console.error("professional-portal:",error);
    return json({ok:false,message:"Unable to load your professional portal right now.",code:"PORTAL_ERROR"},500);
  }
});