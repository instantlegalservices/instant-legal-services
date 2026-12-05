"use strict";
const { chromium } = require("playwright");
async function assertRoleState(page,role){
 await page.evaluate(role=>{
  const required=["ca","cs","gst_practitioner"].includes(role);
  const practice=["ca","cs"].includes(role);
  if(document.querySelector("#ilsProfessionalType").value!==role)throw new Error("selected role mismatch: "+role);
  if(document.querySelector("#ilsProfMembership").required!==required||document.querySelector("#ilsProfState").required!==required||document.querySelector("#ilsProfCity").required!==required||document.querySelector("#ilsProfCop").required!==practice)throw new Error(role+" credential requirements incorrect");
  const assistant=role==="assistant_associate";
  if(document.querySelector("#ilsAssistantSection").classList.contains("show")!==assistant)throw new Error(role+" assistant section visibility incorrect");
  if(document.querySelector("#ilsProfMembership").disabled!==assistant)throw new Error(role+" credential enabled state incorrect");
 },role);
}
const pages = [
  { path: "advocate-register.html", form: "#regForm", label: "Advocate registration", reveal: async page => { await page.locator("#regForm").waitFor({state:"hidden"}); await page.locator('[data-prof-role="advocate"]').evaluate(el=>{el.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,view:window}));}); await page.waitForFunction(()=>document.querySelector("#ilsRoleModal")?.style.display==="none"); await page.waitForFunction(()=>getComputedStyle(document.querySelector("#regForm")).display!=="none"); } },
  { path: "advocate-register.html", form: "#ilsProfessionalForm", label: "Professional registration", reveal: async page => { await page.locator('[data-prof-role="ca"]').evaluate(el=>{el.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,view:window}));}); await page.waitForFunction(()=>document.querySelector("#ilsRoleModal")?.style.display==="none"); await page.waitForFunction(()=>getComputedStyle(document.querySelector("#ilsProfessionalPanel")).display!=="none"); await assertRoleState(page,"ca"); } },
  { path: "advocate-register.html", form: "#ilsProfessionalForm", label: "cs professional registration", reveal: async page => { await page.locator('[data-prof-role="cs"]').evaluate(el=>{el.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,view:window}));}); await page.waitForFunction(()=>document.querySelector("#ilsRoleModal")?.style.display==="none"); await page.waitForFunction(()=>getComputedStyle(document.querySelector("#ilsProfessionalPanel")).display!=="none" && document.querySelector("#ilsProfessionalType").value==="cs"); await assertRoleState(page,"cs"); } },
  { path: "advocate-register.html", form: "#ilsProfessionalForm", label: "hr professional registration", reveal: async page => { await page.locator('[data-prof-role="hr"]').evaluate(el=>{el.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,view:window}));}); await page.waitForFunction(()=>document.querySelector("#ilsRoleModal")?.style.display==="none"); await page.waitForFunction(()=>getComputedStyle(document.querySelector("#ilsProfessionalPanel")).display!=="none" && document.querySelector("#ilsProfessionalType").value==="hr"); await assertRoleState(page,"hr"); } },
  { path: "advocate-register.html", form: "#ilsProfessionalForm", label: "gst_practitioner professional registration", reveal: async page => { await page.locator('[data-prof-role="gst_practitioner"]').evaluate(el=>{el.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,view:window}));}); await page.waitForFunction(()=>document.querySelector("#ilsRoleModal")?.style.display==="none"); await page.waitForFunction(()=>getComputedStyle(document.querySelector("#ilsProfessionalPanel")).display!=="none" && document.querySelector("#ilsProfessionalType").value==="gst_practitioner"); await assertRoleState(page,"gst_practitioner"); } },
  { path: "advocate-register.html", form: "#ilsProfessionalForm", label: "assistant_associate professional registration", reveal: async page => { await page.locator('[data-prof-role="assistant_associate"]').evaluate(el=>{el.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,view:window}));}); await page.waitForFunction(()=>document.querySelector("#ilsRoleModal")?.style.display==="none"); await page.waitForFunction(()=>getComputedStyle(document.querySelector("#ilsProfessionalPanel")).display!=="none" && document.querySelector("#ilsProfessionalType").value==="assistant_associate"); await assertRoleState(page,"assistant_associate"); } },
  { path: "assistance.html", form: "#assistForm", label: "Universal assistance enquiry" },
  { path: "portal.html", form: "#loginForm", label: "Professional login" },
  { path: "ai-assistant.html", form: "#publicAiForm", label: "Public AI question" },
  { path: "ai-assistant.html", form: "#advocateAiLoginForm", label: "Advocate AI login", reveal: async page => page.locator("#advocateAiLoginForm").evaluate(el=>{el.hidden=false;el.classList.remove("hidden");el.removeAttribute("hidden");el.style.display="block";}) },
  { path: "ai-assistant.html", form: "#advocateAiForm", label: "Advocate research query", reveal: async page => page.locator("#advocateAiForm").evaluate(el=>{el.hidden=false;el.style.display="block";}) },
  { path: "admin.html", form: "#loginForm", label: "Admin login" },
  { path: "admin.html", form: "#professionalFeeForm", label: "Admin professional fee control", reveal: async page => page.evaluate(()=>{const panel=document.querySelector("#pricingControlPanel");if(panel){for(let node=panel;node&&node!==document.body;node=node.parentElement){node.hidden=false;node.removeAttribute("hidden");node.classList.remove("hidden","is-hidden","d-none");node.style.setProperty("display","block","important");node.style.setProperty("visibility","visible","important");}panel.classList.add("active");}const form=document.querySelector("#professionalFeeForm");if(form){form.hidden=false;form.removeAttribute("hidden");form.classList.remove("hidden","is-hidden","d-none");form.style.setProperty("display","grid","important");form.style.setProperty("visibility","visible","important");}document.querySelectorAll("[data-admin-workspace]").forEach(el=>{if(el!==panel)el.classList.remove("active");});}) },
  { path: "customer-portal.html", form: "#loginPanel", label: "Customer login panel" },
  { path: "customer-portal.html", form: "#signupPanel", label: "Customer signup panel", reveal: async page => page.locator("#tabSignup").click() }
];
(async()=>{
 const browser=await chromium.launch({headless:true});
 const errors=[];
 try{
  for(const width of [390,1280]){
   const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await context.newPage();
   page.on("pageerror",e=>{errors.push(width+": "+e.message); console.error("PAGEERROR",width,e.message);});
   await page.route("**/@supabase/supabase-js@2*",route=>route.fulfill({status:200,contentType:"application/javascript",body:"window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signInWithPassword:async()=>({error:{message:'TEST_STUB'}}),signUp:async()=>({error:{message:'TEST_STUB'}})}})};"}));
   const base=(process.env.BASE_URL||"http://127.0.0.1:4173/").replace(/\/$/,"");
   for(const item of pages){
    await page.goto(base+"/"+item.path,{waitUntil:"domcontentloaded"});
    if(item.reveal){ try { await item.reveal(page); } catch(error) { const state=await page.evaluate(()=>({modal:document.querySelector("#ilsRoleModal")?.getAttribute("style"),reg:document.querySelector("#regForm")?.getAttribute("style"),panel:document.querySelector("#ilsProfessionalPanel")?.getAttribute("style"),role:document.querySelector("#ilsProfessionalType")?.value,current:document.querySelector("#ilsCurrentRole")?.textContent,buttons:[...document.querySelectorAll("[data-prof-role]")].map(b=>({role:b.dataset.profRole,html:b.outerHTML.slice(0,180)}))})); throw new Error(`${item.label} reveal failed: ${error.message}; state=${JSON.stringify(state)}`); }}
    const result=await page.evaluate(selector=>{
     const el=document.querySelector(selector);
     if(!el)return {missing:true};
     const visible=e=>!!(e.getClientRects().length && getComputedStyle(e).visibility!=="hidden" && getComputedStyle(e).display!=="none");
     const fields=[...el.querySelectorAll("input,select,textarea,button")].filter(visible);
     const unnamed=fields.filter(f=>{
      if(f.tagName==="BUTTON")return !(f.innerText||f.getAttribute("aria-label")||f.title).trim();
      if(f.type==="hidden"||f.type==="submit"||f.type==="button"||f.type==="file")return false;
      const id=f.id;
      return !(f.getAttribute("aria-label")||f.getAttribute("aria-labelledby")||f.labels?.length||(id&&document.querySelector('label[for="'+CSS.escape(id)+'"]')));
     }).map(f=>f.id||f.name||f.outerHTML.slice(0,100));
     return {visible:visible(el),fieldCount:fields.length,unnamed,rect:el.getBoundingClientRect().toJSON()};
    },item.form);
    if(result.missing)throw new Error(item.label+" missing "+item.form+" at "+width+"px");
    if(!result.visible)throw new Error(item.label+" not visible at "+width+"px");
    if(result.unnamed.length)throw new Error(item.label+" has visible controls without accessible names at "+width+"px: "+result.unnamed.join(", "));
    const overflow=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll("body *")].map(e=>({tag:e.tagName,id:e.id,cls:typeof e.className==="string"?e.className:"",right:Math.round(e.getBoundingClientRect().right),left:Math.round(e.getBoundingClientRect().left),width:Math.round(e.getBoundingClientRect().width)})).filter(e=>e.right>document.documentElement.clientWidth+2||e.left< -2).slice(0,12)}));
    if(overflow.scroll>overflow.width+2)throw new Error(item.label+" page has horizontal overflow at "+width+"px: "+JSON.stringify(overflow));
    console.log("PASS "+width+"px — "+item.label+" ("+result.fieldCount+" controls)");
   }
   await context.close();
  }
  if(errors.length)throw new Error("Browser page errors: "+errors.join(" | "));
  console.log("ILS_RENDERED_FORMS_BROWSER_AUDIT_PASS pages="+pages.length+" viewports=390,1280");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
