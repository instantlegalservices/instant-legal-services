import { chromium } from "playwright";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));

try {
  await page.goto(new URL("tools.html?tool=gst-credit-debit-note-generator", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  await page.locator("#gdBuild").waitFor({ state: "visible" });

  await page.locator("#gdNo").fill("CN/2026-27/001");
  await page.locator("#gdDate").fill("2026-12-03");
  await page.locator("#gdSupplier").fill("Test Supplier");
  await page.locator("#gdRecipient").fill("Test Recipient");
  await page.locator("#gdOrig").fill("INV/2026-27/001");
  await page.locator("#gdPos").fill("Maharashtra");
  await page.locator("#gdDesc").fill("Returned goods");
  await page.locator("#gdHsn").fill("6109");
  await page.locator("#gdQty").fill("1");
  await page.locator("#gdTaxable").fill("1000");
  await page.locator("#gdRate").fill("5");
  await page.locator("#gdSupply").selectOption("intra");
  await page.locator("#gdBuild").click();

  const output = await page.locator("#gdOut").innerText();
  assert.match(output, /Credit Note draft created/);
  assert.match(output, /Taxable: ₹1,000/);
  assert.match(output, /GST: ₹50/);
  assert.match(output, /Total: ₹1,050/);
  assert.match(output, /original invoice reference is required/i);
  assert.match(await page.locator("#toolWorkspace").innerText(), /GST document draft created/i);
  assert.deepEqual(errors, [], "GST credit note generator must not emit JavaScript errors");

  console.log("PASS: credit note draft calculates GST and displays the original-invoice-reference legal caution.");
} finally {
  await browser.close();
}
