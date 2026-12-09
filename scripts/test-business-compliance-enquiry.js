import { chromium } from "playwright";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));

await page.route("https://unpkg.com/@supabase/supabase-js@2", route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "window.supabase={};" })
);
await page.route("**/assets/ils-core.js*", route =>
  route.fulfill({
    status: 200,
    contentType: "application/javascript",
    body: "window.__submittedLead=null;window.ILS={};"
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
  // Every homepage assistance card must reach a real landing page and then
  // the single universal enquiry form with the correct service route.
  const homepageSource = await (await page.request.get(baseUrl)).text();
  const homepageAnchorTags = homepageSource.split(/<a\\b/i).slice(1)
    .map(part => part.slice(0, part.indexOf(">") + 1));
  const homepageCards = homepageAnchorTags
    .filter(tag => /popular-card/i.test(tag))
    .map(tag => ({
      href: (tag.match(/href=["']([^"']+)["']/i) || [])[1] || "",
      label: (tag.match(/aria-label=["']([^"']+)["']/i) || [])[1] || ""
    }));
  const expectedHomepageCards = [
    { label: "Legal Services", href: "services/legal-drafting/" },
    { label: "GST and Compliance", href: "services/gst-assistance/" },
    { label: "Income Tax services", href: "services/income-tax-itr/" },
    { label: "Money Recovery", href: "popular-assistance.html?service=money-recovery" },
    { label: "Traffic Challan", href: "popular-assistance.html?service=traffic-challan" },
    { label: "Matrimonial and Family matters", href: "services/matrimonial-family/" },
    { label: "Property and Real Estate", href: "services/property-documentation/" },
    { label: "Consumer Matters", href: "services/consumer-banking-disputes/" },
    { label: "Cyber Fraud Assistance", href: "services/cyber-fraud-assistance/" }
  ];
  assert.ok(homepageCards.length >= expectedHomepageCards.length, "homepage must expose all nine required assistance cards");
  for (const expected of expectedHomepageCards) {
    const expectedDestination = new URL(expected.href, baseUrl);
    const hasExpectedCard = homepageAnchorTags.some(tag => {
      if (!/popular-card/i.test(tag)) return false;
      const href = (tag.match(/href=["']([^"']+)["']/i) || [])[1];
      if (!href) return false;
      const actualDestination = new URL(href, baseUrl);
      return actualDestination.pathname === expectedDestination.pathname &&
        actualDestination.search === expectedDestination.search;
    });
    assert.ok(hasExpectedCard,
      "homepage card must retain its expected destination: " + expected.label +
      "; observed: " + JSON.stringify(homepageCards.filter(card => card.label === expected.label)));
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
  console.log("PASS: all nine homepage assistance cards reach their landing page and universal enquiry form.");

  // Both the multilingual service router and the dedicated GST page must
  // point straight to the single universal form with the GST option preselected.
  const routerSource = await (await page.request.get(baseUrl + "/popular-assistance.html")).text();
  const gstLandingSource = await (await page.request.get(baseUrl + "/services/gst-assistance/")).text();
  if ((routerSource.match(/assistance\.html\?service=business-compliance&option=GST%20return%20%2F%20notice%20%2F%20portal%20issue/g) || []).length !== 5) throw new Error("All multilingual GST router CTAs must open the universal form directly.");
  if (!gstLandingSource.includes("/assistance.html?service=business-compliance&amp;option=GST%20return%20%2F%20notice%20%2F%20portal%20issue")) throw new Error("Dedicated GST landing page must open the universal form directly.");

  await page.goto(new URL("business-compliance.html", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  assert.equal(await page.locator("form").count(), 0, "business page must not contain a duplicate service enquiry form");
  const universalLink = page.locator("#universalBusinessEnquiry");
  assert.equal(await universalLink.getAttribute("href"), "assistance.html?service=business-compliance");
  await universalLink.evaluate(a => { a.href += "&utm_source=whatsapp&utm_medium=offline&utm_campaign=bareilly_gst_dec2026&utm_content=qr_poster"; });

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
  assert.equal(serviceChoices.length, 24, "the current business catalogue must expose all 24 selectable services");
  assert.equal(new Set(serviceChoices.map(option => option.value)).size, 24, "business service values must be unique");
  assert.ok(serviceChoices.some(option => option.value === "Business registration"), "business registration option must remain available");
  assert.equal(await page.locator("#matter").inputValue(), "Commercial / Corporate");

  // Standard business service enquiries must create a free CRM requirement, not force a ₹299 payment.
  // Stub only the requirement boundary and verify the service details are retained.
  await page.locator("#name").fill("Test Business Owner");
  await page.locator("#mobile").fill("9876543210");
  await page.locator("#state").fill("Uttar Pradesh");
  await page.locator("#city").fill("Bareilly");
  await page.locator("#businessType").selectOption({ label: "Wholesale / Trading" });
  await page.locator("#serviceOption").selectOption({ label: "Business registration" });
  await page.locator("#brief").fill("Need Udyam and shop registration guidance.");
  await page.locator("#consent").check();
  await page.evaluate(() => {
    window.__requirementCall = null;
    window.ILS = window.ILS || {};
    window.ILS.submitRequirement = async payload => { window.__requirementCall = payload; };
    window.__orderCall = null;
    window.ILS_TOOLS = { createOrder: async (...args) => { window.__orderCall = args; } };
  });
  await page.locator("#assistForm button[type=submit]").click();
  await page.waitForFunction(() => window.__requirementCall !== null);
  const requirement = await page.evaluate(() => window.__requirementCall);
  assert.equal(requirement.name, "Test Business Owner");
  assert.equal(requirement.mobile, "9876543210");
  assert.equal(requirement.state, "Uttar Pradesh");
  assert.equal(requirement.city, "Bareilly");
  assert.ok(requirement.brief.includes("Wholesale / Trading"));
  assert.ok(requirement.brief.includes("Business registration"));
  assert.ok(requirement.brief.includes("ILS_SOURCE: source=whatsapp; medium=offline; campaign=bareilly_gst_dec2026; content=qr_poster"), "CRM brief must retain the UTM source, medium, campaign and content for acquisition attribution");
  assert.equal(await page.evaluate(() => window.__orderCall), null, "standard business enquiry must not create a ₹299 order");
  assert.ok((await page.locator("#assistStatus").innerText()).includes("No payment is required"), "free enquiry confirmation must be explicit");

  // Legacy GST route now remains a free standard enquiry; only explicit launch offers are paid.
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
  await page.evaluate(() => {
    window.__requirementCall = null;
    window.ILS.submitRequirement = async payload => { window.__requirementCall = payload; };
    window.__orderCall = null;
  });
  await page.locator("#assistForm button[type=submit]").click();
  await page.waitForFunction(() => window.__requirementCall !== null);
  const gstLead = await page.evaluate(() => window.__requirementCall);
  assert.ok(gstLead.brief.includes("GST return / notice / portal issue"));
  assert.equal(await page.evaluate(() => window.__orderCall), null, "standard GST enquiry must remain free");
  assert.ok((await page.locator("#assistStatus").innerText()).includes("No payment is required"));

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
      window.ILS_TOOLS.createOrder = async (...args) => { window.__orderCall = args; };
    });
    await page.locator("#assistForm button[type=submit]").click();
    await page.waitForFunction(() => Array.isArray(window.__orderCall));
    const call = await page.evaluate(() => window.__orderCall);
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
  }
  console.log("PASS: all five homepage launch offers preserve selection, displayed fee and billing period through the ₹299 UPI enquiry handoff.");

  assert.deepEqual(pageErrors, [], "page should not produce JavaScript errors");
  console.log("PASS: one universal business form; business and GST enquiries preserve CRM payload and existing ₹299 UPI order wiring.");
} finally {
  await browser.close();
}
