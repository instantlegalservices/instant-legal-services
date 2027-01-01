import { chromium } from "playwright";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173/";
const packages = [
  { slug: "ils_notice_dispute_standard", amount: 999, name: "Instant Notice & Dispute Desk — Standard", exclusion: "Court appearance" },
  { slug: "ils_notice_dispute_priority", amount: 1499, name: "Instant Notice & Dispute Desk — Priority", exclusion: "Court appearance" },
  { slug: "ils_agreement_audit", amount: 1499, name: "Smart Agreement & Risk Audit — Audit", exclusion: "Negotiation" },
  { slug: "ils_agreement_audit_rewrite", amount: 2499, name: "Smart Agreement Audit & Redlined Rewrite", exclusion: "Negotiation" },
  { slug: "ils_business_starter", amount: 1499, name: "Business Launch & Compliance Starter — Tier A", exclusion: "Government fees" },
  { slug: "ils_business_growth", amount: 3999, name: "Business Launch & Compliance Starter — Tier B", exclusion: "Government fees" },
  { slug: "ils_business_scale", amount: 5499, name: "Business Launch & Compliance Starter — Tier C", exclusion: "Government fees" },
  { slug: "ils_gst_registration_12m_nil", amount: 2599, name: "GST Registration + 1 Year Eligible NIL Returns", exclusion: "Non-NIL return preparation/filing" },
  { slug: "ils_udyam_guidance_499", amount: 799, name: "MSME / Udyam Registration Guidance", exclusion: "Government Udyam registration is free" }
];

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));

await page.route(/https:\/\/(cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2|unpkg\.com\/npm\/@supabase\/supabase-js@2|unpkg\.com\/@supabase\/supabase-js@2)/, route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}})}})};" })
);
await page.route("**/assets/ils-core.js*", route =>
  route.fulfill({
    status: 200,
    contentType: "application/javascript",
    body: "window.__submittedLeads=[];window.__events=[];window.ILS={ready:()=>({}),submitRequirement:async payload=>{window.__submittedLeads.push(payload);window.__events.push('lead');return {success:true};},judgments:()=>Promise.resolve([]),advocates:()=>Promise.resolve([]),esc:v=>String(v??''),formatDate:()=>'',parseDistrictCourt:()=>({district:'',court:''})};"
  })
);
await page.route("**/assets/ils-payments.js*", route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
);
await page.route("**/assets/ils-tools.js*", route =>
  route.fulfill({
    status: 200,
    contentType: "application/javascript",
    body: "window.__orderCalls=[];window.ILS_TOOLS={createOrder:async(...args)=>{window.__orderCalls.push(args);window.__events.push('order');return {ok:true};}};"
  })
);

