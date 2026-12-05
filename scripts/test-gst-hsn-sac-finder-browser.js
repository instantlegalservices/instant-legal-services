import { chromium } from "playwright";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));

try {
  await page.goto(new URL("tools.html?tool=gst-hsn-sac-finder", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  await page.locator("#gfQuery").waitFor({ state: "visible" });

  await page.locator("#gfMode").selectOption("code");
  await page.locator("#gfSupply").selectOption("goods");
  await page.locator("#gfQuery").fill("12");
  await page.locator("#gfOfficial").click();
  assert.match(await page.locator("#toolWorkspace").innerText(), /at least 3 and at most 40 characters/i);

  await page.locator("#gfQuery").fill("123456");
  const popupPromise = page.waitForEvent("popup");
  await page.locator("#gfOfficial").click();
  const popup = await popupPromise;
  assert.equal(new URL(popup.url()).origin, "https://services.gst.gov.in");
  assert.equal(new URL(popup.url()).pathname, "/services/searchhsnsac");
  assert.match(await page.locator("#gfOut").innerText(), /123456/);
  assert.match(await page.locator("#gfOut").innerText(), /Goods \/ HSN/);
  await popup.close();

  await page.locator("#gfMode").selectOption("description");
  await page.locator("#gfSupply").selectOption("services");
  await page.locator("#gfQuery").fill("legal services");
  const servicePopupPromise = page.waitForEvent("popup");
  await page.locator("#gfOfficial").click();
  const servicePopup = await servicePopupPromise;
  assert.equal(new URL(servicePopup.url()).pathname, "/services/searchhsnsac");
  assert.match(await page.locator("#gfOut").innerText(), /Services \/ SAC/);
  await servicePopup.close();

  assert.deepEqual(errors, [], "HSN/SAC finder must not emit JavaScript errors");
  console.log("PASS: HSN/SAC finder validates short codes and routes goods/services searches to the official GSTN facility without fabricating a classification or rate.");
} finally {
  await browser.close();
}
