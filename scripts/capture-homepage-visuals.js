"use strict";
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

(async () => {
  const base = (process.env.BASE_URL || "http://127.0.0.1:4173/").replace(/\/$/, "");
  const out = path.join(process.cwd(), "artifacts", "homepage-visual-review");
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const results = [];
  try {
    for (const viewport of [
      { name: "desktop", width: 1440, height: 1000 },
      { name: "mobile", width: 390, height: 844 }
    ]) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: 1,
        reducedMotion: "reduce",
        serviceWorkers: "block"
      });
      const page = await context.newPage();
      await page.route(/https:\/\/(cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2|unpkg\.com\/@supabase\/supabase-js@2)/, route =>
        route.fulfill({
          status: 200,
          contentType: "application/javascript",
          body: "window.supabase={createClient:function(){return {auth:{getSession:async()=>({data:{session:null}})}};}};"
        })
      );
      await page.goto(base + "/", { waitUntil: "domcontentloaded" });
      await page.locator("#language").waitFor({ state: "visible" });
      await page.locator("#language").selectOption("hi-IN");
      await page.waitForFunction(() => window.innerWidth > 560 || document.querySelector("#ils-contact-fab")?.dataset.occlusionManaged === "true");
      if (viewport.name === "mobile") {
        await page.waitForFunction(() => {
          const fab = document.querySelector("#ils-contact-fab");
          const protectedVisible = [".hero", ".intake", ".account-entry"].some(selector => {
            const el = document.querySelector(selector);
            if (!el) return false;
            const r = el.getBoundingClientRect();
            return r.bottom > 0 && r.top < window.innerHeight;
          });
          return !protectedVisible || getComputedStyle(fab).visibility === "hidden";
        });
      }
      await page.evaluate(() => document.fonts && document.fonts.ready);
      await page.screenshot({
        path: path.join(out, "ils-homepage-" + viewport.name + ".png"),
        fullPage: true,
        animations: "disabled"
      });
      const metrics = await page.evaluate(() => ({
        title: document.title,
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        pageHeight: document.documentElement.scrollHeight,
        heroArtwork: Boolean(document.querySelector(".ils-reference-hero-art")),
        notification: Boolean(document.querySelector(".ils-header-notification")),
        whatsappFooter: Boolean(document.querySelector(".ils-footer-whatsapp")),
        trustMarkers: document.querySelectorAll(".hero-trust span").length
      }));
      if (metrics.documentWidth > metrics.viewportWidth) {
        throw new Error("Horizontal overflow in " + viewport.name + " screenshot: " + JSON.stringify(metrics));
      }
      if (metrics.trustMarkers !== 5) {
        throw new Error("Homepage trust strip should contain five markers in " + viewport.name + ": " + JSON.stringify(metrics));
      }
      const interactionChecks = await page.evaluate(() => {
        const intersects = (a, b) => Boolean(a && b &&
          a.left < b.right && a.right > b.left &&
          a.top < b.bottom && a.bottom > b.top);
        const fab = document.querySelector("#ils-contact-fab");
        const fabRect = fab ? fab.getBoundingClientRect() : null;
        const fabVisible = fab && getComputedStyle(fab).visibility !== "hidden" && getComputedStyle(fab).pointerEvents !== "none";
        const contactOverlap = Boolean(fabVisible && [".hero h1", ".hero .lead", ".intake-head b", ".inputrow", ".account-entry"]
          .some(selector => intersects(fabRect, document.querySelector(selector)?.getBoundingClientRect())));
        const withinViewport = selector => {
          const el = document.querySelector(selector);
          if (!el) return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.left >= -1 && r.right <= window.innerWidth + 1;
        };
        return {
          heroTitleVisible: withinViewport(".hero h1"),
          intakeInputVisible: withinViewport(".inputrow textarea"),
          intakeActionVisible: withinViewport(".inputrow #understand"),
          accountCardsVisible: Boolean(document.querySelector(".account-entry-card")),
          popularCards: document.querySelectorAll(".popular-card").length,
          contactFabOverlapsHeroContent: contactOverlap,
          noClippedPrimaryControls: withinViewport(".inputrow") && withinViewport(".account-entry")
        };
      });
      if (!interactionChecks.heroTitleVisible || !interactionChecks.intakeInputVisible ||
          !interactionChecks.intakeActionVisible || !interactionChecks.accountCardsVisible ||
          interactionChecks.contactFabOverlapsHeroContent || !interactionChecks.noClippedPrimaryControls) {
        throw new Error("Primary homepage layout check failed in " + viewport.name + ": " + JSON.stringify(interactionChecks));
      }
      if (viewport.name === "mobile") {
        const menu = page.locator(".menu");
        if (await menu.count()) {
          await menu.click();
          await page.locator(".navlinks.open").waitFor({ state: "visible" });
          const menuLinks = await page.locator(".navlinks.open a").count();
          if (!menuLinks) throw new Error("Mobile navigation opened without links");
          await menu.click();
          await page.locator(".navlinks.open").waitFor({ state: "detached" }).catch(async () => {
            if (await page.locator(".navlinks.open").count()) throw new Error("Mobile navigation did not close");
          });
          interactionChecks.mobileMenuLinks = menuLinks;
        }
        await page.locator(".footer").scrollIntoViewIfNeeded();
        await page.waitForFunction(() => {
          const fab = document.querySelector("#ils-contact-fab");
          return fab && getComputedStyle(fab).visibility !== "hidden" && getComputedStyle(fab).pointerEvents !== "none";
        });
        await page.locator("#ils-contact-fab").click();
        await page.locator("#ils-contact-panel.open").waitFor({ state: "visible" });
        interactionChecks.contactPanelReappearsAndOpens = true;
        await page.locator("#ils-contact-panel .ils-close").click();
        await page.locator("#ils-contact-panel.open").waitFor({ state: "detached" }).catch(async () => {
          if (await page.locator("#ils-contact-panel.open").count()) throw new Error("Contact panel did not close");
        });
      }
      results.push({ viewport: viewport.name, ...metrics, ...interactionChecks });
      await context.close();
    }
    fs.writeFileSync(path.join(out, "visual-review-metrics.json"), JSON.stringify(results, null, 2) + "\n");
    console.log("ILS_HOMEPAGE_VISUAL_SCREENSHOTS=PASS", JSON.stringify(results));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
