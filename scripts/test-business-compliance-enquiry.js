import { chromium } from "playwright";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));

await page.route(/https:\/\/(cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2|unpkg\.com\/@supabase\/supabase-js@2)/, route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}})}})};" })
);
await page.route("**/assets/ils-core.js*", route =>
  route.fulfill({
    status: 200,
    contentType: "application/javascript",
    body: "window.__submittedLead=null;window.__conversionEvents=[];window.ILS={judgments:()=>Promise.resolve([]),advocates:()=>Promise.resolve([]),esc:v=>String(v??''),formatDate:()=>'',parseDistrictCourt:()=>({district:'',court:''}),submitRequirement:async payload=>{window.__submittedLead=payload;window.__conversionEvents.push('lead');}};"
  })
);
await page.route("**/assets/ils-payments.js*", route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
);
await page.route("**/assets/ils-tools.js*", route =>
  route.fulfill({
    status: 200,
    contentType: "application/javascript",
    body: "window.__orderCall=null;window.ILS_TOOLS={};"
  })
);

try {
  // First-touch acquisition must survive the homepage -> service page -> enquiry journey.
  await page.goto(baseUrl + "?utm_source=instagram&utm_medium=social&utm_campaign=ils_reels_dec2026&utm_content=profile_link");
  await page.locator('a.popular-card[aria-label="GST and Compliance"]').click();
  await page.waitForURL(/services\/gst-assistance\//);
  await page.locator('a[href*="assistance.html?service=business-compliance"]').first().click();
  await page.waitForURL(/assistance\.html\?service=business-compliance/);
  const firstTouchQuery = new URL(page.url()).searchParams;
  assert.equal(firstTouchQuery.get("utm_source"), "instagram", "first-touch source must survive internal navigation");
  assert.equal(firstTouchQuery.get("utm_medium"), "social", "first-touch medium must survive internal navigation");
  assert.equal(firstTouchQuery.get("utm_campaign"), "ils_reels_dec2026", "first-touch campaign must survive internal navigation");
  const firstTouch = await page.evaluate(() => JSON.parse(sessionStorage.getItem("ils_acq_first_touch_v1") || "{}"));
  assert.equal(firstTouch.landing, "/", "CRM attribution must retain the original landing page");
  assert.equal(firstTouch.referrer, "none", "campaign attribution must not invent an external referrer");

  // Every homepage assistance card must reach a real landing page and then
  // the single universal enquiry form with the correct service route.
  const homepageSource = await (await page.request.get(baseUrl)).text();
  const homepageCards = [...homepageSource.matchAll(/<a class="popular-card[^"]*" href="([^"]+)" aria-label="([^"]+)"/g)]
    .map(match => ({ href: match[1], label: match[2] }));
  const expectedHomepageCards = [
    { label: "Legal Services", href: "services/legal-drafting/" },
    { label: "GST and Compliance", href: "services/gst-assistance/" },
    { label: "Income Tax services", href: "services/income-tax-itr/" },
    { label: "Money Recovery", href: "popular-assistance.html?service=money-recovery" },
    { label: "Traffic Challan", href: "popular-assistance.html?service=traffic-challan" },
    { label: "Matrimonial and Family matters", href: "services/matrimonial-family/" },
    { label: "Court Marriage and Marriage Registration", href: "services/marriage-services/" },
    { label: "Property and Real Estate", href: "services/property-documentation/" },
    { label: "Consumer Matters", href: "services/consumer-banking-disputes/" },
    { label: "Cyber Fraud Assistance", href: "services/cyber-fraud-assistance/" }
  ];
  assert.equal(homepageCards.length, 10, "homepage must expose all nine original assistance cards plus the dedicated Marriage card");
  for (const expected of expectedHomepageCards) {
    assert.ok(homepageCards.some(card => card.label === expected.label && card.href === expected.href),
      "homepage card must retain its expected destination: " + expected.label);
    await page.goto(new URL(expected.href, baseUrl).toString(), { waitUntil: "domcontentloaded" });
    const cta = page.locator('a[href*="assistance.html?service="]').first();
    await cta.waitFor({ state: "visible" });
    const ctaHref = await cta.getAttribute("href");
    await cta.click();
    await page.waitForURL(/assistance\.html\?service=/);
    assert.equal(await page.locator("#assistForm").count(), 1,
      "homepage card journey must reach the universal enquiry form: " + expected.label);
    assert.equal(await page.locator("#standardFormSection").isVisible(), true,
      "universal enquiry form must be visible: " + expected.label);
    const query = new URL(page.url()).searchParams;
    assert.ok(query.get("service"), "service key must be present after CTA: " + expected.label);
    const option = query.get("option");
    if (option) assert.equal(await page.locator("#serviceOption").inputValue(), option,
      "selected service option must be retained: " + expected.label);
    if (expected.label === "GST and Compliance") {
      assert.equal(query.get("service"), "business-compliance",
        "GST and business cards must route through business compliance intake");
    }
  }
  console.log("PASS: all ten homepage assistance cards reach their landing page and universal enquiry form.");

  // The multilingual router retains its generic GST option. The dedicated
  // GST landing page offers four task-specific options; all must route directly
  // to the one universal business form, not to a duplicate enquiry form.
  const routerSource = await (await page.request.get(baseUrl + "/popular-assistance.html")).text();
  const gstLandingSource = await (await page.request.get(baseUrl + "/services/gst-assistance/")).text();
  if ((routerSource.match(/assistance\.html\?service=business-compliance&option=GST%20return%20%2F%20notice%20%2F%20portal%20issue/g) || []).length !== 5) throw new Error("All multilingual GST router CTAs must open the universal form directly.");
  const gstCtas = [...gstLandingSource.matchAll(/href="([^"]*assistance\.html\?service=business-compliance&amp;option=[^"]+)"/g)]
    .map(match => match[1]);
  const requiredGstOptions = [
    "GST%20registration%20%2F%20amendment",
    "GST%20return%20preparation%20%2F%20filing",
    "GST%20notice%20%2F%20reply%20assistance",
    "GST%20reconciliation%20%2F%20portal%20support"
  ];
  for (const option of requiredGstOptions) {
    if (!gstCtas.some(href => href.includes("option=" + option))) throw new Error("Dedicated GST landing page is missing its universal-form route for " + option);
  }
  if (gstCtas.length < requiredGstOptions.length) throw new Error("Dedicated GST landing page must expose all four task-specific universal-form CTAs; additional general quote CTAs are allowed.");

  await page.evaluate(() => sessionStorage.clear());
  await page.goto(new URL("business-compliance.html?utm_source=whatsapp&utm_medium=offline&utm_campaign=bareilly_gst_dec2026&utm_content=qr_poster", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  assert.equal(await page.locator("form").count(), 0, "business page must not contain a duplicate service enquiry form");
  const universalLink = page.locator("#universalBusinessEnquiry");
  assert.equal(await universalLink.getAttribute("href"), "assistance.html?service=business-compliance");
  await universalLink.click();
  await page.waitForURL(/assistance\.html\?service=business-compliance/);
  assert.equal(await page.locator("#assistForm").count(), 1, "the existing universal form must be the only business intake form");
  assert.equal(await page.locator("#businessFields").isVisible(), true, "business-type field must appear for business service");
  const businessTypes = await page.locator("#businessType option").evaluateAll(options =>
    options.map(option => ({ value: option.value, label: option.textContent.trim() }))
      .filter(option => option.value)
  );
  assert.equal(businessTypes.length, 19, "the current business catalogue must expose all 19 selectable business types");
  assert.equal(new Set(businessTypes.map(option => option.value)).size, 19, "business-type values must be unique");
  for (const requiredType of ["Retail shop", "Wholesale / Trading", "Manufacturer", "Restaurant / Food Business", "Other"]) {
    assert.ok(businessTypes.some(option => option.label === requiredType), `business type must include ${requiredType}`);
  }
  const serviceChoices = await page.locator("#serviceOption option").evaluateAll(options =>
    options.map(option => ({ value: option.value, label: option.textContent.trim() }))
      .filter(option => option.value)
  );
  assert.equal(serviceChoices.length, 35, "the current business catalogue must expose all 35 selectable services");
  assert.equal(new Set(serviceChoices.map(option => option.value)).size, 35, "business service values must be unique");
  assert.ok(serviceChoices.some(option => option.value === "Business registration"), "business registration option must remain available");
  assert.equal(await page.locator("#matter").inputValue(), "Commercial / Corporate");

  // Standard business-compliance enquiries use the existing ₹299 UPI checkout.
  // Stub the order boundary and verify that the complete CRM payload is linked to it.
  await page.locator("#name").fill("Test Business Owner");
  await page.locator("#mobile").fill("9876543210");
  await page.locator("#state").fill("Uttar Pradesh");
  await page.locator("#city").fill("Bareilly");
  await page.locator("#businessType").selectOption({ label: "Wholesale / Trading" });
  await page.locator("#serviceOption").selectOption({ label: "Business registration" });
  await page.locator("#brief").fill("Need Udyam and shop registration guidance.");
  await page.locator("#consent").check();
  await page.evaluate(() => { window.__orderCall = null; window.__conversionEvents = []; window.ILS.submitRequirement = async payload => { window.__submittedLead = payload; window.__conversionEvents.push("lead"); }; window.ILS_TOOLS.createOrder = async (...args) => { window.__orderCall = args; window.__conversionEvents.push("order"); }; });
  await page.locator("#assistForm button[type=submit]").click();
  await page.waitForFunction(() => Array.isArray(window.__orderCall) || (document.getElementById("assistStatus")?.textContent || "").startsWith("Unable to submit"), null, { timeout: 10000 }).catch(async () => {
    const diagnostic = await page.evaluate(() => ({
      status: document.getElementById("assistStatus")?.textContent || "",
      lead: window.__submittedLead,
      events: window.__conversionEvents,
      submitType: typeof window.ILS?.submitRequirement,
      orderType: typeof window.ILS_TOOLS?.createOrder
    }));
    throw new Error("Business enquiry did not reach UPI order handoff: " + JSON.stringify(diagnostic));
  });
  if (!Array.isArray(await page.evaluate(() => window.__orderCall))) {
    const diagnostic = await page.evaluate(() => ({
      status: document.getElementById("assistStatus")?.textContent || "",
      lead: window.__submittedLead,
      events: window.__conversionEvents
    }));
    throw new Error("Business enquiry stopped before order handoff: " + JSON.stringify(diagnostic));
  }
  const businessOrder = await page.evaluate(() => window.__orderCall);
  assert.equal(businessOrder[0], "ils-enquiry-fee-199");
  assert.equal(businessOrder[1].name, "Test Business Owner");
  assert.equal(businessOrder[1].mobile, "9876543210");
  assert.equal(businessOrder[1].state, "Uttar Pradesh");
  assert.equal(businessOrder[1].city, "Bareilly");
  assert.ok(businessOrder[1].brief.includes("Wholesale / Trading"));
  assert.ok(businessOrder[1].brief.includes("Business registration"));
  assert.ok(businessOrder[1].brief.includes("ILS_SOURCE: source=whatsapp; medium=offline; campaign=bareilly_gst_dec2026; content=qr_poster"), "CRM brief must retain UTM attribution in the linked order");
  assert.equal(businessOrder[1].initial_enquiry_fee_inr, 299);
  assert.equal(businessOrder[1].intake_fee_type, "initial_enquiry_and_coordination");
  assert.equal(businessOrder[4].forceQr, true, "business enquiry must use UPI QR checkout");
  assert.equal(businessOrder[4].autoPay, true, "business enquiry must hand off to existing payment flow");
  const businessLead = await page.evaluate(() => window.__submittedLead);
  const businessConversionEvents = await page.evaluate(() => window.__conversionEvents);
  assert.equal(businessLead.name, "Test Business Owner");
  assert.equal(businessLead.mobile, "9876543210");
  assert.equal(businessLead.checkout_intent_id, businessOrder[1].checkout_intent_id,
    "pre-auth CRM lead and authenticated order must share one checkout intent");
  assert.deepEqual(businessConversionEvents, ["lead", "order"],
    "CRM lead must be saved before the order/authentication gate");
  assert.equal(await page.locator("#marriagePaymentModal").isVisible(), true, "payment instructions must be shown after enquiry submission");
  // GST enquiries follow the same ₹299 UPI checkout and retain the selected GST service.
  await page.goto(new URL("business-compliance.html?service=gst-returns", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  await page.locator("#universalBusinessEnquiry").click();
  await page.waitForURL(/assistance\.html\?service=business-compliance/);
  assert.equal(await page.locator("#serviceOption").inputValue(), "GST return / notice / portal issue");
  await page.locator("#name").fill("Test GST Business Owner");
  await page.locator("#mobile").fill("9876543210");
  await page.locator("#state").fill("Uttar Pradesh");
  await page.locator("#city").fill("Bareilly");
  await page.locator("#businessType").selectOption({ label: "Wholesale / Trading" });
  await page.locator("#brief").fill("Need monthly GST return assistance.");
  await page.locator("#consent").check();
  await page.evaluate(() => { window.__orderCall = null; window.__conversionEvents = []; window.ILS.submitRequirement = async payload => { window.__submittedLead = payload; window.__conversionEvents.push("lead"); }; window.ILS_TOOLS.createOrder = async (...args) => { window.__orderCall = args; window.__conversionEvents.push("order"); }; });
  await page.locator("#assistForm button[type=submit]").click();
  await page.waitForFunction(() => Array.isArray(window.__orderCall));
  const gstOrder = await page.evaluate(() => window.__orderCall);
  assert.equal(gstOrder[0], "ils-enquiry-fee-199");
  assert.equal(gstOrder[1].service_option, "GST return / notice / portal issue");
  assert.equal(gstOrder[1].initial_enquiry_fee_inr, 299);
  assert.equal(gstOrder[4].forceQr, true, "GST enquiry must use UPI QR checkout");
  assert.equal(gstOrder[4].autoPay, true);
  const gstLead = await page.evaluate(() => window.__submittedLead);
  const gstConversionEvents = await page.evaluate(() => window.__conversionEvents);
  assert.equal(gstLead.name, "Test GST Business Owner");
  assert.equal(gstLead.mobile, "9876543210");
  assert.equal(gstLead.checkout_intent_id, gstOrder[1].checkout_intent_id,
    "GST pre-auth lead and order must share one checkout intent");
  assert.deepEqual(gstConversionEvents, ["lead", "order"],
    "GST CRM lead must be captured before sign-in/payment handoff");
  // Homepage launch offers: verify every CTA preserves its product selection
  // through the universal business form and the existing ₹299 UPI enquiry checkout.
  const homepageOffers = [
    { label: "GST Registration – Launch Offer", code: "gst-registration-launch", price: 999, period: "one_time" },
    { label: "Private Limited Company Registration – Launch Offer", code: "private-limited-launch", price: 3999, period: "one_time" },
    { label: "LLP Registration – Launch Offer", code: "llp-registration-launch", price: 2499, period: "one_time" },
    { label: "GST Return Filing – Launch Offer", code: "gst-return-filing-launch", price: 399, period: "per_return" },
    { label: "Bookkeeping – Launch Offer", code: "bookkeeping-launch", price: 1499, period: "monthly" }
  ];
  for (const offer of homepageOffers) {
    const offerUrl = new URL("assistance.html?service=business-compliance&option=" + encodeURIComponent(offer.label), baseUrl).toString();
    await page.goto(offerUrl, { waitUntil: "domcontentloaded" });
    assert.equal(await page.locator("#routeMode").isVisible(), false, "launch offer must not render the unrelated guided-route ₹19 panel");
    assert.equal(await page.locator("#standardFormSection").isVisible(), true, "launch offer must render the universal service enquiry form");
    assert.equal(await page.locator("#serviceOption").inputValue(), offer.label, "launch offer must be preselected: " + offer.label);
    await page.locator("#name").fill("Test Launch Offer Customer");
    await page.locator("#mobile").fill("9876543210");
    await page.locator("#state").fill("Uttar Pradesh");
    await page.locator("#city").fill("Bareilly");
    await page.locator("#businessType").selectOption({ label: "Retail shop" });
    await page.locator("#brief").fill("Please confirm scope and required documents for " + offer.label + ".");
    await page.locator("#consent").check();
    await page.evaluate(() => {
      window.__orderCall = null;
      window.__submittedLead = null;
      window.ILS.submitRequirement = async payload => { window.__submittedLead = payload; return { success: true }; };
      window.ILS_TOOLS.createOrder = async (...args) => { window.__orderCall = args; };
    });
    await page.locator("#assistForm button[type=submit]").click();
    await page.waitForFunction(() => Array.isArray(window.__orderCall));
    const call = await page.evaluate(() => window.__orderCall);
    const capturedLead = await page.evaluate(() => window.__submittedLead);
    assert.ok(capturedLead, "published GST/business offer must save a CRM lead before checkout");
    assert.equal(capturedLead.checkout_intent_id, call[1].checkout_intent_id,
      "offer CRM lead and order must share the same checkout intent");
    assert.equal(call[0], "ils-enquiry-fee-199", "launch offer must use the configured initial enquiry product");
    assert.equal(call[1].service_option, offer.label, "selected offer must survive into order details");
    assert.equal(call[1].catalogue_offer_code, offer.code, "offer code must survive into order details");
    assert.equal(call[1].catalogue_offer_displayed_price_inr, offer.price, "displayed professional fee must survive into order details");
    assert.equal(call[1].catalogue_offer_period, offer.period, "billing period must survive into order details");
    assert.equal(call[1].catalogue_offer_advance_included_in_total, true, "₹299 must be identified as part of the displayed offer price");
    assert.equal(call[1].catalogue_offer_advance_inr, 299, "the initial advance must be recorded explicitly");
    assert.equal(call[1].catalogue_offer_balance_after_advance_inr, offer.price - 299, "the remaining balance must equal displayed price less ₹299");
    const pricingDisclosure = await page.locator("#feeAdjustmentCopy").textContent();
    assert.ok(pricingDisclosure.includes("₹299") && pricingDisclosure.includes("not an extra fee"), "selected offer must state that the ₹299 advance is not an extra fee");
    assert.ok(pricingDisclosure.includes("included in the first month") || pricingDisclosure.includes("included in this price"), "selected offer must state that the advance is included in the displayed price");
    assert.ok(pricingDisclosure.includes("₹" + (offer.price - 299).toLocaleString("en-IN")), "selected offer must display the exact balance after advance");
    assert.equal(call[1].intake_source, "ils-universal-service-form");
    assert.equal(call[4].forceQr, true, "launch offer must retain UPI QR checkout");
    assert.equal(call[4].autoPay, true, "launch offer must hand off to the existing payment flow");
    const checkoutTitle = await page.locator("#marriagePaymentTitle").textContent();
    const checkoutCopy = await page.locator("#marriagePaymentModal p").textContent();
    assert.ok(checkoutTitle.includes("₹299 offer advance payment"), "launch offer checkout must identify the ₹299 included advance");
    assert.ok(checkoutCopy.includes("Pay now: ₹299 advance") && checkoutCopy.includes("Remaining balance after this credit: ₹" + (offer.price - 299).toLocaleString("en-IN")), "launch offer checkout must show the correct included advance and remaining balance");
    assert.ok(!checkoutCopy.includes("₹19"), "launch offer checkout must not display the unrelated ₹19 guided-route price");
  }
  console.log("PASS: all five homepage launch offers preserve selection, displayed fee and billing period through the ₹299 UPI enquiry handoff.");

  assert.deepEqual(pageErrors, [], "page should not produce JavaScript errors");
  console.log("PASS: one universal business form; business and GST enquiries preserve CRM payload and existing ₹299 UPI order wiring.");
} finally {
  await browser.close();
}
