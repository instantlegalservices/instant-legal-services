'use strict';
const fail=error=>({ok:false,eligible:false,error});
const APPROVED=new Set(['approved','verified']);
function evaluate(input){
 if(!input||typeof input!=='object'||!input.identity||!input.onboarding)return fail('eligibility_context_required');
 const {identity,onboarding}=input;
 if(typeof identity.authenticated_user_id!=='string'||!identity.authenticated_user_id.trim())return fail('authenticated_user_required');
 if(!['advocate','ca','cs','gst_practitioner','hr','assistant_associate'].includes(onboarding.profession))return fail('profession_not_supported');
 if(typeof onboarding.professional_record_id!=='string'||!onboarding.professional_record_id.trim())return fail('professional_record_required');
 const status=String(onboarding.status||'').trim().toLowerCase();
 const verification=String(onboarding.verification_status||'').trim().toLowerCase();
 if(!APPROVED.has(status)||!APPROVED.has(verification))return {ok:true,eligible:false,reason:'professional_onboarding_not_fully_approved',requires_admin_approval:true};
 if(onboarding.auth_user_id!==identity.authenticated_user_id)return fail('professional_record_owner_mismatch');
 if(onboarding.undertaking_required===true&&onboarding.undertaking_accepted!==true)return {ok:true,eligible:false,reason:'professional_undertaking_required',requires_admin_approval:false};
 return {ok:true,eligible:true,profession:onboarding.profession,professional_record_id:onboarding.professional_record_id,quota:50,quota_scope:'onboarded_professional_only',requires_server_side_identity_binding:true};
}
module.exports={evaluate};
