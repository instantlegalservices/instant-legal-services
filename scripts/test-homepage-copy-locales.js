"use strict";
const { chromium } = require("playwright");

const locales = [
  { value: "hi-IN", lang: "hi-IN", dir: "ltr", brand: "Panel of professionals | handling matters pan India", title: "अपनी कानूनी या अनुपालन आवश्यकता बताएं", small: "AI आधारित मार्गदर्शन, सही सेवा सुझाव और त्वरित समाधान", kicker: "Legal & Business Compliance Platform" },
  { value: "en-IN", lang: "en-IN", dir: "ltr", brand: "Panel of professionals | handling matters pan India", title: "🎙️ Tell us what you need", small: "Type or use your voice • simple language", kicker: "LEGAL & BUSINESS COMPLIANCE PLATFORM" },
  { value: "hinglish", lang: "en-IN", dir: "ltr", brand: "Panel of professionals | handling matters pan India", title: "🎙️ Apni need batao", small: "Type karo ya voice use karo • simple language", kicker: "LEGAL & BUSINESS COMPLIANCE PLATFORM" },
  { value: "ur-IN", lang: "ur-IN", dir: "rtl", brand: "Panel of professionals | handling matters pan India", title: "🎙️ اپنی ضرورت بتائیں", small: "لکھیں یا آواز استعمال کریں • آسان زبان", kicker: "قانونی اور کاروباری تعمیل کا پلیٹ فارم" },
  { value: "bn-IN", lang: "bn-IN", dir: "ltr", brand: "Panel of professionals | handling matters pan India", title: "🎙️ আপনার প্রয়োজন বলুন", small: "লিখুন বা কণ্ঠ ব্যবহার করুন • সহজ ভাষা", kicker: "আইনি ও ব্যবসায়িক কমপ্লায়েন্স প্ল্যাটফর্ম" }
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    await context.addInitScript(() => {
      localStorage.removeItem("ils-home-lang");
      localStorage.removeItem("ils-language");
    });
    const page = await context.newPage();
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
    const base = process.env.BASE_URL || "http://127.0.0.1:4173/";
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof window.ILSLanguage?.set === "function");
    const selector = page.locator("#language");
    for (const locale of locales) {
      await selector.selectOption(locale.value);
      await page.waitForFunction(value => localStorage.getItem("ils-home-lang") === value, locale.value);
      const state = await page.evaluate(() => ({
        stored: localStorage.getItem("ils-home-lang"),
        sharedStored: localStorage.getItem("ils-language"),
        lang: document.documentElement.lang,
        dir: document.documentElement.dir,
        brand: document.querySelector("#brandTag")?.textContent.trim(),
        title: document.querySelector(".intake-head b")?.textContent.trim(),
        small: document.querySelector(".intake-head small")?.textContent.trim(),
        kicker: document.querySelector("#heroKicker")?.textContent.trim(),
        selected: document.querySelector("#language")?.value
      }));
      const expected = {
        stored: locale.value, sharedStored: null, lang: locale.lang, dir: locale.dir,
        brand: locale.brand, title: locale.title, small: locale.small,
        kicker: locale.kicker, selected: locale.value
      };
      if (JSON.stringify(state) !== JSON.stringify(expected)) {
        throw new Error("HOMEPAGE_COPY_LOCALE_MISMATCH " + locale.value + " actual=" + JSON.stringify(state) + " expected=" + JSON.stringify(expected));
      }
      console.log("PASS homepage brand tagline, intake copy and kicker: " + locale.value);
    }
    if (errors.length) throw new Error("HOMEPAGE_COPY_RUNTIME_ERRORS " + JSON.stringify(errors));
    console.log("PASS all five homepage copy locales");
    await context.close();
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error("HOMEPAGE_COPY_LOCALE_E2E_FAILURE:", error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
