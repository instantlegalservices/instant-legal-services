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
      { value: "hi-IN", brandTag: "अधिवक्ताओं का पैनल | पूरे भारत में मामलों का संचालन", intakeTitle: "अपनी कानूनी या अनुपालन आवश्यकता बताएं", intakeSmall: "AI आधारित मार्गदर्शन, सही सेवा सुझाव और त्वरित समाधान", heading: "क्लाइंट खाता", lang: "hi-IN", dir: "ltr", kicker: "कानूनी एवं व्यावसायिक अनुपालन मंच",},
      { value: "en-IN", brandTag: "Panel of advocates | handling matters pan India", intakeTitle: "Tell us your legal or compliance need", intakeSmall: "AI-powered guidance, relevant service suggestions and quick solutions", heading: "Client Account", lang: "en-IN", dir: "ltr", kicker: "Legal & Business Compliance Platform",},
      { value: "hinglish", brandTag: "Advocates ka panel | poore Bharat mein matters handle karte hain", intakeTitle: "Apni legal ya compliance need bataiye", intakeSmall: "AI guidance, sahi service suggestions aur quick solutions", heading: "Client Account", lang: "en-IN", dir: "ltr", kicker: "Legal aur Business Compliance Platform",},
      { value: "ur-IN", brandTag: "وکلاء کا پینل | پورے بھارت میں مقدمات کی پیروی", intakeTitle: "اپنی قانونی یا ضابطہ جاتی ضرورت بتائیں", intakeSmall: "AI پر مبنی رہنمائی، مناسب خدمات کی تجاویز اور فوری حل", heading: "کلائنٹ اکاؤنٹ", lang: "ur-IN", dir: "rtl", kicker: "قانونی اور کاروباری تعمیل کا پلیٹ فارم",},
      { value: "bn-IN", brandTag: "আইনজীবীদের প্যানেল | সারা ভারতে মামলা পরিচালনা", intakeTitle: "আপনার আইনি বা কমপ্লায়েন্সের প্রয়োজন জানান", intakeSmall: "AI-ভিত্তিক নির্দেশনা, উপযুক্ত পরিষেবার পরামর্শ এবং দ্রুত সমাধান", heading: "ক্লায়েন্ট অ্যাকাউন্ট", lang: "bn-IN", dir: "ltr", kicker: "আইনি ও ব্যবসায়িক কমপ্লায়েন্স প্ল্যাটফর্ম",}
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
      { value: "en-IN", heroTitle: "Legal, Tax & Business Compliance: Your Trusted Partner", heroLead: "Advice • Documents • Registration • Compliance • Dispute Resolution", kicker: "Legal & Business Compliance Platform", planTitle: "ILS Business Compliance Plan", processTitle: "ILS Service Process", contact: "Expert consultation", step1: "Requirement", clientTitle: "Client", clientLogin: "Log in", professionalTitle: "Professional", professionalJoin: "Join / Register", artCaption: "Justice • Trust • Resolution", lang: "en-IN", dir: "ltr" },
      { value: "hinglish", heroTitle: "Legal, Tax aur Business Compliance: Aapka Vishwasniya Saathi", heroLead: "Salah • Documents • Registration • Compliance • Dispute Resolution", kicker: "Legal aur Business Compliance Platform", planTitle: "ILS Business Compliance Plan", processTitle: "ILS Service Process", contact: "Expert consultation", step1: "Requirement", clientTitle: "Client", clientLogin: "Login karein", professionalTitle: "Professional", professionalJoin: "Join / Register karein", artCaption: "Justice • Trust • Resolution", lang: "en-IN", dir: "ltr" },
      { value: "ur-IN", heroTitle: "قانونی، ٹیکس اور کاروباری تعمیل: آپ کا قابلِ اعتماد ساتھی", heroLead: "مشورہ • دستاویزات • رجسٹریشن • تعمیل • تنازعات کا حل", kicker: "قانونی اور کاروباری تعمیل کا پلیٹ فارم", planTitle: "آئی ایل ایس کاروباری تعمیل منصوبہ", processTitle: "آئی ایل ایس خدمات کا طریقۂ کار", contact: "ماہرین سے مشاورت", step1: "ضرورت", clientTitle: "کلائنٹ", clientLogin: "لاگ اِن کریں", professionalTitle: "پیشہ ور", professionalJoin: "شامل ہوں / رجسٹر کریں", artCaption: "انصاف • اعتماد • حل", lang: "ur-IN", dir: "rtl" },
      { value: "bn-IN", heroTitle: "আইন, কর ও ব্যবসায়িক কমপ্লায়েন্স: আপনার বিশ্বস্ত সঙ্গী", heroLead: "পরামর্শ • নথিপত্র • নিবন্ধন • কমপ্লায়েন্স • বিরোধ নিষ্পত্তি", kicker: "আইনি ও ব্যবসায়িক কমপ্লায়েন্স প্ল্যাটফর্ম", planTitle: "আইএলএস ব্যবসায়িক কমপ্লায়েন্স পরিকল্পনা", processTitle: "আইএলএস পরিষেবা প্রক্রিয়া", contact: "বিশেষজ্ঞ পরামর্শ", step1: "প্রয়োজন", clientTitle: "গ্রাহক", clientLogin: "লগ ইন করুন", professionalTitle: "পেশাদার", professionalJoin: "যোগ দিন / নিবন্ধন করুন", artCaption: "ন্যায় • বিশ্বাস • সমাধান", lang: "bn-IN", dir: "ltr" },
      { value: "hi-IN", heroTitle: "कानूनी, कर एवं व्यावसायिक अनुपालन का विश्वसनीय साथी", heroLead: "सलाह • दस्तावेज़ • पंजीकरण • अनुपालन • विवाद समाधान", kicker: "Legal & Business Compliance Platform", planTitle: "ILS व्यवसाय अनुपालन योजना", processTitle: "ILS सेवा प्रक्रिया", contact: "विशेषज्ञ परामर्श", step1: "आवश्यकता", clientTitle: "क्लाइंट (Client)", clientLogin: "लॉगिन करें", professionalTitle: "पेशेवर", professionalJoin: "जॉइन / रजिस्टर करें", artCaption: "न्याय • विश्वास • समाधान", lang: "hi-IN", dir: "ltr" }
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
        brandTag: document.querySelector("#brandTag")?.textContent.trim(),
        intakeTitle: document.querySelector(".intake-head b")?.textContent.trim(),
        intakeSmall: document.querySelector(".intake-head small")?.textContent.trim(),
        planTitle: document.querySelector('[data-home-section="planTitle"]')?.textContent.trim(),
        processTitle: document.querySelector('[data-home-section="processTitle"]')?.textContent.trim(),
        contact: document.querySelector('[data-home-section="contact1"]')?.textContent.trim(),
        step1: document.querySelector('[data-home-section="step1Title"]')?.textContent.trim(),
        clientTitle: document.querySelector('[data-home-premium="clientTitle"]')?.textContent.trim(),
        clientLogin: document.querySelector('[data-home-premium="clientLogin"]')?.textContent.trim(),
        professionalTitle: document.querySelector('[data-home-premium="professionalTitle"]')?.textContent.trim(),
        professionalJoin: document.querySelector('[data-home-premium="professionalJoin"]')?.textContent.trim(),
        artCaption: document.querySelector('[data-home-premium="artCaption"]')?.textContent.trim(),
        heroTitle: document.querySelector('h1[data-t="heroTitle"]')?.innerText.replace(/\s+/g, " ").trim(),
        heroLead: document.querySelector('.lead[data-t="heroLead"]')?.innerText.replace(/\s+/g, " ").trim(),
        selected: document.querySelector("#language")?.value
      }));
      if (state.homeStored !== locale.value || state.sharedStored !== null ||
          state.htmlLang !== locale.lang || state.dir !== locale.dir ||
          state.kicker !== locale.kicker || state.brandTag !== locale.brandTag ||
          state.intakeTitle !== locale.intakeTitle || state.intakeSmall !== locale.intakeSmall ||
          state.planTitle !== locale.planTitle ||
          state.processTitle !== locale.processTitle || state.contact !== locale.contact ||
          state.step1 !== locale.step1 || state.clientTitle !== locale.clientTitle ||
          state.clientLogin !== locale.clientLogin || state.professionalTitle !== locale.professionalTitle ||
          state.professionalJoin !== locale.professionalJoin || state.artCaption !== locale.artCaption ||
          state.heroTitle !== locale.heroTitle || state.heroLead !== locale.heroLead ||
          state.selected !== locale.value ||
          mainFrameNavigations !== navigationsBefore) {
        throw new Error("HOMEPAGE_LANGUAGE_OWNERSHIP_REGRESSION " + locale.value + " " + JSON.stringify(state));
      }
      console.log("PASS homepage-owned locale " + locale.value + " changes copy without shared-handler reload or duplicate binding");
    }
    await homeSelector.selectOption("hi-IN");
    const referenceHindi = await home.evaluate(() => ({
      heading: document.querySelector("#popular-assistance-title")?.textContent.trim(),
      legal: document.querySelector('[data-popular-t="legalTitle"]')?.textContent.trim(),
      gst: document.querySelector('[data-popular-t="gstTitle"]')?.textContent.trim(),
      tax: document.querySelector('[data-popular-t="taxTitle"]')?.textContent.trim(),
      registration: document.querySelector('[data-popular-t="recoveryTitle"]')?.textContent.trim(),
      advisory: document.querySelector('[data-popular-t="trafficTitle"]')?.textContent.trim(),
      family: document.querySelector('[data-popular-t="familyTitle"]')?.textContent.trim(),
      property: document.querySelector('[data-popular-t="propertyTitle"]')?.textContent.trim(),
      consumer: document.querySelector('[data-popular-t="consumerTitle"]')?.textContent.trim(),
      allServices: document.querySelector('[data-popular-t="cyberTitle"]')?.textContent.trim(),
      allServicesHref: document.querySelector(".popular-card.cyber")?.getAttribute("href"),
      catalogue: document.querySelector('[data-popular-t="catalogueLink"]')?.textContent.trim()
    }));
    const expectedHindi = {
      heading: "हमारी प्रमुख सेवाएँ", legal: "कानूनी सेवाएँ", gst: "GST एवं अनुपालन",
      tax: "कर सेवाएँ", registration: "व्यवसाय पंजीकरण", advisory: "व्यावसायिक सलाह",
      family: "वैवाहिक एवं पारिवारिक मामले", property: "संपत्ति एवं भूमि विवाद",
      consumer: "उपभोक्ता मामले", allServices: "साइबर धोखाधड़ी सहायता",
      allServicesHref: "services/cyber-fraud-assistance/", catalogue: "सभी सेवाएँ देखें →"
    };
    for (const [key, value] of Object.entries(expectedHindi)) {
      if (referenceHindi[key] !== value) {
        throw new Error("HOMEPAGE_REFERENCE_HINDI_COPY_MISMATCH " + key + " " + JSON.stringify(referenceHindi));
      }
    }
    await homeSelector.selectOption("en-IN");
    const englishAllServices = await home.locator('[data-popular-t="cyberTitle"]').textContent();
    if (englishAllServices.trim() !== "Cyber Fraud Assistance") {
      throw new Error("HOMEPAGE_ENGLISH_ALL_SERVICES_COPY_MISMATCH " + englishAllServices);
    }
    console.log("PASS homepage reference service-card wording, Cyber Fraud Assistance route, and catalogue link in Hindi and English");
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
