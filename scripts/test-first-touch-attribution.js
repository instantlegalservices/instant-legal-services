import { chromium } from "playwright";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
try {
  await page.goto(baseUrl);
  await page.locator('a[href="#start"]').evaluate(anchor => anchor.click());
  await page.waitForURL(/#start$/);
  assert.equal(new URL(page.url()).search, "", "same-page anchor links must not trigger attribution query reloads");
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(baseUrl + "?utm_source=instagram&utm_medium=social&utm_campaign=ils_reels_dec2026&utm_content=profile_link");
  await page.locator('a.popular-card[aria-label="GST and Compliance"]').click();
  await page.waitForURL(/services\/gst-assistance\//);
  await page.locator('a[href*="assistance.html?service=business-compliance"]').first().click();
  await page.waitForURL(/assistance\.html\?service=business-compliance/);
  const query = new URL(page.url()).searchParams;
  assert.equal(query.get("utm_source"), "instagram");
  assert.equal(query.get("utm_medium"), "social");
  assert.equal(query.get("utm_campaign"), "ils_reels_dec2026");
  const touch = await page.evaluate(() => JSON.parse(sessionStorage.getItem("ils_acq_first_touch_v1") || "{}"));
  assert.equal(touch.landing, "/");
  assert.equal(touch.referrer, "none");
  console.log("PASS: first-touch attribution survives the public-to-enquiry journey.");
} finally {
  await browser.close();
}
