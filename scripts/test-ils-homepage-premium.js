"use strict";

const { chromium } = require("playwright");
const fs = require("node:fs");

const homepageSource = fs.readFileSync("index.html", "utf8");
for (const placeholder of [
  ">offersGstReg<", ">offersCompany<", ">offersReturns<", ">offersBooks<"
]) {
  if (homepageSource.includes(placeholder)) {
    throw new Error("Launch-offer HTML must have readable static fallback text: " + placeholder);
  }
}

const supabaseStub = `
window.supabase = {
  createClient: function () {
    return {
      auth: { getSession: async () => ({ data: { session: null }, error: null }) },
      from: function () {
        const query = {
          select: function () { return this; },
          eq: function () { return this; },
          or: function () { return this; },
          ilike: function () { return this; },
          order: function () { return this; },
          limit: function () { return this; },
          then: function (resolve, reject) {
            return Promise.resolve({ data: [], error: null }).then(resolve, reject);
          }
        };
        return query;
      }
    };
  }
};
`;

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
    reducedMotion: "reduce"
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error" && !message.text().includes("ILS Service Worker Error")) {
      pageErrors.push(message.text());
    }
  });

  try {
    await page.route(
      "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",
      route => route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: supabaseStub
      })
    );

    const base = process.env.BASE_URL || "http://127.0.0.1:4173/";
    await page.goto(base, { waitUntil: "domcontentloaded" });

    // Footer WhatsApp label localizes across all five homepage locales without changing its destination or icon.
    const footerWhatsapp = page.locator(".footer .ils-footer-whatsapp");
    const footerWhatsappLabel = footerWhatsapp.locator('[data-t="footerWhatsapp"]');
    const footerLocales = [
      { value: "hi-IN", label: "WhatsApp पर संपर्क करें" },
      { value: "en-IN", label: "Contact us on WhatsApp" },
      { value: "hinglish", label: "WhatsApp par sampark karein" },
      { value: "ur-IN", label: "WhatsApp پر رابطہ کریں" },
      { value: "bn-IN", label: "WhatsApp-এ যোগাযোগ করুন" }
    ];
    for (const locale of footerLocales) {
      await page.selectOption("#language", locale.value);
      if ((await footerWhatsappLabel.innerText()).trim() !== locale.label ||
          await footerWhatsapp.getAttribute("href") !== "https://wa.me/8445609837?text=Hello%20ILS%2C%20I%20need%20assistance." ||
          await footerWhatsapp.getAttribute("target") !== "_blank" ||
          !(await footerWhatsapp.getAttribute("rel")).includes("noopener") ||
          await footerWhatsapp.locator('span[aria-hidden="true"]').innerText() !== "◉") {
        throw new Error("Footer WhatsApp localization or safe-link contract failed for " + locale.value);
      }
    }
    await page.selectOption("#language", "hi-IN");

    // Brand lockup: original logo asset and exact approved tagline.
    // Screenshot header notification affordance and working WhatsApp footer CTA.
    const notification = page.locator(".ils-header-notification");
    if (await notification.getAttribute("href") !== "portal.html#login" || await notification.locator("i").count() !== 1) {
      throw new Error("Header notification affordance or red indicator is missing.");
    }
    const whatsapp = page.locator(".footer .ils-footer-whatsapp");
    if (await whatsapp.getAttribute("href") !== "https://wa.me/8445609837?text=Hello%20ILS%2C%20I%20need%20assistance." ||
        await whatsapp.getAttribute("target") !== "_blank" || !(await whatsapp.getAttribute("rel")).includes("noopener")) {
      throw new Error("Footer WhatsApp CTA is missing or unsafe.");
    }

    const logo = page.locator(".header .brand img");
    if (await logo.getAttribute("src") !== "assets/ils-logo.jpg") {
      throw new Error("Homepage must retain the existing ILS logo asset.");
    }
    if (await page.locator("#brandTag").innerText() !==
        "Panel of professionals | handling matters pan India") {
      throw new Error("Approved professional-network tagline is missing or altered.");
    }
    if (!(await page.locator(".header .brand b").innerText()).includes("Instant Legal Services (ILS)")) {
      throw new Error("Full ILS brand name is missing from the header.");
    }

    // Lock exact screenshot wording and retain the ninth Cyber Fraud service card.
    if ((await page.locator("#heroKicker").innerText()).trim().replace(/\s+/g, " ").toUpperCase() !== "LEGAL & BUSINESS COMPLIANCE PLATFORM") {
      throw new Error("Hero platform kicker does not match the approved reference wording.");
    }
    if (await page.locator(".intake-head b").innerText() !== "अपनी कानूनी या अनुपालन आवश्यकता बताएं" ||
        await page.locator(".intake-head small").innerText() !== "AI आधारित मार्गदर्शन, सही सेवा सुझाव और त्वरित समाधान") {
      throw new Error("AI intake heading/supporting copy does not match the approved reference.");
    }
    if (await page.locator("#clientDescription").innerText() !== "कानूनी व अनुपालन सेवाओं के लिए" ||
        await page.locator("#professionalDescription").innerText() !== "एडवोकेट एवं पंजीकृत विशेषज्ञों के लिए") {
      throw new Error("Client/Professional access descriptions do not match the approved reference.");
    }
    if (await page.locator("#popular-assistance .popular-card.cyber").getAttribute("href") !== "services/cyber-fraud-assistance/") {
      throw new Error("Cyber Fraud Assistance must remain directly accessible in the nine-card homepage grid.");
    }

    // Existing intake controls must remain functional and appear before account cards.
    for (const selector of ["#problem", "#voice", "#understand", "#speak", "#hint"]) {
      if (await page.locator(selector).count() !== 1) {
        throw new Error("Existing homepage intake control missing or duplicated: " + selector);
      }
    }
    const accountAfterIntake = await page.locator("#hint").evaluate(el =>
      Boolean(el.compareDocumentPosition(document.querySelector(".account-entry")) & Node.DOCUMENT_POSITION_FOLLOWING)
    );
    if (!accountAfterIntake) {
      throw new Error("Client and Professional access cards must appear after the existing intake panel.");
    }

    // Verify existing authentication destinations are unchanged.
    const expectedLinks = [
      [".professional-entry .account-login", "portal.html#login"],
      [".professional-entry .account-join", "advocate-register.html?v=20260928"],
      [".client-entry .account-login", "customer-portal.html?mode=login"],
      [".client-entry .account-join", "customer-portal.html?mode=signup"]
    ];
    for (const [selector, href] of expectedLinks) {
      if (await page.locator(selector).getAttribute("href") !== href) {
        throw new Error("Existing authentication route changed: " + selector);
      }
    }

    // Verify the redesigned hierarchy, preserving all nine existing paths plus the dedicated Marriage card.
    const popularCards = page.locator("#popular-assistance .popular-card");
    if (await popularCards.count() !== 10) {
      throw new Error("All nine existing Popular Assistance cards plus the dedicated Marriage card must remain.");
    }
    for (const cardClass of ["legal","consumer","cyber","family","property","tax","recovery","gst","traffic","marriage"]) {
      if (await page.locator("#popular-assistance .popular-card." + cardClass).count() !== 1) {
        throw new Error("Popular Assistance card missing or duplicated: " + cardClass);
      }
    }
    if (await page.locator("#popular-assistance .popular-card.marriage").getAttribute("href") !== "services/marriage-services/") {
      throw new Error("Dedicated Marriage card must retain the existing Marriage Services route.");
    }
    const orderedSections = ["#start", "#popular-assistance", ".ils-business-plan-banner", ".ils-contact-strip", ".ils-process-strip", "#ils-launch-offers", "#business-lines"];
    const positions = await page.evaluate(selectors => selectors.map(selector =>
      document.querySelector(selector)?.getBoundingClientRect().top + window.scrollY
    ), orderedSections);
    if (positions.some(value => !Number.isFinite(value)) ||
        !positions.every((value, index) => index === 0 || value > positions[index - 1])) {
      throw new Error("Homepage sections are not in the approved hero → services → business → offers order.");
    }

    if (await page.locator(".hero-trust span").count() !== 5) {
      throw new Error("Five service trust markers must be visible in the hero.");
    }

    // Language switching updates new labels while keeping the exact English brand tagline.
    await page.selectOption("#language", "en-IN");
    if (!(await page.locator("#heroKicker").innerText()).includes("LEGAL & BUSINESS")) {
      throw new Error("English hero kicker did not localize.");
    }
    const englishOfferTitles = await page.locator("#ils-launch-offers .ils-home-offer h3").allTextContents();
    const expectedEnglishOfferTitles = [
      "GST Registration",
      "Private Limited Company Registration",
      "LLP Registration",
      "GST Return Filing",
      "Bookkeeping"
    ];
    if (englishOfferTitles.map(value => value.trim()).some((value, index) => value !== expectedEnglishOfferTitles[index])) {
      throw new Error("English launch-offer titles did not localize: " + JSON.stringify(englishOfferTitles));
    }
    if (await page.locator("#brandTag").innerText() !==
        "Panel of professionals | handling matters pan India") {
      throw new Error("Brand tagline must remain exact during language switching.");
    }
    await page.selectOption("#language", "hi-IN");
    if (await page.locator(".intake-head b").innerText() !== "अपनी कानूनी या अनुपालन आवश्यकता बताएं" ||
        await page.locator(".intake-head small").innerText() !== "AI आधारित मार्गदर्शन, सही सेवा सुझाव और त्वरित समाधान") {
      throw new Error("Hindi localization must preserve the exact approved AI intake copy.");
    }
    if (!(await page.locator("#heroKicker").innerText()).toUpperCase().includes("LEGAL & BUSINESS")) {
      throw new Error("Reference platform kicker did not remain visible in Hindi mode.");
    }
    const hindiOfferTitle = (await page.locator("#ils-launch-offers .ils-home-offer h3").first().innerText()).trim();
    if (hindiOfferTitle !== "जीएसटी पंजीकरण") {
      throw new Error("Hindi launch-offer title did not localize: " + hindiOfferTitle);
    }

    // Basic mobile layout sanity: both access cards remain visible and fit the viewport.
    const cards = await page.locator(".account-entry-card").evaluateAll(nodes =>
      nodes.map(node => {
        const rect = node.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width, height: rect.height };
      })
    );
    if (cards.length !== 2 || cards.some(rect => rect.width < 120 || rect.left < 0 || rect.right > 390)) {
      throw new Error("Client/Professional cards overflow or collapse at mobile width: " + JSON.stringify(cards));
    }

    // Lock all five launch-offer prices, enquiry destinations and responsive layouts.
    const expectedOffers = [
      { title: "GST Registration", price: "₹999", href: "assistance.html?service=business-compliance&option=GST%20Registration%20%E2%80%93%20Launch%20Offer" },
      { title: "Private Limited Company Registration", price: "₹3,999", href: "assistance.html?service=business-compliance&option=Private%20Limited%20Company%20Registration%20%E2%80%93%20Launch%20Offer" },
      { title: "LLP Registration", price: "₹2,499", href: "assistance.html?service=business-compliance&option=LLP%20Registration%20%E2%80%93%20Launch%20Offer" },
      { title: "GST Return Filing", price: "₹399", href: "assistance.html?service=business-compliance&option=GST%20Return%20Filing%20%E2%80%93%20Launch%20Offer" },
      { title: "Bookkeeping", price: "₹1,499 / month", href: "assistance.html?service=business-compliance&option=Bookkeeping%20%E2%80%93%20Launch%20Offer" }
    ];
    const offerCards = page.locator("#ils-launch-offers .ils-home-offer");
    if (await offerCards.count() !== expectedOffers.length) {
      throw new Error("Exactly five approved launch offers must be present.");
    }
    await page.selectOption("#language", "en-IN");
    for (let index = 0; index < expectedOffers.length; index++) {
      const card = offerCards.nth(index);
      const expected = expectedOffers[index];
      const title = (await card.locator("h3").innerText()).trim();
      const price = (await card.locator(".ils-home-offer-price strong").innerText()).trim();
      const href = await card.locator("a[data-popular-t='offersGet']").getAttribute("href");
      if (title !== expected.title || price !== expected.price || href !== expected.href) {
        throw new Error("Launch offer mismatch at position " + index + ": " +
          JSON.stringify({ title, price, href, expected }));
      }
    }

    // Desktop: all five offers must fit in the five-column grid without horizontal overflow.
    await page.setViewportSize({ width: 1440, height: 1000 });
    const desktopOfferLayout = await page.locator(".ils-home-offers-grid").evaluate(grid => {
      const cards = [...grid.querySelectorAll(".ils-home-offer")];
      return {
        columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
        clientWidth: grid.clientWidth,
        scrollWidth: grid.scrollWidth,
        cards: cards.map(card => {
          const rect = card.getBoundingClientRect();
          const link = card.querySelector("a[data-popular-t='offersGet']").getBoundingClientRect();
          return { left: rect.left, right: rect.right, width: rect.width, linkLeft: link.left, linkRight: link.right };
        })
      };
    });
    if (desktopOfferLayout.columns !== 5 ||
        desktopOfferLayout.scrollWidth > desktopOfferLayout.clientWidth ||
        desktopOfferLayout.cards.length !== 5 ||
        desktopOfferLayout.cards.some(card => card.width < 150 ||
          card.left < 0 || card.right > 1440 || card.linkLeft < card.left || card.linkRight > card.right)) {
      throw new Error("Desktop launch-offer grid or CTA layout failed: " + JSON.stringify(desktopOfferLayout));
    }

    // Mobile: intentional horizontal snap carousel; cards and their CTAs remain usable.
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOfferLayout = await page.locator(".ils-home-offers-grid").evaluate(grid => {
      const cards = [...grid.querySelectorAll(".ils-home-offer")];
      return {
        display: getComputedStyle(grid).display,
        clientWidth: grid.clientWidth,
        scrollWidth: grid.scrollWidth,
        cards: cards.map(card => {
          const rect = card.getBoundingClientRect();
          const link = card.querySelector("a[data-popular-t='offersGet']").getBoundingClientRect();
          return { left: rect.left, right: rect.right, width: rect.width, linkWidth: link.width, linkHeight: link.height };
        })
      };
    });
    if (mobileOfferLayout.display !== "flex" ||
        mobileOfferLayout.cards.length !== 5 ||
        mobileOfferLayout.scrollWidth <= mobileOfferLayout.clientWidth ||
        mobileOfferLayout.cards.some(card => card.width < 220 || card.width > 390 ||
          card.linkWidth < 80 || card.linkHeight < 12)) {
      throw new Error("Mobile launch-offer carousel or CTA usability failed: " + JSON.stringify(mobileOfferLayout));
    }

    if (pageErrors.length) {
      throw new Error("Homepage browser errors: " + pageErrors.join(" | "));
    }

    console.log("ILS_PREMIUM_BRAND_LOCKUP=PASS");
    console.log("ILS_EXISTING_INTAKE_AND_AUTH_ROUTES=PASS");
    console.log("ILS_HOME_SERVICES_AND_SECTION_ORDER=PASS");
    console.log("ILS_MULTILINGUAL_LABELS=PASS");
    console.log("ILS_MOBILE_ACCOUNT_CARDS=PASS");
    console.log("ILS_PREMIUM_HOMEPAGE_E2E=PASS");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
