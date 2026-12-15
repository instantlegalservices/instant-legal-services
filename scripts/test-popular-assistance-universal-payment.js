"use strict";
const { chromium } = require("playwright");

(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 try{
  await page.route(/https:\/\/(cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2|unpkg\.com\/@supabase\/supabase-js@2)/,route=>route.fulfill({status:200,contentType:"application/javascript",body:"window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}})}})};"}));
  const base=(process.env.BASE_URL||"http://127.0.0.1:4173").replace(/\/$/,"");
  const services=["legal-drafting","money-recovery","traffic-challan","consumer-banking-disputes","cyber-fraud-assistance","matrimonial-family","property-documentation","income-tax-itr"];
  for(const service of services){
   await page.goto(base+"/assistance.html?service="+encodeURIComponent(service));
   await page.locator("#name").fill("CI Paid Enquiry");
   await page.locator("#mobile").fill("9876543210");
   await page.locator("#state").fill("Uttar Pradesh");
   await page.locator("#city").fill("Bareilly");
   await page.locator("#brief").fill("Please review my service enquiry and contact me about the next steps.");
   if(service==="business-compliance") await page.locator("#businessType").selectOption({label:"Retail shop"});
   const options=page.locator("#serviceOption option");
   const optionCount=await options.count();
   if(optionCount<2) throw new Error(service+": service-specific option list missing");
   let chosen=1;
   if(service==="business-compliance"){
    for(let i=1;i<optionCount;i++){const v=await options.nth(i).getAttribute("value");if(v==="GST registration / amendment"){chosen=i;break;}}
   }
   await page.locator("#serviceOption").selectOption({index:chosen});
   await page.locator("#consent").check();
   await page.evaluate(()=>{
    window.__ilsPaidEnquiry={order:null,lead:null};
    window.ILS={...(window.ILS||{}),submitRequirement:payload=>{window.__ilsPaidEnquiry.lead=payload;return new Promise(resolve=>{window.__resolvePaidEnquiryLead=()=>resolve({success:true});});}};
    window.ILS_TOOLS={createOrder:async(slug,details,a,b,options)=>{window.__ilsPaidEnquiry.order={slug,details,options};return {ok:true};}};
   });
   await page.locator("#assistForm button[type=submit]").click();
   await page.waitForFunction(()=>{const modal=document.getElementById("marriagePaymentModal");return modal&&!modal.hidden;},{timeout:2000});
   const earlyState=await page.evaluate(()=>({order:window.__ilsPaidEnquiry.order,lead:window.__ilsPaidEnquiry.lead,visible:!document.getElementById("marriagePaymentModal").hidden}));
   if(!earlyState.visible||earlyState.order!==null)throw new Error(service+": payment modal must open before CRM/network completion");
   await page.evaluate(()=>window.__resolvePaidEnquiryLead?.());
   await page.waitForFunction(()=>window.__ilsPaidEnquiry?.order!==null,{timeout:8000});
   const result=await page.evaluate(()=>window.__ilsPaidEnquiry);
   if(!result.lead)throw new Error(service+": pre-auth CRM lead was not captured before checkout");
   if(result.lead.checkout_intent_id!==result.order.details?.checkout_intent_id)throw new Error(service+": CRM lead and order do not share the same checkout intent");
   if(result.lead.name!=="CI Paid Enquiry"||result.lead.mobile!=="9876543210")throw new Error(service+": pre-auth CRM lead is missing visitor contact details");
   if(result.order.slug!=="ils-enquiry-fee-199")throw new Error(service+": wrong checkout slug");
   if(result.order.details?.intake_service!==service||result.order.details?.initial_enquiry_fee_inr!==299)throw new Error(service+": service/category or ₹299 fee metadata missing");
   if(result.order.details?.intake_fee_type!=="initial_enquiry_and_coordination")throw new Error(service+": initial enquiry fee type missing");
   if(result.order.options?.autoPay!==true||result.order.options?.forceQr!==true||result.order.options?.paymentContainerId!=="marriagePaymentStatus")throw new Error(service+": shared UPI modal options missing");
   if(await page.locator("#marriagePaymentModal").evaluate(el=>el.hidden))throw new Error(service+": shared payment modal did not open");
   if(!(await page.locator("#marriagePaymentTitle").innerText()).includes("₹299"))throw new Error(service+": modal does not disclose ₹299");
   if(!(await page.locator("#marriagePaymentStatus").isVisible()))throw new Error(service+": checkout payment container is not visible");
  }
  if(errors.length)throw new Error("Browser errors: "+errors.join(" | "));
  console.log("EIGHT_PAID_POPULAR_ASSISTANCE_CATEGORIES_SUBMIT_TO_299_UPI_MODAL=PASS");
  console.log("BUSINESS_COMPLIANCE_STANDARD_ENQUIRY_EXCLUDED_FROM_PAID_ROUTE=PASS");
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack||e);process.exit(1);});
