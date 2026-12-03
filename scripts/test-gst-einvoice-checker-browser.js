import { chromium } from "playwright";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));

try {
  await page.goto(new URL("tools.html?tool=einvoice-checker", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  await page.locator("#eiCheck").waitFor({ state: "visible" });
  await page.locator("#eiCheck").click();
  assert.match(await page.locator("#toolWorkspace").innerText(), /Enter document date/i);

  await page.locator("#eiAato").selectOption("10cr");
  await page.locator("#eiType").selectOption("Credit Note");
  await page.locator("#eiDate").fill("2026-12-03");
  await page.locator("#eiIrn").selectOption("no");
  await page.locator("#eiCheck").click();

  const output = await page.locator("#eiOut").innerText();
  assert.match(output, /30-day planning deadline: 2027-01-02/);
  assert.match(output, /AATO ₹10 Cr\+ taxpayers/i);
  assert.match(output, /Verify current portal rules/i);

  await page.locator("#eiAato").selectOption("unknown");
  await page.locator("#eiCheck").click();
  const unknown = await page.locator("#eiOut").innerText();
  assert.match(unknown, /AATO applicability is unknown/i);
  assert.match(unknown, /Do not treat this reference date as a statutory deadline/i);
  assert.deepEqual(errors, [], "E-invoice checker must not emit JavaScript errors");

  console.log("PASS: e-invoice checker validates missing dates, computes 30 calendar days for ₹10 Cr+ category, and avoids treating unknown applicability as a statutory deadline.");
} finally {
  await browser.close();
}
