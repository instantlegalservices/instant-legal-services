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
  await page.locator("#gdDocType").waitFor({ state: "visible" });

  await page.locator("#gdNo").fill("CN/2026-27/001");
  await page.locator("#gdDate").fill("2026-12-03");
  await page.locator("#gdSupplier").fill("Test Supplier");
  await page.locator("#gdSgstin").fill("27ABCDE1234F1Z5");
  await page.locator("#gdSaddr").fill("Mumbai, Maharashtra");
  await page.locator("#gdRecipient").fill("Test Recipient");
  await page.locator("#gdRgstin").fill("27PQRSX1234A1Z5");
  await page.locator("#gdRaddr").fill("Pune, Maharashtra");
  await page.locator("#gdSignatory").fill("Authorised Signatory");
  await page.locator("#gdPos").fill("Maharashtra");
  await page.locator("#gdDesc").fill("Returned goods");
  await page.locator("#gdHsn").fill("6109");
  await page.locator("#gdQty").fill("1");
  await page.locator("#gdTaxable").fill("1000");
  await page.locator("#gdRate").fill("5");
  await page.locator("#gdSupply").selectOption("intra");

  // Note generation must not proceed without the original invoice reference.
  await page.locator("#gdBuild").click();
  assert.match(await page.locator("#toolWorkspace").innerText(), /original invoice number/i);

  await page.locator("#gdOrig").fill("INV/2026-27/001");
  await page.locator("#gdBuild").click();
  assert.match(await page.locator("#toolWorkspace").innerText(), /original invoice number and date/i);
  await page.locator("#gdOrigDate").fill("2026-11-20");
  await page.locator("#gdBuild").click();
  let output = await page.locator("#gdOut").innerText();
  assert.match(output, /Credit Note draft created/);
  assert.match(output, /Taxable: ₹1,000/);
  assert.match(output, /GST: ₹50/);
  assert.match(output, /Total: ₹1,050/);
  assert.match(output, /Rule 53\(1A\) particulars captured/i);

  // Debit note path: inter-state tax is included in the total and note type is distinct.
  await page.locator("#gdDocType").selectOption("debit");
  await page.locator("#gdNo").fill("DOCUMENT-NUMBER-17");
  await page.locator("#gdBuild").click();
  assert.match(await page.locator("#toolWorkspace").innerText(), /at most 16 characters/i);
  await page.locator("#gdNo").fill("DN/2026-27/001");
  await page.locator("#gdDesc").fill("Additional taxable value");
  await page.locator("#gdTaxable").fill("2000");
  await page.locator("#gdRate").fill("12");
  await page.locator("#gdSupply").selectOption("inter");
  await page.locator("#gdBuild").click();
  output = await page.locator("#gdOut").innerText();
  assert.match(output, /Debit Note draft created/);
  assert.match(output, /Taxable: ₹2,000/);
  assert.match(output, /GST: ₹240/);
  assert.match(output, /Total: ₹2,240/);

  assert.deepEqual(errors, [], "GST credit/debit note generator must not emit JavaScript errors");
  console.log("PASS: credit and debit note drafts have distinct types, enforce Rule 53 fields and 16-character serial limit, and calculate intra/inter-state GST totals.");
} finally {
  await browser.close();
}
