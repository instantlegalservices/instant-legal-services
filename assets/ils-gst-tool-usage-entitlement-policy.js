'use strict';
const fail=error=>({ok:false,status:'policy_rejected',error});
function evaluate(input){
 if(!input||typeof input!=='object'||!input.principal||!input.usage||!input.pricing)return fail('policy_input_required');
 const {principal,usage,pricing}=input;
 if(!['professional','public'].includes(principal.kind))return fail('principal_kind_invalid');
 if(!Number.isSafeInteger(usage.used)||usage.used<0||!Number.isSafeInteger(usage.free_quota)||usage.free_quota<0||usage.free_quota>10000||typeof usage.entitlement_period_id!=='string'||!usage.entitlement_period_id.trim()||usage.entitlement_period_id.length>120)return fail('usage_context_invalid');
 if(pricing.currency!=='INR'||!Number.isSafeInteger(pricing.per_use_minor)||pricing.per_use_minor<0)return fail('pricing_invalid');
 const onboarded=principal.kind==='professional'&&principal.onboarding_status==='approved'&&typeof principal.professional_id==='string'&&!!principal.professional_id.trim();
 const freeEligible=onboarded&&usage.used<usage.free_quota;
 const chargeMinor=freeEligible?0:pricing.per_use_minor;
 const reason=freeEligible?'approved_onboarded_professional_within_free_quota':principal.kind==='professional'&&!onboarded?'professional_not_verified_or_onboarded':principal.kind==='public'?'public_user_paid_usage':'professional_free_quota_exhausted';
 return {ok:true,status:chargeMinor===0?'free_entitlement_quote':'payment_required_quote',decision:{principal_kind:principal.kind,free_eligible:freeEligible,free_quota:usage.free_quota,used_in_period:usage.used,remaining_free_uses:freeEligible?usage.free_quota-usage.used:0,entitlement_period_id:usage.entitlement_period_id,charge:{currency:'INR',amount_minor:chargeMinor},reason,requires_payment:chargeMinor>0,requires_server_authorization:true,requires_atomic_usage_reservation:true,requires_payment_verification:chargeMinor>0,execution_authorized:false},persisted:false};
}
module.exports={evaluate};
