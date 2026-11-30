"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("assets/ils-i18n.js", "utf8");
const portal = fs.readFileSync("customer-portal.html", "utf8");
const professionalPortal = fs.readFileSync("portal.html", "utf8");
const assistance = fs.readFileSync("assistance.html", "utf8");
const advocateRegistration = fs.readFileSync("advocate-register.html", "utf8");
const judgmentPage = fs.readFileSync("judgment.html", "utf8");
new vm.Script(source, { filename: "assets/ils-i18n.js" });

const checks = [
  ["professional portal loads the shared language layer and navigation switcher host", /assets\/ils-core\.js/.test(professionalPortal) && /class="wrap navbar"/.test(professionalPortal)],
  ["professional portal fixed UI labels have explicit Hindi translations", ["Professional Login","Sign In","Forgot Password","Join ILS Network","Assigned Client Matters","Professional workspace","Client Matter Portal","Open My Matter"].every(v => source.includes(JSON.stringify(v)))],
  ["assistance page loads shared language engine and has translated checkout labels", /assets\/ils-core\.js/.test(assistance) && ["Open official portal","Continue to payment","Submit a Legal Requirement","Enquiry saved. Preparing your ₹299 initial enquiry payment…"].every(v => source.includes(JSON.stringify(v)))],
  ["advocate registration page loads shared language layer and key form copy is translated", /assets\/ils-core\.js/.test(advocateRegistration) && ["Join ILS Network","Advocate Name","Enrollment Number","Practising State / UT","District list not available","Submitting registration…"].every(v => source.includes(JSON.stringify(v)))],
  ["judgment detail interface labels are translated without translating case-specific judgment content", /assets\/ils-core\.js/.test(judgmentPage) && ["Judgment Research","Verified Legal Research","Loading verified judgment details…","Related Indian Law Sections","Verified judgment not available","Key legal issues"].every(v => source.includes(JSON.stringify(v)))],
  ["advocate registration fixed form labels and upload feedback have explicit translations", ["Professional Network","Enrollment Year","State Bar Council","Profile Photo","Take Photo","Choose from Gallery","Court / Jurisdiction","Only JPG, PNG or WebP images are allowed.","Photo must be 2 MB or smaller.","Photo selected successfully."].every(v => source.includes(JSON.stringify(v)))],
  ["judgment detail page localizes interface states and section headings", ["Judgment not specified","Open a verified judgment from the Indian Judgments page.","Back to Judgments","This judgment is not currently available for public verified research.","Summary","Legal principle","Important precedents","Final decision","Practical significance"].every(v => source.includes(JSON.stringify(v)))],
  ["judgment database content and case-specific titles are not added to automatic translation dictionary", !source.includes(JSON.stringify("Indian Judgment")) && !source.includes(JSON.stringify("Supreme Court of India"))],
  ["customer portal loads the shared language layer", /assets\/ils-i18n\.js\?v=/.test(portal)],
  ["customer portal exposes all five language choices", /data-ils-lang-select/.test(portal) && ["en-IN","hi-IN","hinglish","ur-IN","bn-IN"].every(v => portal.includes('value="'+v+'"'))],
  ["client account core labels have Hindi translations", ["Client Account","Create account","My orders & payments","Notifications"].every(v => source.includes(JSON.stringify(v)))],
  ["customer portal dynamic notification and service messages are localized", ["Loading recent notifications…","No notifications yet. New service updates will appear here.","Notifications are temporarily unavailable. Your orders and payment information remain available.","Loading your secure matter updates…","Matter workspace is temporarily unavailable. Please refresh or contact ILS support.","Service catalogue is being updated. You can still submit a request through Legal Assistance.","Service list is temporarily unavailable. Visit Legal Assistance to explore services."].every(v => source.includes(JSON.stringify(v)))],
  ["customer portal validation and save feedback are localized", ["Full name and mobile number are required.","Enter a valid mobile number.","Saving contact details…","Contact details saved successfully."].every(v => source.includes(JSON.stringify(v)))],
  ["UPI payment status labels have explicit translations", ["Paid · Verified","UPI proof submitted · Pending verification","UPI proof rejected · Please contact ILS support","Payment pending","Status unavailable"].every(v => source.includes(JSON.stringify(v)))],
  ["existing non-homepage language selectors are bound to the shared language setter", /function bindSelectors\(\)/.test(source) && /s\.addEventListener\("change",e=>set\(e\.target\.value\)\)/.test(source) && /s\.id==="language"/.test(source)],
  ["dynamic observer is installed", /observeDynamicContent\(\)/.test(source) && /new MutationObserver/.test(source)],
  ["observer scans newly inserted elements", /record\.addedNodes\.forEach/.test(source) && /mark\(node\)/.test(source)],
  ["dynamic translated strings use the selected locale", /translateText\(el\.getAttribute\("data-ils-original"\),lang\)/.test(source)],
  ["editable and user-provided content is excluded", /contenteditable='true'/.test(source) && /data-ils-user-content/.test(source)],
  ["homepage-owned language selector is excluded from the shared reload handler", /if\(s\.id==="language"\s*\|\|s\.dataset\.ilsLanguageBound==="1"\)return/.test(source) && /const existing=document\.querySelector\("#language"\);\s*if\(existing\)existing\.setAttribute\("data-ils-lang-select",""\);/.test(source) && !/s\.addEventListener\("change",e=>set\(e\.target\.value\)\)/.test(source)],
  ["observer watches only added child nodes", /observe\(document\.body,\{childList:true,subtree:true\}\)/.test(source)]
];
for (const [label, ok] of checks) {
  console.log((ok ? "PASS " : "FAIL ") + label);
  if (!ok) process.exitCode = 1;
}

