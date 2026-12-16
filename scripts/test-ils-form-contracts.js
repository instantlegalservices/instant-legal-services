"use strict";

const fs = require("node:fs");
const path = require("node:path");
const contracts = [
 {file:"advocate-register.html",forms:["regForm","ilsProfessionalForm"],required:["aname","aemail","amobile","enrollment","enrollmentYear","bar","ilsProfName","ilsProfEmail","ilsProfMobile","ilsProfAddress"]},
 {file:"assistance.html",forms:["assistForm"],required:["name","mobile","state","city","matter","brief","consent"]},
 {file:"portal.html",forms:["loginForm"],required:["loginEmail","loginPassword"]},
 {file:"ai-assistant.html",forms:["publicAiForm","advocateAiLoginForm","advocateAiForm"],required:["publicQuestion","advocateAiEmail","advocateAiPassword","advocateQuestion"]},
 {file:"admin.html",forms:["loginForm","professionalFeeForm"],required:["email","password","feeProfessionalType","feeCode","feeName","feeAmount","feeBillingType"]},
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
const advocate=read("advocate-register.html");
for(const marker of ["register-professional","ilsProfessionalType","assistant_associate","Certificate of Practice","ilsProfSignature"])if(!advocate.includes(marker))fail("professional registration marker missing: "+marker);
console.log("PASS advocate-register.html — professional role and credential flow markers present");
const photoHandler=advocate.slice(advocate.indexOf("function bindProfessionalPhotoInput"),advocate.indexOf('bindProfessionalPhotoInput("ilsProfCameraInput")'));
if(!photoHandler.includes("const rejectPhoto=")||!photoHandler.includes("status.textContent=message")||!photoHandler.includes("return;")||photoHandler.includes("throw new Error"))fail("professional photo validation must show inline errors without throwing from change handler");
console.log("PASS professional photo validation — invalid type/size clears selection and reports inline");

const assistance=read("assistance.html");
for(const marker of ['if(needsPaymentModal){','await ILS.submitRequirement(inquiryPayload)','businessType','intake_source:"ils-universal-service-form"','"traffic-challan":{title:"Traffic Challan Paid Assistance"','"marriage-services":{title:"Marriage Services — Court Marriage & Registration"','initial_enquiry_fee_inr:(isPaidEnquiry||isMarriagePaid)?299:null','const paymentContainerId="marriagePaymentStatus"','marriagePaymentModal','checkoutStarted'])if(!assistance.includes(marker))fail("universal intake routing contract missing: "+marker);
console.log("PASS assistance.html — existing free/traffic/business intake preserved; marriage service links to single ₹299 UPI checkout modal");
for(const marker of [
  '"Court / Virtual Court referral, payment blocked or unable to pay"',
  '"Vehicle / RC / driving licence detained or blocked"',
  'I need assistance because my traffic eChallan may have been forwarded to Virtual Court or a regular court',
  'ILS cannot cancel or waive a government challan'
])if(!assistance.includes(marker))fail("traffic challan intake option missing: "+marker);
const trafficService=read("services/traffic-challan/index.html");
for(const marker of [
  'Two clear routes for a traffic challan',
  'Option 1 — Challan is visible and you want to check or pay',
  'Option 2 — Court-referred, payment blocked, unable to pay or dispute',
  'https://echallan.parivahan.nic.in/challan/challan-services',
  'https://vcourts.gov.in/virtualcourt/',
  'https://services.ecourts.gov.in/ecourtindia_v6/',
  'https://pay.ecourts.gov.in/epay/',
  'service=traffic-challan&amp;option=',
  '₹299 initial enquiry and coordination fee',
  'do not pay the same challan again on Virtual Courts',
  'What if my challan has been forwarded to Virtual Court?',
  'What if my challan has reached a regular court?'
])if(!trafficService.includes(marker))fail("traffic challan two-route service contract missing: "+marker);
console.log("PASS traffic challan funnel — official self-service separated from court/payment-blocked paid legal enquiry; UPI/CRM intake route retained");
const bootstrap=read("ils-test-operator-bootstrap.html");
if(!/name=["']robots["'][^>]*noindex,nofollow/i.test(bootstrap)||!/RETIRED/.test(bootstrap)||!/HTTP 410/.test(bootstrap)||/<form|signInWithPassword|operator-bootstrap-ui-bridge/i.test(bootstrap))fail("legacy TEST bootstrap page must remain noindex and inert after retirement");
console.log("PASS TEST operator bootstrap — retired, no authentication form or bridge invocation");
console.log("ILS_FORM_CONTRACTS_PASS totalMarkupForms="+totalForms+" customCustomerAuthPanels=2");