try {
  await page.goto(new URL("catalog/full.html", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  const udyamOffer = await page.locator(".ils-offer-card").filter({ hasText: "MSME / Udyam Registration Guidance" }).innerText();
  assert.ok(udyamOffer.includes("₹1,899") && udyamOffer.includes("₹799"), "MSME offer card must show original ₹1,899 and offer ₹799");
  assert.ok((await page.locator(".ils-offer-card").filter({ hasText: "MSME / Udyam Registration Guidance" }).locator("a").getAttribute("href")).includes("udyam-registration.html"), "MSME offer must retain its existing SEO detail page");
  const gstAnnualOffer = await page.locator(".ils-offer-card").filter({ hasText: "1 Year Eligible NIL Returns" }).innerText();
  assert.ok(gstAnnualOffer.includes("₹4,999") && gstAnnualOffer.includes("₹2,599"), "GST annual NIL offer card must show original ₹4,999 and offer ₹2,599");
  assert.ok((await page.locator(".ils-offer-card").filter({ hasText: "1 Year Eligible NIL Returns" }).locator("a").getAttribute("href")).includes("service-packages.html#gst-nil"), "GST annual NIL offer must retain its existing SEO package details route");

  await page.goto(new URL("udyam-registration.html", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  assert.ok((await page.locator("body").innerText()).includes("₹799"), "MSME SEO page must show the revised ILS consultation fee");
  await page.goto(new URL("service-packages.html#gst-nil", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  assert.ok((await page.locator("#gst-nil").innerText()).includes("₹2,599"), "GST package SEO section must show the revised fee");

  for (const pkg of packages) {
    await page.goto(new URL("assistance.html?service=package-enquiry&package=" + pkg.slug, baseUrl).toString(), { waitUntil: "domcontentloaded" });
    assert.equal(await page.locator("#standardFormSection").isVisible(), true, "universal form should render for " + pkg.slug);
    assert.equal(await page.locator("#selectedPackageNotice").isVisible(), true, "selected package scope and disclaimer should render for " + pkg.slug);
    const notice = await page.locator("#selectedPackageNotice").innerText();
    assert.ok(notice.includes("₹" + pkg.amount.toLocaleString("en-IN")), "one-time amount should be displayed for " + pkg.slug);
    assert.ok(notice.includes(pkg.exclusion), "package exclusions should be disclosed for " + pkg.slug);
    assert.ok(notice.includes("court filing") || notice.includes("Government fees") || notice.includes("Non-NIL return") || notice.includes("Government Udyam registration is free"), "scope boundary should be visible for " + pkg.slug);
    if (pkg.slug === "ils_gst_registration_12m_nil") {
      assert.ok(notice.includes("NIL filing is allowed only"), "GST package must disclose NIL eligibility");
      assert.ok(notice.includes("GST authorities"), "GST package must disclose authority-controlled approval");
    }
    if (pkg.slug === "ils_udyam_guidance_499") {
      assert.ok(notice.includes("Government Udyam registration is free"), "Udyam package must disclose free government registration");
      assert.ok(notice.includes("Government Udyam registration is free") && notice.includes("This ₹799 is only for a general ILS information consultation"), "Udyam checkout must state free government registration and consultation-only scope");
    }

    await page.locator("#name").fill("ILS Package QA Customer");
    await page.locator("#mobile").fill("9876543210");
    await page.locator("#state").fill("Uttar Pradesh");
    await page.locator("#city").fill("Bareilly");
    await page.locator("#matter").selectOption("Other");
    await page.locator("#brief").fill("QA request for " + pkg.name);
    await page.locator("#consent").check();

    await page.evaluate(() => {
      window.__submittedLeads = [];
      window.__orderCalls = [];
      window.__events = [];
    });
    await page.locator("#assistForm button[type=submit]").click();
    try {
      await page.waitForFunction(() => window.__orderCalls?.length === 1, null, { timeout: 10000 });
    } catch (error) {
      const diagnostic = await page.evaluate(() => ({
        url: location.href,
        packageNotice: document.getElementById("selectedPackageNotice")?.innerText || "",
        paymentStatus: document.getElementById("marriagePaymentStatus")?.innerText || "",
        leadCount: window.__submittedLeads?.length || 0,
        orderCount: window.__orderCalls?.length || 0,
        events: window.__events || [],
        submitDisabled: document.querySelector("#assistForm button[type=submit]")?.disabled,
        formValidity: document.getElementById("assistForm")?.checkValidity()
      }));
      throw new Error("Package checkout did not reach createOrder for " + pkg.slug + ": " + JSON.stringify(diagnostic) + "; " + error.message + "; pageErrors=" + JSON.stringify(pageErrors));
    }

    const captured = await page.evaluate(() => ({
      lead: window.__submittedLeads[0],
      order: window.__orderCalls[0],
      events: window.__events,
      modalVisible: !document.getElementById("marriagePaymentModal").hidden,
      paymentText: document.getElementById("marriagePaymentStatus")?.textContent || ""
    }));
    assert.ok(captured.lead, "CRM lead should be submitted for " + pkg.slug);
    assert.equal(captured.lead.name, "ILS Package QA Customer");
    assert.equal(captured.lead.mobile, "9876543210");
    assert.ok(captured.lead.brief.includes(pkg.name), "CRM brief should identify package " + pkg.slug);
    assert.equal(captured.order[0], pkg.slug, "order should use the exact package SKU");
    assert.equal(captured.order[1].package_price_inr, pkg.amount, "order details should carry the expected one-time price");
    assert.equal(captured.order[1].monthly_support_separate, true);
    assert.equal(captured.order[1].automatic_debit, false);
    assert.equal(captured.order[4].expectedAmount, pkg.amount, "existing checkout must enforce server-configured price");
    assert.equal(captured.order[4].forceQr, true, "package checkout must use existing UPI QR");
    assert.equal(captured.order[4].autoPay, true, "package form must open the existing payment flow directly");
    assert.equal(captured.order[4].resumeCheckout, true, "checkout intent should support safe resume");
    assert.equal(captured.modalVisible, true, "UPI payment modal should open after form submit");
    assert.ok(captured.paymentText.includes("Opening UPI payment"), "payment instructions should be presented");
    assert.deepEqual(captured.events, ["lead", "order"], "CRM lead must be written before order creation");
    console.log("PASS package checkout handoff: " + pkg.slug + " ₹" + pkg.amount);
  }

  assert.deepEqual(pageErrors, [], "package journeys must not produce JavaScript errors");
  console.log("PASS all nine package forms hand off CRM -> exact-price order -> existing UPI payment UI.");
} finally {
  await browser.close();
}