function runDynamicInsertion(locale) {
  let observerCallback;
  const storage = new Map([["ils-language", locale]]);
  const leaf = {
    nodeType: 1, textContent: "Home", children: [],
    attrs: {},
    matches: () => true,
    querySelectorAll: () => [],
    closest: () => null,
    hasAttribute(k) { return Object.hasOwn(this.attrs, k); },
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k] ?? null; }
  };
  const root = {
    nodeType: 1,
    matches: () => false,
    querySelectorAll: () => [leaf]
  };
  const body = { classList: { add() {} } };
  const document = {
    readyState: "complete", body, documentElement: { lang: "", dir: "" },
    querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({ appendChild() {}, setAttribute() {}, addEventListener() {} }),
    addEventListener() {}
  };
  class MutationObserver {
    constructor(cb) { observerCallback = cb; }
    observe() {}
  }
  const window = {
    MutationObserver, matchMedia: () => ({ matches: true }),
    ILS: undefined
  };
  const sandbox = {
    window, document, MutationObserver,
    localStorage: { getItem: k => storage.get(k) || null, setItem: (k,v) => storage.set(k,v) },
    location: { reload() {} },
    console
  };
  vm.runInNewContext(source, sandbox, { filename: "ils-i18n-runtime.js" });
  observerCallback([{ target: body, addedNodes: [root] }]);
  return { text: leaf.textContent, marked: leaf.getAttribute("data-ils-original") };
}
const hi = runDynamicInsertion("hi-IN");
const en = runDynamicInsertion("en-IN");
for (const [label, ok] of [
  ["runtime translates a newly inserted known label in Hindi", hi.text === "होम" && hi.marked === "Home"],
  ["runtime preserves English for the same newly inserted label", en.text === "Home" && en.marked === "Home"]
]) {
  console.log((ok ? "PASS " : "FAIL ") + label);
  if (!ok) process.exitCode = 1;
}

function runTextUpdate(locale) {
  let callback;
  const storage = new Map([["ils-language", locale]]);
  const status = {
    nodeType: 1, textContent: "Home", children: [], attrs: {},
    matches: () => true, querySelectorAll: () => [], closest: () => null,
    hasAttribute(k) { return Object.hasOwn(this.attrs, k); },
    setAttribute(k,v) { this.attrs[k]=v; },
    getAttribute(k) { return this.attrs[k] ?? null; }
  };
  const body = { classList: { add() {} } };
  const document = {
    readyState:"complete", body, documentElement:{lang:"",dir:""},
    querySelector:()=>null, querySelectorAll:()=>[],
    createElement:()=>({appendChild(){},setAttribute(){},addEventListener(){}}),
    addEventListener(){}
  };
  class MutationObserver { constructor(cb){callback=cb;} observe(){} }
  const window = {MutationObserver,matchMedia:()=>({matches:true})};
  vm.runInNewContext(source,{
    window,document,MutationObserver,
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
    location:{reload(){}},console
  });
  status.textContent="Home";
  callback([{target:status,addedNodes:[{nodeType:3,textContent:"Home"}]}]);
  const first=status.textContent;
  status.textContent="Judgments";
  callback([{target:status,addedNodes:[{nodeType:3,textContent:"Judgments"}]}]);
  return {first,second:status.textContent};
}
for (const [label, ok] of [
  ["runtime translates textContent updates on existing UI nodes", runTextUpdate("hi-IN").first === "होम"],
  ["runtime refreshes translations when the same status node receives new copy", runTextUpdate("hi-IN").second === "निर्णय"],
  ["runtime preserves repeated English status updates", runTextUpdate("en-IN").second === "Judgments"]
]) {
  console.log((ok ? "PASS " : "FAIL ") + label);
  if (!ok) process.exitCode = 1;
}
