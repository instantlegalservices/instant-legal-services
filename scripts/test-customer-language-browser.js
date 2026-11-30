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
      { value: "hi-IN", heading: "क्लाइंट खाता", lang: "hi-IN", dir: "ltr" },
      { value: "en-IN", heading: "Client Account", lang: "en-IN", dir: "ltr" },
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

    if (errors.length) throw new Error("CUSTOMER_PORTAL_BROWSER_RUNTIME_ERRORS " + JSON.stringify(errors));
    console.log("PASS five-locale customer portal browser E2E completed with no page errors");

    // The homepage owns #language. The shared handler must not bind it or reload the page.
    const homeContext = await browser.newContext();
    await homeContext.addInitScript(() => {
      localStorage.removeItem("ils-language");
      localStorage.removeItem("ils-home-lang");
    });
    const home = await homeContext.newPage();
    const homeErrors = [];
    let mainFrameNavigations = 0;
    home.on("pageerror", error => homeErrors.push(error.message));
    home.on("framenavigated", frame => {
      if (frame === home.mainFrame()) mainFrameNavigations += 1;
    });
    await home.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2", route =>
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
    await home.goto(base + "/", { waitUntil: "domcontentloaded" });
    const homeSelector = home.locator("#language");
    await homeSelector.waitFor({ state: "visible" });
    await home.waitForFunction(() => typeof window.ILSLanguage?.set === "function");
    const homeLocales = [
      { value: "en-IN", kicker: "LEGAL & BUSINESS COMPLIANCE PLATFORM", planTitle: "ILS Business Compliance Plan", processTitle: "ILS Service Process", contact: "Expert consultation", step1: "Requirement", lang: "en-IN", dir: "ltr" },
      { value: "hinglish", kicker: "LEGAL & BUSINESS COMPLIANCE PLATFORM", planTitle: "ILS Business Compliance Plan", processTitle: "ILS Service Process", contact: "Expert consultation", step1: "Requirement", lang: "en-IN", dir: "ltr" },
      { value: "ur-IN", kicker: "LEGAL & BUSINESS COMPLIANCE PLATFORM", planTitle: "آئی ایل ایس کاروباری تعمیل منصوبہ", processTitle: "آئی ایل ایس خدمات کا طریقۂ کار", contact: "ماہرین سے مشاورت", step1: "ضرورت", lang: "ur-IN", dir: "rtl" },
      { value: "bn-IN", kicker: "LEGAL & BUSINESS COMPLIANCE PLATFORM", planTitle: "আইএলএস ব্যবসায়িক কমপ্লায়েন্স পরিকল্পনা", processTitle: "আইএলএস পরিষেবা প্রক্রিয়া", contact: "বিশেষজ্ঞ পরামর্শ", step1: "প্রয়োজন", lang: "bn-IN", dir: "ltr" },
      { value: "hi-IN", kicker: "Legal & Business Compliance Platform", planTitle: "ILS व्यवसाय अनुपालन योजना", processTitle: "ILS सेवा प्रक्रिया", contact: "विशेषज्ञ परामर्श", step1: "आवश्यकता", lang: "hi-IN", dir: "ltr" }
    ];
    for (const locale of homeLocales) {
      const navigationsBefore = mainFrameNavigations;
      await homeSelector.selectOption(locale.value);
      const state = await home.evaluate(() => ({
        homeStored: localStorage.getItem("ils-home-lang"),
        sharedStored: localStorage.getItem("ils-language"),
        htmlLang: document.documentElement.lang,
        dir: document.documentElement.dir,
        kicker: document.querySelector("#heroKicker")?.textContent.trim(),
        planTitle: document.querySelector('[data-home-section="planTitle"]')?.textContent.trim(),
        processTitle: document.querySelector('[data-home-section="processTitle"]')?.textContent.trim(),
        contact: document.querySelector('[data-home-section="contact1"]')?.textContent.trim(),
        step1: document.querySelector('[data-home-section="step1Title"]')?.textContent.trim(),
        selected: document.querySelector("#language")?.value
      }));
      if (state.homeStored !== locale.value || state.sharedStored !== null ||
          state.htmlLang !== locale.lang || state.dir !== locale.dir ||
          state.kicker !== locale.kicker || state.planTitle !== locale.planTitle ||
          state.processTitle !== locale.processTitle || state.contact !== locale.contact ||
          state.step1 !== locale.step1 || state.selected !== locale.value ||
          mainFrameNavigations !== navigationsBefore) {
        throw new Error("HOMEPAGE_LANGUAGE_OWNERSHIP_REGRESSION " + locale.value + " " + JSON.stringify(state));
      }
      console.log("PASS homepage-owned locale " + locale.value + " changes copy without shared-handler reload or duplicate binding");
    }
    if (homeErrors.length) throw new Error("HOMEPAGE_BROWSER_RUNTIME_ERRORS " + JSON.stringify(homeErrors));
    await homeContext.close();
    console.log("PASS homepage selector regression verified across all five locales");
  } finally {
    if (browser) await browser.close();
  }
})().catch(error => {
  console.error("CUSTOMER_LANGUAGE_BROWSER_E2E_FAILURE:", error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
