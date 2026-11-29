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

    // Brand lockup: original logo asset and exact approved tagline.
    const logo = page.locator(".header .brand img");
    if (await logo.getAttribute("src") !== "assets/ils-logo.jpg") {
      throw new Error("Homepage must retain the existing ILS logo asset.");
    }
    if (await page.locator("#brandTag").innerText() !==
        "Panel of Professionals | Handling Matters Pan India") {
      throw new Error("Approved professional-network tagline is missing or altered.");
    }
    if (!(await page.locator(".header .brand b").innerText()).includes("Instant Legal Services (ILS)")) {
      throw new Error("Full ILS brand name is missing from the header.");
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

    // Verify the redesigned hierarchy without removing the existing nine service paths.
    if (await page.locator("#popular-assistance .popular-card").count() !== 9) {
      throw new Error("All nine existing Popular Assistance cards must remain.");
    }
    const orderedSections = ["#start", "#ils-launch-offers", "#popular-assistance", "#business-lines"];
    const positions = await page.evaluate(selectors => selectors.map(selector =>
      document.querySelector(selector)?.getBoundingClientRect().top + window.scrollY
    ), orderedSections);
    if (positions.some(value => !Number.isFinite(value)) ||
        !positions.every((value, index) => index === 0 || value > positions[index - 1])) {
      throw new Error("Homepage sections are not in the approved hero → services → business → offers order.");
    }

    if (await page.locator(".hero-trust span").count() !== 4) {
      throw new Error("Four service trust markers must be visible in the hero.");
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
        "Panel of Professionals | Handling Matters Pan India") {
      throw new Error("Brand tagline must remain exact during language switching.");
    }
    await page.selectOption("#language", "hi-IN");
    if (!(await page.locator("#heroKicker").innerText()).includes("कानून")) {
      throw new Error("Hindi hero kicker did not localize.");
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
