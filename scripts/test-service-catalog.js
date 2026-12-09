"use strict";
const { chromium } = require("playwright");
const fs = require("fs");
(async () => {
 const browser=await chromium.launch({headless:true}); const failures=[];
 const home=fs.readFileSync("index.html","utf8");
 const popularStart=home.indexOf('id="popular-assistance"');
 const businessPlanStart=home.indexOf('class="ils-business-plan-banner"');
 const contactStart=home.indexOf('class="ils-contact-strip"');
 const processStart=home.indexOf('class="ils-process-strip"');
 const homeOfferStart=home.indexOf('id="ils-launch-offers"');
 const homeOfferEnd=home.indexOf('id="business-lines"',homeOfferStart);
 if([popularStart,businessPlanStart,contactStart,processStart,homeOfferStart,homeOfferEnd].some(value=>value<0) ||
    !(popularStart<businessPlanStart && businessPlanStart<contactStart && contactStart<processStart && processStart<homeOfferStart && homeOfferStart<homeOfferEnd)) {
  throw new Error("Homepage must preserve the approved Popular Assistance → Business Plan → Contact → Process → Launch Offers → Business Lines order.");
 }
 const homeOffer=home.slice(homeOfferStart,homeOfferEnd);
 if((homeOffer.match(/class="ils-home-offer"/g)||[]).length!==5)throw new Error("Homepage must display all five ILS launch offers.");
 if(/society\s+registration/i.test(homeOffer))throw new Error("Society Registration must not appear in homepage launch offers.");
 const homeOfferTargets=[
  "GST%20Registration%20%E2%80%93%20Launch%20Offer",
  "Private%20Limited%20Company%20Registration%20%E2%80%93%20Launch%20Offer",
  "LLP%20Registration%20%E2%80%93%20Launch%20Offer",
  "GST%20Return%20Filing%20%E2%80%93%20Launch%20Offer",
  "Bookkeeping%20%E2%80%93%20Launch%20Offer"
 ];
 for(const target of homeOfferTargets)if(!homeOffer.includes(target))throw new Error("Homepage launch-offer CTA is missing its exact service selection: "+target);
 if(!home.includes("@media(max-width:600px){.ils-home-offers")||!home.includes(".ils-home-offers-grid{display:flex;overflow-x:auto")||!home.includes(".ils-home-offer{flex:0 0 78%"))throw new Error("Homepage launch offers must remain swipeable and readable on mobile.");
 if(!home.includes(".ils-home-offers-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr))"))throw new Error("Homepage desktop launch-offer grid must display five balanced cards.");
 console.log("HOMEPAGE_FIVE_LAUNCH_OFFERS_AND_RESPONSIVE_LAYOUT=PASS");
const assistanceSource=fs.readFileSync("assistance.html","utf8");
if(!assistanceSource.includes("if(catalogueOffer||needsPaymentModal){")||!assistanceSource.includes("const hasBusinessPlan=Boolean(params.get(")||!assistanceSource.includes('intakeService==="business-compliance"&&hasBusinessPlan')||!assistanceSource.includes("await ILS.submitRequirement(inquiryPayload)")||!assistanceSource.includes("initial_enquiry_fee_inr:(isPaidEnquiry||isMarriagePaid)?299:null")||!assistanceSource.includes('const paymentContainerId=catalogueOffer?"assistStatus":"marriagePaymentStatus"'))throw new Error("Standard callback enquiries and selected business plans must remain free; other non-Marriage Popular Assistance service enquiries and existing paid offers retain their configured CRM-linked ₹299 UPI checkout targets.");
if(!assistanceSource.includes("if(catalogueOffer||needsPaymentModal){")||!assistanceSource.includes("const hasBusinessPlan=Boolean(params.get("plan"));
   const isPaidEnquiry=popularAssistancePaidServices.includes(intakeService)&&!isMarriagePaid&&!(intakeService==="business-compliance"&&hasBusinessPlan);")||!assistanceSource.includes("await ILS.submitRequirement(inquiryPayload)")||!assistanceSource.includes("initial_enquiry_fee_inr:(isPaidEnquiry||isMarriagePaid)?299:null")||!assistanceSource.includes('const paymentContainerId=catalogueOffer?"assistStatus":"marriagePaymentStatus"'))throw new Error("Standard callback enquiries must remain free; all non-Marriage Popular Assistance service enquiries and existing paid offers must retain their configured CRM-linked ₹299 UPI checkout targets.");
console.log("UNIVERSAL_INTAKE_CRM_LINKAGE=PASS");
 try {
  for(const viewport of [{width:390,height:844,legacy:false},{width:1440,height:900,legacy:true}]){
   const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await context.newPage(); page.on("pageerror",e=>failures.push(e.message));
   const stub = [
    "window.__legacy="+(viewport.legacy?"true":"false")+";",
    "window.__query=async function(table,columns){",
    "if(table==='services'){if(window.__legacy&&columns.includes('is_active'))return {data:null,error:{message:'legacy schema'}};return {data:[{id:'s1',slug:'legal-notice-draft',name:'Legal Notice Draft',description:'Draft a notice',category:'Drafting',status:'active'},{id:'s2',slug:'property-due-diligence',name:'Property Due Diligence',description:'Review property records',category:'Property',status:'active'},{id:'s3',slug:'official-route-guidance',name:'Official Route Guidance',description:'Understand official portals',category:'Action Assistance',status:'active'},{id:'s4',slug:'accounting-print-basic',name:'Accounting Report Basic',description:'Printable report',category:'Accounting Reports',status:'active'},{id:'s5',slug:'no-price-service',name:'Unpriced Service',description:'Must not show without active price',category:'Drafting',status:'active'},{id:'s6',slug:'gst-assistance',name:'GST Assistance',description:'GST registration and returns',category:'GST & Tax',status:'active'},{id:'s7',slug:'ils-enquiry-fee-199',name:'ILS Initial Enquiry & Coordination',description:'Internal checkout fee',category:'assistance',status:'active'}],error:null};}",
    "if(window.__legacy&&columns.includes('price'))return {data:null,error:{message:'legacy price column'}};",
    "if(window.__legacy)return {data:[{service_id:'s1',amount:499},{service_id:'s2',amount:2999},{service_id:'s3',amount:19},{service_id:'s4',amount:45},{service_id:'s6',amount:399},{service_id:'s7',amount:299}],error:null};",
    "return {data:[{service_id:'s1',price:499},{service_id:'s2',price:2999},{service_id:'s3',price:19},{service_id:'s4',price:45},{service_id:'s6',price:399},{service_id:'s7',price:299}],error:null};};",
    "window.supabase={createClient:function(){return {from:function(table){return {select:function(columns){return {eq:function(){return {order:function(){return window.__query(table,columns);}};}};}};}};}};"
   ].join("\n");
   await page.route(/https:\/\/(cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2|unpkg\.com\/@supabase\/supabase-js@2)/,route=>route.fulfill({status:200,contentType:"application/javascript",body:stub}));
   const base=(process.env.BASE_URL||"http://127.0.0.1:4173/").replace(/\/$/,"");
   await page.goto(base+"/catalog/"); await page.waitForTimeout(100);
   const hubLogo=page.locator(".hub-brand img");
   if(await hubLogo.getAttribute("src")!=="../assets/ils-logo.jpg")throw new Error("Service hub must use the existing ILS logo asset.");
   if(await hubLogo.evaluate(img=>getComputedStyle(img).objectFit)!=="contain")throw new Error("Service hub must show the complete original logo without cropping.");
   if(await page.locator(".primary-card").count()!==3)throw new Error("The simplified service hub must show exactly three primary customer paths.");
   const primaryRoutes=await page.locator(".primary-card[href]").evaluateAll(links=>links.map(a=>a.getAttribute("href")));
   for(const target of ["/services/","/business-compliance.html","/government/"]){
    if(!primaryRoutes.some(href=>href.includes(target)))throw new Error("Primary service hub route missing: "+target);
   }
   const quickRoutes=await page.locator(".quick-links a[href]").evaluateAll(links=>links.map(a=>a.getAttribute("href")));
   for(const target of ["/advocates.html","/tools.html","full.html#business-plans","full.html#individual-services","full.html#custom-plan-builder","/assistance.html"]){
    if(!quickRoutes.some(href=>href.includes(target)))throw new Error("Secondary service hub route missing: "+target);
   }
   if(await page.locator(".primary-card").filter({hasText:"Legal Help"}).count()!==1||await page.locator(".primary-card").filter({hasText:"Business & Tax"}).count()!==1||await page.locator(".primary-card").filter({hasText:"Government Services"}).count()!==1)throw new Error("Primary customer paths must have clear labels.");
   if(await page.locator(".ils-offer-card, .catalog-card, .plan-card").count()!==0)throw new Error("The simplified hub must not display the full catalogue, offer list or plans together.");
   await page.goto(base+"/catalog/full.html"); await page.waitForTimeout(500);
   if(failures.length)throw new Error("Browser JS errors: "+failures.join("; "));
   if(await page.locator(".catalog-card").count()!==5)throw new Error("Only priced active services should render; status: "+await page.locator("#catalogStatus").innerText());
   if(await page.locator(".plan-card").count()!==6)throw new Error("All six business plan enquiry cards must render.");
   if(await page.locator(".ils-offer-card").count()!==5)throw new Error("Five launch offer cards must render above the catalogue.");
   if(await page.locator(".ils-offer-card").filter({hasText:"Society Registration"}).count()!==0)throw new Error("Society Registration must not appear as a launch offer.");
   if(!(await page.locator(".ils-offer-disclosure").innerText()).includes("included in—not added to—the displayed offer price")||!(await page.locator(".ils-offer-disclosure").innerText()).includes("displayed price minus ₹299"))throw new Error("Offer disclosure must show the included advance and exact balance formula.");
   const expectedOffers=[
    ["GST Registration","₹1,499","₹999","GST Registration – Launch Offer"],
    ["Private Limited Company Registration","₹4,999","₹3,999","Private Limited Company Registration – Launch Offer"],
    ["LLP Registration","₹3,499","₹2,499","LLP Registration – Launch Offer"],
    ["GST Return Filing","₹499","₹399","GST Return Filing – Launch Offer"],
    ["Bookkeeping","₹1,999/month","₹1,499/month","Bookkeeping – Launch Offer"]
   ];
   for(const [name,regular,offer,option] of expectedOffers){
    const card=page.locator(".ils-offer-card").filter({hasText:name});
    if(await card.count()!==1||(await card.locator("del").innerText())!==regular||(await card.locator("strong").innerText())!==offer)throw new Error("Offer price or regular fee mismatch: "+name);
    const href=await card.locator("a").getAttribute("href");
    if(!href.includes("service=business-compliance")||!decodeURIComponent(href).includes(option))throw new Error("Offer CTA does not preserve service selection: "+name);
   }
   const offerAssistance=fs.readFileSync("assistance.html","utf8");
   for(const [, , ,option] of expectedOffers)if(!offerAssistance.includes(option))throw new Error("Business intake option missing for launch offer: "+option);

   if(await page.locator(".plan-card .plan-price").count()!==6)throw new Error("All six plans must show transparent pricing or a scope-based quote.");
   if(!(await page.locator(".plan-card").filter({hasText:"Shopkeeper Starter"}).innerText()).includes("₹999"))throw new Error("Shopkeeper Starter monthly starting price missing.");
   if(!(await page.locator(".plan-card").filter({hasText:"Retailer Plus"}).innerText()).includes("₹1,999"))throw new Error("Retailer Plus monthly starting price missing.");
   if(!(await page.locator(".plan-card").filter({hasText:"Wholesaler Compliance"}).innerText()).includes("₹3,999"))throw new Error("Wholesaler monthly starting price missing.");
   if(await page.locator('section[aria-label="Government portal assistance subcategories"] .quick-need').count()!==14)throw new Error("Government portal subcategories are incomplete.");
   if(await page.locator('section[aria-label="Professional tool subcategories"] .quick-need').count()!==9)throw new Error("Professional tool subcategories are incomplete.");
   if(await page.locator("#custom-plan-builder .builder-addon").count()!==6)throw new Error("Custom plan builder must expose all six support modules.");

   if(await page.locator(".mart-category-card").count()!==6||await page.locator(".mart-category-card img").count()!==6)throw new Error("All six visual category cards must render with photos.");
   if(await page.locator(".catalog-card img").count()!==5)throw new Error("Each purchasable catalogue service must have a relevant photo.");
   const renderedImages=await page.locator(".catalog-card img").evaluateAll(imgs=>({urls:imgs.map(img=>img.src),alts:imgs.map(img=>img.alt),lazy:imgs.every(img=>img.loading==="lazy"&&img.decoding==="async"),fallbacks:imgs.every(img=>Boolean(img.dataset.fallback))}));
   if(new Set(renderedImages.urls).size!==5||renderedImages.alts.some(alt=>!alt.includes("illustrative service image"))||!renderedImages.lazy||!renderedImages.fallbacks)throw new Error("Each visible service card must have a distinct, descriptive, lazy-loaded image with a fallback.");
   const catalogueSource=fs.readFileSync("catalog/full.html","utf8");
   const imageMapBlock=catalogueSource.split("const serviceImageBySlug={")[1]?.split("};")[0]||"";
   const mappedImages=[...imageMapBlock.matchAll(/"([^"]+)":photo\("(photo-[^"]+)"\)/g)];
   if(mappedImages.length!==21||new Set(mappedImages.map(match=>match[2])).size!==21)throw new Error("All 21 Production paid-service SKUs must have their own distinct image mapping.");
   const productionPaidSlugs=["accounting-print-basic","accounting-print-guided","accounting-print-professional","digital-form-assistance","official-route-guidance","business-legal-review","case-preparation-pack","legal-consultation","advocate-reviewed-draft","custom-legal-drafting","document-review","legal-notice-draft","professional-report-basic","professional-report-guided","professional-report-professional","tool-output-micro-19","tool-output-micro-29","tool-output-micro-39","tool-output-micro-9","property-due-diligence","legal-research-report"];
   const routeBlock=catalogueSource.split("const servicePageFor=slug=>{")[1]?.split("\n};")[0]||"";
   const expectedDetailRoutes={"accounting-print-basic":"accounting-reports","accounting-print-guided":"accounting-reports","accounting-print-professional":"accounting-reports","digital-form-assistance":"digital-form-assistance","official-route-guidance":"official-route-guidance","business-legal-review":"business-legal-review","case-preparation-pack":"case-preparation","legal-consultation":"legal-consultation","advocate-reviewed-draft":"advocate-reviewed-draft","custom-legal-drafting":"legal-drafting","document-review":"legal-document-review","legal-notice-draft":"legal-notice-drafting","professional-report-basic":"professional-tool-reports","professional-report-guided":"professional-tool-reports","professional-report-professional":"professional-tool-reports","tool-output-micro-19":"tool-report-unlock","tool-output-micro-29":"tool-report-unlock","tool-output-micro-39":"tool-report-unlock","tool-output-micro-9":"tool-report-unlock","property-due-diligence":"property-due-diligence","legal-research-report":"legal-research"};
   for(const slug of productionPaidSlugs){
    if(!mappedImages.some(match=>match[1]===slug))throw new Error("Missing service image mapping for paid SKU: "+slug);
    const target=expectedDetailRoutes[slug];
    const exactRoute=routeBlock.includes('"'+slug+'":"'+target+'"');
    const groupedRoute=(slug.startsWith("accounting-print")&&target==="accounting-reports"&&routeBlock.includes('key.startsWith("accounting-print")'))||(slug.startsWith("professional-report")&&target==="professional-tool-reports"&&routeBlock.includes('key.startsWith("professional-report")'))||(slug.startsWith("tool-output")&&target==="tool-report-unlock"&&routeBlock.includes('key.startsWith("tool-output")'));
    if(!exactRoute&&!groupedRoute)throw new Error("Missing or incorrect dedicated detail-page routing for paid SKU: "+slug);
    if(!fs.existsSync("services/"+target+"/index.html"))throw new Error("Paid SKU target page missing: "+target);
    if(!fs.readFileSync("sitemap.xml","utf8").includes("https://instantlegalservices.in/services/"+target+"/"))throw new Error("Paid SKU target page missing from sitemap: "+target);
   }
   if(!catalogueSource.includes("animation:ils-service-photo-pan 26s ease-in-out infinite alternate")||!catalogueSource.includes("@media(prefers-reduced-motion:reduce){.catalog-card .service-image img{animation:none!important;object-position:center}}"))throw new Error("Service image motion must be subtle and disabled for reduced-motion preferences.");
   if(await page.locator(".plan-card .plan-image img").count()!==6)throw new Error("Business plan cards must include relevant photos.");
   if(await page.locator('section[aria-label="Popular legal assistance areas"] .quick-need').count()!==9)throw new Error("All nine SEO-linked legal need shortcuts must remain visible.");
   if(await page.locator('section[aria-label="GST and tax service subcategories"] .quick-need').count()!==6)throw new Error("GST and tax enquiry subcategories are incomplete.");
   if(await page.locator('section[aria-label="Additional GST and tax support"] .quick-need').count()!==5)throw new Error("Additional GST and tax subcategories are incomplete.");
   if(await page.locator('section[aria-label="Business registrations and licences"] .quick-need').count()!==6)throw new Error("Business registration and licence subcategories are incomplete.");
   if(await page.locator('section[aria-label="Business legal and workforce support"] .quick-need').count()!==4)throw new Error("Business legal and workforce subcategories are incomplete.");
   if(await page.locator('section[aria-label="Business support by industry"] .quick-need').count()!==16)throw new Error("Industry-specific business entry points are incomplete.");
   if(!(await page.locator(".catalog-card").filter({hasText:"Legal Notice Draft"}).innerText()).includes("₹499"))throw new Error("Active service price not displayed.");
   if(!(await page.locator(".catalog-card").filter({hasText:"Legal Notice Draft"}).innerText()).includes("Free enquiry; any paid assessment or service fee is quoted separately"))throw new Error("Free catalogue enquiry disclosure is missing.");
   if(await page.locator(".catalog-card").filter({hasText:"Unpriced Service"}).count()!==0)throw new Error("Unpriced service must not appear purchasable.");
   if(await page.locator(".catalog-card").filter({hasText:"ILS Initial Enquiry"}).count()!==0)throw new Error("Internal ₹299 enquiry checkout SKU must not appear as a standalone service.");
   await page.locator("#catalogSearch").fill("property");
   if(await page.locator(".catalog-card").count()!==1||!(await page.locator(".catalog-card").first().innerText()).includes("Property Due Diligence"))throw new Error("Search filter failed.");
   await page.locator("#catalogSearch").fill("");
   if(!viewport.legacy){
    await page.locator("#catalogCategory").selectOption("tax");
    if(await page.locator(".catalog-card").count()!==2)throw new Error("GST & tax category filter failed.");
    await page.locator("#catalogSubcategory").selectOption("Accounting & bookkeeping reports");
    if(await page.locator(".catalog-card").count()!==1||!(await page.locator(".catalog-card").first().innerText()).includes("Accounting Report Basic"))throw new Error("Accounting report subcategory filter failed.");
    await page.locator("#catalogSubcategory").selectOption("all");
    await page.locator("#catalogCategory").selectOption("government");
    if(await page.locator(".catalog-card").count()!==1||!(await page.locator(".catalog-card").first().innerText()).includes("Official Route Guidance"))throw new Error("Category filter failed.");
    await page.locator("#catalogCategory").selectOption("all");
   }
   const href=await page.locator(".catalog-card").filter({hasText:"Legal Notice Draft"}).locator("a").getAttribute("href");
   if(href!=="../services/legal-notice-drafting/")throw new Error("Legal Notice Draft CTA must open its dedicated service detail page.");
   const toolHref=await page.locator(".catalog-card").filter({hasText:"Accounting Report Basic"}).locator("a").getAttribute("href");
   if(toolHref!=="../services/accounting-reports/")throw new Error("Accounting report CTA must open its dedicated report detail page.");
   if(await page.locator(".plan-card a").count()!==6)throw new Error("Business plans must stay enquiry-led.");
   if(await page.locator("#custom-plan-builder").count()!==1)throw new Error("Custom package builder is missing.");
   if(!(await page.locator("#builderEstimate").innerText()).includes("₹999 / month"))throw new Error("Monthly package estimate does not start at the expected base.");
   await page.locator("#builderCycle").selectOption("annual");
   if(!(await page.locator("#builderEstimate").innerText()).includes("₹9,990 / year"))throw new Error("Annual estimate must apply the 10-month annual-prepay model.");
   await page.locator('.builder-addon input[value="reconciliation"]').check();
   if(!(await page.locator("#builderEstimate").innerText()).includes("₹13,980 / year"))throw new Error("Annual add-on estimate did not recalculate.");
   await page.locator("#builderCycle").selectOption("one_time");
   if(!(await page.locator("#builderEstimate").innerText()).includes("Scope-based quote"))throw new Error("One-time project must use a scope-based quote.");
   await page.locator("#builderCycle").selectOption("monthly");
   await page.locator("#builderInvoices").selectOption("150");
   await page.locator("#builderGstins").selectOption("2");
   await page.locator('.builder-addon input[value="legal-desk"]').check();
   const customHref=await page.locator("#builderContinue").getAttribute("href");
   const customUrl=new URL(customHref,"https://ils.example/catalog/");
   if(customUrl.searchParams.get("cycle")!=="monthly"||customUrl.searchParams.get("industry")!=="Retail shop"||customUrl.searchParams.get("invoices")!=="150"||customUrl.searchParams.get("gstins")!=="2"||!customUrl.searchParams.get("modules").includes("legal-desk")||customUrl.searchParams.get("plan")!=="custom-business-plan")throw new Error("Custom plan builder did not pass the selected scope and billing preference.");
   await page.locator("#builderCycle").selectOption("monthly");
   await page.locator("#builderInvoices").selectOption("50");
   await page.locator("#builderGstins").selectOption("1");
   await page.locator('.builder-addon input[value="reconciliation"]').uncheck();
   await page.locator('.builder-addon input[value="legal-desk"]').uncheck();

   const planSlugs=["shopkeeper-starter","retailer-plus","wholesaler-compliance","manufacturer-support","hospital-clinic-support","custom-business-plan"];
   for(const slug of planSlugs){
    const planLink=page.locator('.plan-card a[href*="plan='+slug+'"]');
    if(await planLink.count()!==1)throw new Error("Business plan CTA missing exact plan handoff: "+slug);
   }
   const assistanceSource=fs.readFileSync("assistance.html","utf8");
   for(const [slug,label] of [["shopkeeper-starter","Shopkeeper Starter"],["retailer-plus","Retailer Plus"],["wholesaler-compliance","Wholesaler Compliance"],["manufacturer-support","Manufacturer Support"],["hospital-clinic-support","Hospital & Clinic Support"],["custom-business-plan","Custom Business Plan"]]){
    if(!assistanceSource.includes('"'+slug+'":"'+label+'"'))throw new Error("Assistance intake does not map plan "+slug);
   }
   if(!assistanceSource.includes("Selected business plan: \"+selectedBusinessPlan")||!assistanceSource.includes("selected_business_plan:selectedBusinessPlan||null")||!assistanceSource.includes("await ILS.submitRequirement(inquiryPayload)"))throw new Error("Business plan selection must be preserved in CRM lead and order metadata before checkout.");

   for(const slug of ["legal-consultation","legal-notice-draft","custom-legal-drafting","advocate-reviewed-draft","document-review","case-preparation-pack","legal-research-report","business-legal-review","property-due-diligence","digital-form-assistance","official-route-guidance"]){
    if(!assistanceSource.includes('"'+slug+'":{title:'))throw new Error("Service intake mapping missing for "+slug);
   }
   if(!assistanceSource.includes("industryParam")||!assistanceSource.includes("value===industryParam"))throw new Error("Business industry shortcut does not preselect CRM business type.");
   for(const key of ["package_billing_cycle:packageCycle||null","package_modules:packageModules","package_estimate:packageCycle!==\"one_time\"?packageEstimate:null",'Billing preference: "+packageCycleLabel']){
    if(!assistanceSource.includes(key))throw new Error("Custom plan metadata missing from CRM linkage: "+key);
   }

   for(const option of ["GST input tax credit / reconciliation","Tax notice / demand response","TDS / payroll / salary compliance","Accounting / bookkeeping / bank reconciliation","E-way bill / e-invoice support","Shop & Establishment / Trade Licence","Udyam / MSME registration","FSSAI / Food licence","Trademark / Brand protection","Labour / PF / ESI compliance","MCA / ROC / annual filing assistance"]){
    if(!assistanceSource.includes(option))throw new Error("Business enquiry subcategory missing from CRM intake: "+option);
   }

   for(const industry of ["Retail shop","Kirana / FMCG / Grocery","Showroom / General Retail","Wholesale / Trading","Distributor / C&F Agent","E-commerce / Marketplace Seller","Manufacturer","Factory / Workshop","Import / Export","Restaurant / Food Business","Hospital / Clinic","Diagnostic Lab / Pharmacy","Professional / Freelancer","Service / Consultancy","Contractor / Construction","Real Estate / Property","Education / Training","NGO / Trust / Society"]){
    if(!assistanceSource.includes("<option>"+industry.replace(/&/g,"&amp;")+"</option>"))throw new Error("Business type option missing: "+industry);
   }

   if(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth))throw new Error("Horizontal overflow at "+viewport.width+"px.");
   await context.close();
  }

  
  const homePage=await browser.newPage({viewport:{width:390,height:844}});
  const homeErrors=[];homePage.on("pageerror",e=>homeErrors.push(e.message));
  const homeSupabaseStub="window.supabase={createClient:function(){return {auth:{getSession:async()=>({data:{session:null}})}};}};";
  await homePage.route(/https:\/\/(cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2|unpkg\.com\/@supabase\/supabase-js@2)/,route=>route.fulfill({status:200,contentType:"application/javascript",body:homeSupabaseStub}));
  await homePage.goto((process.env.BASE_URL||"http://127.0.0.1:4173/").replace(/\/$/,"")+"/",{waitUntil:"domcontentloaded"});
  await homePage.locator("#language").waitFor({state:"visible"});
  if(await homePage.locator(".ils-home-offer").count()!==5)throw new Error("Homepage must show five tax/business launch offers above Popular Assistance.");
  const llpHomeOffer=homePage.locator(".ils-home-offer").filter({hasText:"सीमित दायित्व भागीदारी (LLP) का पंजीकरण"});
  if(await llpHomeOffer.count()!==1||!(await llpHomeOffer.innerText()).includes("₹3,499")||!(await llpHomeOffer.innerText()).includes("₹2,499"))throw new Error("Homepage Hindi LLP offer title or ILS pricing is incorrect.");
  await homePage.locator("#language").selectOption("en-IN");
  const llpEnglishOffer=homePage.locator(".ils-home-offer").filter({hasText:"LLP Registration"});
  if(await llpEnglishOffer.count()!==1||!(await llpEnglishOffer.innerText()).includes("₹3,499")||!(await llpEnglishOffer.innerText()).includes("₹2,499"))throw new Error("Homepage English LLP offer title or ILS pricing is incorrect.");
  if(await homePage.locator(".ils-home-offer").filter({hasText:"Society Registration"}).count()!==0)throw new Error("Society offer must be removed from homepage.");
  if(!(await homePage.locator("#ils-launch-offers").evaluate(el=>el.compareDocumentPosition(document.querySelector("#popular-assistance"))&Node.DOCUMENT_POSITION_PRECEDING)))throw new Error("Homepage Popular Assistance must appear before launch offers.");
  for(const [lang,expected] of [["en-IN","Tax & Business Services at Offer Prices"],["hi-IN","जीएसटी और व्यवसाय सेवाएँ — विशेष कीमतों पर"],["hinglish","GST & Business Services — Offer Prices"],["ur-IN","ٹیکس اور کاروباری خدمات رعایتی قیمتوں پر"],["bn-IN","কর ও ব্যবসায়িক পরিষেবা অফার মূল্যে"]]){
   await homePage.locator("#language").selectOption(lang);
   if((await homePage.locator("#ils-launch-offers h2").innerText())!==expected)throw new Error("Homepage launch offer translation missing for "+lang);
  }
  if(homeErrors.length)throw new Error("Homepage offer browser errors: "+homeErrors.join("; "));
  await homePage.close();

const intakeContext=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
  const intakePage=await intakeContext.newPage(),intakeErrors=[];
  intakePage.on("pageerror",e=>intakeErrors.push(e.message));
  const intakeStub="window.supabase={createClient:function(){return {auth:{getSession:async()=>({data:{session:null}})}};}};";
  await intakePage.route(/https:\/\/(cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2|unpkg\.com\/@supabase\/supabase-js@2)/,route=>route.fulfill({status:200,contentType:"application/javascript",body:intakeStub}));
  const intakeBase=(process.env.BASE_URL||"http://127.0.0.1:4173/").replace(/\/$/,"");
  await intakePage.goto(intakeBase+"/assistance.html?service=business-compliance&plan=shopkeeper-starter&industry=Retail%20shop&option=GST%20registration%20%2F%20amendment");
  await intakePage.locator("#assistForm").waitFor({state:"attached"});
  if(await intakePage.locator("#businessType").inputValue()!=="Retail shop")throw new Error("Industry entry point did not prefill business type.");
  if(await intakePage.locator("#serviceOption").inputValue()!=="GST registration / amendment")throw new Error("GST subcategory did not preselect the requested service.");
  if(!(await intakePage.locator("#standardHelp h1").innerText()).includes("Shopkeeper Starter"))throw new Error("Selected business plan did not prefill the enquiry heading.");
  await intakePage.locator("#name").fill("ILS Test Customer");
  await intakePage.locator("#mobile").fill("9876543210");
  await intakePage.locator("#state").fill("Uttar Pradesh");
  await intakePage.locator("#city").fill("Bareilly");
  await intakePage.locator("#consent").check();
  await intakePage.evaluate(()=>{
   window.__ilsCapture={lead:null,order:null};
   window.ILS={submitRequirement:async payload=>{window.__ilsCapture.lead=payload;return {ok:true};}};
   window.ILS_TOOLS={createOrder:async (slug,details)=>{window.__ilsCapture.order={slug,details};return {ok:true};}};
  });
  await intakePage.locator('#assistForm button[type="submit"]').click();
  await intakePage.waitForFunction(()=>Boolean(window.__ilsCapture?.lead));
  const captured=await intakePage.evaluate(()=>window.__ilsCapture);
  if(!captured.lead.brief?.includes("Business type: Retail shop")||!captured.lead.brief.includes("Selected business plan: Shopkeeper Starter")||!captured.lead.brief.includes("Selected service: GST registration / amendment"))throw new Error("Free business-plan enquiry did not preserve business type, plan and service in the CRM lead.");
  if(captured.order!==null)throw new Error("A standard business-plan enquiry must not create a payment order.");
  if(!(await intakePage.locator("#assistStatus").innerText()).includes("No payment is required"))throw new Error("Free business-plan enquiry confirmation is missing.");
  if(intakeErrors.length)throw new Error("Assistance intake browser errors: "+intakeErrors.join("; "));
  
  const offerPage=await intakeContext.newPage(),offerErrors=[];
  offerPage.on("pageerror",e=>offerErrors.push(e.message));
  await offerPage.route(/https:\/\/(cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2|unpkg\.com\/@supabase\/supabase-js@2)/,route=>route.fulfill({status:200,contentType:"application/javascript",body:intakeStub}));
  const launchOffers=[
   ["GST Registration – Launch Offer","ILS GST Offer Test","9876543212"],
   ["Private Limited Company Registration – Launch Offer","ILS Pvt Ltd Offer Test","9876543213"],
   ["LLP Registration – Launch Offer","ILS LLP Offer Test","9876543214"],
   ["GST Return Filing – Launch Offer","ILS GST Return Offer Test","9876543215"],
   ["Bookkeeping – Launch Offer","ILS Bookkeeping Offer Test","9876543216"]
  ];
  for(const [option,name,mobile] of launchOffers){
   const offerUrl=new URL(intakeBase+"/assistance.html");
   offerUrl.searchParams.set("service","business-compliance");
   offerUrl.searchParams.set("industry","Retail shop");
   offerUrl.searchParams.set("option",option);
   await offerPage.goto(offerUrl.toString());
   await offerPage.locator("#assistForm").waitFor({state:"attached"});
   if(await offerPage.locator("#serviceOption").inputValue()!==option)throw new Error("Launch offer CTA did not preselect the exact offer: "+option);
   await offerPage.locator("#name").fill(name);
   await offerPage.locator("#mobile").fill(mobile);
   await offerPage.locator("#state").fill("Uttar Pradesh");
   await offerPage.locator("#city").fill("Bareilly");
   await offerPage.locator("#consent").check();
   await offerPage.evaluate(()=>{
    window.__ilsOfferCapture={};
    window.ILS={submitRequirement:async payload=>{window.__ilsOfferCapture.lead=payload;return {ok:true};}};
    window.ILS_TOOLS={createOrder:async (...args)=>{window.__ilsOfferCapture.order={slug:args[0],details:args[1],options:args[4]};return {ok:true};}};
   });
   await offerPage.locator('#assistForm button[type="submit"]').click();
   await offerPage.waitForFunction(()=>Boolean(window.__ilsOfferCapture?.order));
   const offerCaptured=await offerPage.evaluate(()=>window.__ilsOfferCapture);
   if(!offerCaptured.order.details.brief?.includes("Selected service: "+option)||!offerCaptured.order.details.brief.includes("Business type: Retail shop"))throw new Error("Launch offer selection did not reach the CRM trigger payload: "+option);
   const offerPricing={"GST Registration \u2013 Launch Offer":["gst-registration-launch",999,"one_time"],"Private Limited Company Registration \u2013 Launch Offer":["private-limited-launch",3999,"one_time"],"LLP Registration \u2013 Launch Offer":["llp-registration-launch",2499,"one_time"],"GST Return Filing \u2013 Launch Offer":["gst-return-filing-launch",399,"per_return"],"Bookkeeping \u2013 Launch Offer":["bookkeeping-launch",1499,"monthly"]}[option];
   const balance=offerPricing[1]-299;
   if(offerCaptured.order.slug!=="ils-enquiry-fee-199"||offerCaptured.order.details.service_option!==option||offerCaptured.order.details.intake_service!=="business-compliance"||offerCaptured.order.details.business_type!=="Retail shop"||offerCaptured.order.details.catalogue_offer_code!==offerPricing[0]||offerCaptured.order.details.catalogue_offer_displayed_price_inr!==offerPricing[1]||offerCaptured.order.details.catalogue_offer_period!==offerPricing[2])throw new Error("Launch offer pricing metadata did not reach enquiry order: "+option);
   if(offerCaptured.order.details.catalogue_offer_advance_included_in_total!==true||offerCaptured.order.details.catalogue_offer_advance_inr!==299||offerCaptured.order.details.catalogue_offer_balance_after_advance_inr!==balance)throw new Error("Launch offer must record ₹299 as included in the displayed price and preserve the exact remaining balance: "+option);
   if(!offerCaptured.order.details.brief.includes("Catalogue offer: "+offerPricing[0])||!offerCaptured.order.details.brief.includes("INR 299 advance is included in the published fee, not additional"))throw new Error("Launch offer CRM payload must disclose the included advance: "+option);
   if(!offerCaptured.order.options?.resumeCheckout||!offerCaptured.order.options?.forceQr||!offerCaptured.order.options?.autoPay)throw new Error("Launch offer did not use the existing initial enquiry QR checkout flow: "+option);
  }
  if(offerErrors.length)throw new Error("Launch offer enquiry browser errors: "+offerErrors.join("; "));
  await offerPage.close();

  await intakePage.goto(intakeBase+"/assistance.html?service=business-compliance&plan=custom-business-plan&cycle=annual&industry=Hospital%20%2F%20Clinic&invoices=150&gstins=2&modules=gst-filing%2Creconciliation%2Clegal-desk&estimate=43960");
  await intakePage.locator("#assistForm").waitFor({state:"attached"});
  if(await intakePage.locator("#businessType").inputValue()!=="Hospital / Clinic")throw new Error("Custom package industry did not prefill business type.");
  await intakePage.locator("#name").fill("ILS Custom Plan Test");
  await intakePage.locator("#mobile").fill("9876543211");
  await intakePage.locator("#state").fill("Uttar Pradesh");
  await intakePage.locator("#city").fill("Bareilly");
  await intakePage.locator("#consent").check();
  await intakePage.evaluate(()=>{
   window.__ilsCapture={lead:null,order:null};
   window.ILS={submitRequirement:async payload=>{window.__ilsCapture.lead=payload;return {ok:true};}};
   window.ILS_TOOLS={createOrder:async (slug,details)=>{window.__ilsCapture.order={slug,details};return {ok:true};}};
  });
  await intakePage.locator('#assistForm button[type="submit"]').click();
  await intakePage.waitForFunction(()=>Boolean(window.__ilsCapture?.lead));
  const customCaptured=await intakePage.evaluate(()=>window.__ilsCapture);
  if(!customCaptured.lead.brief?.includes("Billing preference: Annual prepaid")||!customCaptured.lead.brief.includes("Business profile: Hospital / Clinic")||!customCaptured.lead.brief.includes("GSTIN count: 2")||!customCaptured.lead.brief.includes("Indicative package estimate: ₹43960 / year"))throw new Error("Custom package selection was not preserved in the free CRM enquiry.");
  if(customCaptured.order!==null)throw new Error("Custom business plan enquiry must not create a payment order before scope and fees are approved.");
  if(!(await intakePage.locator("#assistStatus").innerText()).includes("No payment is required"))throw new Error("Custom business plan free enquiry confirmation is missing.");

  await intakeContext.close();
  console.log("CATALOGUE_PRODUCTION_AND_LEGACY_TEST_SCHEMA_MOBILE_DESKTOP=PASS");
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
