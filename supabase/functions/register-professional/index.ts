import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS"
};

const ALLOWED=new Set(["ca","cs","hr","gst_practitioner","assistant_associate"]);

function json(body,status=200){
  return new Response(JSON.stringify(body),{
    status,
    headers:{...corsHeaders,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}
  });
}

function clean(v){return String(v??"").trim();}
function selectedServiceCount(v){return clean(v).split("|").map(x=>x.trim()).filter(Boolean).length;}
const MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_REGISTRATION_BODY_BYTES = 3 * 1024 * 1024;

async function readJsonBodyLimited(req: Request): Promise<Record<string, unknown> | null> {
  const declaredLength = Number(req.headers.get("content-length") || 0);
  if (declaredLength > MAX_REGISTRATION_BODY_BYTES || !req.body) return null;
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REGISTRATION_BODY_BYTES) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch { return null; }
}

function validImageSignature(bytes, contentType) {
  if (contentType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (contentType === "image/png") return bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v, i) => bytes[i] === v);
  if (contentType === "image/webp") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
  return false;
}

async function enqueuePhotoCleanup(admin, path, entityType) {
  try {
  const { error } = await admin.rpc("ils_enqueue_storage_cleanup", {
    p_items: [{ bucket: "advocate-photo-pending", path }],
    p_entity_type: entityType,
    p_entity_id: crypto.randomUUID(),
    p_actor_user_id: null
  });
  if (error) console.error("registration photo cleanup enqueue failed");
  } catch (_) { console.error("registration photo cleanup enqueue failed"); }
}

function decodeBase64Bytes(value){
  const raw=clean(value);
  if(!raw)return null;
  const normalized=raw.replace(/^data:[^;]+;base64,/i,"").replace(/\\s/g,"");
  const maxEncodedLength=4*Math.ceil(MAX_PROFILE_PHOTO_BYTES/3);
  if(normalized.length>maxEncodedLength||!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized))return null;
  try{
    const binary=atob(normalized);
    const bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
    return bytes;
  }catch(_){
    return null;
  }
}

function validImageSignature(bytes,contentType){
  if(contentType==="image/jpeg")return bytes.length>=3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
  if(contentType==="image/png")return bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  if(contentType==="image/webp")return bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
  return false;
}

