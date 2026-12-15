"use strict";
const { chromium } = require("playwright");
const fs = require("node:fs");

const assistanceSource=fs.readFileSync("assistance.html","utf8");
if(!assistanceSource.includes('intake_source:"ils-universal-service-form"'))throw new Error("Catalogue checkout must use the database CRM-link trigger source marker.");
if(!assistanceSource.includes("if(needsPaymentModal){")||!assistanceSource.includes("await ILS.submitRequirement(inquiryPayload)")||!assistanceSource.includes('"traffic-challan":{title:"Traffic Challan Paid Assistance"')||!assistanceSource.includes('"marriage-services":{title:"Marriage Services — Court Marriage & Registration"')||!assistanceSource.includes("marriagePaymentModal"))throw new Error("Standard service enquiries, Traffic Challan and Marriage paid CRM-linked checkout contracts must remain present.");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  const page = await context.newPage();
  await page.addInitScript(()=>{const original=EventTarget.prototype.addEventListener;EventTarget.prototype.addEventListener=function(type,listener,options){if(type==="submit"&&this?.id==="assistForm")window.__ilsAssistSubmitBound=true;return original.call(this,type,listener,options);};});
  const pageErrors=[];
  page.on("pageerror",error=>pageErrors.push(error.message));
  try {
    const stub="window.supabase={createClient:function(){return {auth:{getSession:async()=>({data:{session:null}})}};}};";
    await page.route(/https:\/\/(cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2|unpkg\.com\/@supabase\/supabase-js@2)/,route=>route.fulfill({status:200,contentType:"application/javascript",body:stub}));
    const base=(process.env.BASE_URL||"http://127.0.0.1:4173/").replace(/\/$/,"");
    await page.goto(base+"/");
    const cards=page.locator("#popular-assistance .popular-card");
    if(await cards.count()!==10)throw new Error("Expected ten Popular Assistance cards, including the dedicated Court Marriage card.");
    const marriageCard=page.locator("#popular-assistance .popular-card.marriage");
    if(await marriageCard.count()!==1||await marriageCard.getAttribute("href")!=="services/marriage-services/")throw new Error("Dedicated Court Marriage card is missing or has the wrong route.");
    if(!(await marriageCard.innerText()).includes("Court Marriage"))throw new Error("Dedicated Court Marriage card label is missing.");
    const heroEnd=await page.locator("#start").evaluate(el=>el.compareDocumentPosition(document.querySelector("#popular-assistance")) & Node.DOCUMENT_POSITION_FOLLOWING);
    const businessAfter=await page.locator("#popular-assistance").evaluate(el=>el.compareDocumentPosition(document.querySelector("#business-lines")) & Node.DOCUMENT_POSITION_FOLLOWING);
    if(!heroEnd||!businessAfter)throw new Error("Popular Assistance must sit immediately after the search/intake hero and before the following homepage sections.");
    await page.selectOption("#language","en-IN");
    if(await page.locator("#popular-assistance-title").innerText()!=="Popular Assistance")throw new Error("English language did not localize Popular Assistance title.");
    if(!(await page.locator("#popular-assistance .legal small").innerText()).includes("Notices"))throw new Error("English card description remained untranslated.");
     if(await page.locator("#popular-assistance .popular-fee-note").count()!==1||!(await page.locator("#popular-assistance .popular-fee-note").innerText()).includes("₹299 initial assessment and coordination fee"))throw new Error("Homepage service cards must disclose the enquiry fee adjustment.");
    await page.selectOption("#language","hi-IN");
    if(await page.locator("#popular-assistance-title").innerText()!=="हमारी प्रमुख सेवाएँ")throw new Error("Hindi language did not localize Popular Assistance title.");
    if(!(await marriageCard.innerText()).includes("विवाह एवं कोर्ट मैरिज"))throw new Error("Dedicated marriage card did not localize to Hindi.");
    await page.selectOption("#language","en-IN");
    if(!(await marriageCard.innerText()).includes("Court Marriage & Registration"))throw new Error("Dedicated marriage card did not localize to English.");
    await page.selectOption("#language","hi-IN");
     if(!(await page.locator("#popular-assistance .popular-fee-note").innerText()).includes("अतिरिक्त नहीं"))throw new Error("Homepage fee adjustment note did not localize to Hindi.");
    const routes={
      legal:"services/legal-drafting/",
      recovery:"popular-assistance.html?service=money-recovery",
      gst:"services/gst-assistance/",
      traffic:"popular-assistance.html?service=traffic-challan"
    };
    for(const [key,href] of Object.entries(routes)){
      await page.goto(base+"/");
      const actual=await page.locator("#popular-assistance .popular-card."+key).getAttribute("href");
      if(actual!==href)throw new Error(key+" card route mismatch: "+actual);
      await page.goto(base+"/"+href);
      if(key==="recovery"||key==="traffic"){
        await page.selectOption("#language","en-IN");
        const expected=key==="recovery"?"Money Recovery Assistance":"Traffic Challan Assistance";
        if((await page.locator("#title").innerText()).trim()!==expected)throw new Error(key+" service guide did not render the correct service.");
        if(await page.locator("#services .service").count()!==4)throw new Error(key+" service guide must show four relevant assistance options.");
        if((await page.locator('meta[name="robots"]').getAttribute("content"))!=="noindex,follow")throw new Error(key+" query-driven service guide must remain noindex.");
        const action=page.locator("#actions a.primary");
        const actionHref=await action.getAttribute("href");
        if(key==="recovery"&&!actionHref.includes("service=money-recovery"))throw new Error("Money Recovery CTA must prefill the Money Recovery universal enquiry.");
        if(key==="traffic"&&(!actionHref.includes("service=traffic-challan")||actionHref.includes("mode=guided")))throw new Error("Traffic Challan CTA must enter the paid universal enquiry form, not guided assistance.");
        if(key==="traffic"&&await page.locator('#actions a[href*="echallan.parivahan.nic.in"]').count()!==1)throw new Error("Traffic Challan guide must retain the official eChallan portal link.");
        if(key==="traffic"){await page.goto(base+"/"+actionHref);if((await page.locator("#standardHelp h1").innerText()).trim()!=="Traffic Challan Paid Assistance")throw new Error("Traffic Challan paid enquiry form heading did not prefill.");if(!(await page.locator("#brief").inputValue()).includes("traffic eChallan"))throw new Error("Traffic Challan enquiry brief did not prefill.");if(!(await page.locator("#serviceOption").isVisible()))throw new Error("Traffic Challan enquiry must show service-specific issue choices.");if(!(await page.locator("#feeAdjustmentCopy").innerText()).includes("₹299 initial enquiry and coordination fee"))throw new Error("Traffic Challan enquiry form must disclose the ₹299 fee and same-matter credit before submission.");}
        continue;
      }
      if(!(await page.locator("main h1").innerText()).trim())throw new Error(key+" destination page heading missing.");
      if(!(await page.locator('meta[name="description"]').getAttribute("content")))throw new Error(key+" destination meta description missing.");
      if((await page.locator('link[rel="canonical"]').getAttribute("href"))!=="https://instantlegalservices.in/"+href)throw new Error(key+" canonical URL mismatch.");
      const expectedServiceCount=key==="gst"?5:4;const serviceSelector=key==="gst"?'main section.grid[aria-label="GST services"] .service':"main .service";if(await page.locator(serviceSelector).count()!==expectedServiceCount)throw new Error(key+" primary SEO service section must show "+expectedServiceCount+" service options.");
      const schema=await page.locator('script[type="application/ld+json"]').innerText();
      if(!schema.includes('"Service"')||!schema.includes('"BreadcrumbList"'))throw new Error(key+" Service/Breadcrumb structured data missing.");
      if(!(await page.locator("main a.cta").count()))throw new Error(key+" service enquiry action missing.");
       if(await page.locator("main .fee-adjustment-note").count()!==1||!(await page.locator("main .fee-adjustment-note").innerText()).includes("₹299 initial enquiry fee"))throw new Error(key+" service page must disclose same-matter enquiry fee adjustment.");
    }
    const newRoutes={
      consumer:["consumer","services/consumer-banking-disputes/","consumer-banking-disputes","Consumer & Banking Dispute Assistance"],
      cyber:["cyber","services/cyber-fraud-assistance/","cyber-fraud-assistance","Cyber Fraud Assistance"],
      family:["family","services/matrimonial-family/","matrimonial-family","Matrimonial & Family Assistance"],
      marriage:["marriage","services/marriage-services/","marriage-services","Marriage Services — Court Marriage & Registration"],
      property:["property","services/property-documentation/","property-documentation","Property & Documentation Assistance"],
      tax:["tax","services/income-tax-itr/","income-tax-itr","Income Tax & ITR Assistance"]
    };
    for(const [key,[cardClass,href,serviceKey,expectedTitle]] of Object.entries(newRoutes)){
      await page.goto(base+"/");
      const card=page.locator("#popular-assistance .popular-card."+cardClass);
      if(await card.count()!==1)throw new Error(key+" homepage card missing.");
      if(await card.getAttribute("href")!==href)throw new Error(key+" card route mismatch.");
      await page.goto(base+"/"+href);
      if(key==="marriage"){
        if(await page.locator("main .item").count()!==8)throw new Error("Marriage SEO page must show eight service cards with document lists.");
        if(!(await page.locator("main h1").innerText()).includes("Court Marriage"))throw new Error("Marriage SEO page heading missing court-marriage search intent.");
        if((await page.locator('meta[name="description"]').getAttribute("content")||"").length<100)throw new Error("Marriage SEO description is too short.");
        if((await page.locator('link[rel="canonical"]').getAttribute("href"))!=="https://instantlegalservices.in/"+href)throw new Error("Marriage SEO canonical mismatch.");
        const marriageSchema=await page.locator('script[type="application/ld+json"]').innerText();
        if(!marriageSchema.includes('"Service"')||!marriageSchema.includes('"FAQPage"'))throw new Error("Marriage Service/FAQ structured data missing.");
        const marriageCards=page.locator("main .item");
        for(let n=0;n<8;n++){
          const card=marriageCards.nth(n);
          if(await card.locator("ul li").count()<3)throw new Error("Marriage service card "+(n+1)+" is missing its required-document checklist.");
          const link=card.locator("a.marriage-card-link");
          if(await link.count()!==1)throw new Error("Marriage service card "+(n+1)+" must be a full-card enquiry link.");
          const linkHref=await link.getAttribute("href");
          const cardHref=await link.getAttribute("data-enquiry-url");
          const target=new URL(linkHref,"https://instantlegalservices.in");
          if(cardHref!==linkHref||target.searchParams.get("service")!=="marriage-services"||!target.searchParams.get("option")||Number(await link.evaluate(el=>el.tabIndex))<0)throw new Error("Marriage service card "+(n+1)+" is not keyboard-accessible or does not open its selected existing enquiry form.");
        }
        if(!(await page.locator("main").innerText()).includes("₹299 initial enquiry and coordination fee"))throw new Error("Marriage page must disclose the ₹299 initial enquiry fee.");
        const firstMarriageHref=await marriageCards.first().locator("a.marriage-card-link").getAttribute("href");
        const firstMarriageUrl=new URL(firstMarriageHref,"https://instantlegalservices.in");
        await marriageCards.first().click({position:{x:10,y:10}});
        await page.waitForURL(url=>url.pathname===firstMarriageUrl.pathname&&url.searchParams.get("service")==="marriage-services"&&url.searchParams.get("option")===firstMarriageUrl.searchParams.get("option"),{timeout:10000});
        if((await page.locator("#standardHelp h1").innerText()).trim()!=="Marriage Services — Court Marriage & Registration")throw new Error("Marriage enquiry heading did not prefill.");
        if(await page.locator("#serviceOption").inputValue()!==firstMarriageUrl.searchParams.get("option"))throw new Error("Selected marriage service did not prefill in the existing enquiry form.");
        if((await page.locator("#matter").inputValue())!=="Family / Matrimonial")throw new Error("Marriage enquiry did not prefill the Family / Matrimonial matter category.");
        await page.locator("#name").fill("CI Marriage Enquiry Test");
        await page.locator("#mobile").fill("9876543210");
        await page.locator("#state").fill("Uttar Pradesh");
        await page.locator("#city").fill("Bareilly");
        await page.locator("#brief").fill("Please review the marriage-service enquiry and required documents.");
        await page.locator("#consent").check();
        await page.evaluate(()=>{
          window.__ilsMarriageCheckout={lead:null,order:null};
          window.ILS.submitRequirement=async payload=>{window.__ilsMarriageCheckout.lead=payload;return {success:true};};
          window.ILS_TOOLS={createOrder:async(slug,details,a,b,options)=>{window.__ilsMarriageCheckout.order={slug,details,options};return {ok:true};}};
        });
        await page.locator("#assistForm button[type=submit]").click();
        await page.waitForFunction(()=>window.__ilsMarriageCheckout?.order!==null||(document.getElementById("assistStatus")?.textContent||"").trim().length>0,null,{timeout:10000});
        const marriageDiagnostic=await page.evaluate(()=>({url:location.href,status:document.getElementById("assistStatus")?.textContent||"",paymentStatus:document.getElementById("marriagePaymentStatus")?.textContent||"",service:document.getElementById("service")?.value||"",formValid:document.getElementById("assistForm")?.checkValidity(),order:window.__ilsMarriageCheckout?.order}));
        if(!marriageDiagnostic.order)throw new Error("Marriage checkout callback missing: "+JSON.stringify(marriageDiagnostic));
        const marriageCheckout=await page.evaluate(()=>window.__ilsMarriageCheckout.order);
        if(marriageCheckout.slug!=="ils-enquiry-fee-199"||marriageCheckout.details?.initial_enquiry_fee_inr!==299||marriageCheckout.details?.service_option!==firstMarriageUrl.searchParams.get("option"))throw new Error("Marriage enquiry did not create the existing ₹299 CRM-linked order with the selected service.");
        const marriageLead=await page.evaluate(()=>window.__ilsMarriageCheckout.lead);
        if(!marriageLead||marriageLead.checkout_intent_id!==marriageCheckout.details?.checkout_intent_id||marriageLead.name!=="CI Marriage Enquiry Test"||marriageLead.mobile!=="9876543210")throw new Error("Marriage pre-auth CRM lead was not captured with the same checkout intent before UPI checkout.");
        if(marriageCheckout.options?.autoPay!==true||marriageCheckout.options?.forceQr!==true||marriageCheckout.options?.paymentContainerId!=="marriagePaymentStatus")throw new Error("Marriage enquiry did not open the existing UPI checkout in its payment modal.");
        if(await page.locator("#marriagePaymentModal").evaluate(el=>el.hidden))throw new Error("Marriage ₹299 payment modal did not open after enquiry submission.");
        console.log("MARRIAGE_SERVICE_DOCUMENTS_FORM_PREFILL_AND_299_UPI_MODAL=PASS");
        continue;
      }
      if(await page.locator("main .item").count()!==4)throw new Error(key+" SEO page must show four assistance options.");
      if((await page.locator("main h1").innerText()).trim().length===0)throw new Error(key+" SEO page heading missing.");
      if(!(await page.locator('meta[name="description"]').getAttribute("content")))throw new Error(key+" SEO description missing.");
      if((await page.locator('link[rel="canonical"]').getAttribute("href"))!=="https://instantlegalservices.in/"+href)throw new Error(key+" canonical mismatch.");
      const schema=await page.locator('script[type="application/ld+json"]').innerText();
      if(!schema.includes('"Service"')||!schema.includes('"BreadcrumbList"'))throw new Error(key+" Service/Breadcrumb structured data missing.");
      if(await page.locator("main .choice").count()!==4)throw new Error(key+" must show four clear service choices.");
      if(await page.locator("main .docs-panel li").count()<4)throw new Error(key+" required-document checklist missing.");
      if(await page.locator("main .fee-panel .fee-list>div").count()!==4)throw new Error(key+" fee structure must disclose four cost components.");
       if(!(await page.locator("main .fee-panel").innerText()).includes("₹299 initial enquiry fee"))throw new Error(key+" fee breakdown must explain enquiry fee credit.");
      const cta=page.locator('main a.cta[href*="assistance.html?service="]');
      if(await cta.count()!==1||!(await cta.getAttribute("href")).includes("service="+serviceKey))throw new Error(key+" intake CTA does not route to its service category.");
      const selectedHref=await page.locator("main .choice a").first().getAttribute("href");
      const selectedUrl=new URL(selectedHref,"https://instantlegalservices.in");
      if(selectedUrl.searchParams.get("service")!==serviceKey||!selectedUrl.searchParams.get("option"))throw new Error(key+" service choice does not carry the selected option.");
      await page.goto(base+selectedUrl.pathname+selectedUrl.search);
      if((await page.locator("#standardHelp h1").innerText()).trim()!==expectedTitle)throw new Error(key+" enquiry heading did not prefill.");
      if(!(await page.locator("#brief").inputValue()).trim())throw new Error(key+" enquiry brief did not prefill.");
      if(!(await page.locator("#matter").inputValue()))throw new Error(key+" legal matter category did not prefill.");
      if(await page.locator("#serviceOption").inputValue()!==selectedUrl.searchParams.get("option"))throw new Error(key+" selected service option did not prefill in enquiry form.");
    }
    console.log("SIX_SERVICE_PAGES_AND_INTAKE_PREFILLS=PASS");
    const customerPortal=await (await page.request.get(base+"/customer-portal.html")).text();
    for(const marker of ['id="clientDashboard"','id="paymentHistory"','from("orders")','eq("user_id",user.id)','from("payment_proofs")','from("payments")','id="refreshPayments"','id="logoutBtn"']){
      if(!customerPortal.includes(marker))throw new Error("Customer portal payment history is missing secure feature: "+marker);
    }
    if(!customerPortal.includes("UPI proof submitted · Pending verification")||!customerPortal.includes("Paid · Verified")||!customerPortal.includes("UPI proof rejected"))throw new Error("Customer portal payment status labels are incomplete.");
    console.log("CUSTOMER_PORTAL_OWN_ORDERS_UPI_PAYMENT_STATUS=PASS");
    await page.goto(base+"/customer-portal.html?returnTo="+encodeURIComponent("/assistance.html?service=consumer-banking-disputes")+"&mode=signup");
    if(!(await page.locator("#signupPanel").isVisible()))throw new Error("Unauthenticated marketplace checkout must open the Create account panel first.");
    if(!(await page.locator("#signupEmail").isVisible())||!(await page.locator("#signupPassword").isVisible()))throw new Error("Marketplace checkout signup must visibly request email and password.");
    await page.locator("#tabLogin").click();
    if(!(await page.locator("#loginPanel").isVisible()))throw new Error("Existing customers must be able to switch from signup to Sign in.");
    console.log("MARKETPLACE_CHECKOUT_SIGNUP_FIRST_AND_EXISTING_LOGIN=PASS");
    await page.goto(base+"/");
    const directSignupLink=page.locator('.account-entry-card.client-entry a.account-join');
    if(await directSignupLink.getAttribute("href")!=="customer-portal.html?mode=signup")throw new Error("Homepage Client Create Account must target direct signup mode.");
    await page.goto(base+"/customer-portal.html?mode=signup");
    if(!(await page.locator("#signupPanel").isVisible()))throw new Error("Direct client signup URL without returnTo must open the Create account panel.");
    if(!(await page.locator("#signupEmail").isVisible())||!(await page.locator("#signupPassword").isVisible()))throw new Error("Direct client signup must expose email and password fields.");
    await page.locator("#tabLogin").click();
    if(!(await page.locator("#loginPanel").isVisible()))throw new Error("Existing clients must still be able to switch to Sign in.");
    console.log("DIRECT_CLIENT_SIGNUP_ENTRY_AND_LOGIN_SWITCH=PASS");
    const toolsModule=await (await page.request.get(base+"/assets/ils-tools.js")).text();
    if(!toolsModule.includes("'ils-enquiry-fee-199':'ils-enquiry-fee-199'")||!toolsModule.includes("if(options.autoPay===true)"))throw new Error("Dedicated fixed-price UPI checkout is not registered for immediate form checkout.");
    const assistanceSource=await (await page.request.get(base+"/assistance.html")).text();
    if(!assistanceSource.includes('intake_source:"ils-universal-service-form"')||!assistanceSource.includes("if(needsPaymentModal){")||!assistanceSource.includes("await ILS.submitRequirement(inquiryPayload)"))throw new Error("Free standard CRM intake and paid launch-offer/Traffic Challan/Marriage checkout branches must all exist.");
    if(!assistanceSource.includes('"traffic-challan":{title:"Traffic Challan Paid Assistance"')||!assistanceSource.includes("initial_enquiry_fee_inr:(isPaidEnquiry||isMarriagePaid)?299:null")||!assistanceSource.includes('"marriage-services":{title:"Marriage Services — Court Marriage & Registration"')||!assistanceSource.includes('createOrder("ils-enquiry-fee-199"'))throw new Error("Traffic Challan and Marriage paid enquiries must create a CRM-linked ₹299 UPI checkout.");
    if(!assistanceSource.includes('createOrder("ils-enquiry-fee-199"')||!assistanceSource.includes("if(needsPaymentModal){")||!assistanceSource.includes('const paymentContainerId="marriagePaymentStatus"')||!assistanceSource.includes('Boolean(catalogueOffer||isPaidEnquiry||isMarriagePaid)')||!assistanceSource.includes('"matrimonial-family","property-documentation","income-tax-itr","business-compliance"'))throw new Error("Popular Assistance enquiries excluding Marriage, published offers and existing paid journeys must use the configured ₹299 UPI checkout modal.");
    if(!assistanceSource.includes("₹299")||assistanceSource.includes("₹199"))throw new Error("Customer checkout must display ₹299 and must not retain ₹199 pricing copy.");
    if(!toolsModule.includes('requiresReentry:true')||toolsModule.includes('details:savedDetails'))throw new Error("Unauthenticated checkout must not persist customer intake details in browser storage.");
    if(!assistanceSource.includes('pending.requiresReentry')||!assistanceSource.toLowerCase().includes('your enquiry details were not saved in the browser'))throw new Error("Assistance privacy-safe post-login re-entry notice is missing.");
    if(assistanceSource.includes('const d=pending.details'))throw new Error("Legacy browser-stored intake details must be cleared, never resumed.");
    const portalSource=await (await page.request.get(base+"/customer-portal.html")).text();
    if(!portalSource.includes('"/business-compliance.html"'))throw new Error("Customer portal does not allow the safe GST enquiry return path.");
    if(!portalSource.includes('const intakeLabels=')||!portalSource.includes('"gst-returns":"GST Assistance"'))throw new Error("Client portal does not show marketplace-specific service names.");
    if(!toolsModule.includes("containerId='toolStatus'")||!toolsModule.includes("getElementById(containerId)"))throw new Error("UPI payment screen is not rendered in the visible marketplace form container.");
    if(!assistanceSource.includes('const mode=params.get("mode")')||!assistanceSource.includes('mode==="guided"')||!assistanceSource.includes('mode:"client-service-inquiry"'))throw new Error("Assistance marketplace/Traffic checkout mode handling is incomplete.");
    const migration=await (await page.request.get(base+"/supabase/migrations/20261124175000_add_ils_enquiry_fee_199.sql")).text().catch(()=> "");
    if(migration&&!migration.includes("'ils-enquiry-fee-199'"))throw new Error("₹199 service migration does not contain its dedicated service slug.");
    const crmMigration=await (await page.request.get(base+"/supabase/migrations/20261124193000_link_universal_intake_to_existing_crm.sql")).text().catch(()=> "");
    const feeMigration=await (await page.request.get(base+"/supabase/migrations/20261125000100_configure_ils_enquiry_fee_299_and_adjustment.sql")).text().catch(()=> "");
    if(feeMigration&&(!feeMigration.includes("299.00")||!feeMigration.includes("fee_adjustment_enabled = true")||!feeMigration.includes("fee_adjustment_amount = 299.00")))throw new Error("₹299 price and fee-adjustment migration is incomplete.");
    const adminSource=await (await page.request.get(base+"/admin.html")).text();
    for(const marker of ["Fee credit enabled","pricingAdjustmentEnabled","fee_adjustment_enabled","fee_adjustment_amount"])if(!adminSource.includes(marker))throw new Error("Admin pricing fee-adjustment control missing: "+marker);
    if(crmMigration&&(!crmMigration.includes("trg_ils_link_universal_intake_to_crm")||!crmMigration.includes("client_requirement_id")||!crmMigration.includes("ils-universal-service-form")))throw new Error("Universal service requests are not linked to the existing Admin CRM.");
    console.log("NINE_MARKETPLACE_JOURNEYS_FIXED_299_UPI_WIRING=PASS");

    const sitemap=await (await page.request.get(base+"/sitemap.xml")).text();
    for(const href of Object.values(routes))if(!href.includes("?")&&!sitemap.includes("https://instantlegalservices.in/"+href))throw new Error("Sitemap missing new service URL: "+href);
    const robots=await (await page.request.get(base+"/robots.txt")).text();
    if(!robots.includes("Sitemap: https://instantlegalservices.in/sitemap.xml"))throw new Error("Existing robots sitemap directive missing.");
    await page.goto(base+"/popular-assistance.html?service=legal-drafting");
    for(const [lang,phrase] of [["en-IN","₹299"],["hi-IN","₹299"],["hinglish","₹299"],["ur-IN","₹299"],["bn-IN","₹299"]]){
      await page.selectOption("#language",lang);
      const adjustment=await page.locator("#feeAdjustment").innerText();
      if(!adjustment.includes(phrase))throw new Error("Fee adjustment disclosure missing for "+lang);
    }
    if((await page.locator('meta[name="robots"]').getAttribute("content"))!=="noindex,follow")throw new Error("Query-driven duplicate service router must remain noindex.");
    await page.goto(base+"/business-compliance.html#business-enquiry");
    if(await page.locator("#businessEnquiryForm").count()!==0)throw new Error("Business page still contains a duplicate enquiry form.");
    await Promise.all([page.waitForURL(url=>{const u=new URL(url);return u.pathname.endsWith("/assistance.html")&&u.searchParams.get("service")==="business-compliance";},{timeout:10000}),page.locator("#universalBusinessEnquiry").click()]);
    await page.locator("#assistForm").waitFor({state:"attached",timeout:10000});
    if(await page.locator("#assistForm").count()!==1)throw new Error("Business enquiry did not open the single universal form. Current URL: "+page.url());
    await page.locator("#businessFields").waitFor({state:"visible",timeout:10000});
    if(!(await page.locator("#businessFields").isVisible()))throw new Error("Universal business-type field did not appear.");
    if((await page.locator("#serviceOption option").count())<8)throw new Error("Business service choices are missing from the universal form.");
    await page.goto(base+"/assistance.html?service=legal-drafting");
    if(await page.locator("#standardHelp h1").innerText()!=="Legal Drafting Assistance")throw new Error("Legal Drafting heading did not prefill.");
    if(!(await page.locator("#brief").inputValue()).includes("legal drafting assistance"))throw new Error("Legal Drafting brief did not prefill.");
    await page.goto(base+"/assistance.html?service=money-recovery");
    if(await page.locator("#standardHelp h1").innerText()!=="Money Recovery Assistance")throw new Error("Money Recovery heading did not prefill.");
    if(!(await page.locator("#brief").inputValue()).includes("recovery of an outstanding amount"))throw new Error("Money Recovery brief did not prefill.");
    await page.evaluate(()=>{localStorage.setItem("ils-language","en-IN");localStorage.setItem("ils-home-lang","en-IN");});
    await page.goto(base+"/assistance.html");
    await page.evaluate(()=>{
      window.__ilsInquiryTest={lead:null,order:null};
      window.ILS.submitRequirement=async payload=>{window.__ilsInquiryTest.lead=payload;return {success:true};};
      window.ILS_TOOLS={createOrder:async (slug,details,a,b,options)=>{window.__ilsInquiryTest.order={slug,details,options};return {success:true};}};
    });
    await page.locator("#name").fill("CI Free Enquiry Test");
    await page.locator("#mobile").fill("9876543210");
    await page.locator("#state").fill("Uttar Pradesh");
    await page.locator("#city").fill("Bareilly");
    await page.locator("#matter").selectOption("Other");
    await page.locator("#brief").fill("Please review this legal drafting enquiry and contact me about the required document.");
    
    await page.locator("#consent").check();
    const formValidity=await page.locator("#assistForm").evaluate(form=>({valid:form.checkValidity(),invalid:[...form.querySelectorAll(":invalid")].map(el=>({id:el.id,name:el.name,tag:el.tagName,value:el.value,required:el.required}))}));
    if(!formValidity.valid)throw new Error("Free enquiry form has invalid required fields: "+JSON.stringify(formValidity.invalid));
    const submitEvent=await page.locator("#assistForm").evaluate(form=>form.dispatchEvent(new SubmitEvent("submit",{bubbles:true,cancelable:true,submitter:form.querySelector("button[type=submit]")})));
    if(submitEvent){const state=await page.evaluate(()=>({listenerBound:!!window.__ilsAssistSubmitBound,readyState:document.readyState,form:!!document.querySelector("#assistForm"),errors:window.__ilsTestErrors||[]}));throw new Error("Free enquiry handler did not prevent the browser default form navigation: "+JSON.stringify({state,pageErrors}));}
    await page.waitForFunction(()=>Boolean(window.__ilsInquiryTest)&&window.__ilsInquiryTest.lead!==null,{timeout:10000}).catch(async()=>{const state=await page.evaluate(()=>({status:document.querySelector("#assistStatus")?.innerText,url:location.href,form:!!document.querySelector("#assistForm"),ils:typeof window.ILS,submit:typeof window.ILS?.submitRequirement}));throw new Error("Free enquiry did not reach CRM submit handler: "+JSON.stringify({state,pageErrors}));});
    const freeInquiry=await page.evaluate(()=>window.__ilsInquiryTest);
    if(freeInquiry.lead?.name!=="CI Free Enquiry Test"||freeInquiry.lead?.mobile!=="9876543210"||freeInquiry.lead?.state!=="Uttar Pradesh"||freeInquiry.lead?.city!=="Bareilly")throw new Error("Free standard enquiry did not submit the complete CRM payload.");
    if(freeInquiry.order!==null)throw new Error("Generic callback form without a Popular Assistance service route must not create a payment order.");
    if(!(await page.locator("#assistStatus").innerText()).includes("No payment is required"))throw new Error("Free generic callback enquiry confirmation is missing.");

    await page.goto(base+"/assistance.html?service=business-compliance&option="+encodeURIComponent("GST Registration – Launch Offer"));
    await page.evaluate(()=>{
      window.__ilsInquiryTest={lead:null,order:null};
      window.ILS.submitRequirement=async payload=>{window.__ilsInquiryTest.lead=payload;return {success:true};};
      window.ILS_TOOLS={createOrder:async (slug,details,a,b,options)=>{window.__ilsInquiryTest.order={slug,details,options};return {success:true};}};
    });
    await page.locator("#name").fill("CI Launch Offer Test");
    await page.locator("#mobile").fill("9876543210");
    await page.locator("#state").fill("Uttar Pradesh");
    await page.locator("#city").fill("Bareilly");
    await page.locator("#businessType").selectOption({label:"Retail shop"});
    await page.locator("#brief").fill("Please confirm GST registration scope.");
    await page.locator("#consent").check();
    await page.locator("#assistForm button[type=submit]").click();
    await page.waitForFunction(()=>window.__ilsInquiryTest?.order!==null);
    const paidOffer=await page.evaluate(()=>window.__ilsInquiryTest);
    if(!paidOffer.lead||paidOffer.order?.slug!=="ils-enquiry-fee-199")throw new Error("Launch offer must capture its CRM lead and use the existing UPI order handoff.");
    if(paidOffer.lead.checkout_intent_id!==paidOffer.order.details?.checkout_intent_id||paidOffer.lead.name!=="CI Launch Offer Test"||paidOffer.lead.mobile!=="9876543210")throw new Error("Launch offer CRM lead must link to the same idempotent checkout intent.");
    if(paidOffer.order?.details?.catalogue_offer_advance_included_in_total!==true||paidOffer.order?.details?.catalogue_offer_balance_after_advance_inr!==700)throw new Error("GST registration offer must carry ₹299 included advance and ₹700 remaining balance.");
    if(paidOffer.order?.options?.autoPay!==true||paidOffer.order?.options?.forceQr!==true||paidOffer.order?.options?.paymentContainerId!=="marriagePaymentStatus")throw new Error("Launch offer did not retain the existing UPI QR checkout.");
    const launchCopy=await page.locator("#feeAdjustmentCopy").innerText();
    if(!launchCopy.includes("₹999")||!launchCopy.includes("₹700")||!launchCopy.includes("not an extra fee"))throw new Error("GST launch offer must clearly show total price and remaining balance.");
    console.log("FREE_STANDARD_ENQUIRY_AND_PAID_LAUNCH_OFFER_UPI=PASS");

    await page.goto(base+"/assistance.html?mode=guided&service=legal-drafting&problem=Traffic%20challan&route=Traffic%20Challan");
    if(!(await page.locator("#routeMode").isVisible()))throw new Error("Existing guided mode was not preserved.");
    if(await page.locator("#standardFormSection").isVisible())throw new Error("Service prefill incorrectly overrode guided mode.");
    await page.goto(base+"/customer-portal.html");
    const paymentLabels=await page.evaluate(()=>({
      gatewayPaid:paymentLabel("pending",null,"succeeded"),
      verifiedProof:paymentLabel("pending","verified",null),
      pendingProof:paymentLabel("pending","pending",null),
      rejectedProof:paymentLabel("pending","rejected",null),
      pendingOrder:paymentLabel("pending",null,"pending")
    }));
    if(paymentLabels.gatewayPaid!=="Paid · Verified"||paymentLabels.verifiedProof!=="Paid · Verified")throw new Error("Client portal must show paid when the gateway payment or UPI proof is verified: "+JSON.stringify(paymentLabels));
    if(paymentLabels.pendingProof!=="UPI proof submitted · Pending verification"||paymentLabels.rejectedProof!=="UPI proof rejected · Please contact ILS support"||paymentLabels.pendingOrder!=="Payment pending")throw new Error("Client portal payment pending/rejected labels regressed: "+JSON.stringify(paymentLabels));
    if(pageErrors.length)throw new Error("Browser page errors: "+pageErrors.join(" | "));
    console.log("POPULAR_ASSISTANCE_POSITION=PASS");
    console.log("POPULAR_ASSISTANCE_MULTILINGUAL=PASS (English/Hindi)");
    console.log("ALL_FOUR_LEGACY_SERVICE_DETAIL_ROUTES=PASS");
    console.log("FOUR_LEGACY_SERVICE_SEO_CANONICALS_SCHEMA_SITEMAP=PASS");
    console.log("EXISTING_ROBOTS_SITEMAP_DIRECTIVE=PASS");
    console.log("GST_EXISTING_ENQUIRY_PREFILL=PASS");
    console.log("LEGAL_DRAFTING_AND_MONEY_RECOVERY_INTAKE=PASS");
    console.log("GUIDED_MODE_COMPATIBILITY=PASS");
  } finally { await browser.close(); }
})().catch(error=>{console.error(error&&error.stack?error.stack:error);process.exit(1);});
