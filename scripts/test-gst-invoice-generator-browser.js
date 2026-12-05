import { chromium } from "playwright";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));

await page.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2", route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
);
await page.route("https://cdnjs.cloudflare.com/**", route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
);
await page.route("https://cdn.jsdelivr.net/**", route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
);

try {
  await page.goto(new URL("tools.html?tool=gst-invoice-generator", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  await page.locator("#gdBuild").waitFor({ state: "visible" });

  await page.locator("#gdNo").fill("INV/2026-27/001");
  await page.locator("#gdDate").fill("2026-12-03");
  await page.locator("#gdSupplier").fill("Test Supplier");
  await page.locator("#gdSgstin").fill("27ABCDE1234F1Z5");
  await page.locator("#gdSaddr").fill("Mumbai, Maharashtra");
  await page.locator("#gdRecipient").fill("Test Recipient");
  await page.locator("#gdRgstin").fill("27PQRSX1234A1Z5");
  await page.locator("#gdRaddr").fill("Pune, Maharashtra");
  await page.locator("#gdSignatory").fill("Authorised Signatory");
  await page.locator("#gdRgstin").fill("27PQRSX1234A1Z5");
  await page.locator("#gdPos").fill("Maharashtra");
  await page.locator("#gdDesc").fill("Professional services");
  await page.locator("#gdHsn").fill("9983");
  await page.locator("#gdQty").fill("1");
  await page.locator("#gdTaxable").fill("10000");
  await page.locator("#gdRate").fill("18");
  await page.locator("#gdSupply").selectOption("intra");
  await page.locator("#gdBuild").click();

  const output = await page.locator("#gdOut").innerText();
  assert.match(output, /Tax Invoice draft created/);
  assert.match(output, /Taxable: ₹10,000/);
  assert.match(output, /GST: ₹1,800/);
  assert.match(output, /Total: ₹11,800/);
  assert.match(output, /CBIC Rule 46/i);
  assert.match(await page.locator("#toolWorkspace").innerText(), /Tax Invoice draft created/i);
  assert.deepEqual(errors, [], "GST invoice generator must not emit JavaScript errors");

  console.log("PASS: GST invoice generator creates an intra-state draft with expected 18% GST arithmetic and Rule 46 caution.");
} finally {
  await browser.close();
}