function getAdminKey(){
  const raw=clean(Deno.env.get("SUPABASE_SECRET_KEYS"));
  if(raw){
    try{
      const keys=JSON.parse(raw);
      if(keys&&typeof keys.default==="string"&&keys.default.trim()) return keys.default.trim();
    }catch(_){}
  }
  return clean(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
}

Deno.serve(async(req)=>{
  if(req.method==="OPTIONS") return new Response("ok",{status:200,headers:corsHeaders});
  if(req.method!=="POST") return json({ok:false,message:"Only POST requests are allowed.",code:"METHOD_NOT_ALLOWED"},405);

  let admin=null;
  let createdUserId=null;
  let uploadedPhotoPath=null;
  let registrationSucceeded=false;

  try{
    const b=await readJsonBodyLimited(req);
    if(!b) return json({ok:false,message:"Registration request is invalid or exceeds the allowed size.",code:"INVALID_REQUEST_BODY"},413);

    const professionalType=clean(b.professional_type).toLowerCase();
    const fullName=clean(b.full_name);
    const email=clean(b.email).toLowerCase();
    const mobile=clean(b.mobile);
    const membershipNumber=clean(b.membership_number);
    const cop=clean(b.certificate_of_practice);
    const state=clean(b.state);
    const city=clean(b.city);
    const address=clean(b.address);
    const specialization=clean(b.specialization);
    const firm=clean(b.firm_or_organization);
    const extraSkills=clean(b.extra_skills);
    const photoDataBase64=clean(b.photo_data_base64);
    const photoContentType=clean(b.photo_content_type).toLowerCase();
    const photoExtension=clean(b.photo_extension).toLowerCase();
    const undertakingSignedName=clean(b.undertaking_signed_name);
    const password=String(b.password??"");
    const years=b.years_of_experience===""||b.years_of_experience==null?null:Number(b.years_of_experience);

    if(!ALLOWED.has(professionalType))
      return json({ok:false,message:"Select a supported professional category.",code:"INVALID_TYPE"},400);

    if(!fullName||!email||!mobile||!address||!password||!undertakingSignedName)
      return json({ok:false,message:"Name, email, mobile, address, password and undertaking signature are required.",code:"VALIDATION_ERROR"},400);

    if(!/^\S+@\S+\.\S+$/.test(email))
      return json({ok:false,message:"Enter a valid email address.",code:"INVALID_EMAIL"},400);

    if(!/^[0-9]{10}$/.test(mobile))
      return json({ok:false,message:"Enter a valid 10 digit mobile number.",code:"INVALID_MOBILE"},400);

    if(password.length<8)
      return json({ok:false,message:"Password must contain at least 8 characters.",code:"INVALID_PASSWORD"},400);

    if(undertakingSignedName.toLowerCase()!==fullName.toLowerCase())
      return json({ok:false,message:"Undertaking signature must match the full name.",code:"SIGNATURE_MISMATCH"},400);

    if(b.undertaking_accepted!==true)
      return json({ok:false,message:"Please accept the ILS undertaking before submitting.",code:"UNDERTAKING_REQUIRED"},400);

    if(years!==null&&(!Number.isInteger(years)||years<0||years>80))
      return json({ok:false,message:"Enter valid years of experience.",code:"INVALID_EXPERIENCE"},400);

    if(["ca","cs"].includes(professionalType)){
      if(!membershipNumber) return json({ok:false,message:"Membership number is required for CA/CS verification.",code:"MEMBERSHIP_REQUIRED"},400);
      if(!cop) return json({ok:false,message:"Please select the Certificate of Practice status for CA/CS.",code:"COP_REQUIRED"},400);
      if(!state||!city) return json({ok:false,message:"State and city are required for CA/CS review.",code:"LOCATION_REQUIRED"},400);
      if(selectedServiceCount(specialization)<3) return json({ok:false,message:"Please select at least 3 professional service / specialization options.",code:"SPECIALIZATION_MINIMUM"},400);
    }

    if(professionalType==="hr" && selectedServiceCount(specialization)<3)
      return json({ok:false,message:"Please select at least 3 HR service / specialization options.",code:"SPECIALIZATION_MINIMUM"},400);

    if(professionalType==="gst_practitioner"){
      if(!membershipNumber) return json({ok:false,message:"GST Practitioner enrolment / registration number is required.",code:"GSTP_NUMBER_REQUIRED"},400);
      if(!state||!city) return json({ok:false,message:"State and city are required for GST Practitioner review.",code:"LOCATION_REQUIRED"},400);
      if(selectedServiceCount(specialization)<3) return json({ok:false,message:"Please select at least 3 GST service / service-area options.",code:"SPECIALIZATION_MINIMUM"},400);
    }

    const url=Deno.env.get("SUPABASE_URL");
    const serviceRole=getAdminKey();
    if(!url||!serviceRole)
      return json({ok:false,message:"Registration service is temporarily unavailable.",code:"SERVICE_CONFIG_ERROR"},503);

    admin=createClient(url,serviceRole,{auth:{persistSession:false,autoRefreshToken:false}});

    const photoRequired = ["ca","cs","hr","gst_practitioner"].includes(professionalType);
    if(photoRequired && !photoDataBase64)
      return json({ok:false,message:"A profile photo is required for CA, CS, HR and GST Practitioner registration.",code:"PHOTO_REQUIRED"},400);

    const photoBytes=photoDataBase64?decodeBase64Bytes(photoDataBase64):null;
    if(photoDataBase64 && (!photoBytes || photoBytes.byteLength<=0 || photoBytes.byteLength>2*1024*1024))
      return json({ok:false,message:"Profile photo must be a valid JPG, PNG or WebP file no larger than 2 MB.",code:"INVALID_PHOTO"},400);
    if(photoBytes && !["image/jpeg","image/png","image/webp"].includes(photoContentType))
      return json({ok:false,message:"Profile photo must be JPG, PNG or WebP.",code:"INVALID_PHOTO_TYPE"},400);
    if(photoBytes && photoBytes.byteLength > MAX_PROFILE_PHOTO_BYTES)
      return json({ok:false,message:"Profile photo must not exceed 2 MB.",code:"INVALID_PHOTO"},400);
    if(photoBytes && !validImageSignature(photoBytes, photoContentType))
      return json({ok:false,message:"Profile photo content does not match its selected image type.",code:"INVALID_PHOTO_SIGNATURE"},400);
    const expectedExtension: Record<string, string[]> = {"image/jpeg":["jpg","jpeg"],"image/png":["png"],"image/webp":["webp"]};
    if(photoBytes && !expectedExtension[photoContentType]?.includes(photoExtension))
      return json({ok:false,message:"Profile photo extension does not match its image type.",code:"INVALID_PHOTO_FORMAT"},400);
    if(photoBytes && !["jpg","jpeg","png","webp"].includes(photoExtension))
      return json({ok:false,message:"Invalid profile photo format.",code:"INVALID_PHOTO_FORMAT"},400);
    if(photoBytes && !validImageSignature(photoBytes,photoContentType))
      return json({ok:false,message:"Profile photo content does not match its selected image type.",code:"INVALID_PHOTO_SIGNATURE"},400);

    const {data:existing,error:lookupError}=await admin
      .from("professional_join_requests")
      .select("id,status")
      .ilike("email",email)
      .eq("professional_type",professionalType)
      .limit(1);

    if(lookupError)
      return json({ok:false,message:"Unable to check this registration right now.",code:"LOOKUP_ERROR"},500);

    if((existing??[]).length)
      return json({ok:false,message:"A registration for this professional category already exists with this email.",code:"DUPLICATE"},409);

    const {data:created,error:authError}=await admin.auth.admin.createUser({
      email,
      password,
      email_confirm:true,
      app_metadata:{
        profession:professionalType,
        ils_network_member:true,
        registration_pending:true
      },
      user_metadata:{
        role:professionalType,
        professional_type:professionalType,
        full_name:fullName,
        registration_pending:true
      }
    });

    if(authError||!created?.user){
      console.error("register-professional auth create",authError);
      return json({
        ok:false,
        message:authError?.message||"Unable to create secure login account. Please use another email or try again.",
        code:"AUTH_CREATE_ERROR"
      },409);
    }

    createdUserId=created.user.id;

    if(photoBytes){
      const safeExt=photoExtension==="jpeg"?"jpg":photoExtension;
      uploadedPhotoPath=`pending/professional-${professionalType}/${crypto.randomUUID()}.${safeExt}`;
      const {error:photoError}=await admin.storage
        .from("advocate-photo-pending")
        .upload(uploadedPhotoPath,photoBytes,{
          cacheControl:"3600",
          upsert:false,
          contentType:photoContentType
        });
      if(photoError){
        console.error("register-professional photo upload",photoError);
        await admin.auth.admin.deleteUser(createdUserId).catch(cleanup=>console.error("register-professional auth cleanup",cleanup));
        createdUserId=null;
        return json({ok:false,message:"Profile photo could not be uploaded. Please try again.",code:"PHOTO_UPLOAD_ERROR"},502);
      }
    }

    const {data:inserted,error:insertError}=await admin
      .from("professional_join_requests")
      .insert([{
        professional_type:professionalType,
        full_name:fullName,
        email,
        mobile,
        membership_number:membershipNumber||null,
        certificate_of_practice:cop||null,
        state:state||null,
        city:city||null,
        address:address||null,
        specialization:specialization||null,
        years_of_experience:years,
        firm_or_organization:firm||null,
        photo_storage_path:uploadedPhotoPath,
        extra_skills:extraSkills||null,
        undertaking_accepted:true,
        undertaking_signed_name:undertakingSignedName,
        undertaking_signed_at:new Date().toISOString(),
        verification_status:"Pending",
        status:"Pending",
        public_profile:false,
        admin_notes:"ILS professional ethics undertaking accepted at registration.",
        auth_user_id:createdUserId
      }])
      .select("id")
      .single();

    if(insertError||!inserted?.id){
      console.error("register-professional insert",insertError);
      if(createdUserId){
        await admin.auth.admin.deleteUser(createdUserId).catch(cleanup=>console.error("register-professional auth cleanup",cleanup));
        createdUserId=null;
      }
      return json({ok:false,message:"Unable to save this registration right now. Please try again.",code:"INSERT_ERROR"},500);
    }

    registrationSucceeded=true;
    return json({
      ok:true,
      request_id:inserted.id,
      auth_user_id:createdUserId,
      login_created:true,
      public_listing:false,
      message:["ca","cs"].includes(professionalType)
        ?"Registration and login account created. Your CA/CS profile remains hidden until credentials are verified and the profile is approved for public listing."
        :"Registration and login account created. This category remains internal and will not appear on the public homepage."
    });
  }catch(error){
    console.error("register-professional unexpected",error);
    if(admin&&createdUserId){
      await admin.auth.admin.deleteUser(createdUserId).catch(cleanup=>console.error("register-professional unexpected cleanup",cleanup));
    }
    return json({ok:false,message:"Registration could not be completed right now. Please try again.",code:"SERVICE_ERROR"},500);
  }finally{
    if(admin && uploadedPhotoPath && !registrationSucceeded){
      await enqueuePhotoCleanup(admin, uploadedPhotoPath, "professional_registration_attempt");
    }
  }
});