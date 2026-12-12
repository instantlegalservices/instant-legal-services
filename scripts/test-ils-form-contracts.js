"use strict";

const fs = require("node:fs");
const path = require("node:path");
const contracts = [
 {file:"advocate-register.html",forms:["regForm","ilsProfessionalForm"],required:["aname","aemail","amobile","enrollment","enrollmentYear","bar","ilsProfName","ilsProfEmail","ilsProfMobile","ilsProfAddress"]},
 {file:"assistance.html",forms:["assistForm"],required:["name","mobile","state","city","matter","brief","consent"]},
 {file:"portal.html",forms:["loginForm","professionalBankForm","professionalProfileChangeForm","professionalSupportForm"],required:["loginEmail","loginPassword","professionalBankHolder","professionalBankName","professionalBankNumber","professionalBankIfsc","professionalEditMobile","professionalEditState","professionalTicketCategory","professionalTicketSubject","professionalTicketDescription"]},
 {file:"ai-assistant.html",forms:["publicAiForm","advocateAiLoginForm","advocateAiForm"],required:["publicQuestion","advocateAiEmail","advocateAiPassword","advocateQuestion"]},
 {file:"admin.html",forms:["loginForm","professionalFeeForm"],required:["email","password","feeProfessionalType","feeCode","feeName","feeAmount","feeBillingType"]},
 {file:"ils-test-operator-bootstrap.html",forms:["f"],required:["email","password"]}
];
function fail(message){throw new Error("ILS_FORM_CONTRACT: "+message);}
function read(file){const full=path.join(process.cwd(),file);if(!fs.existsSync(full))fail("missing page "+file);return fs.readFileSync(full,"utf8");}
function hasId(source,id){return source.includes('id="'+id+'"')||source.includes("id='"+id+"'");}
let totalForms=0;
for(const contract of contracts){
 const source=read(contract.file);
 const forms=[...source.matchAll(/<form\b[^>]*>/gi)];
 const ids=forms.map(m=>m[0].match(/\bid\s*=\s*["']([^"']+)["']/i)?.[1]||null);
 if(forms.length!==contract.forms.length)fail(contract.file+" expected "+contract.forms.length+" forms, found "+forms.length);
 for(const id of contract.forms)if(!ids.includes(id))fail(contract.file+" missing form #"+id);
 for(const id of contract.required)if(!hasId(source,id))fail(contract.file+" missing control #"+id);
 const allIds=[...source.matchAll(/\bid\s*=\s*["\x27]([^"\x27]+)["\x27]/gi)].map(m=>m[1]).filter(id=>!id.includes("$"+"{"));
 const duplicates=allIds.filter((id,index)=>allIds.indexOf(id)!==index);
 if(duplicates.length)fail(contract.file+" duplicate HTML ids: "+[...new Set(duplicates)].join(", "));
 totalForms+=forms.length;
 console.log("PASS "+contract.file+" — "+forms.length+" form(s), controls present, IDs unique");
}
const customer=read("customer-portal.html");
for(const id of ["signupPanel","loginPanel","signupEmail","signupPassword","loginEmail","loginPassword"])if(!hasId(customer,id))fail("customer-portal.html missing #"+id);
if(!/signUp\s*\(/.test(customer)||!/signInWithPassword\s*\(/.test(customer))fail("customer signup/password-login paths missing");
console.log("PASS customer-portal.html — custom signup/login panels and Auth paths present");

const admin=read("admin.html");
for(const marker of ["professionalFinanceAdmin","professionalBankAdminRows","professionalWithdrawalAdminRows","professionalSupportAdminRows","professionalProfileChangeAdminRows","ils_admin_list_professional_finance_support","ils_admin_review_professional_bank_account","ils_admin_update_professional_withdrawal","ils_admin_update_professional_support_ticket","ils_admin_review_professional_profile_change","ils_is_admin","hidden=true"])if(!admin.includes(marker))fail("admin professional finance/support review contract missing: "+marker);
console.log("PASS admin.html — administrator-gated professional finance, withdrawal, support and profile review workspace present");

const portal=read("portal.html");
if(!portal.includes('const mobileUnsupported=p.role==="assistant_associate"||p.role==="professional"')||!portal.includes('role!=="assistant_associate"&&mobile')||!portal.includes('role!=="assistant_associate"&&role!=="professional"&&specialization'))fail("assistant-associate and synthetic Professional profile forms must submit only trust-profile-backed fields");
console.log("PASS portal.html — role-aware profile editing does not submit unsupported assistant mobile changes");

const bankConcurrency=read("supabase/migrations/20261206135000_ils_professional_bank_withdrawal_serialization_test.sql");
const lockMarker="pg_advisory_xact_lock(hashtextextended(v_uid::text,0))";
if(bankConcurrency.split(lockMarker).length-1!==2)fail("bank save and withdrawal request must share a per-professional transaction lock");
if(!bankConcurrency.includes("BANK_ACCOUNT_LOCKED_BY_PENDING_WITHDRAWAL")||!bankConcurrency.includes("WITHDRAWAL_ALREADY_REQUESTED"))fail("bank/withdrawal serialization must retain pending-request guards");
console.log("PASS professional finance concurrency — bank updates and withdrawal submission serialize on the same professional lock");




const identityCompat=read("supabase/migrations/20261206141500_ils_professional_identity_trust_profile_compat_test.sql");
if(!identityCompat.includes("t.role_type in ('ASSISTANT','PROFESSIONAL')")||!identityCompat.includes("revoke all on function public.ils_professional_portal_identity_ok() from public,anon,authenticated"))fail("professional identity gate must recognize Trust Profile Professional role without exposing direct RPC execution");
console.log("PASS professional identity compatibility — Trust Profile Professional role recognized; direct function execution remains revoked");


const professionalPortal=read("supabase/functions/professional-portal/index.ts");
for(const marker of [
  'async function resolveIdentityBoundProfile(',
  '.eq("auth_user_id",userId)',
  '.is("auth_user_id",null)',
  'escapeLikePattern(email)',
  'if(linkedError) throw linkedError',
  'if(legacyError) throw legacyError'
])if(!professionalPortal.includes(marker))fail("professional portal must use hardened auth-user-first, legacy-null-only identity resolution: "+marker);
if(professionalPortal.includes('.or(`auth_user_id.eq.'))fail("unsafe combined email/auth-user identity query must not return");
console.log("PASS professional portal identity — authenticated user ID first; email fallback only for unlinked legacy rows; lookup errors fail closed");
for(const marker of ['.eq("role_type","PROFESSIONAL")','role:"professional"','PROFESSIONAL_PROFILE_LOOKUP_FAILED'])if(!professionalPortal.includes(marker))fail("synthetic Trust Profile Professional must resolve in professional portal: "+marker);
if(!portal.includes('role!=="professional"&&specialization')||!portal.includes('p.role==="professional"'))fail("synthetic Professional profile editor must only submit Trust Profile-backed fields");
const trustAdmin=read("supabase/migrations/20261206142000_ils_professional_trust_profile_admin_review_test.sql");
if(!trustAdmin.includes("role_type in ('ASSISTANT','PROFESSIONAL')"))fail("admin profile review must apply state/city changes to Professional Trust Profiles");
console.log("PASS synthetic Professional portal — role resolution, supported-field editing and admin review mapping are aligned");

const advocate=read("advocate-register.html");
for(const marker of ["register-professional","ilsProfessionalType","assistant_associate","Certificate of Practice","ilsProfSignature"])if(!advocate.includes(marker))fail("professional registration marker missing: "+marker);
console.log("PASS advocate-register.html — professional role and credential flow markers present");
const photoHandler=advocate.slice(advocate.indexOf("function bindProfessionalPhotoInput"),advocate.indexOf('bindProfessionalPhotoInput("ilsProfCameraInput")'));
if(!photoHandler.includes("const rejectPhoto=")||!photoHandler.includes("status.textContent=message")||!photoHandler.includes("return;")||photoHandler.includes("throw new Error"))fail("professional photo validation must show inline errors without throwing from change handler");
console.log("PASS professional photo validation — invalid type/size clears selection and reports inline");

const assistance=read("assistance.html");
for(const marker of ['if(needsPaymentModal){','await ILS.submitRequirement(inquiryPayload)','businessType','intake_source:"ils-universal-service-form"','"traffic-challan":{title:"Traffic Challan Paid Assistance"','"marriage-services":{title:"Marriage Services — Court Marriage & Registration"','initial_enquiry_fee_inr:(isPaidEnquiry||isMarriagePaid)?299:null','const paymentContainerId="marriagePaymentStatus"','marriagePaymentModal','checkoutStarted'])if(!assistance.includes(marker))fail("universal intake routing contract missing: "+marker);
console.log("PASS assistance.html — existing free/traffic/business intake preserved; marriage service links to single ₹299 UPI checkout modal");
const bootstrap=read("ils-test-operator-bootstrap.html");
if(!/name=["']robots["'][^>]*noindex,nofollow/i.test(bootstrap)||!/TEST ONLY/i.test(bootstrap)||!/signInWithPassword/.test(bootstrap))fail("operator bootstrap must remain TEST-only, noindex/nofollow and Auth-gated");
console.log("PASS TEST operator bootstrap — isolated and Auth-gated");
const financeSummary=read("supabase/migrations/20261206140500_ils_professional_financial_summary_exclusive_buckets_test.sql");
if(!financeSummary.includes("status in ('PENDING','PROCESSING')")||financeSummary.includes("status in ('PENDING','APPROVED','PROCESSING')"))fail("approved payouts must not be double-counted in pending and available finance buckets");
console.log("PASS professional finance summary — available and pending payout buckets are mutually exclusive");

const syntheticOperator=read("ils-test-synthetic-professional-auth-operator.html");
for(const marker of [
  'name="robots" content="noindex,nofollow"',
  'name="referrer" content="no-referrer"',
  'TEST ONLY',
  'bgsbuepolooybdqrzmoa.supabase.co',
  'ils-test-operator-bootstrap-public-config',
  'ils-test-synthetic-professional-auth-provision-v1',
  'signInWithPassword',
  'persistSession:false',
  'autoRefreshToken:false',
  'call("PREPARE")',
  'call("APPROVE"',
  'call("PROVISION"'
])if(!syntheticOperator.includes(marker))fail("static synthetic operator missing TEST isolation/auth/approval contract: "+marker);
if(/SUPABASE_SERVICE_ROLE_KEY|service_role|odqebkdzkjfxzyzbrndt/i.test(syntheticOperator))fail("static operator must not embed service-role or Production project");
if(!syntheticOperator.includes('TEST_PROJECT_MISMATCH')||!syntheticOperator.includes('binding_id:prepared.binding_id')||!syntheticOperator.includes('approval_nonce:prepared.approval_nonce')||!syntheticOperator.includes('request_snapshot_hash:prepared.request_snapshot_hash'))fail("static operator must enforce TEST config and explicit approval binding");
console.log("PASS static TEST synthetic operator — isolated configuration, Auth session, explicit approval and no service-role key");

console.log("ILS_FORM_CONTRACTS_PASS totalMarkupForms="+totalForms+" customCustomerAuthPanels=2");
