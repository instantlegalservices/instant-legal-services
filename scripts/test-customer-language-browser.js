"use strict";
const { chromium } = require("playwright");

(async () => {
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2", route =>
      route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: `window.supabase = { createClient: () => ({
          auth: { getSession: async () => ({ data: { session: null }, error: null }) },
          from: () => ({ select() { return this; }, eq() { return this; }, order() { return this; }, limit() { return Promise.resolve({ data: [], error: null }); } }),
          rpc: async () => ({ data: null, error: null })
        }) };`
      })
    );

    const base = process.env.BASE_URL || "http://127.0.0.1:4173";
    await page.goto(base + "/customer-portal.html", { waitUntil: "networkidle" });
    const selector = page.locator("#clientLanguage");
    if (await selector.count() !== 1) throw new Error("CUSTOMER_LANGUAGE_SELECTOR_MISSING");
    const locales = [
      { value: "en-IN", heading: "Client Account", lang: "en-IN", dir: "ltr" },
      { value: "hi-IN", heading: "क्लाइंट अकाउंट", lang: "hi-IN", dir: "ltr" },
      { value: "hinglish", heading: "Client Account", lang: "en-IN", dir: "ltr" },
      { value: "ur-IN", heading: "کلائنٹ اکاؤنٹ", lang: "ur-IN", dir: "rtl" },
      { value: "bn-IN", heading: "ক্লায়েন্ট অ্যাকাউন্ট", lang: "bn-IN", dir: "ltr" }
    ];

    for (const locale of locales) {
      await Promise.all([
        page.waitForNavigation({ waitUntil: "domcontentloaded" }),
        selector.selectOption(locale.value)
      ]);
      await page.waitForFunction(
        value => localStorage.getItem("ils-language") === value,
        locale.value,
        { timeout: 5000 }
      );
      const state = await page.evaluate(() => ({
        stored: localStorage.getItem("ils-language"),
        htmlLang: document.documentElement.lang,
        dir: document.documentElement.dir,
        heading: document.querySelector("h1")?.textContent.trim(),
        selected: document.querySelector("#clientLanguage")?.value
      }));
      if (state.stored !== locale.value || state.htmlLang !== locale.lang ||
          state.dir !== locale.dir || state.heading !== locale.heading ||
          state.selected !== locale.value) {
        throw new Error("LOCALE_SWITCH_OR_RELOAD_FAILED " + locale.value + " " + JSON.stringify(state));
      }
      console.log("PASS customer portal locale " + locale.value + " persists after reload and renders expected direction and heading");
    }

    if (errors.length) throw new Error("BROWSER_RUNTIME_ERRORS " + JSON.stringify(errors));
    console.log("PASS five-locale customer portal browser E2E completed with no page errors");
  } finally {
    if (browser) await browser.close();
  }
})().catch(error => {
  console.error("CUSTOMER_LANGUAGE_BROWSER_E2E_FAILURE:", error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
