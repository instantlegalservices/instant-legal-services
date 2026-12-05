import { chromium } from "playwright";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));

// Keep the browser test isolated from auth, payment, analytics and third-party APIs.
// The real ILS tool code, catalogue, tool UI and calculation handlers are loaded.
await page.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2", route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
);
await page.route("https://cdnjs.cloudflare.com/**", route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
);
await page.route("https://cdn.jsdelivr.net/**", route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
);

async function openTool(slug, expectedControl) {
  await page.goto(new URL(`tools.html?tool=${slug}`, baseUrl).toString(), { waitUntil: "domcontentloaded" });
  await page.locator(expectedControl).waitFor({ state: "visible" });
}

try {
  // GST Calculator: exclusive amount ₹10,000 at 18%, intra-state.
  await openTool("gst-calculator", "#gstCalc");

  // Blank fields must not be silently coerced to zero.
  await page.locator("#gstCalc").click();
  await page.locator("#gstResult").waitFor({ state: "hidden" });
  // The calculator accepts only a bounded user-supplied percentage.
  await page.locator("#gstAmount").fill("10000");
  await page.locator("#gstRate").fill("101");
  await page.locator("#gstCalc").click();
  await page.locator("#gstResult").waitFor({ state: "hidden" });

  await page.locator("#gstMode").selectOption("exclusive");
  await page.locator("#gstAmount").fill("10000");
  await page.locator("#gstRate").fill("18");
  await page.locator("#gstType").selectOption("cgstsgst");
  await page.locator("#gstCalc").click();
  const gst = await page.locator("#gstResult").innerText();
  assert.match(gst, /Taxable value: ₹10,000/);
  assert.match(gst, /GST: ₹1,800/);
  assert.match(gst, /CGST: ₹900/);
  assert.match(gst, /SGST: ₹900/);
  assert.match(gst, /Invoice total: ₹11,800/);

  // Odd-paise GST split must reconcile exactly to the rounded tax amount.
  await page.locator("#gstAmount").fill("0.01");
  await page.locator("#gstRate").fill("50");
  await page.locator("#gstCalc").click();
  const oddPaise = await page.locator("#gstResult").innerText();
  assert.match(oddPaise, /GST: ₹0\.01/);
  assert.match(oddPaise, /CGST: ₹0\.00 · SGST: ₹0\.01/);
  assert.match(oddPaise, /Invoice total: ₹0\.02/);

  // Shared inclusive/exclusive handler rejects blank and out-of-range inputs.
  await openTool("gst-inclusive-exclusive-calculator", "#gcCalc");
  await page.locator("#gcCalc").click();
  await page.locator("#gcResult").waitFor({ state: "hidden" });
  await page.locator("#gcAmount").fill("10000");
  await page.locator("#gcRate").fill("101");
  await page.locator("#gcCalc").click();
  await page.locator("#gcResult").waitFor({ state: "hidden" });

  // Shared handler's intra-state odd-paise split must reconcile.
  await page.locator("#gcAmount").fill("0.01");
  await page.locator("#gcRate").fill("50");
  await page.locator("#gcMode").selectOption("exclusive");
  await page.locator("#gcSupply").selectOption("intra");
  await page.locator("#gcCalc").click();
  const sharedOddPaise = await page.locator("#gcResult").innerText();
  assert.match(sharedOddPaise, /GST: ₹0\.01/);
  assert.match(sharedOddPaise, /CGST: ₹0\.00 • SGST\/UTGST: ₹0\.01/);
  assert.match(sharedOddPaise, /Total: ₹0\.02/);

  // Inclusive/exclusive shared handler: ₹11,800 inclusive at 18%, inter-state.
  await page.locator("#gcAmount").fill("11800");
  await page.locator("#gcRate").fill("18");
  await page.locator("#gcMode").selectOption("inclusive");
  await page.locator("#gcSupply").selectOption("inter");
  await page.locator("#gcCalc").click();
  const inclusive = await page.locator("#gcResult").innerText();
  assert.match(inclusive, /Taxable value: ₹10,000/);
  assert.match(inclusive, /GST: ₹1,800/);
  assert.match(inclusive, /Total: ₹11,800/);
  assert.match(inclusive, /IGST: ₹1,800/);

  // Interest calculator: ₹10,000 × 18% × 30 / 36500 = ₹147.95 (2 dp display).
  await openTool("gst-interest-calculator", "#giCalc");
  await page.locator("#giTax").fill("10000");
  await page.locator("#giRate").fill("18");
  await page.locator("#giDays").fill("30");
  await page.locator("#giCalc").click();
  const interest = await page.locator("#giResult").innerText();
  assert.match(interest, /Indicative interest: ₹147\.95/);

  assert.deepEqual(errors, [], "GST calculator pages must not emit JavaScript errors");
  console.log("PASS: real GST calculator handlers render expected exclusive, inclusive, IGST and simple-interest results in a mobile browser.");
} finally {
  await browser.close();
}
